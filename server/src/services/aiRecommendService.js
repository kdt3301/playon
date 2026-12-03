import { errors } from '../errors.js';
import { DEFAULT_GEMINI_MODEL, createGeminiClient } from './geminiClient.js';

const MAX_CANDIDATES_FOR_AI = 12;
const MAX_RECOMMENDATIONS = 5;

const PUBLIC_CENTER_WHERE = `c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL`;

// ── 1차 파서 사전 (서울 25개 구 + 안양시 + 주요 생활권 별칭) ──────────
const REGION_ALIASES = [
  ['영등포구', ['영등포구', '영등포', '여의도', '당산', '문래', '신길', '대림']],
  ['강남구', ['강남구', '강남', '대치', '역삼', '삼성동', '청담', '압구정', '수서', '개포']],
  ['서초구', ['서초구', '서초', '반포', '양재', '방배', '잠원']],
  ['송파구', ['송파구', '송파', '잠실', '문정', '가락', '방이', '오금']],
  ['강동구', ['강동구', '강동', '천호', '길동', '고덕', '명일', '암사', '둔촌']],
  ['강서구', ['강서구', '강서', '화곡', '마곡', '발산', '등촌', '가양', '방화']],
  ['양천구', ['양천구', '양천', '목동', '신정', '신월']],
  ['구로구', ['구로구', '구로', '신도림', '고척', '오류동', '개봉', '천왕']],
  ['금천구', ['금천구', '금천', '가산', '독산', '시흥동']],
  ['동작구', ['동작구', '동작', '사당', '노량진', '흑석', '상도', '대방', '보라매']],
  ['관악구', ['관악구', '관악', '신림', '봉천', '낙성대', '서울대입구']],
  ['마포구', ['마포구', '마포', '홍대', '합정', '망원', '상암', '공덕', '성산']],
  ['서대문구', ['서대문구', '서대문', '신촌', '홍제', '연희', '북가좌', '남가좌']],
  ['은평구', ['은평구', '은평', '연신내', '불광', '응암', '녹번', '구파발', '진관']],
  ['종로구', ['종로구', '종로', '혜화', '삼청', '사직', '창신', '광화문']],
  ['용산구', ['용산구', '용산', '이촌', '효창', '원효로', '이태원', '한남']],
  ['중구', ['중구', '신당', '충무로', '회현', '을지로', '명동', '만리동', '손기정']],
  ['강북구', ['강북구', '강북', '수유', '미아', '번동', '오동']],
  ['성북구', ['성북구', '성북', '돈암', '장위', '월곡', '개운산', '안암']],
  ['동대문구', ['동대문구', '동대문', '장안동', '답십리', '이문', '청량리', '휘경']],
  ['성동구', ['성동구', '성동', '성수', '왕십리', '금호동', '마장동', '용답', '서울숲', '살곶이']],
  ['노원구', ['노원구', '노원', '중계', '상계', '월계', '공릉', '불암산', '수락산']],
  ['중랑구', ['중랑구', '중랑', '면목', '신내', '묵동', '사가정', '상봉']],
  ['광진구', ['광진구', '광진', '건대', '자양', '중곡', '광장동', '구의', '아차산']],
  ['도봉구', ['도봉구', '도봉', '창동', '쌍문', '방학', '다락원']],
  ['안양시', ['안양시', '안양']],
  ['동안구', ['동안구', '평촌', '비산동', '호계']],
  ['만안구', ['만안구', '박달', '석수', '안양역', '경인교대']],
];

const SPORT_ALIASES = [
  ['스크린골프', ['스크린골프', '스크린 골프']],
  ['파크골프', ['파크골프', '파크 골프']],
  ['기구필라테스', ['기구필라테스', '기구 필라테스', '리포머']],
  ['아쿠아로빅', ['아쿠아로빅', '아쿠아 로빅', '수중운동', '수중 에어로빅']],
  ['방송댄스', ['방송댄스', '방송 댄스', '케이팝댄스', 'k-pop']],
  ['수영', ['수영', '수영장', '자유수영', '마스터즈', '50m']],
  ['헬스', ['헬스', '헬스장', '피트니스', '웨이트', '체력단련']],
  ['배드민턴', ['배드민턴', '민턴']],
  ['라지볼', ['라지볼']],
  ['탁구', ['탁구', '탁구장', '핑퐁']],
  ['테니스', ['테니스', '테니스장']],
  ['농구', ['농구', '농구장', '농구코트']],
  ['배구', ['배구']],
  ['축구', ['축구', '축구장', '조기축구']],
  ['풋살', ['풋살', '풋살장']],
  ['야구', ['야구', '야구장']],
  ['족구', ['족구', '족구장']],
  ['골프', ['골프', '골프장', '골프연습장']],
  ['요가', ['요가', '빈야사', '하타']],
  ['필라테스', ['필라테스']],
  ['GX', ['gx', '지엑스', '타바타', '서킷']],
  ['PT', ['pt', '피티', '퍼스널트레이닝']],
  ['에어로빅', ['에어로빅']],
  ['스피닝', ['스피닝']],
  ['스쿼시', ['스쿼시']],
  ['볼링', ['볼링', '볼링장']],
  ['댄스', ['댄스', '줌바', '라인댄스']],
  ['빙상', ['빙상', '빙상장', '스케이트', '스케이팅', '아이스링크']],
  ['클라이밍', ['클라이밍', '암벽', '암벽등반', '볼더링']],
  ['인라인', ['인라인', '인라인스케이트']],
  ['육상', ['육상', '러닝', '트랙', '마라톤']],
  ['유도', ['유도']],
  ['체조', ['체조']],
];

