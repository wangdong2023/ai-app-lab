# mock_mobile_agent.py

import asyncio
import json
from typing import AsyncGenerator, Dict, Any
from langchain_core.messages import AIMessage

from mobile_agent.agent.infra.logger import AgentLogger
from langchain_core.messages import AIMessageChunk


class MockMobileUseAgent:
    name = "mock_mobile_use"

    def __init__(self):
        self.logger = AgentLogger(__name__)


    async def initialize(self, *args, **kwargs):
        # Mock 初始化，直接返回 self
        return self

    async def aclose(self) -> None:
        pass

    async def run(
        self,
        query: str,
        is_stream: bool,
        task_id: str,
        session_id: str,
        thread_id: str,
        sse_connection: asyncio.Event,
        phone_width: int,
        phone_height: int,
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """
        模拟 graph.astream 的输出格式：
        - stream_mode=["messages", "custom"]
        - 每个 chunk 是 dict，包含 "messages" 和/或 "custom"
        """
        self.task_id = task_id

        # 模拟思考过程（流式输出）
        thoughts = [
            "正在理解任务：“打开设置”",
            "查找“设置”图标位置...",
            "检测到“设置”位于屏幕中央",
            "准备执行点击操作"
        ]

        message_id = 0
        for thought in thoughts:
            if not is_stream:
                break
            data = {
                "id": f"msg_{message_id}",
                "task_id": task_id,
                "role": "assistant",
                "type": "think",
                "content": thought + "\n"
            }
            yield f"data: {json.dumps(data, ensure_ascii=False)}\n\n"
            message_id += 1
            await asyncio.sleep(0.3)

        # 模拟执行动作（非 think 类型，可自定义 type）
        action_data = {
            "task_id": task_id,
            "type": "action",
            "action": "tap",
            "x": 540,
            "y": 1200,
            "element": "设置图标",
            "status": "executed"
        }
        yield f"data: {json.dumps(action_data, ensure_ascii=False)}\n\n"

        # 最终完成消息
        final_data = {
            "task_id": task_id,
            "type": "done",
            "content": "任务已成功完成。",
            "success": True
        }
        yield f"data: {json.dumps(final_data, ensure_ascii=False)}\n\n"