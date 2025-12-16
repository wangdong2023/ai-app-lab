# main.py
import os
import uuid
from fastapi import APIRouter, FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
import asyncio
import logging

from mobile_agent.agent.graph.sse_output import format_sse, stream_messages
from mobile_agent.agent.infra.message_web import SummaryMessageData
from mobile_agent.agent.mobile_use_agent import MobileUseAgent
from mobile_agent.agent.mock_agent import MockMobileUseAgent
from mobile_agent.exception.api import APIException
from mobile_agent.exception.sse import SSEException
from mobile_agent.routers.agent import stream_generator
from mobile_agent.service.session.manager import session_manager
import langgraph.errors

import json

app = FastAPI()
logger = logging.getLogger("demo")


# 创建路由
router = APIRouter(
    prefix="/mobile-use/api/v1/direct",
    tags=["agent", "direct"],
)

class GlobalSession:
    def __init__(self):
        self.thread_id = str(uuid.uuid4())


global_session = GlobalSession()

@router.post("/connect")
async def connect():
    thread_id = global_session.thread_id

    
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

    return {
        "thread_id": global_session.thread_id,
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

@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    logger.info("WebSocket connected")

    thread_id = global_session.thread_id
    if not session_manager.has_thread(thread_id):
        logger.error("会话已被清除，请重新开始会话")
        await websocket.send_text(
            json.dumps({"error": "会话已被清除，请重新开始会话"})
        )
        
        raise APIException(code=403, message="会话已被清除，请重新开始会话")
    try:
        while True:
            # 接收用户消息（前端发来的 prompt）
            logger.info("Wait for message")
            data = await websocket.receive_text()

            session = session_manager.get_thread_state(thread_id)
            session_manager.set_sse_connection(thread_id)
            try:
                if not data:
                    await websocket.send_text(json.dumps({"error": "message is required"}))
                    continue

                if os.environ.get("MOCK_AGENT", "False") == "True":
                    agent = MockMobileUseAgent()
                else:
                    agent = MobileUseAgent()
                logger.info(
                    f"初始化agent: {thread_id} {session.chat_thread_id} {session.pod_id}, {session.product_id}"
                )

                await agent.initialize(
                    pod_id=session.pod_id,
                    auth_token=session.authorization_token,
                    product_id=session.product_id,
                    tos_bucket=session.tos_bucket,
                    tos_region=session.tos_region,
                    tos_endpoint=session.tos_endpoint,
                )

                task_id = str(uuid.uuid4())

                async for chunk in stream_generator(task_id, agent, True, data, thread_id):
                    await websocket.send_text(chunk)

            except Exception as e:
                logger.exception("Error processing message")
                await websocket.send_text(json.dumps({"error": str(e)}))

    except WebSocketDisconnect:
        logger.info("WebSocket disconnected")
    except Exception as e:
        logger.exception("WebSocket error")