const DISCOUNT_ALIASES = [
  { key: '다둥이·다자녀', matchTerms: ['다둥이', '다자녀', '아이플러스'], dbTerms: ['다둥이', '다자녀', '아이플러스'] },
  { key: '국가유공자·보훈', matchTerms: ['국가유공자', '유공자', '보훈'], dbTerms: ['국가유공자', '보훈'] },
  { key: '장애인', matchTerms: ['장애인', '복지카드'], dbTerms: ['장애인', '장애'] },
  { key: '경로우대·시니어', matchTerms: ['경로우대', '경로', '어르신', '시니어', '65세'], dbTerms: ['경로', '65세', '시니어'] },
  { key: '가임여성', matchTerms: ['가임여성', '가임 여성', '여성할인', '여성 할인', '여성 감면'], dbTerms: ['가임여성', '여성'] },
  { key: '기초생활·차상위', matchTerms: ['기초생활', '수급자', '차상위'], dbTerms: ['기초생활', '수급자', '차상위'] },
];

export function parseNaturalQuery(rawQuery) {
  const query = String(rawQuery || '').trim();
  const lower = query.toLowerCase();
  const compact = lower.replace(/\s+/g, '');

  // 1) 지역 추출
  const regions = [];
  for (const [canonical, aliases] of REGION_ALIASES) {
    // '중구'는 '중구청'·'중구' 단독 단어 또는 '서울 중구' 등에서 매칭하되 '중랑구'·'중곡' 오탐 방지
    const matched = aliases.some(alias => {
      if (alias === '중구') {
        return /(?:^|[\s,·/])중구(?:$|[\s,·/에서의로에])/.test(lower) || lower.includes('서울특별시 중구') || lower.includes('서울 중구');
      }
      return lower.includes(alias.toLowerCase());
    });
    if (matched && !regions.includes(canonical)) {
      regions.push(canonical);
    }
  }
  // 동안구/만안구가 나왔으면 안양시도 함께 인식
  if ((regions.includes('동안구') || regions.includes('만안구')) && !regions.includes('안양시')) {
    regions.push('안양시');
  }

  // 2) 종목 추출 (긴 복합 종목명 우선)
  const sports = [];
  for (const [canonical, aliases] of SPORT_ALIASES) {
    if (aliases.some(alias => lower.includes(alias.toLowerCase()) || compact.includes(alias.toLowerCase().replace(/\s+/g, '')))) {
      if (!sports.includes(canonical)) {
        sports.push(canonical);
      }
    }
  }
  // '스크린골프'·'파크골프'만 언급했는데 '골프'가 중복 추가된 경우 정리
  if ((sports.includes('스크린골프') || sports.includes('파크골프')) && sports.includes('골프')) {
    const stripped = lower.replace(/스크린\s*골프|파크\s*골프/g, '');
    if (!stripped.includes('골프')) {
      sports.splice(sports.indexOf('골프'), 1);
    }
  }
  if (sports.includes('기구필라테스') && sports.includes('필라테스')) {
    const stripped = lower.replace(/기구\s*필라테스/g, '');
    if (!stripped.includes('필라테스')) {
      sports.splice(sports.indexOf('필라테스'), 1);
    }
  }

  // 3) 시간대 조건 추출
  const timePrefs = [];
  if (/(새벽|아침|출근\s*전|조조|0?6시|0?7시)/.test(lower)) timePrefs.push('EARLY_MORNING');
  if (/(오전|낮|주간|점심)/.test(lower)) timePrefs.push('DAYTIME');
  if (/(퇴근|저녁|야간|밤|18시|19시|20시|21시|22시)/.test(lower)) timePrefs.push('EVENING');
  if (/(주말|토요일|일요일|휴일)/.test(lower)) timePrefs.push('WEEKEND');

  // 4) 할인 조건 추출
  const discounts = [];
  for (const entry of DISCOUNT_ALIASES) {
    if (entry.matchTerms.some(term => lower.includes(term) || compact.includes(term.replace(/\s+/g, '')))) {
      discounts.push(entry);
    }
  }
  const wantsInstantDiscount = /(즉시\s*감면|자동\s*감면|바로\s*할인)/.test(lower);
  const wantsAnyDiscount = discounts.length > 0 || wantsInstantDiscount || /(할인|감면|혜택)/.test(lower);

  // 5) 이용 목적/편의시설 조건
  const intents = [];
  if (/(대관|코트|구장|빌리|빌릴|대여)/.test(lower)) intents.push('FACILITY');
  if (/(강좌|수강|레슨|배우|배울|배워|클래스|교실|입문|초보|강습)/.test(lower)) intents.push('PROGRAM');
  if (/(주차)/.test(lower)) intents.push('PARKING');
  if (/(실내)/.test(lower)) intents.push('INDOOR');
  if (/(야외|공원)/.test(lower)) intents.push('OUTDOOR');

  return {
    regions,
    sports,
    timePrefs,
    discounts: discounts.map(d => d.key),
    discountMatchers: discounts,
    wantsInstantDiscount,
    wantsAnyDiscount,
    intents,
  };
}

