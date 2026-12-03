export function isValidPosition(position) {
  return Boolean(position && Number.isFinite(position.latitude) && Number.isFinite(position.longitude)
    && Math.abs(position.latitude) <= 90 && Math.abs(position.longitude) <= 180);
}

export function distanceKm(from, to) {
  if (!isValidPosition(from) || !isValidPosition(to)) throw new Error('거리 계산에 유효한 좌표가 필요합니다.');
  const radians = degrees => degrees * Math.PI / 180;
  const dLat = radians(to.latitude - from.latitude);
  const dLng = radians(to.longitude - from.longitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

export const centerSports=centers=>[...new Set(centers.flatMap(center=>center.sports||[]))].sort((a,b)=>a.localeCompare(b,'ko'));
export function filterCenters(centers, search, position = null, sport = '', radiusKm = 3) {
  const terms = search.trim().normalize('NFKC').toLocaleLowerCase('ko-KR').split(/\s+/).filter(Boolean);
  let results = centers.filter(center => {
    const text = `${center.name || ''} ${center.region || ''} ${center.address || ''} ${(center.sports || []).join(' ')}`
      .normalize('NFKC')
      .toLocaleLowerCase('ko-KR');
    return (!sport || (center.sports || []).includes(sport)) && terms.every(term => text.includes(term));
  });
  if (position) {
    results = results.filter(isValidPosition).map(center => ({ ...center, distanceKm: distanceKm(position, center) }))
      .filter(center => center.distanceKm <= radiusKm).sort((a, b) => a.distanceKm - b.distanceKm);
  }
  return results;
}
