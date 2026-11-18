import { useState } from 'react';
import { useRef } from 'react';
export default function useApiAction() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const lock=useRef(false);
  async function run(action, payload) {
    if(lock.current)return;
    lock.current=true;
    setPending(true);
    setMessage('');
    try {
      const result=await action(payload);
      // TODO: 서버 응답 규격 확정 후 실제 성공 여부와 후속 목록 갱신을 처리합니다.
      setMessage(result?.isMock?'변경사항을 이 기기에 저장했습니다.':'요청 처리 결과를 확인할 수 없습니다.');
      return result;
    } catch (error) { setMessage(error.message || '요청을 처리하지 못했습니다.'); }
    finally { lock.current=false;setPending(false); }
  }
  return { pending, message, run };
}
