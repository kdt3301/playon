import ApprovalRequestButton from '../../Components/Governance/ApprovalRequestButton.jsx';
import ApprovalRequests from '../../Components/Governance/ApprovalRequests.jsx';
import ConsultationRecords from '../../Components/Consultations/ConsultationRecords.jsx';
import ContentImage from '../../Components/ContentImage.jsx';
import { useState } from 'react';
import PortalLayout from '../../Components/PortalLayout.jsx';
import ProgramEditor from '../../Components/ProgramEditor/ProgramEditor.jsx';
import useProgramData from '../../Hooks/useProgramData.js';
import useOperatorApplicants from '../../Hooks/useOperatorApplicants.js';
import QueryState from '../../Components/QueryState.jsx';
import OperatorFacilities from '../../Components/OperatorFacilities/OperatorFacilities.jsx';
import { loginNavigation } from '../../Services/loginNavigation.js';
import { mockAccounts } from '../../Data/MockAccounts.js';
import { roleOf } from '../../Utils/roles.js';
import { formatKoreanDate } from '../../Utils/noticePresentation.js';
import './OperatorPage.css';
const menus=[['centers','내 센터 관리'],['create','프로그램 등록'],['programs','프로그램 관리'],['applicants','신청자 관리'],['facilities','시설 관리'],['consultations','상담 관리'],['approvals','승인 요청 현황']];
export default function OperatorPage(){return <PortalLayout><main className="portal-content operator-page"><OperatorWorkspace /></main></PortalLayout>;}
export function OperatorWorkspace({initialTab='centers',admin=false}){
 const data=useProgramData(),{session,ownedCenters,ownedPrograms}=data;
 const [search,setSearch]=useState(''),[centerFilter,setCenterFilter]=useState('');
 const [tab,setTab]=useState(initialTab),[editing,setEditing]=useState(null),[message,setMessage]=useState('');
 if(session.status==='loading')return <p className="portal-panel">회원 정보를 확인하고 있습니다.</p>;
 if(!session.user)return <section className="portal-panel"><h1>센터 운영자 화면</h1><p>로그인이 필요합니다.</p><a href="#/login" onClick={()=>loginNavigation.remember('#/operator')}>로그인</a></section>;
 if(!import.meta.env.DEV||!session.isMock)return <section className="portal-panel"><h1>센터 운영자 화면</h1><p>실제 운영자 권한과 프로그램 관리 API 연결을 준비 중입니다.</p></section>;
 if(!['USER','CENTER_OPERATOR',...(admin?['ADMIN']:[])].includes(roleOf(session.user))||!ownedCenters.length)return <section className="portal-panel"><h1>센터 운영자 화면</h1><p>본인 소유의 승인된 센터가 있어야 프로그램을 관리할 수 있습니다. 승인 대기·반려·운영 중지 센터는 관리 대상에서 제외됩니다.</p><a className="portal-button" href={roleOf(session.user)==='USER'?'#/center-register':'#/main'}>돌아가기</a><ApprovalRequests /></section>;
 function navigate(next){setTab(next);setEditing(null);setMessage('');}
 const visiblePrograms=ownedPrograms.filter(row=>(!centerFilter||row.centerId===centerFilter)&&`${row.name} ${row.centerName}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 const currentEditing=editing?ownedPrograms.find(row=>row.id===editing&&!row.deleted):null;
 return <><h1>{admin?'전체 프로그램 운영 관리':'센터 운영자 화면'}</h1><p className="operator-note">개발용 Mock 운영 화면입니다. 실제 서버 등록·이미지 업로드·결제·운영 권한 인증은 수행하지 않습니다.</p><nav className="operator-menu" aria-label="센터 운영 메뉴">{menus.filter(([key])=>!admin||key!=='consultations').map(([key,label])=><button className={`portal-button${tab===key?' portal-button-primary':''}`} type="button" key={key} onClick={()=>navigate(key)} aria-pressed={tab===key}>{admin&&key==='centers'?'전체 센터 관리':label}</button>)}</nav>{data.state.storageError&&<p role="alert">{data.state.storageError}</p>}
 {tab==='centers'&&<div className="portal-data-grid">{ownedCenters.map(center=><section key={center.id} className="portal-panel"><h2>{center.name}</h2><p>{center.address}</p><p>{center.sports.join(' · ')}</p><div className="operator-actions center-card-actions"><ApprovalRequestButton kind="center" row={center} /><a className="portal-button" href={`#/centers/${encodeURIComponent(center.id)}`}>센터 상세</a><button className="portal-button" type="button" onClick={()=>navigate('create')}>프로그램 등록</button></div></section>)}</div>}
 {tab==='create'&&<ProgramEditor key="create" centers={ownedCenters} onCancel={()=>navigate('programs')} onSaved={()=>{navigate('programs');setMessage('개발용 프로그램을 등록했습니다. 관리자 활성화 승인 후 공개 목록·홈페이지·센터 일정에 반영됩니다.');}} />}
 {tab==='programs'&&(currentEditing?<ProgramEditor key={currentEditing.id} program={currentEditing} centers={ownedCenters} onCancel={()=>setEditing(null)} onSaved={()=>{setEditing(null);setMessage('개발용 프로그램을 수정했습니다.');}} />:<section className="portal-panel"><h2>프로그램 관리</h2><div className="operator-actions program-management-toolbar"><label>프로그램 검색<input type="search" value={search} onChange={event=>setSearch(event.target.value)} /></label><label>센터<select value={centerFilter} onChange={event=>setCenterFilter(event.target.value)}><option value="">전체 센터</option>{ownedCenters.map(center=><option key={center.id} value={center.id}>{center.name}</option>)}</select></label><button className="portal-button" type="button" onClick={()=>navigate('create')}>프로그램 등록</button></div>{ownedPrograms.length?<div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>프로그램 / 센터</th><th>일정</th><th>신청 / 정원</th><th>상태</th><th>관리</th></tr></thead><tbody>{visiblePrograms.map(program=><tr key={program.id}><td><ContentImage src={program.imageUrl} alt={`${program.name} 대표 이미지`} className="operator-program-image" fallback={<span>이미지 준비 중</span>} />{program.name}<br />{program.centerName}</td><td>{program.schedule}</td><td>{program.applicantCount} / {program.capacity}</td><td>{program.deleted?'삭제됨':program.applicationStatus}</td><td><div className="operator-actions"><a className="portal-button" href={`#/programs/${encodeURIComponent(program.id)}`}>상세 보기</a><button type="button" className="portal-button" disabled={program.deleted} onClick={()=>setEditing(program.id)}>수정</button><ApprovalRequestButton kind="program" row={program} /><button type="button" className="portal-button" onClick={()=>navigate('applicants')}>신청자 관리</button></div></td></tr>)}</tbody></table></div>:<p>등록된 프로그램이 없습니다.</p>}</section>)}
 {tab==='approvals'&&<ApprovalRequests />}{tab==='consultations'&&!admin&&<ConsultationRecords operator />}{tab==='applicants'&&<Applicants programs={ownedPrograms} />}{tab==='facilities'&&<OperatorFacilities centers={ownedCenters} admin={admin} />}{message&&<p className="operator-feedback" role="status">{message}</p>}</>;
}
function Applicants({programs}){
 const [selected,setSelected]=useState('');const id=programs.some(row=>row.id===selected)?selected:programs[0]?.id;
 const program=programs.find(row=>row.id===id),query=useOperatorApplicants(id);
 return <section className="portal-panel"><h2>프로그램 신청자 관리</h2><label className="operator-selector">프로그램 선택<select value={id||''} onChange={event=>setSelected(event.target.value)}><option value="">선택해 주세요</option>{programs.map(row=><option key={row.id} value={row.id}>{row.name}{row.deleted?' (삭제됨)':''}</option>)}</select></label>{program&&<p>모집 정원 {program.capacity}명 · 현재 신청 {program.applicantCount}명</p>}<QueryState query={query} pendingText="신청자 조회를 준비 중입니다." emptyText="신청 내역이 없습니다.">{rows=><div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>프로그램</th><th>신청 회원</th><th>신청일</th><th>상태</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td>{program.name}</td><td>{mockAccounts.find(user=>user.id===row.memberId)?.displayName||'가상 테스트 회원'}<br /><small>{row.memberId}</small></td><td>{formatKoreanDate(row.appliedAt)}</td><td>{row.status}</td></tr>)}{!rows.length&&<tr><td colSpan={4}>신청 내역이 없습니다.</td></tr>}</tbody></table></div>}</QueryState></section>;
}
