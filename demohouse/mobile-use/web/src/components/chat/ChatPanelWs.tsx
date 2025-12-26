// Copyright (c) 2025 Bytedance Ltd. and/or its affiliates
// Licensed under the 【火山方舟】原型应用软件自用许可协议
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at 
//     https://www.volcengine.com/docs/82379/1433703
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

// not used currently --- IGNORE ---

"use client";
import React, { useState, useEffect } from "react";
import { useAtom, useSetAtom, useAtomValue } from "jotai";
import { useCloudAgent, ChatMessage, ThinkingMessage, Summary, Message, ThinkStep, UserInterruptStep } from "@/hooks/useCloudAgent";
import { useTimeoutState } from "@/hooks/useTimeoutPhone";
import TimeoutView from "./TimeoutView";
import ChatView from "./ChatView";
import WelcomeView from "./WelcomeView";
import { MessageListAtom, SessionDataAtom, initMessageListAtom, initMessageStatusAtom, saveMessageListAtom } from "@/app/atom";
import ResetChat from "./ResetChat";
import { useWebSocket } from "@/hooks/useWebSocket"; 
import { SSEMessage } from "@/lib/socket/abc";
import { safeJSONParse } from "@/lib/utils";
import useConnectApi from "@/hooks/useConnectApi";


// 示例任务
const sampleTasks = [
  {
    id: 'task-2',
    title: '',
    description: '安装百度地图',
  },
  {
    id: 'task-3',
    title: '',
    description: '安装大众点评APP，搜一下附近5km评价最好的火锅店',
  },
];



