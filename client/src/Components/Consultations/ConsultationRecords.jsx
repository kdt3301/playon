import { historyRecords,courseConsultations } from '../../Utils/recordHistory.js';
import ReservationNumber from '../ReservationNumber.jsx';
import { useState } from 'react';
import useProgramData from '../../Hooks/useProgramData.js';
import { programStore } from '../../Services/programState.js';
import { cancelConsultation,confirmConsultation,updateConsultation } from '../../Services/consultationApi.js';
import { activeConsultation } from '../../Utils/consultations.js';
import { formatKoreanDate } from '../../Utils/noticePresentation.js';
import AdminConfirm from '../AdminConfirm.jsx';
import Toast from '../Toast/Toast.jsx';
import useToast from '../../Hooks/useToast.js';
import './Consultations.css';
export default function ConsultationRecords({operator=false,onlyId,history}){
 const data=useProgramData(),toast=useToast(),[command,setCommand]=useState(null),[selected,setSelected]=useState('');
 const rows=import.meta.env.DEV&&data.session.isMock?(operator?programStore.getOperatorConsultations(data.session.user):data.dashboard?.consultations||[]):[];
 const classified=history===undefined?rows:historyRecords(courseConsultations(rows,data.dashboard?.enrollments||[]),history);
 const visibleRows=onlyId?rows.filter(row=>row.id===onlyId):classified;
 const current=rows.find(row=>row.id===selected);
 async function confirm(){try{if(command.kind==='confirm')await confirmConsultation(command.row.id);else if(command.kind==='cancel')await cancelConsultation(command.row.id);else await updateConsultation({id:command.row.id,status:command.status});toast.show('상담 상태를 이 기기에 저장했습니다.','success');}catch(error){toast.show(error.message);throw error;}}
 return <section className="portal-panel consultation-records"><h2>{operator?'상담 관리':'내 상담 신청'}</h2><p>상담 완료 후 본인이 수강 확정에 동의해야 신청 인원에 반영됩니다. 확정 시 정원을 다시 확인합니다.</p><Toast notification={toast.notification} onClose={toast.close} />{visibleRows.length?<div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>예약번호</th><th>프로그램 / 센터</th><th>신청 유형 / 날짜</th>{operator&&<th>신청 회원 / 방식</th>}<th>진행 상태</th><th>관리</th></tr></thead><tbody>{visibleRows.map(row=><tr key={row.id}><td><ReservationNumber record={row} /></td><td><a href={`#/programs/${encodeURIComponent(row.programId)}`}>{row.programName}</a><br />{row.centerName}</td><td>상담 신청<br />{formatKoreanDate(row.createdAt)}</td>{operator&&<td>{row.memberName}<br />{row.consultationMethod}<br />{row.preferredContactTime||'시간대 미지정'}</td>}<td>{row.status}{row.cancelledAt&&<small className="my-management-reason">취소 일시: {formatKoreanDate(row.cancelledAt)}</small>}{row.status==='상담 완료'&&<small className="my-management-reason">수강 확정 대기 · 회원 동의 필요</small>}</td><td><div className="consultation-actions"><button type="button" className="portal-button" onClick={()=>setSelected(row.id)}>상세 보기</button>{!operator&&row.status==='상담 완료'&&<button type="button" className="portal-button" onClick={()=>setCommand({kind:'confirm',row})}>수강 확정 동의</button>}{!operator&&activeConsultation(row)&&<button type="button" className="portal-button" onClick={()=>setCommand({kind:'cancel',row})}>상담 취소</button>}{operator&&activeConsultation(row)&&<>{row.status==='상담 접수'&&<button type="button" className="portal-button" onClick={()=>setCommand({kind:'update',status:'상담 진행 중',row})}>상담 진행 중</button>}{row.status!=='상담 완료'&&<button type="button" className="portal-button" onClick={()=>setCommand({kind:'update',status:'상담 완료',row})}>상담 완료</button>}<button type="button" className="portal-button" onClick={()=>setCommand({kind:'update',status:'상담 취소',row})}>상담 취소</button></>}</div></td></tr>)}</tbody></table></div>:<p>상담 신청 내역이 없습니다.</p>}{current&&<ConsultationDetails key={current.id} row={current} operator={operator} onClose={()=>setSelected('')} notify={toast.show} />}{command&&<AdminConfirm title={command.kind==='confirm'?'수강 확정 동의':command.kind==='cancel'?'상담 취소':'상담 상태 변경'} description={`${command.row.programName} · ${command.status|| (command.kind==='confirm'?'정원 확인 후 수강을 확정할까요?':'상담을 취소할까요?')}`} onConfirm={confirm} onClose={()=>setCommand(null)} />}</section>;
}
function ConsultationDetails({row,operator,onClose,notify}){
 const [memo,setMemo]=useState(row.memo||''),[pending,setPending]=useState(false);
 async function save(){if(pending)return;setPending(true);try{await updateConsultation({id:row.id,memo});notify('상담 메모를 저장했습니다.','success');}catch(error){notify(error.message);}finally{setPending(false);}}
 return <div className="consultation-details"><h3>상담 상세</h3><dl><dt>연락처</dt><dd>{row.contact}</dd><dt>상담 방식</dt><dd>{row.consultationMethod}</dd><dt>희망 연락 시간대</dt><dd>{row.preferredContactTime||'미지정'}</dd><dt>문의 내용</dt><dd>{row.message||'없음'}</dd></dl>{operator&&<><label>운영자 전용 메모<textarea maxLength={1000} rows={4} value={memo} onChange={event=>setMemo(event.target.value)} disabled={pending||!activeConsultation(row)} /></label><button type="button" className="portal-button" disabled={pending||!activeConsultation(row)} onClick={save}>메모 저장</button><ul>{row.history?.map((entry,index)=><li key={index}>{formatKoreanDate(entry.at)} · {entry.status}</li>)}</ul></>}<button type="button" className="portal-button" onClick={onClose}>상세 닫기</button></div>;
}
