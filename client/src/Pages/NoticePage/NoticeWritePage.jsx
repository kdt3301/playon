import { MOCK_MODE } from '../../Services/apiClient.js';
import { noticeCategories } from '../../Utils/noticeCategories.js';
import PortalLayout from '../../Components/PortalLayout.jsx';
import BackButton from '../../Components/BackButton.jsx';
import AdminAccess from '../../Components/AdminAccess.jsx';
import QueryState from '../../Components/QueryState.jsx';
import useNotices from '../../Hooks/useNotices.js';
import useNoticeEditor from '../../Hooks/useNoticeEditor.js';
import Toast from '../../Components/Toast/Toast.jsx';
import { formatKoreanDate } from '../../Utils/noticePresentation.js';
import './NoticeWritePage.css';
export default function NoticeWritePage({ id }) {
  return <PortalLayout><main className="portal-content"><BackButton fallbackHref="#/notices" fallbackLabel="공지사항 목록" /><div className="portal-page-heading"><h1>공지사항 {id ? '수정' : '작성'}</h1></div><AdminAccess>{id ? <ExistingNotice id={id} /> : <NoticeEditor />}</AdminAccess></main></PortalLayout>;
}
function ExistingNotice({ id }) {
  const query = useNotices(id);
  return <QueryState query={query} emptyText="공지사항을 찾을 수 없습니다.">{notice => notice ? <NoticeEditor key={id} notice={notice} /> : <p>공지사항을 찾을 수 없습니다.</p>}</QueryState>;
}
function NoticeEditor({ notice }) {
  const { values, errors, change, submit, message, pending,toast,attachments } = useNoticeEditor(notice);
  return <form className="portal-panel notice-editor" onSubmit={submit} noValidate><p className="notice-editor-hint">{MOCK_MODE?'개발용 Mock 공지사항입니다. 실제 개인정보를 입력하지 마세요. 브라우저 개발 데이터로만 저장됩니다.':'저장하면 공지사항과 첨부 이미지를 서버에 저장합니다. 작성자와 작성일은 서버가 기록합니다.'}</p>
    <Toast notification={toast.notification} onClose={toast.close} />
    <label htmlFor="notice-category">공지 유형</label><select id="notice-category" name="category" value={values.category} onChange={change}>{Object.entries(noticeCategories).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select><label htmlFor="notice-title">제목</label><input id="notice-title" name="title" value={values.title} onChange={change} required aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? 'notice-title-error' : undefined} />{errors.title && <p className="notice-editor-error" id="notice-title-error" role="alert">{errors.title}</p>}
    <label htmlFor="notice-content">내용</label><textarea id="notice-content" name="content" value={values.content} onChange={change} required rows={12} aria-invalid={Boolean(errors.content)} aria-describedby={errors.content ? 'notice-content-error' : undefined} />{errors.content && <p className="notice-editor-error" id="notice-content-error" role="alert">{errors.content}</p>}
    <label><input type="checkbox" name="pinned" checked={values.pinned} onChange={change} /> 상단 고정 공지</label>
    <label htmlFor="notice-images">이미지 첨부 ({attachments.images.length}/5)</label><input id="notice-images" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={pending} onChange={attachments.add} aria-describedby="notice-images-help" />
    <p id="notice-images-help" className="notice-editor-hint">JPG / JPEG / PNG / WebP, 한 장당 최대 5MB, 최대 5장. {MOCK_MODE?'개발용 이미지는 현재 페이지 이동 중에만 유지되고 새로고침하면 사라집니다. 실제 업로드·영구 저장은 서버 연동 후 제공합니다.':'저장할 때 서버에 업로드됩니다.'}</p>
    <div className="notice-image-previews">{attachments.images.map((image,index)=><figure key={image.id}><img src={image.url} alt={image.alt||`공지사항 첨부 이미지 ${index+1}`} /><figcaption>{image.name||`첨부 이미지 ${index+1}`}</figcaption><button type="button" className="portal-button" disabled={pending} onClick={()=>attachments.remove(image.id)} aria-label={`첨부 이미지 ${index+1} 삭제`}>이미지 삭제</button></figure>)}</div>
    <p className="notice-editor-hint">작성일: {notice?.createdAt?formatKoreanDate(notice.createdAt):'저장 시 자동 기록'}</p>
    <div className="notice-editor-actions"><a className="portal-button" href="#/notices">목록으로</a><button className="portal-button portal-button-primary" type="submit" disabled={pending}>{pending ? '처리 중' : MOCK_MODE ? '저장 요청' : '저장'}</button></div>{message && <p role="status">{message}</p>}
  </form>;
}
