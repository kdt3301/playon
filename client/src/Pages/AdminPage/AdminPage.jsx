import { MOCK_MODE } from '../../Services/apiClient.js';
import ApprovalRequests from '../../Components/Governance/ApprovalRequests.jsx';
import ContentSupervision from '../../Components/Governance/ContentSupervision.jsx';
import { moderateCenter,moderateMember } from '../../Services/governanceApi.js';
import { governanceStore } from '../../Services/governanceState.js';
import { noticeCategories } from '../../Utils/noticeCategories.js';

import useProgramData from '../../Hooks/useProgramData.js';
import { useEffect,useState } from 'react';
import { adminListLabels,serverAdminData } from '../../Services/serverAdminData.js';
import PortalLayout from '../../Components/PortalLayout.jsx';
import AdminAccess from '../../Components/AdminAccess.jsx';
import AdminConfirm from '../../Components/AdminConfirm.jsx';
import useSession from '../../Hooks/useSession.js';
import useCenterApplications from '../../Hooks/useCenterApplications.js';
import useNotices from '../../Hooks/useNotices.js';
import { getAdminMockMembers } from '../../Services/adminApi.js';
import { reviewCenterApplication } from '../../Services/centerApplicationApi.js';
import { deleteNotice,noticeStore } from '../../Services/noticeApi.js';
import { centerApplicationStatuses } from '../../Utils/centerApplications.js';
import { searchMembers } from '../../Utils/adminData.js';
import { roleLabel } from '../../Utils/roles.js';
import { formatKoreanDate,noticeNumber } from '../../Utils/noticePresentation.js';
import InquiryManagement from '../../Components/Inquiries/InquiryManagement.jsx';
import './AdminPage.css';
const menus=[['dashboard','대시보드'],['applications','승인 관리'],['centers','스포츠센터 관리'],['members','회원 관리'],['notices','공지사항 관리'],['inquiries','문의 관리'],['content','콘텐츠 관리']];
const date=value=>value?new Date(value).toLocaleDateString('ko-KR'):'확인 중';
export default function AdminPage({section='dashboard'}) {
 return <PortalLayout><main className="portal-content admin-page"><AdminAccess><AdminWorkspace section={section} /></AdminAccess></main></PortalLayout>;
}
function AdminWorkspace({section:requestedSection}) {
 const section=['programs','facilities'].includes(requestedSection)?'content':requestedSection;
 const {isMock,source}=useSession(),management=useProgramData();
 const centers=useCenterApplications(),notices=useNotices();
 const [confirmation,setConfirmation]=useState(null),[message,setMessage]=useState('');
 const mock=MOCK_MODE&&isMock;
 // 서버 모드 (5-5): 관리자 데이터(Services/serverAdminData.js)를 쓰고, 메뉴를 바꿀 때마다 최신 내용으로 다시 불러옵니다.
 const server=!MOCK_MODE&&source==='server',admin=management.admin;
 // 처음 불러오는 중이면 건너뜀 (같은 요청을 두 번 보내지 않도록). 이미 불러온 뒤 메뉴를 바꾸면 최신으로 다시 불러옴
 useEffect(()=>{if(server&&serverAdminData.getSnapshot()?.status==='success')void serverAdminData.reload();},[server,section]);
 const failedLists=server?Object.keys(admin?.failed||{}).map(name=>adminListLabels[name]||name):[];
 const members=mock?getAdminMockMembers():server?admin?.members||[]:[];
 const centerData=server?{applications:admin?.applications||[],managedCenters:admin?.centers||[],approvedCenters:(admin?.centers||[]).filter(row=>row.approvalStatus==='APPROVED'&&!row.softDeleted)}:centers;
 // 조치 이력: Mock 은 개발용 기록, 서버는 조치 기록(GET /admin/audit-logs)
 const history=(kind,id)=>server?(admin?.audits||[]).filter(row=>row.kind===kind&&row.targetId===id).map(row=>({id:row.id,at:row.at,action:row.actionLabel,reason:row.reason})):governanceStore.getSnapshot().history.filter(row=>row.kind===kind&&row.targetId===id);
 function confirm(title,description,action,requireReason=false,confirmLabel='확인'){setMessage('');setConfirmation({title,description,requireReason,confirmLabel,onConfirm:async reason=>{await action(reason);setMessage(server?'처리했습니다. 조치 기록에 남았습니다.':'개발용 데이터에 반영했습니다. 실제 서버 작업은 수행하지 않았습니다.');}});}
 return <><div className="portal-page-heading"><h1>홈페이지 관리자 {menus.find(([key])=>key===section)?.[1]||'메뉴'}</h1></div><nav className="admin-menu" aria-label="관리자 메뉴">{menus.map(([key,label])=><a key={key} href={key==='dashboard'?'#/admin':`#/admin/${key}`} className={`portal-button${key===section?' is-active':''}`} aria-current={key===section?'page':undefined}>{label}</a>)}</nav>
 {!mock&&!server?<section className="portal-panel"><p>관리자 데이터 API 연동을 준비 중입니다. 실제 서버에서 권한 검증 후 데이터를 조회해야 합니다.</p></section>:server&&(!admin||admin.status==='loading')?<p className="portal-panel">관리자 데이터를 불러오고 있습니다.</p>:server&&admin?.status==='error'?<p className="portal-panel" role="alert">{admin.error?.message||'관리자 데이터를 불러오지 못했습니다.'}</p>:<>{failedLists.length>0&&<p className="portal-panel" role="alert">일부 정보를 불러오지 못했습니다: {failedLists.join(', ')}. 메뉴를 다시 눌러 새로 불러와 주세요.</p>}{server?<p className="admin-hint">모든 조치는 서버에서 관리자 권한을 확인한 뒤 반영되며 조치 기록에 남습니다. 회원 이메일은 일부만 표시합니다.</p>:<p className="admin-hint">개발용 Mock 관리자 화면입니다. 모든 통계·회원·센터·공지사항은 테스트 데이터입니다. 실제 개인정보를 입력하지 마세요. 신청·승인·공지사항은 이 브라우저에 유지되며 개발용 선택 계정은 같은 탭·출처에서 새로고침 후 복원됩니다. 센터 신청의 담당자·연락처 일부 항목은 복원하지 않으며, 프로그램·시설의 신규 이미지는 개발용 IndexedDB에 저장합니다.</p>}{(centers.storageError||noticeStore.storageError())&&<p role="alert">{centers.storageError||noticeStore.storageError()}</p>}
 {section==='dashboard'&&(server?<ServerDashboard members={members} centers={centerData} admin={admin} />:<Dashboard members={members} centers={centers} data={management} />)}
 {section==='applications'&&<><ApprovalRequests admin /><ApplicationManagement rows={centerData.applications} confirm={confirm} server={server} reviewerName={id=>members.find(row=>row.id===id)?.displayName||id} /></>}
 {section==='centers'&&<CenterManagement rows={centerData.managedCenters} confirm={confirm} history={history} />}
 {section==='members'&&<MemberManagement rows={members} confirm={confirm} history={history} />}
 {section==='notices'&&<NoticeManagement rows={notices.data||[]} confirm={confirm} />}
 {section==='inquiries'&&<InquiryManagement />}
 {section==='content'&&<ContentSupervision key={requestedSection} initialKind={requestedSection==='facilities'?'facility':'program'} />}
  </>}{message&&<p className="admin-feedback" role="status">{message}</p>}{confirmation&&<AdminConfirm {...confirmation} onClose={()=>setConfirmation(null)} />}</>;
}
function Dashboard({members,centers,data}) {
 const stats=[['전체 등록 센터',centers.managedCenters.length],['운영 중 센터',centers.approvedCenters.length],['운영 중지 센터',centers.managedCenters.filter(r=>r.approvalStatus==='SUSPENDED').length],['전체 회원',members.length],['공개 프로그램',data.programs.length],['공개 시설',data.state.facilityCatalog.filter(r=>governanceStore.contentPolicy('facility',r).publicVisible&&centers.approvedCenters.some(c=>c.id===r.centerId)).length],['승인 대기 요청',data.governance.requests.filter(r=>['PENDING','HELD'].includes(r.status)).length+centers.applications.filter(r=>['PENDING','HELD'].includes(r.approvalStatus)).length]];
 return <><div className="admin-stats">{stats.map(([label,count])=><section className="portal-panel" key={label}><h2>{label}</h2><strong>{count}</strong><small>Mock 저장 데이터 기준</small></section>)}</div><section className="portal-panel"><h2>최근 승인 및 운영 조치</h2><ul>{[...data.governance.history,...centers.applications.filter(r=>r.reviewedAt).map(r=>({id:r.id,at:r.reviewedAt,action:centerApplicationStatuses[r.approvalStatus],reason:r.name,actorName:r.reviewerId}))].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,10).map(r=><li key={r.id}>{formatKoreanDate(r.at)} · {r.action} · {r.reason} · {r.actorName}</li>)}</ul>{!data.governance.history.length&&!centers.applications.some(r=>r.reviewedAt)&&<p>처리 이력이 없습니다.</p>}</section></>;
}
// 서버 모드 대시보드: 관리자 목록 API 결과로 숫자를 계산 (사용자 결정: 통계 전용 API 없이)
function ServerDashboard({members,centers,admin}) {
 const live=centers.managedCenters.filter(row=>!row.softDeleted);
 const stats=[['전체 등록 센터',live.length],['운영 중 센터',centers.approvedCenters.length],['운영 중지 센터',live.filter(row=>row.approvalStatus==='SUSPENDED').length],['전체 회원',members.length],['공개 프로그램',admin.programs.filter(row=>row.publicVisible).length],['공개 시설',admin.facilities.filter(row=>row.publicVisible).length],['승인 대기 요청',admin.requests.filter(row=>['PENDING','HELD'].includes(row.status)).length+centers.applications.filter(row=>['PENDING','HELD'].includes(row.approvalStatus)).length]];
 const recent=admin.audits.slice(0,10);
 return <><div className="admin-stats">{stats.map(([label,count])=><section className="portal-panel" key={label}><h2>{label}</h2><strong>{count}</strong><small>서버 데이터 기준</small></section>)}</div><section className="portal-panel"><h2>최근 승인 및 운영 조치</h2>{recent.length?<ul>{recent.map(row=><li key={row.id}>{formatKoreanDate(row.at)} · {row.actionLabel} · {row.reason} · {row.actorName}</li>)}</ul>:<p>처리 이력이 없습니다.</p>}</section></>;
}
function ApplicationManagement({rows,confirm,server=false,reviewerName=id=>id}) {
 return <section className="portal-panel"><h2>센터 신규 등록 신청</h2>{rows.length?rows.map(row=><article className="admin-application" key={row.id}><div className="admin-row-heading"><h3>{row.name}</h3><strong>{centerApplicationStatuses[row.approvalStatus]}</strong></div><dl className="admin-details">{[['신청 번호',row.id],['신청자',row.representative||row.ownerId],['센터 주소',`${row.address} ${row.detailAddress||''}`],['운영 종목',row.sports.join(', ')],...(row.weekdayHours||row.weekendHours?[['평일 운영시간',row.weekdayHours||'확인 중'],['주말 운영시간',row.weekendHours||'확인 중']]:[['운영시간',row.operatingHours||'확인 중']]),['휴무일',row.holidays||'확인 중'],['신청일',date(row.submittedAt)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><details><summary>신청 상세 정보</summary><p>신청자 식별자: {row.ownerId}</p><p>센터 소개: {row.description||'새로고침 후 복원하지 않는 항목입니다.'}</p><p>주요 시설: {row.facilities||'새로고침 후 복원하지 않는 항목입니다.'}</p><p>{row.latitude===null?'좌표 미확인: 10km 거리 필터에서 제외됩니다.':'주소 좌표가 연결되어 있습니다.'}</p></details>{row.reviewedAt&&<p>처리일: {formatKoreanDate(row.reviewedAt)} · 처리자: {server?reviewerName(row.reviewerId):row.reviewerId} · 사유: {row.reviewReason||'승인'}</p>}{row.rejectionReason&&<p>반려 사유: {row.rejectionReason}</p>}<div className="admin-actions"><button className="portal-button portal-button-primary" type="button" disabled={!['PENDING','HELD'].includes(row.approvalStatus)} onClick={()=>confirm('센터 등록 승인',server?`${row.name} 신청을 승인하고 센터 찾기/등록에 공개할까요? 신청자에게 센터 운영자 권한이 부여됩니다.`:`${row.name} 신청을 승인하고 센터 찾기/등록에 공개할까요? 실제 센터 운영 권한 부여는 백엔드 연동이 필요합니다.`,()=>reviewCenterApplication(row.id,'APPROVED'))}>승인</button><button className="portal-button" type="button" disabled={!['PENDING','HELD'].includes(row.approvalStatus)} onClick={()=>confirm('센터 등록 반려',`${row.name} 신청을 반려할까요? 반려 사유는 신청자 화면에 표시됩니다.`,reason=>reviewCenterApplication(row.id,'REJECTED',reason),true)}>반려</button><button className="portal-button" type="button" disabled={!['PENDING','HELD'].includes(row.approvalStatus)} onClick={()=>confirm('센터 등록 보류',row.name,reason=>reviewCenterApplication(row.id,'HELD',reason),true)}>보류</button>{row.approvalStatus==='APPROVED'&&<a className="portal-button" href={`#/centers/${encodeURIComponent(row.centerId||row.id)}`}>공개 상세 보기</a>}</div></article>):<p>센터 등록 신청 내역이 없습니다.</p>}</section>;
}
function CenterManagement({rows,confirm,history}) {
 const [search,setSearch]=useState('');
 const filtered=rows.filter(row=>row.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 return <section className="portal-panel"><h2>스포츠센터 관리</h2><label className="admin-search">센터명 검색<input type="search" value={search} onChange={event=>setSearch(event.target.value)} /></label><div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>센터명</th><th>주소</th><th>상태</th><th>관리</th></tr></thead><tbody>{filtered.map(row=><tr key={row.id}><td>{row.name}</td><td>{row.address}</td><td>{row.softDeleted?'삭제 승인·비공개':centerApplicationStatuses[row.approvalStatus]}{row.governanceReason&&<p>{row.governanceReason}</p>}<ul>{history('center',row.id).map(h=><li key={h.id}>{formatKoreanDate(h.at)} · {h.action} · {h.reason}</li>)}</ul></td><td><div className="admin-actions">{row.approvalStatus==='APPROVED'?<a className="portal-button" href={`#/centers/${encodeURIComponent(row.id)}`}>상세 보기</a>:<details><summary>상세 정보</summary><p>{row.address}</p><p>{row.operatingHours}</p></details>}<button className="portal-button" type="button" disabled={row.softDeleted} onClick={()=>confirm(row.approvalStatus==='APPROVED'?'센터 운영 중지':'센터 운영 재개',`${row.name}의 공개 상태를 변경할까요? 기존 예약·신청 내역은 삭제하지 않습니다.`,reason=>moderateCenter({id:row.id,suspended:row.approvalStatus==='APPROVED',reason}),true)}>{row.approvalStatus==='APPROVED'?'운영 중지':'운영 재개'}</button></div></td></tr>)}{!filtered.length&&<tr><td colSpan={4}>검색 결과가 없습니다.</td></tr>}</tbody></table></div></section>;
}
function MemberManagement({rows,confirm,history}) {
 const [search,setSearch]=useState(''),[role,setRole]=useState('ALL');
 const filtered=searchMembers(rows,search,role);
 return <section className="portal-panel"><h2>회원 관리</h2><div className="admin-filters"><label className="admin-search">회원명 또는 이메일 검색<input type="search" value={search} onChange={event=>setSearch(event.target.value)} /></label><label>권한<select value={role} onChange={event=>setRole(event.target.value)}>{[['ALL','전체'],['USER','일반 회원'],['CENTER_OPERATOR','센터 운영자'],['ADMIN','관리자']].map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label></div><div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>회원 번호</th><th>회원명</th><th>이메일</th><th>권한</th><th>가입일</th><th>상태 / 상세</th></tr></thead><tbody>{filtered.map(row=><tr key={row.id}><td>{row.id}</td><td>{row.displayName}</td><td>{row.maskedEmail}</td><td>{roleLabel(row)}</td><td>{date(row.joinedAt)}</td><td><details><summary>{row.accountStatus}</summary><p>식별 번호: {row.id}</p><p>계정 유형: {roleLabel(row)}</p><p>{row.restrictionReason}</p><button type="button" className="portal-button" onClick={()=>confirm(row.accountStatus==='이용 제한'?'회원 제한 해제':'회원 이용 제한',row.displayName,reason=>moderateMember({id:row.id,restricted:row.accountStatus!=='이용 제한',reason}),true)}>{row.accountStatus==='이용 제한'?'제한 해제':'이용 제한'}</button><ul>{history('member',row.id).map(h=><li key={h.id}>{formatKoreanDate(h.at)} · {h.action} · {h.reason}</li>)}</ul></details></td></tr>)}{!filtered.length&&<tr><td colSpan={6}>검색 결과가 없습니다.</td></tr>}</tbody></table></div></section>;
}
function NoticeManagement({rows,confirm}) {
 return <section className="portal-panel"><div className="admin-row-heading"><h2>공지사항 관리</h2><a className="portal-button portal-button-primary" href="#/notices/write">공지사항 작성</a></div><div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>번호</th><th>제목</th><th>작성일</th><th>관리</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td>{noticeNumber(row)}</td><td><a href={`#/notices/${encodeURIComponent(row.id)}`}>[{noticeCategories[row.category]||noticeCategories.GENERAL}] {row.pinned&&'[고정] '}{row.title}</a></td><td>{formatKoreanDate(row.createdAt)}</td><td><div className="admin-actions"><a className="portal-button" href={`#/notices/${encodeURIComponent(row.id)}/edit`}>수정</a><button className="portal-button" type="button" onClick={()=>confirm('공지사항 삭제',`${row.title} 공지사항을 삭제할까요? 삭제한 공지사항은 목록에서 숨겨집니다.`,()=>deleteNotice({id:row.id}),false,'삭제')}>삭제</button></div></td></tr>)}{!rows.length&&<tr><td colSpan={4}>등록된 공지사항이 없습니다.</td></tr>}</tbody></table></div></section>;
}