function parseOptionalCoords({ latitude, longitude, radiusKm }) {
  const hasLat = latitude !== undefined && latitude !== null && latitude !== '';
  const hasLng = longitude !== undefined && longitude !== null && longitude !== '';
  if (!hasLat && !hasLng) return null;

  const lat = Number(latitude);
  const lng = Number(longitude);
  const radius = radiusKm === undefined || radiusKm === null || radiusKm === '' ? 3 : Number(radiusKm);
  const fieldErrors = {};
  if (!Number.isFinite(lat) || Math.abs(lat) > 90) fieldErrors.latitude = '위도는 -90 ~ 90 사이 숫자여야 합니다.';
  if (!Number.isFinite(lng) || Math.abs(lng) > 180) fieldErrors.longitude = '경도는 -180 ~ 180 사이 숫자여야 합니다.';
  if (!Number.isFinite(radius) || radius <= 0 || radius > 50) fieldErrors.radiusKm = '반경은 0 초과 50km 이하 숫자여야 합니다.';
  if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
  return { latitude: lat, longitude: lng, radiusKm: radius };
}

function centerSupportsTimePref(center, programs, facilities, timePref) {
  const weekdayHours = String(center.weekday_hours || center.operating_hours || '');
  const weekendHours = String(center.weekend_hours || center.operating_hours || '');

  if (timePref === 'EARLY_MORNING') {
    if (/0?[567]:00/.test(weekdayHours)) return true;
    if (programs.some(p => String(p.start_time || '') <= '08:30:00')) return true;
    if (facilities.some(f => String(f.open_time || '') <= '07:00:00')) return true;
    return false;
  }
  if (timePref === 'EVENING') {
    if (/(21:00|22:00|23:00)/.test(weekdayHours)) return true;
    if (programs.some(p => String(p.start_time || '') >= '18:00:00')) return true;
    if (facilities.some(f => String(f.close_time || '') >= '21:00:00')) return true;
    return false;
  }
  if (timePref === 'WEEKEND') {
    if (weekendHours && !/휴무|미운영/.test(weekendHours)) return true;
    if (programs.some(p => p.weekdays.includes(0) || p.weekdays.includes(6))) return true;
    if (facilities.some(f => f.weekdays.includes(0) || f.weekdays.includes(6))) return true;
    return false;
  }
  if (timePref === 'DAYTIME') {
    if (programs.some(p => String(p.start_time || '') >= '09:00:00' && String(p.start_time || '') < '18:00:00')) return true;
    return Boolean(weekdayHours);
  }
  return false;
}

