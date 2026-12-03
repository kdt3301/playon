import { validateCenterApplication, centerApplicationStatuses } from '../Utils/centerApplications.js';
import { isValidPosition } from '../Utils/centerSearch.js';
import { roleOf } from '../Utils/roles.js';

// 개발용 Mock 상태입니다. 선택적 공개 필드 복원은 실제 DB 영속성/인증/권한 검증을 대신하지 않습니다.
export function createCenterApplicationStore({ seedCenters, enabled = false, allowReview = false, createImage = () => null, releaseImage = () => {}, persistence = null,centerPolicy=()=>({}) }) {
  let seed = seedCenters.map(center => ({ ...center, approvalStatus: center.approvalStatus || 'APPROVED', operatingHours: center.operatingHours || '운영 시간 확인 예정', image: center.image || null }));
  let applications = [];
  let counter = 0;
  const restored=enabled?persistence?.read():null;
  if(restored?.version===1) {
    const statuses=restored.seedStatuses || {};
    seed=seed.map(row=>({...row,approvalStatus:statuses[row.id]==='SUSPENDED'?'SUSPENDED':row.approvalStatus}));
    applications=(Array.isArray(restored.applications)?restored.applications:[]).filter(row=>row && /^application-\d+$/.test(row.id) && Number.isSafeInteger(Number(row.id.split('-')[1])) && typeof row.ownerId==='string' && typeof row.submittedAt==='string' && typeof row.name==='string' && typeof row.address==='string' && Array.isArray(row.sports) && row.sports.every(item=>typeof item==='string') && Object.hasOwn(centerApplicationStatuses,row.approvalStatus)).map(row=>({...Object.fromEntries(persistedFields.map(key=>[key,row[key]])),image:null,staticMapImage:null,staticMapAddress:null,isMock:true,description:'',facilities:''}));
    counter=Math.max(0,...applications.map(row=>Number(row.id.split('-')[1])));
  }
  const listeners = new Set();
  function publicCenter(row) {
    return { id: row.id, name: row.name, region: row.region, address: row.address, detailAddress: row.detailAddress || '', contact: row.contact || '', latitude: row.latitude, longitude: row.longitude, sports: row.sports || [], operatingHours: row.operatingHours, weekdayHours: row.weekdayHours || '', weekendHours: row.weekendHours || '', holidays: row.holidays || '', staticMapImage: row.staticMapImage, staticMapAddress: row.staticMapAddress, description: row.description || '', facilities: row.facilities || '', image: row.image, approvalStatus: row.approvalStatus, status: '등록 승인', isMock: true, referencePlace: row.latitude === null ? '좌표 확인 전' : '신청 주소 확인 위치' };
  }
  function governed(row){const policy=centerPolicy(row.id);return {...row,softDeleted:policy.deleted===true,governanceReason:policy.reason||'',approvalStatus:policy.deleted||policy.suspended===true?'SUSPENDED':policy.suspended===false&&row.approvalStatus==='SUSPENDED'?'APPROVED':row.approvalStatus};}
  const buildSnapshot = () => ({ applications, managedCenters:[...seed,...applications.filter(row=>['APPROVED','SUSPENDED'].includes(row.approvalStatus)).map(publicCenter)].map(governed), approvedCenters: [...seed,...applications.filter(row=>['APPROVED','SUSPENDED'].includes(row.approvalStatus)).map(publicCenter)].map(governed).filter(row=>row.approvalStatus==='APPROVED'&&!row.softDeleted), storageError:persistence?.getError() || '' });
  let snapshot = buildSnapshot(),committed={seed,applications,counter},persistenceToken=persistence?.getReadToken?.();
  const initial = snapshot;
  function publish() {
    const payload={version:1,seedStatuses:Object.fromEntries(seed.map(row=>[row.id,row.approvalStatus])),applications:applications.map(row=>Object.fromEntries(persistedFields.map(key=>[key,row[key]])))};
    try{if(enabled&&persistence?.writeIfUnchanged)persistenceToken=persistence.writeIfUnchanged(payload,persistenceToken);else if(enabled)persistence?.write(payload);}catch(error){({seed,applications,counter}=committed);throw error;}committed={seed,applications,counter};
    snapshot = buildSnapshot(); listeners.forEach(listener => listener());
  }
  function requireMockMember(user) {
    if (!enabled || !user?.isMock || !['USER','CENTER_OPERATOR'].includes(roleOf(user)) || !user.id) throw new Error('개발용 일반 회원 또는 센터 운영자 Mock 로그인에서만 신청을 시뮬레이션할 수 있습니다.');
  }
  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    refreshPolicy(){snapshot=buildSnapshot();listeners.forEach(listener=>listener());},
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initial,
    submit({ user, values, image = null, coordinates, staticMapImage = null }) {
      requireMockMember(user);
      if (Object.keys(validateCenterApplication(values, image, staticMapImage, coordinates)).length) throw new Error('입력 항목을 다시 확인해 주세요.');
      if (applications.some(row => row.ownerId === user.id && row.name === values.name.trim() && row.address === values.address.trim() && row.approvalStatus !== 'REJECTED')) throw new Error('같은 이름과 주소로 제출한 신청 내역이 있습니다.');
      const verified = coordinates?.address === values.address.trim() && isValidPosition(coordinates);
      if (!verified) throw new Error('지도 검색으로 실제 위치를 선택해 주세요.');
      const row = { ...Object.fromEntries(Object.entries(values).map(([key,value]) => [key,typeof value === 'string' ? value.trim() : Array.isArray(value) ? [...value] : value])), id:`application-${++counter}`, ownerId:user.id, region:values.address.trim().split(/\s+/).slice(0,3).join(' '), latitude:verified ? coordinates.latitude : null, longitude:verified ? coordinates.longitude : null, image:image ? createImage(image) : null, imageName:image?.name || null, approvalStatus:'PENDING', rejectionReason:'', submittedAt:new Date().toISOString(), isMock:true };
      row.staticMapImage = staticMapImage ? createImage(staticMapImage) : null;
      row.staticMapAddress = staticMapImage ? row.address : null;
      applications = [...applications,row]; publish(); return row;
    },
    getMy(user) { requireMockMember(user); return applications.filter(row => row.ownerId === user.id); },
    getApproved() { return snapshot.approvedCenters; },
    getById(id) { return snapshot.approvedCenters.find(row => row.id === id) || null; },
    setOperatingStatus(id,status) {
      if(!enabled || !allowReview)throw new Error('개발용 센터 관리가 비활성화되어 있습니다.');
      const row=snapshot.managedCenters.find(item=>item.id===id);
      if(!row || !['APPROVED','SUSPENDED'].includes(status) || row.approvalStatus===status)throw new Error('센터 상태가 변경되었거나 처리할 수 없습니다.');
      seed=seed.map(item=>item.id===id?{...item,approvalStatus:status}:item);
      applications=applications.map(item=>item.id===id?{...item,approvalStatus:status}:item);
      publish();
    },
    review(id, status, reason = '',reviewer=null) {
      if (!enabled || !allowReview) throw new Error('개발용 심사 도구가 비활성화되어 있습니다.');
      if (!Object.hasOwn(centerApplicationStatuses,status)) throw new Error('지원하지 않는 승인 상태입니다.');
      if (['REJECTED','HELD'].includes(status) && !reason.trim()) throw new Error('반려 사유를 입력해 주세요.');
      if (!applications.some(row => row.id === id)) throw new Error('신청 내역을 찾지 못했습니다.');
      applications = applications.map(row => row.id === id ? { ...row, approvalStatus:status,reviewerId:reviewer?.id||null,reviewedAt:new Date().toISOString(),reviewReason:reason, rejectionReason:status === 'REJECTED' ? reason.trim() : '' } : row);
      publish();
    },
    reset() {
      if (!enabled || !allowReview) throw new Error('개발용 초기화가 비활성화되어 있습니다.');
      applications.forEach(row => { if(row.image) releaseImage(row.image); if(row.staticMapImage) releaseImage(row.staticMapImage); });
      applications = []; seed=seed.map(row=>({...row,approvalStatus:'APPROVED'})); publish();
    },
  };
}

// 연락처·담당자명·자유 소개·인증 정보·Blob URL은 영구 저장하지 않습니다.
const persistedFields=['id','name','region','address','detailAddress','latitude','longitude','sports','operatingHours','weekdayHours','weekendHours','holidays','approvalStatus','rejectionReason','submittedAt','ownerId','reviewerId','reviewedAt','reviewReason'];
