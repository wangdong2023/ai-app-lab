// hooks/useWebSocket.ts
// not used currently --- IGNORE ---
import { useEffect, useRef, useCallback, useState } from 'react';

// ====== 全局 WebSocket 单例管理（模块级） ======
let globalWs: WebSocket | null = null;
let globalOnMessage: ((data: string) => void) | null = null;
let globalOnError: ((error: Event) => void) | null = null;
let globalOnClose: (() => void) | null = null;

const messageQueue: string[] = [];

const connectGlobalWebSocket = () => {
  if (globalWs && (globalWs.readyState === WebSocket.OPEN || globalWs.readyState === WebSocket.CONNECTING)) {
    return; // 已连接或正在连接
  }

  console.log('🔌 Creating new global WebSocket connection...');
  const ws = new WebSocket('ws://localhost:8000/mobile-use/api/v1/direct/ws?token=123');
  globalWs = ws;

  ws.onopen = () => {
    console.log('✅ Global WebSocket connected');
    // 发送队列中的消息
    while (messageQueue.length > 0) {
      const msg = messageQueue.shift();
      if (msg) ws.send(msg);
    }
  };

  ws.onmessage = (event) => {
    if (globalOnMessage) {
      globalOnMessage(event.data);
    }
  };

  ws.onerror = (error) => {
    console.error('❌ Global WebSocket error', error);
    if (globalOnError) globalOnError(error);
  };

  ws.onclose = () => {
    console.log('🔌 Global WebSocket disconnected');
    globalWs = null;
    if (globalOnClose) globalOnClose();
  };
};

const sendGlobalMessage = (message: string) => {
  if (globalWs && globalWs.readyState === WebSocket.OPEN) {
    globalWs.send(message);
  } else if (globalWs && globalWs.readyState === WebSocket.CONNECTING) {
    messageQueue.push(message);
    console.log('⏳ Global WebSocket connecting, queueing message...');
  } else {
    // 尝试重新连接
    connectGlobalWebSocket();
    messageQueue.push(message);
    console.warn('⚠️ Global WebSocket not ready, queued message after reconnect attempt:', message);
  }
};

// ====== React Hook 封装 ======
type UseWebSocketOptions = {
  onMessage: (data: string) => void;
  onError?: (error: Event) => void;
  onClose?: () => void;
};

export const useWebSocket = ({ onMessage, onError, onClose }: UseWebSocketOptions) => {
  const [isReady, setIsReady] = useState(false);
  const isMountedRef = useRef(true);

  // 更新全局回调（确保最新）
  useEffect(() => {
    globalOnMessage = onMessage;
    globalOnError = onError || null;
    globalOnClose = onClose || null;

    return () => {
      // 如果组件卸载，但还有其他使用者，不要清空回调
      // 这里简化处理：实际可维护订阅者列表
      // 当前假设只有一个主要使用者（如 ChatPanel）
      if (!isMountedRef.current) return;
      // 注意：如果你有多个组件使用此 hook，需更复杂的引用计数
    };
  }, [onMessage, onError, onClose]);

  // 初始化连接（仅一次）
  useEffect(() => {
    isMountedRef.current = true;
    connectGlobalWebSocket();

    const checkReadyState = () => {
      if (globalWs?.readyState === WebSocket.OPEN) {
        setIsReady(true);
      } else {
        setIsReady(false);
      }
    };

    const interval = setInterval(checkReadyState, 500);
    checkReadyState(); // 立即检查

    return () => {
      isMountedRef.current = false;
      clearInterval(interval);
      // 注意：不在此处关闭 globalWs！因为它是全局共享的
    };
  }, []);

  const sendMessage = useCallback((message: string) => {
    sendGlobalMessage(message);
  }, []);

  // 提供当前 readyState（注意：可能为 undefined）
  const readyState = globalWs?.readyState;

  return {
    sendMessage,
    readyState,
    isReady,
  };
};