function scoreCandidate(candidate, parsed, hasCoords) {
  let score = 0;
  const matchedRegions = [];
  const matchedSports = [];
  const matchedDiscounts = [];
  const matchedTimes = [];

  const locationBlob = `${candidate.region} ${candidate.address} ${candidate.name}`;
  for (const reg of parsed.regions) {
    if (locationBlob.includes(reg)) {
      score += 38;
      matchedRegions.push(reg);
    }
  }

  for (const sp of parsed.sports) {
    if (candidate.sports.includes(sp)) {
      score += 26;
      matchedSports.push(sp);
    }
  }
  if (parsed.sports.length >= 2 && matchedSports.length === parsed.sports.length) {
    score += 22; // 요청한 다중 종목 모두 보유 가산점
  }

  if (parsed.discountMatchers.length > 0) {
    for (const matcher of parsed.discountMatchers) {
      const hit = candidate.discounts.some(d => {
        const text = `${d.targetGroup} ${d.details} ${d.requiredDocs}`;
        return matcher.dbTerms.some(term => text.includes(term));
      });
      if (hit) {
        score += 22;
        matchedDiscounts.push(matcher.key);
      }
    }
  } else if (parsed.wantsAnyDiscount && candidate.discounts.length > 0) {
    score += 12;
  }

  if (parsed.wantsInstantDiscount && candidate.discounts.some(d => d.isInstantDiscount)) {
    score += 12;
  }

  for (const tp of parsed.timePrefs) {
    if (centerSupportsTimePref(candidate._raw, candidate.programs, candidate.facilities, tp)) {
      score += 12;
      matchedTimes.push(tp);
    }
  }

  if (parsed.intents.includes('FACILITY') && candidate.facilities.length > 0) score += 10;
  if (parsed.intents.includes('PROGRAM') && candidate.programs.length > 0) score += 10;
  if (parsed.intents.includes('PARKING') && /주차/.test(`${candidate.facilitiesInfo} ${candidate.description}`)) score += 8;
  if (parsed.intents.includes('INDOOR') && /실내|체육관|수영장/.test(`${candidate.facilitiesInfo} ${candidate.description} ${candidate.name}`)) score += 6;
  if (parsed.intents.includes('OUTDOOR') && /야외|공원|운동장|테니스|축구/.test(`${candidate.facilitiesInfo} ${candidate.description} ${candidate.name}`)) score += 6;

  // 거리 가산점 (가까울수록 높은 점수)
  if (hasCoords && Number.isFinite(candidate.distanceKm)) {
    score += Math.max(0, 20 - candidate.distanceKm * 1.5);
  }

  return {
    score,
    matchedRegions,
    matchedSports,
    matchedDiscounts,
    matchedTimes,
  };
}

