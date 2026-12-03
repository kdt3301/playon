import { api, affectedLists, dataRevision, notFoundToNull } from './apiClient.js';

// 서버 모드용 센터 저장소 (5-2). 화면은 기존과 같이 centerApplicationStore 의 snapshot.approvedCenters 를 읽습니다.
// 공개 센터 목록을 한 번 받아 두고, 검색·종목·거리 필터는 기존 화면 코드(filterCenters)가 그대로 처리합니다.

// 서버 센터 응답 → 기존 화면 모델 (Services/centerApplicationStoreCore.js publicCenter 와 같은 필드)
export function toCenterView(row) {
  return {
    id: row.id, name: row.name, region: row.region || '', address: row.address, detailAddress: row.detailAddress || '',
    contact: row.contact || '',
    websiteUrl: row.websiteUrl || row.website_url || '',
    latitude: row.latitude, longitude: row.longitude, sports: row.sports || [],
    operatingHours: row.operatingHours, weekdayHours: row.weekdayHours || '', weekendHours: row.weekendHours || '', holidays: row.holidays || '',
    description: row.description || '', facilities: row.facilities || '',
    publicFacilities: Array.isArray(row.publicFacilities) ? row.publicFacilities : [],
    image: row.imageUrl || null, imageUrl: row.imageUrl || null,
    staticMapImage: row.staticMapImageUrl || null, staticMapAddress: row.staticMapImageUrl ? row.address : null,
    approvalStatus: row.approvalStatus, businessStatus: row.businessStatus, status: row.status,
    referencePlace: row.latitude === null ? '좌표 확인 전' : '등록 주소 확인 위치',
    ...(row.distanceKm !== undefined && row.distanceKm !== null ? { distanceKm: Number(row.distanceKm) } : {}),
  };
}

// 센터 상세 API 직접 조회 (주소·상세주소·연락처·종목·운영시간·소개·주요 시설·공개 대관 시설 포함)
export async function fetchCenterDetail({ id, signal } = {}) {
  if (!id) return null;
  const data = await api.get(`/centers/${encodeURIComponent(id)}`, { signal }).catch(notFoundToNull);
  return data ? toCenterView(data) : null;
}

// 센터 검색 API 호출 (검색어 + 선택적 위치 반경 AND 조건)
export async function fetchCenters({ search = '', sport = '', latitude = null, longitude = null, radiusKm = 3, signal } = {}) {
  const query = { size: 100 };
  const trimmedSearch = typeof search === 'string' ? search.trim() : '';
  const trimmedSport = typeof sport === 'string' ? sport.trim() : '';
  if (trimmedSearch) query.search = trimmedSearch;
  if (trimmedSport) query.sport = trimmedSport;
  if (latitude !== null && longitude !== null) {
    query.latitude = latitude;
    query.longitude = longitude;
    query.radiusKm = radiusKm;
  }
  const data = await api.get('/centers', { query, signal });
  return (data?.items || []).map(toCenterView);
}

// 주변 위치 기반 센터 검색 API 호출 (위도·경도·반경 km 필수)
export async function fetchNearbyCenters({ latitude, longitude, radiusKm = 3, search = '', signal } = {}) {
  return fetchCenters({ search, latitude, longitude, radiusKm, signal });
}

export function createServerCenterStore() {
  const empty = { applications: [], managedCenters: [], approvedCenters: [], status: 'loading', error: null };
  let snapshot = empty;
  let started = false;
  const listeners = new Set();
  const publish = next => { snapshot = next; listeners.forEach(listener => listener()); };

  async function load() {
    started = true;
    try {
      const data = await api.get('/centers', { query: { size: 100 } });
      const centers = (data?.items || []).map(toCenterView);
      publish({ ...empty, managedCenters: centers, approvedCenters: centers, status: 'success' });
    } catch (error) {
      publish({ ...empty, status: 'error', error });
    }
  }

  // 센터 승인·운영 중지·삭제 승인, 센터 정보 수정 또는 로그아웃(게스트 정리) 후 공개 센터 목록을 다시 불러옵니다.
  const CENTER_CHANGES = [[/^\/(admin\/(center-applications|centers|approval-requests)|centers\/|auth\/logout$)/, ['centers']]];
  dataRevision.subscribe(change => { if (started && affectedLists(change?.path, CENTER_CHANGES, []).length) void load(); });

  return {
    subscribe(listener) { listeners.add(listener); if (!started) void load(); return () => listeners.delete(listener); },
    getSnapshot: () => snapshot,
    getServerSnapshot: () => empty,
    reload: load,
    refreshPolicy() { /* 서버 모드에서는 서버가 운영 중지·삭제를 반영 */ },
    getApproved: () => snapshot.approvedCenters,
    getById: id => snapshot.approvedCenters.find(row => row.id === id) || null,
    getMy: () => [],
  };
}
