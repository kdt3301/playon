import { useState } from 'react';
import AdminConfirm from '../AdminConfirm.jsx';
import useProgramData from '../../Hooks/useProgramData.js';
import { governanceStore } from '../../Services/governanceState.js';
import { requestApproval } from '../../Services/governanceApi.js';
import { roleOf } from '../../Utils/roles.js';
import { MOCK_MODE } from '../../Services/apiClient.js';
// 서버 모드: 대기 요청은 운영 데이터의 승인 요청 목록, 공개·제한 상태는 서버가 준 프로그램·시설 정보(publicVisible, restricted)로 판단 (5-4)
const serverPolicy=(kind,row)=>kind==='center'?{}:{publicVisible:Boolean(row.publicVisible),restricted:Boolean(row.restricted),reason:row.restricted?row.restrictedReason||'':''};
export default function ApprovalRequestButton({kind,row}){
 const data=useProgramData(),[open,setOpen]=useState(false),[message,setMessage]=useState('');
 if(roleOf(data.session.user)!=='CENTER_OPERATOR')return <small>공개 변경은 센터 운영자 계정에서 요청할 수 있습니다.</small>;
 const pending=(MOCK_MODE?data.governance.requests:data.operator?.requests||[]).find(r=>r.kind===kind&&r.targetId===row.id&&['PENDING','HELD'].includes(r.status)),policy=!MOCK_MODE?serverPolicy(kind,row):kind==='center'?{}:governanceStore.contentPolicy(kind,row),desired=!policy.publicVisible;
 const label=kind==='center'?'센터 삭제 신청':desired?'활성화 신청':'비활성화 신청';
 return <><button className="portal-button" type="button" disabled={Boolean(pending||policy.restricted)} onClick={()=>setOpen(true)}>{policy.restricted?'관리자 제한 중':pending?pending.status==='HELD'?'승인 보류':'승인 대기':label}</button>{policy.reason&&<small>{policy.reason}</small>}{message&&<small role="status">{message}</small>}{open&&<AdminConfirm title={kind==='center'?'센터 삭제 신청':`${kind==='program'?'프로그램':'시설'} ${label}`} description={kind==='center'?`${row.name} 센터 삭제는 관리자 승인 후 비공개 처리합니다. 기존 프로그램·시설·예약·상담·이미지는 삭제하지 않습니다. 미래 예약과 진행 상담이 있으면 보류될 수 있습니다.`:`${row.name} ${desired?'활성화':'비활성화'}에는 홈페이지 관리자 승인이 필요합니다. 승인 전에는 기존 공개 상태를 유지합니다.`} requireReason reasonLabel="신청 사유" confirmLabel={label} onConfirm={async reason=>{await requestApproval({kind,id:row.id,public:desired,reason});setMessage('승인 요청을 접수했습니다. 기존 상태는 유지됩니다.');}} onClose={()=>setOpen(false)} />}</>;
}