export async function fetchCandidateCenters(db, { parsed, coords }) {
  const distanceSelect = coords
    ? ', ST_Distance_Sphere(POINT(c.longitude, c.latitude), POINT(?, ?)) / 1000 AS distance_km'
    : ', NULL AS distance_km';
  const distanceSelectParams = coords ? [coords.longitude, coords.latitude] : [];

  async function queryCenterPool({ useRegion, useSports, useRadius }) {
    const where = [PUBLIC_CENTER_WHERE];
    const params = [];

    if (useRadius && coords) {
      where.push('c.latitude IS NOT NULL AND c.longitude IS NOT NULL');
      where.push('ST_Distance_Sphere(POINT(c.longitude, c.latitude), POINT(?, ?)) <= ?');
      params.push(coords.longitude, coords.latitude, coords.radiusKm * 1000);
    }

    if (useRegion && parsed.regions.length > 0) {
      const regClauses = parsed.regions.map(() => "(c.region LIKE ? OR c.address LIKE ? OR c.name LIKE ?)");
      where.push(`(${regClauses.join(' OR ')})`);
      for (const reg of parsed.regions) {
        const pattern = `%${reg}%`;
        params.push(pattern, pattern, pattern);
      }
    }

    if (useSports && parsed.sports.length > 0) {
      const spPlaceholders = parsed.sports.map(() => '?').join(',');
      where.push(`EXISTS (SELECT 1 FROM center_sport cs WHERE cs.center_id = c.id AND cs.sport IN (${spPlaceholders}))`);
      params.push(...parsed.sports);
    }

    const orderSql = coords ? 'distance_km ASC, c.name ASC' : 'c.name ASC';
    const [rows] = await db.query(
      `SELECT c.id, c.name, c.region, c.address, c.detail_address, c.latitude, c.longitude,
              c.description, c.facilities_info, c.operating_hours, c.weekday_hours, c.weekend_hours,
              c.holidays, c.discount_note, c.business_status,
              (SELECT a.contact FROM center_application a
                WHERE a.approved_center_id = c.id
                ORDER BY a.reviewed_at DESC, a.submitted_at DESC LIMIT 1) AS contact
              ${distanceSelect}
         FROM center c
        WHERE ${where.join(' AND ')}
        ORDER BY ${orderSql}
        LIMIT 80`,
      [...distanceSelectParams, ...params],
    );
    return rows;
  }

  // 점진적 완화 전략: 사용자가 명시한 지역이 있으면 지역 우선, 위치가 있으면 반경 우선
  let rows = [];
  let widenedScope = false;

  const hasRegions = parsed.regions.length > 0;
  const hasSports = parsed.sports.length > 0;
  const hasCoords = Boolean(coords);

  // 1차: 가장 구체적인 조건 (지역 + 종목 + 반경)
  // 단, 사용자가 명시한 지역명(예: "강남구")이 현재 좌표 반경 10km 밖일 수 있으므로
  // 지역명이 명시된 경우에는 지역+종목으로 먼저 찾고(좌표는 거리 표시·가산점으로만 활용),
  // 지역명이 없는 경우에만 반경 제한을 1차 필터로 적용!
  if (hasRegions) {
    rows = await queryCenterPool({ useRegion: true, useSports: hasSports, useRadius: false });
    if (rows.length < 3 && hasSports) {
      const regionOnly = await queryCenterPool({ useRegion: true, useSports: false, useRadius: false });
      const seen = new Set(rows.map(r => r.id));
      for (const r of regionOnly) {
        if (!seen.has(r.id)) {
          rows.push(r);
          seen.add(r.id);
        }
      }
      if (rows.length > 0) widenedScope = true;
    }
  } else if (hasCoords) {
    rows = await queryCenterPool({ useRegion: false, useSports: hasSports, useRadius: true });
    if (rows.length < 3 && hasSports) {
      const radiusOnly = await queryCenterPool({ useRegion: false, useSports: false, useRadius: true });
      const seen = new Set(rows.map(r => r.id));
      for (const r of radiusOnly) {
        if (!seen.has(r.id)) {
          rows.push(r);
          seen.add(r.id);
        }
      }
      if (rows.length > 0) widenedScope = true;
    }
  } else if (hasSports) {
    rows = await queryCenterPool({ useRegion: false, useSports: true, useRadius: false });
  }

  // 2차 폴백: 위 조건에서 결과가 너무 적으면(0~2건) 전체 공개 센터 풀에서 최선 후보 보충
  if (rows.length < 3) {
    const fallbackRows = await queryCenterPool({ useRegion: false, useSports: false, useRadius: false });
    const seen = new Set(rows.map(r => r.id));
    for (const r of fallbackRows) {
      if (!seen.has(r.id)) {
        rows.push(r);
        seen.add(r.id);
      }
    }
    if (rows.length > 0 && (hasRegions || hasSports || hasCoords)) widenedScope = true;
  }

  if (rows.length === 0) return { candidates: [], widenedScope };

  const centerIds = rows.map(r => r.id);
  const placeholders = centerIds.map(() => '?').join(',');

  // 연관 테이블 4종 일괄 조회 (N+1 방지)
  const [sportRows] = await db.query(
    `SELECT center_id, sport FROM center_sport WHERE center_id IN (${placeholders}) ORDER BY sport ASC`,
    centerIds,
  );
  const [discountRows] = await db.query(
    `SELECT center_id, target_group, discount_rate, required_docs, is_instant_discount, details
       FROM center_discounts
      WHERE center_id IN (${placeholders})
      ORDER BY display_order ASC, id ASC`,
    centerIds,
  );
  const [facilityRows] = await db.query(
    `SELECT f.id, f.center_id, f.name, f.type, f.open_time, f.close_time, f.hourly_fee,
            (SELECT GROUP_CONCAT(fw.weekday ORDER BY fw.weekday SEPARATOR ',')
               FROM facility_weekday fw WHERE fw.facility_id = f.id) AS weekdays
       FROM facility f
      WHERE f.center_id IN (${placeholders})
        AND f.visibility = 'PUBLIC' AND f.restricted = FALSE AND f.deleted_at IS NULL
      ORDER BY f.name ASC`,
    centerIds,
  );
  const [programRows] = await db.query(
    `SELECT p.id, p.center_id, p.name, p.sport, p.fee, p.start_time, p.end_time, p.capacity,
            (SELECT GROUP_CONCAT(pw.weekday ORDER BY pw.weekday SEPARATOR ',')
               FROM program_weekday pw WHERE pw.program_id = p.id) AS weekdays
       FROM program p
      WHERE p.center_id IN (${placeholders})
        AND p.visibility = 'PUBLIC' AND p.restricted = FALSE AND p.deleted_at IS NULL
      ORDER BY p.start_time ASC, p.name ASC`,
    centerIds,
  );

  const sportsByCenter = new Map();
  for (const r of sportRows) {
    if (!sportsByCenter.has(r.center_id)) sportsByCenter.set(r.center_id, []);
    sportsByCenter.get(r.center_id).push(r.sport);
  }
  const discountsByCenter = new Map();
  for (const r of discountRows) {
    if (!discountsByCenter.has(r.center_id)) discountsByCenter.set(r.center_id, []);
    discountsByCenter.get(r.center_id).push({
      targetGroup: r.target_group,
      discountRate: r.discount_rate,
      requiredDocs: r.required_docs ?? '',
      isInstantDiscount: Boolean(r.is_instant_discount),
      details: r.details ?? '',
    });
  }
  const parseWeekdays = (str) => (str ? String(str).split(',').map(Number).filter(Number.isInteger) : []);
  const facilitiesByCenter = new Map();
  for (const r of facilityRows) {
    if (!facilitiesByCenter.has(r.center_id)) facilitiesByCenter.set(r.center_id, []);
    facilitiesByCenter.get(r.center_id).push({
      id: r.id,
      name: r.name,
      type: r.type,
      openTime: String(r.open_time || '').slice(0, 5),
      closeTime: String(r.close_time || '').slice(0, 5),
      hourlyFee: Number(r.hourly_fee ?? 0),
      weekdays: parseWeekdays(r.weekdays),
    });
  }
  const programsByCenter = new Map();
  for (const r of programRows) {
    if (!programsByCenter.has(r.center_id)) programsByCenter.set(r.center_id, []);
    programsByCenter.get(r.center_id).push({
      id: r.id,
      name: r.name,
      sport: r.sport,
      fee: Number(r.fee ?? 0),
      startTime: String(r.start_time || '').slice(0, 5),
      endTime: String(r.end_time || '').slice(0, 5),
      capacity: Number(r.capacity ?? 0),
      weekdays: parseWeekdays(r.weekdays),
    });
  }

  const enriched = rows.map(row => {
    const candidate = {
      centerId: row.id,
      name: row.name,
      region: row.region || '',
      address: row.address || '',
      detailAddress: row.detail_address || '',
      latitude: row.latitude !== null ? Number(row.latitude) : null,
      longitude: row.longitude !== null ? Number(row.longitude) : null,
      distanceKm: row.distance_km !== null && row.distance_km !== undefined ? Number(Number(row.distance_km).toFixed(2)) : null,
      description: row.description || '',
      facilitiesInfo: row.facilities_info || '',
      operatingHours: row.operating_hours || '',
      weekdayHours: row.weekday_hours || '',
      weekendHours: row.weekend_hours || '',
      holidays: row.holidays || '',
      discountNote: row.discount_note || '',
      contact: row.contact || '',
      businessStatus: row.business_status || 'OPEN',
      sports: sportsByCenter.get(row.id) || [],
      discounts: discountsByCenter.get(row.id) || [],
      facilities: facilitiesByCenter.get(row.id) || [],
      programs: programsByCenter.get(row.id) || [],
      _raw: row,
    };
    const scoring = scoreCandidate(candidate, parsed, hasCoords);
    return { ...candidate, _score: scoring.score, _matches: scoring };
  });

  enriched.sort((a, b) => {
    if (b._score !== a._score) return b._score - a._score;
    if (a.distanceKm !== null && b.distanceKm !== null && a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    return a.name.localeCompare(b.name, 'ko');
  });

  return {
    candidates: enriched.slice(0, MAX_CANDIDATES_FOR_AI),
    widenedScope,
  };
}

// ── 2차 Gemini 추론·추천 이유 생성 (요청당 최대 1회) ─────────────────
const RECOMMEND_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING' },
    recommendations: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          centerId: { type: 'STRING' },
          reason: { type: 'STRING' },
          matchedTags: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
        },
        required: ['centerId', 'reason', 'matchedTags'],
      },
    },
  },
  required: ['summary', 'recommendations'],
};

