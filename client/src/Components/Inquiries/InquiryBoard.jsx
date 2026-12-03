import useSession from '../../Hooks/useSession.js';
import useInquiryBoard from '../../Hooks/useInquiryBoard.js';
import { MOCK_MODE } from '../../Services/apiClient.js';
import { loginNavigation } from '../../Services/loginNavigation.js';
import { roleOf } from '../../Utils/roles.js';
import { inquiryCategories } from '../../Utils/inquiries.js';
import { formatKoreanDate } from '../../Utils/noticePresentation.js';
import QueryState from '../QueryState.jsx';
import AdminConfirm from '../AdminConfirm.jsx';
import Toast from '../Toast/Toast.jsx';
import './Inquiries.css';

// 고객센터 문의 게시판: 로그인한 회원·센터 운영자만 작성하고 본인 문의만 봅니다 (사용자 결정)
export default function InquiryBoard() {
  const { status, user } = useSession();
  const role = roleOf(user);
  const writer = !MOCK_MODE && Boolean(user) && ['USER', 'CENTER_OPERATOR'].includes(role);
  return <section className="portal-panel inquiry-board"><h2>문의 게시판</h2>
    {MOCK_MODE ? <p>개발용 Mock 모드에서는 문의 게시판을 제공하지 않습니다. 서버 모드에서 이용해 주세요.</p>
      : status === 'loading' ? <p role="status">회원 정보를 확인하고 있습니다.</p>
      : !user ? <p>로그인 후 문의를 작성하고 답변을 확인할 수 있습니다. <a href="#/login" onClick={() => loginNavigation.remember('#/support')}>로그인</a></p>
      : role === 'ADMIN' ? <p>홈페이지 관리자는 관리자 화면에서 문의에 답변합니다. <a href="#/admin/inquiries">문의 관리로 이동</a></p>
      : writer && <Board />}
  </section>;
}

function Board() {
  const board = useInquiryBoard();
  return <>
    <p>이용 중 궁금한 점을 남겨 주세요. 답변은 이 화면에서 확인할 수 있으며, 답변이 등록되기 전까지만 수정·삭제할 수 있습니다.</p>
    <Toast notification={board.toast.notification} onClose={board.toast.close} />
    <form className="inquiry-form" onSubmit={board.submit} noValidate aria-busy={board.pending}>
      <fieldset disabled={board.pending}><legend>{board.editing ? '문의 수정' : '새 문의 작성'}</legend>
        <div className="inquiry-form-row">
          <label htmlFor="inquiry-category">문의 유형</label>
          <select id="inquiry-category" name="category" value={board.values.category} onChange={board.change} aria-invalid={Boolean(board.errors.category)}>{Object.entries(inquiryCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          {board.errors.category && <p className="inquiry-error" role="alert">{board.errors.category}</p>}
        </div>
        <div className="inquiry-form-row">
          <label htmlFor="inquiry-title">제목</label>
          <input id="inquiry-title" name="title" value={board.values.title} onChange={board.change} maxLength={150} required aria-invalid={Boolean(board.errors.title)} aria-describedby={board.errors.title ? 'inquiry-title-error' : undefined} />
          {board.errors.title && <p id="inquiry-title-error" className="inquiry-error" role="alert">{board.errors.title}</p>}
        </div>
        <div className="inquiry-form-row">
          <label htmlFor="inquiry-content">문의 내용</label>
          <textarea id="inquiry-content" name="content" rows={5} value={board.values.content} onChange={board.change} maxLength={5000} required aria-invalid={Boolean(board.errors.content)} aria-describedby={board.errors.content ? 'inquiry-content-error' : undefined} />
          {board.errors.content && <p id="inquiry-content-error" className="inquiry-error" role="alert">{board.errors.content}</p>}
        </div>
        <p className="inquiry-hint">비밀번호·카드번호 같은 개인정보는 적지 마세요.</p>
        <div className="inquiry-actions">
          {board.editing && <button type="button" className="portal-button" onClick={board.cancelEdit}>수정 취소</button>}
          <button type="submit" className="portal-button portal-button-primary">{board.pending ? '처리 중' : board.editing ? '수정 저장' : '문의 등록'}</button>
        </div>
      </fieldset>
    </form>
    <h3>내 문의 내역</h3>
    <QueryState query={board.query} emptyText="작성한 문의가 없습니다.">{rows => <ul className="inquiry-list">{rows.map(row => <li key={row.id}>
      <details>
        <summary><span className={`inquiry-status status-${row.status.toLowerCase()}`}>{row.statusLabel}</span><strong>[{row.categoryLabel}] {row.title}</strong><time dateTime={row.createdAt}>{formatKoreanDate(row.createdAt)}</time></summary>
        <div className="inquiry-body"><p className="inquiry-text">{row.content}</p>
          {row.answer ? <div className="inquiry-answer"><h4>답변 <small>{formatKoreanDate(row.answeredAt)}{row.answererName && ` · ${row.answererName}`}</small></h4><p className="inquiry-text">{row.answer}</p></div> : <p className="inquiry-hint">아직 답변이 등록되지 않았습니다.</p>}
          {row.canEdit && <div className="inquiry-actions"><button type="button" className="portal-button" onClick={() => board.startEdit(row)}>수정</button><button type="button" className="portal-button" onClick={() => board.askRemove(row)}>삭제</button></div>}
        </div>
      </details>
    </li>)}</ul>}</QueryState>
    {board.removing && <AdminConfirm title="문의 삭제" description={`"${board.removing.title}" 문의를 삭제할까요? 삭제한 문의는 다시 볼 수 없습니다.`} confirmLabel="삭제" hint="" onConfirm={board.remove} onClose={board.closeRemove} />}
  </>;
}
