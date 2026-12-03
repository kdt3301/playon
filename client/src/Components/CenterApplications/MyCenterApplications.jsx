import useCenterApplications from '../../Hooks/useCenterApplications.js';
import useSession from '../../Hooks/useSession.js';
import { centerApplicationStatuses } from '../../Utils/centerApplications.js';
import useProgramData from '../../Hooks/useProgramData.js';
import { MOCK_MODE } from '../../Services/apiClient.js';
import './MyCenterApplications.css';
export default function MyCenterApplications() {
  const {applications,storageError}=useCenterApplications();
  const {user,isMock:mockSession,source}=useSession();
  // 서버 모드: GET /me/center-applications (운영 데이터 저장소, 신청 후 자동 갱신) (5-4)
  const {operator}=useProgramData();
  const isMock=MOCK_MODE?mockSession:source==='server';
  const mine=MOCK_MODE?(isMock?applications.filter(row=>row.ownerId===user?.id):[]):operator?.applications||[];
  return <section className="portal-panel my-center-applications"><h2>내 센터 등록 신청</h2>{isMock?<>
    {storageError&&<p className="center-application-note" role="status">{storageError}</p>}
    {mine.length?<ul>{mine.map(row=><li key={row.id}><div><strong>{row.name}</strong><span className={`center-approval-status status-${row.approvalStatus.toLowerCase()}`}>{centerApplicationStatuses[row.approvalStatus]}</span></div><p>{row.address} {row.detailAddress}</p><small>{row.latitude===null?'좌표 미확인 · 지도/10km 검색 제외':'신청 주소 좌표 확인됨'} · {new Date(row.submittedAt).toLocaleDateString('ko-KR')}</small>{row.approvalStatus==='REJECTED'&&<p className="center-rejection-reason">반려 사유: {row.rejectionReason}</p>}</li>)}</ul>:<p>아직 내 센터 등록 신청 내역이 없습니다.</p>}
  </>:<p>내 센터 등록 신청 내역을 현재 조회할 수 없습니다.</p>}</section>;
}