function compactCandidateForPrompt(c) {
  return {
    centerId: c.centerId,
    name: c.name,
    region: c.region,
    address: c.address,
    distanceKm: c.distanceKm,
    operatingHours: c.operatingHours,
    holidays: c.holidays,
    sports: c.sports,
    discounts: c.discounts.map(d => `${d.targetGroup}(${d.discountRate}${d.isInstantDiscount ? ',즉시감면' : ''})`),
    programs: c.programs.slice(0, 6).map(p => `${p.name}[${p.sport},${p.startTime}~${p.endTime}]`),
    facilities: c.facilities.slice(0, 5).map(f => `${f.name}[${f.type},${f.openTime}~${f.closeTime}]`),
    facilitiesInfo: c.facilitiesInfo.slice(0, 180),
  };
}

function buildRecommendPrompt({ query, parsed, candidates, widenedScope }) {
  const payload = candidates.map(compactCandidateForPrompt);
  return [
    '당신은 대한민국 스포츠센터 통합 예약 플랫폼 PLAYON의 친절하고 정확한 AI 센터 추천 큐레이터입니다.',
    '',
    '[엄격한 규칙 — 환각 금지]',
    '1. 반드시 아래 [후보 센터 목록]에 존재하는 centerId 중에서만 가장 적합한 1~5개 센터를 선별해 순위대로 반환하세요.',
    '2. 후보 목록에 없는 centerId, 종목, 감면율, 운영시간, 시설명은 절대 지어내지 마세요.',
    '3. 각 센터의 reason(1~2문장)은 실제 후보 데이터에 있는 종목·운영시간·할인·대관/강좌·거리 근거를 들어 구체적으로 한국어로 작성하세요.',
    '4. matchedTags는 해당 센터가 사용자 요청과 일치하는 핵심 키워드 2~4개의 짧은 태그(예: "영등포구", "수영·헬스", "평일 22시까지", "다둥이 30% 감면")로 작성하세요.',
    '5. summary는 전체 추천 결과를 요약하는 친절한 한국어 1~2문장으로 작성하세요. 일부 조건이 완벽히 일치하지 않아 인접 후보를 포함했다면 솔직히 안내하세요.',
    '',
    `[사용자 요청] ${query}`,
    `[추출된 조건] 지역=${parsed.regions.join(', ') || '미지정'} / 종목=${parsed.sports.join(', ') || '미지정'} / 시간대=${parsed.timePrefs.join(', ') || '미지정'} / 할인=${parsed.discounts.join(', ') || (parsed.wantsAnyDiscount ? '할인 전반' : '미지정')} / 목적=${parsed.intents.join(', ') || '미지정'}${widenedScope ? ' (일부 조건을 완화해 후보를 보충함)' : ''}`,
    `[후보 센터 목록 (${payload.length}곳)]`,
    JSON.stringify(payload),
  ].join('\n');
}

