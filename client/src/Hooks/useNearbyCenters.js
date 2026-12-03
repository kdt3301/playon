import { useEffect, useRef, useState } from 'react';
import { requestCurrentPosition } from '../Services/geolocationApi.js';

export const NEARBY_RADIUS_KM = 3;
export const RADIUS_OPTIONS = Object.freeze([1, 3, 5, 10]);

export default function useNearbyCenters(user) {
  const [state, setState] = useState({ status: 'off', position: null, message: '' });
  const request = useRef(0);

  useEffect(() => () => {
    request.current++;
  }, []);

  async function toggle(enabled) {
    const id = ++request.current;

    if (!enabled || !user) {
      setState({ status: 'off', position: null, message: '' });
      return;
    }

    setState({
      status: 'loading',
      position: null,
      message: '브라우저 위치 권한을 확인하고 있습니다.',
    });

    try {
      const position = await requestCurrentPosition();
      if (id !== request.current) return;
      setState({ status: 'ready', position, message: '' });
    } catch (error) {
      if (id !== request.current) return;
      setState({
        status: 'error',
        position: null,
        message: error?.message || '위치 권한을 확인하지 못해 주변 위치 찾기를 껐습니다.',
      });
    }
  }

  const enabled = Boolean(user) && state.status === 'ready';
  const requested = Boolean(user) && ['loading', 'ready'].includes(state.status);
  return { ...state, toggle, enabled, requested };
}