const ChatPanel: React.FC = () => {
  const [messages, setMessages] = useAtom(MessageListAtom);
  const [isCalling, setCalling] = useState(false);
  const [isCanceling, setCanceling] = useState(false);
  const [chatMode, setChatMode] = useState<'welcome' | 'chat' | 'init'>('init') // 明确的模式状态
  const cloudAgent = useCloudAgent();
  const { timeoutState } = useTimeoutState();
  const { userQuery } = useConnectApi();
  const setSessionData = useSetAtom(SessionDataAtom);
  const initMessageList = useSetAtom(initMessageListAtom);
  const saveMessageList = useSetAtom(saveMessageListAtom);
  const initMessageStatus = useAtomValue(initMessageStatusAtom)
  
  const setMessageList = useSetAtom(MessageListAtom);
  
  const handleSSEMessage = (json: SSEMessage) => {
    setMessageList((pre: Message[]) => {
      // 查找是否有相同task_id的消息
      let thinkingMessage = pre.find(message => 'taskId' in message && message.taskId === json.task_id) as
        | ThinkingMessage
        | undefined;

      if (!thinkingMessage) {
        // 创建新的ThinkingMessage
        thinkingMessage = {
          id: json.task_id,
          isFinish: false,
          timestamp: Date.now(),
          isUser: false,
          steps: [],
          taskId: json.task_id,
        };
        pre.push(thinkingMessage);
      }

      if (!('type' in json)) {
        return [...pre];
      }

      switch (json.type) {
        case 'think':
          // 查找或创建ThinkStep
          let thinkStep = thinkingMessage.steps.find(step => step.type === 'think' && step.id === json.id) as
            | ThinkStep
            | undefined;

          if (!thinkStep) {
            // 不存在相同id的ThinkStep，创建新的
            thinkStep = {
              id: json.id,
              taskId: json.task_id,
              type: 'think',
              content: '',
            };

            thinkingMessage.steps.push(thinkStep);
          }

          thinkStep.content = `${thinkStep.content}${json.content}`.replaceAll('\\n', '\n');
          break;
        case 'user_interrupt':
          const newUserInterruptStep: UserInterruptStep = {
            id: json.id,
            taskId: json.task_id,
            type: 'user_interrupt',
            interruptType: json.interrupt_type,
            content: json.content,
          };

          thinkingMessage.steps.push(newUserInterruptStep);
          break;
        case 'tool':
          // 查找与当前工具调用相同ID的ThinkStep
          let thinkStepForTool = thinkingMessage.steps.find(step => step.type === 'think' && step.id === json.id) as
            | ThinkStep
            | undefined;

          if (!thinkStepForTool) {
            // 如果不存在相同ID的ThinkStep，创建新的
            thinkStepForTool = {
              id: json.id,
              taskId: json.task_id,
              type: 'think',
              content: '',
              toolCall: {
                toolId: json.tool_id,
                status: json.status,
                toolType: json.tool_type,
                toolName: json.tool_name,
                toolInput: json.tool_input,
                toolOutput: json.tool_output,
              },
            };
            thinkingMessage.steps.push(thinkStepForTool);
          } else {
            // 如果存在相同ID的ThinkStep，更新或添加toolCall
            thinkStepForTool.toolCall = {
              ...(thinkStepForTool.toolCall || {}),
              toolId: json.tool_id,
              status: json.status,
              toolType: json.tool_type,
              toolName: json.tool_name,
              toolInput: json.tool_input,
              toolOutput: json.tool_output,
            };
          }
          break;
        case 'summary':
          // 更新summary内容
          if (!thinkingMessage.summary) {
            // 如果summary不存在，创建新的
            const newSummary: Summary = {
              id: json.id,
              taskId: json.task_id,
              type: 'summary',
              content: '',
            };
            thinkingMessage.summary = newSummary;
          }
          thinkingMessage.summary.content = `${thinkingMessage.summary.content}${json.content}`.replaceAll(
            '\\n',
            '\n',
          );
          break;
        default:
          break;
      }

      const updatedMessages = [...pre];
      // 触发保存到 sessionStorage
      setTimeout(() => saveMessageList(), 0);
      return updatedMessages;
    });
  };

  const handleSSEDone = () => {
    console.log('handleSSEDone');
    setMessageList((pre: Message[]) => {
      console.log('done');
      // 找到最后一条未完成的消息，将其标记为已完成
      const lastUnfinishedIndex = pre.findLastIndex(msg => !msg.isFinish);
      if (lastUnfinishedIndex >= 0) {
        const updatedMessages = [...pre];
        updatedMessages[lastUnfinishedIndex] = {
          ...updatedMessages[lastUnfinishedIndex],
          isFinish: true,
        };
        // 触发保存到 sessionStorage
        setTimeout(() => saveMessageList(), 0);
        return updatedMessages;
      }
      return pre;
    });
  };


  // 在组件初始化时加载历史消息
  useEffect(() => {
    if (cloudAgent?.threadId) {
      initMessageList();
    }
  }, [initMessageList]);

  // 初始化时检查是否有历史消息，决定初始模式
  useEffect(() => {
    if (chatMode !== 'init' || initMessageStatus === false) {
      return
    }
    if (messages.length > 0) {
      setChatMode('chat');
    } else {
      setChatMode('welcome')
    }
  }, [messages, chatMode, initMessageStatus]);

  // 在消息更新时保存到 sessionStorage
  useEffect(() => {
    if (messages.length > 0 && cloudAgent?.threadId) {
      saveMessageList();
    }
  }, [messages,saveMessageList]);

  const handleWsMessage = (data: any) => {
    // 假设后端 WebSocket 消息格式为：
    // { type: 'ai_message', payload: { content: '...', isFinish: true, id: '...' } }
    console.log(data);
    const jsonStr = data.split('data: ')[1];
    if (jsonStr === '[DONE]') {
      handleSSEDone();
      return;
    }
    
    const json: SSEMessage = safeJSONParse(jsonStr);
    if (!json) {
      return;
    }
    handleSSEMessage(json);

    // 可扩展处理：流式输出、错误、取消等
  };


  const { sendMessage: sendWsMessage, readyState } = useWebSocket({
    onMessage: handleWsMessage,
    onError: () => {
      setCalling(false);
      // 可弹出错误提示
    },
    onClose: () => {
      setCalling(false);
      // 可提示连接断开
    }
  });
  const wsConnected = readyState === WebSocket.OPEN;


  const appendUserMessage = (message: string) => {
    const newMessage: ChatMessage = {
      id: `${Date.now()}`,
      content: message,
      isUser: true,
      isFinish: true,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, newMessage]);
    // 明确切换到聊天模式
    setChatMode('chat');
  };

  const handleCancel = async () => {
    setCanceling(true);
    await cloudAgent?.cancel();
    setCanceling(false);
  };

  const handleSendMessage = async (text: string) => {
    if (text.trim() === "") return;

    appendUserMessage(text);
    setCalling(true);
    try {
      userQuery(text);
    } finally {
      setCalling(false);
    }
  };

  const handleRetry = () => {
    // 清空 threadId， 再次体验
    cloudAgent?.setThreadId("");
    // 清空会话数据
    setSessionData(null);
    window.location.reload();
  };

  // 根据状态渲染不同的视图
  if (timeoutState !== "active") {
    return <TimeoutView timeoutState={timeoutState} onRetry={handleRetry} />;
  }

  // 根据明确的模式状态来决定显示哪个视图
  if (chatMode === 'chat') {
    return (
      <>
        <ResetChat className='absolute z-10 top-0 right-0' />
        <ChatView
          messages={messages}
          handleSendMessage={handleSendMessage}
          handleCancel={handleCancel}
          isCalling={isCalling}
          isCanceling={isCanceling}
        />

      </>

    );
  }

  if (chatMode === 'welcome') {
    return (
      <WelcomeView
        handleSendMessage={handleSendMessage}
        handleCancel={handleCancel}
        isCalling={isCalling}
        isCanceling={isCanceling}
        sampleTasks={sampleTasks}
      />
    );
  }

  return <></>
};

export default ChatPanel;
