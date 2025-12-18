// hooks/useConnectAPI.ts
import { useCallback } from 'react';
import { SessionBackendResponse, SessionResponse } from '@/types'; // 假设 connect 返回结构和 SessionResponse 兼容，否则新建类型
import { useCloudAgent } from './useCloudAgent';
import { useSetAtom } from 'jotai';
import { SessionDataAtom } from "@/app/atom";
import { fetchAPI } from '@/lib/fetch';
import CloudAgent, { changeAgentChatThreadId } from '@/lib/cloudAgent';

const useConnectAPI = () => {
  // const cloudAgent = useCloudAgent();
  const setSessionData = useSetAtom(SessionDataAtom);
  const connect = useCallback(async (cloudAgent: CloudAgent): Promise<SessionResponse | null> => {
    try {

      const data = (await fetchAPI('/api/direct/connect', {
        method: 'POST'
      })) as SessionBackendResponse;

      if (data) {
        // 将会话数据存储到全局状态
        cloudAgent.setThreadId(data.thread_id);
        cloudAgent.setProductPodId(data.pod.product_id, data.pod.pod_id);
        setSessionData(data);
        changeAgentChatThreadId(data.chat_thread_id);

        return data;
      }

      return null;
    } catch (error) {
      console.error('Connect API error:', error);
      return null;
    }
  }, []);

  const userQuery = async (query: string): Promise<any> => {
    
    await fetchAPI('/api/direct/query', {
      method: 'POST',
      body: JSON.stringify({ query: query }),
    })
  }

  return { connect, userQuery };
};

export default useConnectAPI;