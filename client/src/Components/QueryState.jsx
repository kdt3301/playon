export default function QueryState({ query, emptyText, pendingText = '데이터 조회를 준비 중입니다.', children }) {
  if (query.status === 'success') return children(query.data);
  const text = query.status === 'loading' ? '불러오는 중입니다.'
    : query.status === 'unavailable' ? pendingText
    : query.status === 'empty' ? emptyText
    : '데이터를 불러오지 못했습니다.';
  return <div className={`query-state query-${query.status}`} role={query.status === 'error' ? 'alert' : 'status'}>
    <span className="query-state-symbol" aria-hidden="true">{query.status === 'error' ? '!' : '—'}</span>
    <p>{text}</p>
    
    {query.status === 'error' && <button type="button" onClick={query.reload}>다시 시도</button>}
  </div>;
}
