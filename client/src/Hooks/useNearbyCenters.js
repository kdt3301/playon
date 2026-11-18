import { useEffect, useRef, useState } from 'react';
import { requestCurrentPosition } from '../Services/geolocationApi.js';

export default function useNearbyCenters(user) {
  const [state, setState] = useState({ status: 'off', position: null, message: '' });
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, []);
  async function toggle(enabled) {
    const id = ++request.current;
    if (!enabled || !user) { setState({ status: 'off', position: null, message: '' }); return; }
    setState({ status: 'loading', position: null, message: '위치 권한을 확인하고 있습니다. 확인 전에는 전체 목록을 표시합니다.' });
    try {
      const position = await requestCurrentPosition();
      if (id === request.current) setState({ status: 'ready', position, message: '' });
    } catch (error) {
      if (id === request.current) setState({ status: 'error', position: null, message: error.message });
    }
  }
  return { ...state, toggle, enabled: Boolean(user) && state.status === 'ready', requested: Boolean(user) && ['loading', 'ready'].includes(state.status) };
}