function toPublicRecommendation(candidate, { rank, reason, matchedTags }) {
  return {
    rank,
    centerId: candidate.centerId,
    name: candidate.name,
    region: candidate.region,
    address: candidate.address,
    detailAddress: candidate.detailAddress,
    latitude: candidate.latitude,
    longitude: candidate.longitude,
    distanceKm: candidate.distanceKm,
    operatingHours: candidate.operatingHours,
    weekdayHours: candidate.weekdayHours,
    weekendHours: candidate.weekendHours,
    holidays: candidate.holidays,
    contact: candidate.contact,
    businessStatus: candidate.businessStatus,
    sports: candidate.sports,
    discounts: candidate.discounts.slice(0, 5),
    programs: candidate.programs.slice(0, 4).map(p => ({
      id: p.id,
      name: p.name,
      sport: p.sport,
      startTime: p.startTime,
      endTime: p.endTime,
      fee: p.fee,
    })),
    facilities: candidate.facilities.slice(0, 4).map(f => ({
      id: f.id,
      name: f.name,
      type: f.type,
      openTime: f.openTime,
      closeTime: f.closeTime,
      hourlyFee: f.hourlyFee,
    })),
    reason,
    matchedTags,
  };
}

function buildFallbackReason(candidate, parsed) {
  const parts = [];
  if (candidate._matches.matchedRegions.length) {
    parts.push(`${candidate._matches.matchedRegions.join('·')} 지역에 위치`);
  }
  if (candidate._matches.matchedSports.length) {
    parts.push(`${candidate._matches.matchedSports.join('·')} 종목 운영`);
  } else if (candidate.sports.length) {
    parts.push(`${candidate.sports.slice(0, 4).join('·')} 종목 제공`);
  }
  if (candidate._matches.matchedDiscounts.length) {
    parts.push(`${candidate._matches.matchedDiscounts.join('·')} 감면 혜택 지원`);
  } else if (parsed.wantsAnyDiscount && candidate.discounts.length) {
    parts.push(`공공 감면 혜택 ${candidate.discounts.length}종 제공`);
  }
  if (candidate.operatingHours) {
    parts.push(`운영시간 ${candidate.operatingHours}`);
  }
  return parts.length ? `${parts.join(', ')}하는 센터입니다.` : '요청 조건과 가장 근접한 등록 공공 체육시설입니다.';
}

function buildFallbackTags(candidate) {
  const tags = [];
  if (candidate._matches.matchedRegions[0]) tags.push(candidate._matches.matchedRegions[0]);
  else if (candidate.region) tags.push(candidate.region.split(' ').slice(-1)[0]);
  for (const sp of candidate._matches.matchedSports.slice(0, 2)) tags.push(sp);
  for (const d of candidate._matches.matchedDiscounts.slice(0, 1)) tags.push(d);
  if (candidate.distanceKm !== null) tags.push(`${candidate.distanceKm}km`);
  return tags.slice(0, 4);
}

