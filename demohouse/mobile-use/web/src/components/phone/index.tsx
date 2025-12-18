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

import { useState, useEffect } from 'react';
import { VePhoneClient, DOM_ID, VePhoneError } from '@/lib/vePhone';
import { cn } from '@/lib/utils/css';
import { useAtom, useAtomValue } from 'jotai';
import { Button } from '@/components/ui/button';
import { VePhoneAtom, PodIdAtom, SessionDataAtom } from '@/app/atom';

enum PhoneState {
  Init = 'init',
  Loading = 'loading',
  Ready = 'ready',
  Error = 'error',
}

interface PhoneProps {
  screenRotation?: 'portrait' | 'landscape'; // 可选：受控模式
  // onScreenRotationChange?: (rotation: 'portrait' | 'landscape') => void; // 方向变更回调
}

const Phone = ({screenRotation: externalScreenRotation}: PhoneProps) => {
  const [podId] = useAtom(PodIdAtom);
  const [vePhone] = useAtom(VePhoneAtom);
  const [state, setState] = useState(PhoneState.Init);
  const [error, setError] = useState<VePhoneError | null>(null);

  const sessionData = useAtomValue(SessionDataAtom);
  const width = sessionData?.pod?.size?.width || 720;
  const height = sessionData?.pod?.size?.height || 1520;

  const [screenRotation, setScreenRotation] = useState(externalScreenRotation === undefined ? 'portrait': externalScreenRotation);

  useEffect(() => {
    if (vePhone && podId) {
      vePhone.changePodId(podId);
    }
  }, [podId, vePhone]);

  useEffect(() => {
    if (vePhone) {
      vePhone.on(VePhoneClient.VePhoneEvent.Starting, () => {
        console.log('vephone start');
        setState(PhoneState.Loading);
      });
      vePhone.on(VePhoneClient.VePhoneEvent.StartSuccess, () => {
        console.log('vephone start success');
        setState(PhoneState.Ready);
        vePhone.vePhoneSDK.setRemoteLocationMock({
          latitude: 31.703076,
          longitude: 117.27643
        });
        console.log("Setted location");
      });
      vePhone.on(VePhoneClient.VePhoneEvent.Stop, () => {
        console.log('vephone stop');
        setState(PhoneState.Init);
      });
      vePhone.on(VePhoneClient.VePhoneEvent.Destroy, () => {
        console.log('vephone destroy');
        setState(PhoneState.Init);
      });
      vePhone.on(VePhoneClient.VePhoneEvent.StartError, error => {
        console.log('vephone start error', error);
        setError(error as VePhoneError);
        setState(PhoneState.Error);
      });
    }
  }, [vePhone]);

  // useEffect(() => {
  //   if (vePhone) {
  //     return vePhone.onWithDisposer('on-screen-rotation', (params: any) => {
  //       console.log('on-screen-rotation', params);
  //       if (params.appOriginDirection === 'portrait') {
  //         setScreenRotation('portrait');
  //       } else {
  //         setScreenRotation('landscape');
  //       }
  //     });
  //   }
  // }, [vePhone]);

  useEffect(() => {
    if (externalScreenRotation !== undefined) {
      console.log("external: " + externalScreenRotation);
      setScreenRotation(externalScreenRotation);
      console.log("interal: " + screenRotation);
    }
  }, [externalScreenRotation, vePhone]);

  return (
          // className="gap-2 self-stretch flex flex-col justify-center items-center overflow-hidden flex-1"
      <div
        id={DOM_ID}
        className={cn('w-full h-full relative')}
        style={{
          // aspectRatio: screenRotation === 'portrait' ? `${width} / ${height}` : `${height} / ${width}`,
          aspectRatio: `${height} / ${width}`,
        }}
      ></div>
  );
};

export default Phone;
