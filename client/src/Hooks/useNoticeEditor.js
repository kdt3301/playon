import { useState } from 'react';
import useApiAction from './useApiAction.js';
import { createNotice, updateNotice } from '../Services/noticeApi.js';
import useToast from './useToast.js';
import useNoticeImages from './useNoticeImages.js';
import { focusFirstInvalid } from '../Utils/formFeedback.js';
import { MOCK_MODE } from '../Services/apiClient.js';
export default function useNoticeEditor(notice) {
  const toast=useToast();
  const attachments=useNoticeImages(notice?.images||[],toast.show);
  const [values, setValues] = useState({ category:notice?.category||'GENERAL',title: notice?.title || '', content: notice?.content || '',pinned:notice?.pinned===true });
  const [errors, setErrors] = useState({});
  const action = useApiAction();
  function change(event) {
    const { name, value,checked,type } = event.target;
    setValues(previous => ({ ...previous, [name]:type==='checkbox'?checked:value }));
    setErrors(previous => ({ ...previous, [name]: undefined }));
  }
  async function submit(event) {
    event.preventDefault();
    const next = {};
    if (!values.title.trim()) next.title = '제목을 입력해 주세요.';
    if (!values.content.trim()) next.content = '내용을 입력해 주세요.';
    setErrors(next);
    if (Object.keys(next).length) {toast.show(focusFirstInvalid(event.currentTarget,next));return;}
    // TODO: 서버가 관리자 권한을 검증하고 작성자 및 작성일을 결정해야 합니다.
    const result=await action.run(notice ? updateNotice : createNotice, { id: notice?.id, version: notice?.version, ...values,images:attachments.images });
    if(result?.isMock){attachments.acceptSaved(result.images);toast.show('개발용 공지사항에 반영했습니다. 이미지는 서버에 업로드되지 않았습니다.','success');}
    // 서버 모드 (5-5): 저장된 첨부 이미지(서버 주소)로 바꾸고, 작성·수정 모두 상세 화면으로 이동
    if(!MOCK_MODE&&result?.id){attachments.acceptSaved(result.images);toast.show('공지사항을 저장했습니다.','success');}
    if((result?.isMock || !MOCK_MODE) && result?.id)window.location.assign(`#/notices/${encodeURIComponent(result.id)}`);
  }
  return { values, errors, change, submit, ...action,toast,attachments };
}