export function createAiRecommendService({
  apiKey = '',
  model = DEFAULT_GEMINI_MODEL,
  useVertexAi = false,
  generateContent = null,
} = {}) {
  const gemini = createGeminiClient({ apiKey, model, useVertexAi, generateContent });

  async function recommendCenters(db, { query, latitude, longitude, radiusKm } = {}) {
    const trimmedQuery = typeof query === 'string' ? query.trim() : '';
    if (trimmedQuery.length < 2) {
      throw errors.validation({ query: '원하시는 지역, 운동 종목, 시간대나 할인 조건을 2자 이상 입력해 주세요.' });
    }
    if (trimmedQuery.length > 300) {
      throw errors.validation({ query: '추천 질문은 300자 이내로 입력해 주세요.' });
    }

    const coords = parseOptionalCoords({ latitude, longitude, radiusKm });

    // API 키 미설정 시 DB 조회 전 즉시 503 안내
    gemini.ensureConfigured();

    // 1단계: Node.js 조건 파싱 + MySQL 후보 센터 필터링 (Gemini 호출 0회)
    const parsed = parseNaturalQuery(trimmedQuery);
    const { candidates, widenedScope } = await fetchCandidateCenters(db, { parsed, coords });

    const publicParsedFilters = {
      regions: parsed.regions,
      sports: parsed.sports,
      timePrefs: parsed.timePrefs,
      discounts: parsed.discounts,
      wantsInstantDiscount: parsed.wantsInstantDiscount,
      intents: parsed.intents,
      radiusKm: coords ? coords.radiusKm : null,
    };

    if (candidates.length === 0) {
      return {
        query: trimmedQuery,
        parsedFilters: publicParsedFilters,
        summary: '현재 등록된 공개 체육센터 중 조건에 맞는 후보를 찾지 못했습니다. 조건을 조금 넓혀 다시 질문해 보세요.',
        recommendations: [],
        candidateCount: 0,
        isFallback: false,
      };
    }

    // 2단계: Gemini 단일 호출(최대 1회)로 상위 후보 선별 및 추천 이유 생성
    // 네트워크·429·모델 오류·JSON 파싱 실패 시에도 1단계 MySQL 상위 후보로 안전 폴백(isFallback: true)
    const prompt = buildRecommendPrompt({ query: trimmedQuery, parsed, candidates, widenedScope });
    let aiData = null;
    let isFallback = false;
    let fallbackReason = '';

    try {
      const result = await gemini.generateJson({
        contents: prompt,
        responseSchema: RECOMMEND_RESPONSE_SCHEMA,
        temperature: 0.2,
        stage: 'recommend-centers',
        defaultErrorMessage: 'AI 추천 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
      });
      aiData = result.parsed;
      if (!aiData) {
        isFallback = true;
        fallbackReason = 'AI 응답 형식을 해석하지 못해 조건 일치도 기준 추천 결과를 안내합니다.';
      }
    } catch (err) {
      isFallback = true;
      fallbackReason = err?.status === 429 || err?.code === 'AI_QUOTA_EXCEEDED'
        ? '현재 AI 무료 호출 한도(토큰)를 일시적으로 초과하여 조건 일치도 기준으로 추천 결과를 먼저 안내해 드립니다.'
        : 'AI 응답이 일시적으로 지연되어 실제 등록 데이터 조건 일치도 기준으로 추천 결과를 안내해 드립니다.';
    }

    // 3단계: 환각 원천 차단 — 실제 DB 후보 Map에 존재하는 centerId만 허용 및 실데이터 매핑
    const candidateById = new Map(candidates.map(c => [c.centerId, c]));
    const rawRecs = Array.isArray(aiData?.recommendations) ? aiData.recommendations : [];
    const verified = [];
    const seenIds = new Set();

    for (const item of rawRecs) {
      if (!item || typeof item !== 'object') continue;
      const cid = typeof item.centerId === 'string' ? item.centerId.trim() : '';
      if (!cid || seenIds.has(cid)) continue;
      const realCenter = candidateById.get(cid);
      if (!realCenter) continue; // 환각 centerId 즉시 폐기

      seenIds.add(cid);
      const reason = typeof item.reason === 'string' && item.reason.trim()
        ? item.reason.trim().slice(0, 400)
        : buildFallbackReason(realCenter, parsed);
      const matchedTags = Array.isArray(item.matchedTags)
        ? item.matchedTags.map(t => String(t || '').trim().slice(0, 30)).filter(Boolean).slice(0, 5)
        : buildFallbackTags(realCenter);

      verified.push(toPublicRecommendation(realCenter, {
        rank: verified.length + 1,
        reason,
        matchedTags: matchedTags.length ? matchedTags : buildFallbackTags(realCenter),
      }));
      if (verified.length >= MAX_RECOMMENDATIONS) break;
    }

    // Gemini 호출 실패 또는 유효 centerId 0건일 때 1단계 MySQL 상위 후보로 안전 복구
    if (verified.length === 0) {
      isFallback = true;
      for (const fallbackCenter of candidates.slice(0, 4)) {
        verified.push(toPublicRecommendation(fallbackCenter, {
          rank: verified.length + 1,
          reason: buildFallbackReason(fallbackCenter, parsed),
          matchedTags: buildFallbackTags(fallbackCenter),
        }));
      }
    }

    const summary = !isFallback && typeof aiData?.summary === 'string' && aiData.summary.trim()
      ? aiData.summary.trim().slice(0, 400)
      : fallbackReason || `입력하신 조건에 가장 잘 맞는 스포츠센터 ${verified.length}곳을 실제 등록 데이터 기준으로 선별했습니다.`;

    return {
      query: trimmedQuery,
      parsedFilters: publicParsedFilters,
      summary,
      recommendations: verified,
      candidateCount: candidates.length,
      isFallback,
      ...(fallbackReason ? { fallbackReason } : {}),
    };
  }

  return {
    recommendCenters,
  };
}
