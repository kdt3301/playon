import { roleOf } from '../Utils/roles.js';
import { safeRandomUUID } from '../Utils/randomUuid.js';
export function createGovernanceStore({enabled=false,persistence=null,getCenters=()=>[],getResources=()=>[],getWarnings=()=>[],now=()=>new Date()}={}){
 const saved=enabled?persistence?.read():null,record=value=>value&&typeof value==='object'&&!Array.isArray(value);
 const restorable=saved?.version===1&&Array.isArray(saved.requests)&&saved.requests.every(r=>record(r)&&typeof r.id==='string'&&Array.isArray(r.history))&&Array.isArray(saved.history)&&['content','centers','members'].every(key=>record(saved[key]));
 const invalid=Boolean(saved&&!restorable);let token=persistence?.getReadToken?.(),snapshot={version:1,requests:[],content:{},centers:{},members:{},history:[],nextNumber:1,...(restorable?saved:{})};
 const listeners=new Set(),initial=snapshot;
 function commit(next){if(invalid)throw new Error('승인 저장 데이터 형식을 확인하지 못해 기존 데이터를 보존하고 저장을 중단했습니다.');if(persistence?.writeIfUnchanged)token=persistence.writeIfUnchanged(next,token);else persistence?.write(next);snapshot=next;listeners.forEach(fn=>fn());}
 function admin(user){if(!enabled||!user?.isMock||roleOf(user)!=='ADMIN')throw new Error('홈페이지 관리자만 처리할 수 있습니다.');}
 function operator(user,center){if(!enabled||!user?.isMock||roleOf(user)!=='CENTER_OPERATOR'||!center||center.ownerId!==user.id)throw new Error('본인 센터의 운영자만 승인 요청을 만들 수 있습니다.');}
 function target(kind,id){if(kind==='center')return getCenters().find(row=>row.id===id);return getResources(kind).find(row=>row.id===id);}
 function centerOf(kind,row){return kind==='center'?row:getCenters().find(center=>center.id===row.centerId&&center.binding===row.centerBinding);}
 function requireReason(reason){if(typeof reason!=='string'||!reason.trim())throw new Error('처리 사유를 입력해 주세요.');return reason.trim().slice(0,1000);}
 const contentPolicy=(kind,row)=>{const policy=snapshot.content[`${kind}:${row.id}`]||{};return{...policy,publicVisible:!row.deleted&&!policy.restricted&&(policy.public??(row.visibility?row.visibility==='PUBLIC':row.managementStatus!=='INACTIVE'))};};
 function history(user,action,kind,id,reason){return{id:safeRandomUUID(),actorId:user.id,actorName:user.displayName,action,kind,targetId:id,reason,at:now().toISOString()};}
 return {
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},getSnapshot:()=>snapshot,getServerSnapshot:()=>initial,
  assertCurrent(){if(persistence?.hasChanged?.(token))throw new Error('다른 탭에서 승인·권한 정보가 변경되었습니다. 새로고침 후 확인해 주세요.');},
  contentPolicy,centerPolicy:id=>snapshot.centers[id]||{},memberPolicy:id=>snapshot.members[id]||{},
  requestsFor(user){if(roleOf(user)==='ADMIN'){admin(user);return snapshot.requests;}return snapshot.requests.filter(row=>{const center=getCenters().find(c=>c.id===row.centerId);return user?.isMock&&roleOf(user)==='CENTER_OPERATOR'&&center?.ownerId===user.id;});},
  request(user,{kind,id,public:desired,reason}){
   const row=target(kind,id),center=row&&centerOf(kind,row);operator(user,center);if(!row||row.deleted||snapshot.centers[center.id]?.deleted)throw new Error('요청할 대상을 찾을 수 없습니다.');
   if(!['center','program','facility'].includes(kind)||kind!=='center'&&typeof desired!=='boolean')throw new Error('요청 유형을 확인해 주세요.');
   if(kind!=='center'&&center.approvalStatus!=='APPROVED')throw new Error('승인된 운영 센터만 공개 변경을 요청할 수 있습니다.');
   if(snapshot.requests.some(r=>r.kind===kind&&r.targetId===id&&['PENDING','HELD'].includes(r.status)))throw new Error('같은 대상의 승인 요청이 이미 대기 중입니다.');
   const policy=kind==='center'?null:contentPolicy(kind,row);if(policy?.restricted)throw new Error('관리자 제한 중에는 공개 변경을 요청할 수 없습니다.');if(policy&&policy.publicVisible===desired)throw new Error('이미 요청한 공개 상태입니다.');
   const number=Math.max(snapshot.nextNumber||1,...snapshot.requests.map(r=>(r.number||0)+1)),stamp=now().toISOString(),request={id:`approval-${safeRandomUUID()}`,number,kind,targetId:id,targetName:row.name,centerId:center.id,centerName:center.name,centerBinding:center.binding,requesterId:user.id,requesterName:user.displayName||'센터 운영자',reason:requireReason(reason),desiredPublic:kind==='center'?false:desired,basePublic:policy?.publicVisible,status:'PENDING',createdAt:stamp,history:[]};
   commit({...snapshot,nextNumber:number+1,requests:[...snapshot.requests,request]});return request;
  },
  review(user,id,status,reason=''){
   admin(user);const request=snapshot.requests.find(r=>r.id===id);if(!request||!['PENDING','HELD'].includes(request.status)||!['APPROVED','REJECTED','HELD'].includes(status))throw new Error('처리 가능한 승인 요청이 아닙니다.');
   if(status!=='APPROVED')reason=requireReason(reason);let content=snapshot.content,centers=snapshot.centers;
   if(status==='APPROVED'){
    const row=target(request.kind,request.targetId),center=row&&centerOf(request.kind,row);if(!row||row.deleted||!center||center.ownerId!==request.requesterId||center.binding!==request.centerBinding||snapshot.centers[center.id]?.deleted)throw new Error('대상 존재·소유권·센터 상태를 다시 확인해 주세요.');
    if(request.kind==='center')centers={...centers,[center.id]:{...centers[center.id],deleted:true,suspended:true,reason:request.reason}};
    else {const policy=contentPolicy(request.kind,row);if(policy.restricted||center.approvalStatus!=='APPROVED'||policy.publicVisible!==request.basePublic)throw new Error('관리자 제한 또는 공개 상태 변경과 충돌합니다.');content={...content,[`${request.kind}:${row.id}`]:{...content[`${request.kind}:${row.id}`],public:request.desiredPublic}};}
   }
   const entry=history(user,status,request.kind,request.targetId,reason||request.reason),next={...request,status,reviewerId:user.id,reviewerName:user.displayName,reviewedAt:entry.at,reviewReason:reason,history:[...request.history,entry]};
   commit({...snapshot,content,centers,requests:snapshot.requests.map(r=>r.id===id?next:r),history:[...snapshot.history,entry]});return next;
  },
  warnings(user,request){admin(user);return getWarnings(request.centerId);},
  setFacilityVisibility(user,id,visible,reason){admin(user);const row=target('facility',id);if(!row||row.deleted||typeof visible!=='boolean')throw new Error('시설 공개 상태를 확인해 주세요.');reason=requireReason(reason);const entry=history(user,visible?'시설 활성화':'시설 비활성화','facility',id,reason);commit({...snapshot,content:{...snapshot.content,[`facility:${id}`]:{...snapshot.content[`facility:${id}`],public:visible,restricted:false,reason,actedAt:entry.at}},history:[...snapshot.history,entry]});},
  force(user,kind,id,restricted,reason){admin(user);const row=target(kind,id);if(!row||row.deleted||!['program','facility'].includes(kind))throw new Error('조치할 콘텐츠를 찾을 수 없습니다.');reason=requireReason(reason);const entry=history(user,restricted?'강제 제한':'제한 해제·공개',kind,id,reason);commit({...snapshot,content:{...snapshot.content,[`${kind}:${id}`]:{...snapshot.content[`${kind}:${id}`],public:!restricted,restricted:Boolean(restricted),reason,actedAt:entry.at}},history:[...snapshot.history,entry]});},
  centerAction(user,id,suspended,reason){admin(user);const row=target('center',id);if(!row||snapshot.centers[id]?.deleted)throw new Error('운영 조치할 센터를 찾을 수 없습니다.');reason=requireReason(reason);const entry=history(user,suspended?'센터 운영 중지':'센터 운영 재개','center',id,reason);commit({...snapshot,centers:{...snapshot.centers,[id]:{...snapshot.centers[id],suspended:Boolean(suspended),reason}},history:[...snapshot.history,entry]});},
  memberAction(user,id,restricted,reason){admin(user);reason=requireReason(reason);if(id===user.id)throw new Error('현재 관리자 본인의 계정은 제한할 수 없습니다.');const entry=history(user,restricted?'회원 이용 제한':'회원 제한 해제','member',id,reason);commit({...snapshot,members:{...snapshot.members,[id]:{restricted:Boolean(restricted),reason,actedAt:entry.at}},history:[...snapshot.history,entry]});},
 };
}
