import PortalLayout from '../../Components/PortalLayout.jsx';
import BackButton from '../../Components/BackButton.jsx';
import { useState } from 'react';
import QueryState from '../../Components/QueryState.jsx';
import AdminConfirm from '../../Components/AdminConfirm.jsx';
import useNotices from '../../Hooks/useNotices.js';
import useSession from '../../Hooks/useSession.js';
import useApiAction from '../../Hooks/useApiAction.js';
import { deleteNotice } from '../../Services/noticeApi.js';
import { formatKoreanDate,noticeNumber } from '../../Utils/noticePresentation.js';
import NoticeImages from '../../Components/NoticeImages/NoticeImages.jsx';
import './NoticePage.css';

export default function NoticePage({ id }) {
  const query = useNotices(id);
  const [deleting,setDeleting]=useState(null);
  const { isAdmin } = useSession();
  const action = useApiAction();
  return <PortalLayout><main className="portal-content"><BackButton fallbackHref={id ? '#/notices' : '#/main'} fallbackLabel={id ? '공지사항 목록' : '홈'} /><div className="portal-page-heading"><h1>{id ? '공지사항 상세' : '공지사항'}</h1>{isAdmin && !id && <a className="portal-button portal-button-primary" href="#/notices/write">글쓰기</a>}</div>
    <section className="portal-panel">
      {!id && query.status !== 'success' && <div className="notice-column-labels" aria-hidden="true"><span>번호</span><span>제목</span><span>작성일</span><span>작성자</span><span>조회수</span></div>}
      <QueryState query={query} pendingText="공지사항 조회를 준비 중입니다." emptyText="등록된 공지사항이 없습니다.">{data => id ? data ? <article><h2>{data.pinned&&'[고정] '}{data.title}</h2><div className="portal-meta"><span>번호 {noticeNumber(data)}</span><time dateTime={data.createdAt}>{formatKoreanDate(data.createdAt)}</time><span>작성자 {data.author}</span><span>조회수 {data.views}</span></div><div className="portal-body-text">{data.content}</div><NoticeImages images={data.images} />{isAdmin && <div className="notice-admin-actions"><a className="portal-button" href={`#/notices/${encodeURIComponent(data.id)}/edit`}>수정</a><button className="portal-button" type="button" disabled={action.pending} onClick={() => setDeleting(data)}>삭제</button></div>}</article> : <p>공지사항을 찾을 수 없습니다.</p> : <div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>번호</th><th>제목</th><th>작성일</th><th>작성자</th><th>조회수</th></tr></thead><tbody>{data.map(notice => <tr key={notice.id}><td>{noticeNumber(notice)}</td><td><a href={`#/notices/${encodeURIComponent(notice.id)}`}>{notice.pinned&&'[고정] '}{notice.title}</a></td><td>{formatKoreanDate(notice.createdAt)}</td><td>{notice.author}</td><td>{notice.views}</td></tr>)}</tbody></table></div>}</QueryState>
      {action.message && <p role="status">{action.message}</p>}
    </section>
  </main>{deleting&&<AdminConfirm title="공지사항 삭제" description={`${deleting.title} 공지사항을 삭제할까요? 삭제한 공지사항은 목록에서 숨겨집니다.`} confirmLabel="삭제" onConfirm={async ()=>{const res=await action.run(deleteNotice,{id:deleting.id});if(id&&res)window.location.assign('#/notices');}} onClose={()=>setDeleting(null)} />}</PortalLayout>;
}
