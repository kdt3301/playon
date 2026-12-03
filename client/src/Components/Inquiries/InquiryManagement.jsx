import { useEffect, useMemo, useState } from 'react';
import useQuery from '../../Hooks/useQuery.js';
import useToast from '../../Hooks/useToast.js';
import { answerInquiry, getAdminInquiries } from '../../Services/inquiryApi.js';
import { MOCK_MODE, errorText } from '../../Services/apiClient.js';
import { inquiryCategories, inquiryStatuses } from '../../Utils/inquiries.js';
import { formatKoreanDate } from '../../Utils/noticePresentation.js';
import { roleLabel } from '../../Utils/roles.js';
import QueryState from '../QueryState.jsx';
import Toast from '../Toast/Toast.jsx';
import './Inquiries.css';

// 관리자 문의 관리: 답변 대기 먼저 → 오래된 순. 목록 조회·상세 펼침·답변 등록/수정 (GET /admin/inquiries, POST /admin/inquiries/:id/answer)
export default function InquiryManagement() {
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState('');
  const toast = useToast();

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const filters = useMemo(() => ({
    ...(status ? { status } : {}),
    ...(category ? { category } : {}),
    ...(search ? { search } : {}),
  }), [status, category, search]);

  const query = useQuery(getAdminInquiries, filters, { enabled: !MOCK_MODE });

  if (MOCK_MODE) {
    return (
      <section className="portal-panel">
        <h2>문의 관리</h2>
        <p>개발용 Mock 모드에서는 문의 게시판을 제공하지 않습니다.</p>
      </section>
    );
  }

  const rows = Array.isArray(query.data) ? query.data : [];
  const waitingCount = rows.filter(row => row.status === 'WAITING').length;
  const activeSelected = rows.some(row => row.id === selected) ? selected : '';

  return (
    <section className="portal-panel inquiry-board">
      <div className="admin-row-heading inquiry-admin-heading">
        <h2>문의 관리</h2>
        {query.status === 'success' && (
          <p className="inquiry-hint">전체 {rows.length}건 · 답변 대기 {waitingCount}건</p>
        )}
      </div>
      <Toast notification={toast.notification} onClose={toast.close} />
      <div className="inquiry-admin-filters">
        <label>
          상태
          <select value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">전체 상태</option>
            {Object.entries(inquiryStatuses).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label>
          문의 유형
          <select value={category} onChange={event => setCategory(event.target.value)}>
            <option value="">전체 유형</option>
            {Object.entries(inquiryCategories).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="inquiry-admin-search">
          검색
          <input
            type="search"
            value={searchInput}
            onChange={event => setSearchInput(event.target.value)}
            placeholder="제목, 내용, 작성자 검색"
          />
        </label>
      </div>
      <QueryState query={query} emptyText="해당하는 문의가 없습니다." pendingText="문의 목록을 불러오고 있습니다.">
        {items => (
          <ul className="inquiry-list">
            {items.map(row => {
              const isOpen = activeSelected === row.id;
              return (
                <li key={row.id} className={`inquiry-item${isOpen ? ' is-open' : ''}`}>
                  <button
                    type="button"
                    className="inquiry-summary-button"
                    aria-expanded={isOpen}
                    onClick={() => setSelected(prev => (prev === row.id ? '' : row.id))}
                  >
                    <span className={`inquiry-status status-${row.status.toLowerCase()}`}>{row.statusLabel}</span>
                    <strong>[{row.categoryLabel}] {row.title}</strong>
                    <span className="inquiry-author">{row.authorName} · {roleLabel({ role: row.authorRole })}</span>
                    <time dateTime={row.createdAt}>{formatKoreanDate(row.createdAt)}</time>
                    <span className="inquiry-toggle-label">{isOpen ? '닫기' : '상세·답변'}</span>
                  </button>
                  {isOpen && (
                    <AnswerPanel
                      key={`${row.id}-${row.version}`}
                      row={row}
                      notify={toast.show}
                      onAnswered={() => query.reload()}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>
    </section>
  );
}

function AnswerPanel({ row, notify, onAnswered }) {
  const [answer, setAnswer] = useState(row.answer || '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    if (!answer.trim()) {
      setError('답변 내용을 입력해 주세요.');
      return;
    }
    setPending(true);
    setError('');
    try {
      await answerInquiry({ id: row.id, answer });
      notify(row.answer ? '답변을 수정했습니다.' : '답변을 등록했습니다.', 'success');
      onAnswered?.();
    } catch (failure) {
      setError(errorText(failure, '답변을 저장하지 못했습니다.'));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="inquiry-body">
      <div className="inquiry-question-box">
        <p className="inquiry-text">{row.content}</p>
      </div>
      {row.answer && (
        <div className="inquiry-answer">
          <h4>
            등록된 답변{' '}
            <small>{formatKoreanDate(row.answeredAt)}{row.answererName && ` · ${row.answererName}`}</small>
          </h4>
          <p className="inquiry-text">{row.answer}</p>
        </div>
      )}
      <form className="inquiry-answer-form" onSubmit={submit} noValidate aria-busy={pending}>
        <label htmlFor={`answer-${row.id}`}>{row.answer ? '답변 수정' : '답변 작성'}</label>
        <textarea
          id={`answer-${row.id}`}
          rows={4}
          maxLength={5000}
          value={answer}
          onChange={event => { setAnswer(event.target.value); setError(''); }}
          disabled={pending}
          aria-invalid={Boolean(error)}
          placeholder="회원에게 전달할 답변 내용을 입력해 주세요."
        />
        {error && <p className="inquiry-error" role="alert">{error}</p>}
        <div className="inquiry-actions">
          <button type="submit" className="portal-button portal-button-primary" disabled={pending}>
            {pending ? '처리 중' : row.answer ? '답변 수정 저장' : '답변 등록'}
          </button>
        </div>
      </form>
    </div>
  );
}
