import { useState } from 'react';
import useQuery from './useQuery.js';
import useToast from './useToast.js';
import { createInquiry, deleteInquiry, getMyInquiries, updateInquiry } from '../Services/inquiryApi.js';
import { emptyInquiry, validateInquiry } from '../Utils/inquiries.js';
import { errorText } from '../Services/apiClient.js';
import { focusFirstInvalid } from '../Utils/formFeedback.js';

// 고객센터 문의 게시판 (회원·센터 운영자): 작성·내 목록·답변 확인·답변 전 수정·삭제
// 목록은 저장·삭제가 성공하면 자동으로 다시 불러옵니다 (useQuery + dataRevision).
const loadMine = ({ signal }) => getMyInquiries({ signal });
export default function useInquiryBoard({ enabled = true } = {}) {
  const query = useQuery(loadMine, 'mine', { enabled });
  const toast = useToast();
  const [values, setValues] = useState({ ...emptyInquiry });
  const [editing, setEditing] = useState(null); // 수정 중인 문의 (null = 새 문의)
  const [errors, setErrors] = useState({});
  const [pending, setPending] = useState(false);
  const [removing, setRemoving] = useState(null);

  function change(event) {
    const { name, value } = event.target;
    setValues(previous => ({ ...previous, [name]: value }));
    setErrors(previous => ({ ...previous, [name]: undefined }));
  }
  function startEdit(row) { setEditing(row); setValues({ category: row.category, title: row.title, content: row.content }); setErrors({}); }
  function reset() { setEditing(null); setValues({ ...emptyInquiry }); setErrors({}); }

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    const next = validateInquiry(values);
    setErrors(next);
    if (Object.keys(next).length) { toast.show(focusFirstInvalid(event.currentTarget, next)); return; }
    setPending(true);
    try {
      if (editing) await updateInquiry({ id: editing.id, ...values });
      else await createInquiry(values);
      toast.show(editing ? '문의를 수정했습니다.' : '문의를 등록했습니다. 답변이 등록되면 이 목록에서 확인할 수 있습니다.', 'success');
      reset();
    } catch (error) {
      setErrors(error.fieldErrors || {});
      toast.show(errorText(error, '문의를 저장하지 못했습니다.'));
    } finally { setPending(false); }
  }

  async function remove() {
    await deleteInquiry(removing.id);
    if (editing?.id === removing.id) reset();
    toast.show('문의를 삭제했습니다.', 'success');
  }

  return { query, toast, values, editing, errors, pending, change, submit, startEdit, cancelEdit: reset, removing, askRemove: setRemoving, closeRemove: () => setRemoving(null), remove };
}
