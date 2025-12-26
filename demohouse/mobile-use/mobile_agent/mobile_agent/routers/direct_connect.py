# main.py
from contextlib import asynccontextmanager
import os
import uuid
from fastapi import APIRouter, FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
import asyncio
import logging

from pydantic import BaseModel, Field

from mobile_agent.agent.graph.sse_output import format_sse, stream_messages
from mobile_agent.agent.infra.message_web import SummaryMessageData
from mobile_agent.agent.mobile_use_agent import MobileUseAgent
from mobile_agent.agent.mock_agent import MockMobileUseAgent
from mobile_agent.exception.api import APIException
from mobile_agent.exception.sse import SSEException
from mobile_agent.routers.agent import stream_generator
from mobile_agent.service.session.manager import session_manager

import json

logger = logging.getLogger("demo")


class GlobalSession:
    def __init__(self):
        self.thread_id = str(uuid.uuid4())
        self.session_data = {}
        # self.messages = []
        self.queue = asyncio.Queue()

    async def connect(self):
        thread_id = self.thread_id
    
        response_json = await session_manager.validate(
            device_id=os.environ.get("POD_ID"),
            product_id=os.environ.get("PRODUCT_ID"),
        )
        logger.info(f"创建会话成功: {thread_id} {response_json}")
        session = session_manager.create_thread(
            "1234567890",
            thread_id,
            device_info=response_json["device_info"],
            auth_info=response_json["auth_info"],
        )
        self.session_data = {
            "thread_id": self.thread_id,
            "chat_thread_id": session.chat_thread_id,
            "pod": {
                "token": session.sts_token.model_dump(),
                "size": session.pod_size.model_dump(),
                "product_id": session.product_id,
                "pod_id": session.pod_id,
                "expired_time": session.pod_session_expired_time,
                "account_id": session.pod_account_id,
            },
        }

        logger.info(
            f"初始化agent: {thread_id} {session.chat_thread_id} {session.pod_id}, {session.product_id}"
        )

        self.agent = MobileUseAgent()
        await self.agent.initialize(
            pod_id=session.pod_id,
            auth_token=session.authorization_token,
            product_id=session.product_id,
            tos_bucket=session.tos_bucket,
            tos_region=session.tos_region,
            tos_endpoint=session.tos_endpoint,
        )

    async def query(self, query: str):
        # self.messages.append({"user": query})
        task_id = str(uuid.uuid4())
        await self.queue.put("data: " + json.dumps({"user": query, "task_id": task_id}))
        
        logger.info(f"Started task {task_id} for {query}")

        session_manager.set_sse_connection(self.thread_id) # 开始任务

        async for chunk in stream_generator(task_id, self.agent, True, query, self.thread_id, auto_close=False):
            await self.queue.put(chunk)
            # self.messages.append(chunk)
        logger.info(f"Task completed")
        await self.queue.put("data: " + json.dumps({"finished": True, "task_id": task_id}))
        session_manager.stop_sse_connection(self.thread_id) # 复用打断标记来标记结束

    # async def clear_message(self):
    #     self.messages.clear()

    async def stream(self):
        while True:
            yield await self.queue.get()



global_session = GlobalSession()

async def init_global():
    logger.info("init global session")
    await global_session.connect()

# 创建路由
router = APIRouter(
    prefix="/mobile-use/api/v1/direct",
    tags=["agent", "direct"],
)


@router.post("/get_info")
async def getPodInfo():
    if not session_manager.has_thread(global_session.thread_id):
        await global_session.connect()
    return global_session.session_data


@router.post("/reconnect")
async def reconnect():
    await global_session.connect()
    return global_session.session_data


@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    logger.info("WebSocket new connected")
    try:
        while True:
            async for chunk in global_session.stream():
                await websocket.send_text(chunk)
    except WebSocketDisconnect:
        logger.info("WebSocket disconnected")
    except Exception as e:
        logger.exception("WebSocket error")

"""
python .\test_ws.py ws://localhost:8000/mobile-use/api/v1/direct/ws

curl -Method POST `
  -Headers @{"Content-Type"="application/json"} `
  -Body '{"query": "Open Meituan"}' `
  -Uri "http://localhost:8000/mobile-use/api/v1/direct/query" 
"""

class DirectQueryRequest(BaseModel):
    query: str = Field(..., description="用户输入的消息")


CANCEL_COMMAND = set(["cancel", "取消", "停止", "Cancel"])

@router.post("/query")
async def query(request: Request, body: DirectQueryRequest):
    if not session_manager.has_thread(global_session.thread_id):
        raise APIException(code=403, message="会话已被清除，请重新开始会话")
    
    session = session_manager.get_thread_state(global_session.thread_id)
    if body.query in CANCEL_COMMAND: # cancel
        session_manager.stop_sse_connection(global_session.thread_id)
        await global_session.queue.put("data: " + json.dumps({"canceled": True}))
        logger.info(f"取消任务")
        return {"data": "任务已取消"}
    else:
        if session.sse_connection and (not session.sse_connection.is_set()):
            global_session.agent.logger.info("Task still running")
            raise APIException(code=400, message="请等待前一个任务结束或取消")
        asyncio.create_task(global_session.query(body.query))  # 立即调度执行，不阻塞
        logger.info(f"User query {body.query}")
        return {"data": "任务已创建"}
