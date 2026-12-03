import { useEffect, useId, useRef } from 'react';
import { koreaToday } from '../../Utils/programs.js';
import './ManagementModal.css';

export default function ManagementModal({ manager }) {
  const dialog = useRef(null);
  const titleId = useId();
  const hintId = useId();
  const { modal, draft, errors, failure, pending, close, change, confirm } = manager;
  const editing = modal.type === 'edit-facility';
  const enrollment = modal.type === 'cancel-enrollment';
  useEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    node.showModal();
    node.querySelector('[data-initial-focus="true"]')?.focus();
    return () => {
      if (node.open) node.close();
      if (previous?.isConnected && !previous.disabled) previous.focus();
      else document.querySelector('.my-profile a')?.focus();
    };
  }, []);
  const fields = [['date', '변경할 예약 날짜', 'date'], ['startTime', '변경할 시작 시간', 'time'], ['endTime', '변경할 종료 시간', 'time']];
  return <dialog ref={dialog} className="member-management-modal" aria-labelledby={titleId} aria-describedby={hintId} onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="member-management-content"><div className="member-management-heading"><h2 id={titleId}>{editing ? '시설 예약 변경' : enrollment ? '수강 신청 취소' : '시설 예약 취소'}</h2><button type="button" className="member-management-close" onClick={close} aria-label="모달 닫기">닫기</button></div>
      <p id={hintId} className="member-management-hint">변경 내용을 확인해 주세요. 이용 요금은 센터 방문 시 현장 결제로 진행됩니다.</p>
      <dl className="member-management-summary"><div><dt>센터명</dt><dd>{modal.item.centerName}</dd></div><div><dt>{enrollment ? '프로그램명' : '시설명'}</dt><dd>{enrollment ? modal.item.programName : modal.item.facilityName}</dd></div>{!enrollment && <div><dt>현재 예약</dt><dd>{modal.item.date}<br />{modal.item.time}</dd></div>}</dl>
      <form onSubmit={confirm} noValidate aria-busy={pending}>
        {editing ? <><fieldset disabled={pending} className="member-management-fields"><legend>변경할 일정</legend>{fields.map(([name, label, type]) => <div key={name}><label htmlFor={`${titleId}-${name}`}>{label}</label><input id={`${titleId}-${name}`} name={name} type={type} value={draft[name]} onChange={change} min={type === 'date' ? koreaToday() : undefined} required aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `${titleId}-${name}-error` : undefined} data-initial-focus={name === 'date' ? 'true' : undefined} />{errors[name] && <p id={`${titleId}-${name}-error`} className="member-management-error" role="alert">{errors[name]}</p>}</div>)}</fieldset>{modal.item.facilityId&&<div className="management-availability"><p>변경 가능한 시간대 (본인 예약은 제외하고 검사)</p>{manager.availability.map(slot=><button key={slot.startTime} type="button" disabled={pending||!slot.available} onClick={()=>manager.selectSlot(slot)} title={slot.reason}>{slot.startTime} ~ {slot.endTime} · {slot.available?'가능':'불가'}</button>)}{manager.availabilityMessage&&<p role="status">{manager.availabilityMessage}</p>}{manager.estimatedFee!==null&&<p>변경 예상 요금: {manager.estimatedFee.toLocaleString('ko-KR')}원 · 센터 방문 시 현장 결제</p>}</div>}{errors.availability && <p className="member-management-error" role="alert">{errors.availability}</p>}<p className="member-management-hint">이용 가능 시간과 예상 요금을 확인한 뒤 변경해 주세요.</p></> : <p className="member-management-question">이 {enrollment ? '수강 신청' : '시설 예약'}을 취소 상태로 변경할까요? 내역은 목록에 유지됩니다.</p>}
        {failure && <p className="member-management-error" role="alert">{failure}</p>}
        <div className="member-management-actions"><button type="button" onClick={close} data-initial-focus={!editing ? 'true' : undefined}>돌아가기</button><button type="submit" className="is-primary" disabled={pending}>{pending ? '처리 중' : editing ? '변경 저장' : '취소 확인'}</button></div>
      </form>
    </div>
  </dialog>;
}
