#!/usr/bin/env python3
import asyncio
import websockets
import sys

async def interactive_websocket_client(uri):
    print(f"Connecting to {uri}...")
    try:
        async with websockets.connect(uri) as websocket:
            print("✅ Connected! Type your messages below (Ctrl+C to exit):")

            # 创建两个任务：一个收，一个发
            receive_task = asyncio.create_task(receive_messages(websocket))
            send_task = asyncio.create_task(send_messages(websocket))

            # 等待任一任务结束（比如连接断开）
            done, pending = await asyncio.wait(
                [receive_task, send_task],
                return_when=asyncio.FIRST_COMPLETED
            )
            # 取消未完成的任务
            for task in pending:
                task.cancel()

    except KeyboardInterrupt:
        print("\n👋 Closing connection...")
    except Exception as e:
        print(f"❌ Error: {e}")

async def receive_messages(websocket):
    try:
        async for message in websocket:
            print(f"\n📥 Received: {message}")
    except websockets.exceptions.ConnectionClosed:
        print("\n⚠️ Server closed the connection.")
    except Exception as e:
        print(f"\n⚠️ Receive error: {e}")

async def send_messages(websocket):
    try:
        loop = asyncio.get_event_loop()
        while True:
            # 从标准输入读取（非阻塞方式）
            message = await loop.run_in_executor(None, input, "📤 Send: ")
            if message.strip():
                await websocket.send(message)
    except asyncio.CancelledError:
        pass  # 正常取消
    except Exception as e:
        print(f"\n⚠️ Send error: {e}")

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python ws_client.py <ws:// or wss:// URI>")
        print("Example: python ws_client.py wss://echo.websocket.org")
        sys.exit(1)

    uri = sys.argv[1]
    try:
        asyncio.run(interactive_websocket_client(uri))
    except KeyboardInterrupt:
        print("\nBye!")