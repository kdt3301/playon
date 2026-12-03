import { useEffect, useState, useSyncExternalStore } from 'react';
import { dataRevision } from '../Services/apiClient.js';
import { resolveQueryData, resolveQueryError } from '../Services/queryState.js';

// loader는 Services의 안정적인 함수입니다. 페이지별 요청과 화면 표시를 분리합니다.
// AbortSignal과 cleanup으로 이동/재조회 시 이전 응답이 새 상태를 덮지 않게 합니다.
export default function useQuery(loader, parameter, {enabled=true}={}) {
  const [attempt, setAttempt] = useState(0);
  // 서버 모드: 등록·변경·취소가 성공하면 다시 조회 (Services/apiClient.js dataRevision)
  const revision = useSyncExternalStore(dataRevision.subscribe, dataRevision.get, dataRevision.get);
  const [result, setResult] = useState({ loader: null, parameter: null, status: 'loading', data: null, error: null });
  useEffect(() => {
    if(!enabled)return;
    let active = true;
    const controller = new AbortController();
    Promise.resolve().then(() => loader({ signal: controller.signal, id: parameter }))
      .then(data => { if (active) setResult({ ...resolveQueryData(data), loader, parameter, attempt, revision }); })
      .catch(error => { if (active) setResult({ ...resolveQueryError(error), loader, parameter, attempt, revision }); });
    return () => { active = false; controller.abort(); };
  }, [loader, parameter, attempt, enabled, revision]);
  // 다시 조회하는 동안에는 이전 결과를 그대로 보여 줌 (화면 깜빡임 방지)
  const current = result.loader === loader && result.parameter === parameter && (result.attempt === attempt || result.revision !== revision)
    ? result : { status: 'loading', data: null, error: null };
  return { ...current, reload: () => setAttempt(value => value + 1) };
}
