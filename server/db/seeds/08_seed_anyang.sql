-- =====================================================================
-- PLAYON 추가 시드 데이터: 경기도 안양시 (안양도시공사 운영) = 총 7곳
-- - 기존 서울 25개 구(154곳) 및 시연용 빈 센터 2곳(seed-gr-10, seed-gr-11)은
--   일절 수정하지 않고, 신규 안양시 7곳만 안전하게 추가합니다.
-- - 모든 구문에 INSERT IGNORE를 적용해 중복 실행해도 오류가 발생하지 않습니다(멱등).
-- - 운영자: 전 센터 'demo-operator' (ACTIVE) 연결, 승인 완료(APPROVED) / 공개(ACTIVE, OPEN).
-- - 고정 ID 규칙:
--     · 안양시 동안구(3)·만안구(4): seed-ay-01 ~ seed-ay-07
-- =====================================================================
SET NAMES utf8mb4;
START TRANSACTION;

-- ---------------------------------------------------------------------
-- 1. 센터 7곳 (안양시 동안구 3 · 만안구 4) + discount_note 포함
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center (
  id, name, region, address, detail_address, latitude, longitude,
  description, facilities_info, operating_hours, weekday_hours, weekend_hours, holidays, discount_note,
  approval_status, operation_status, business_status
) VALUES
(
  'seed-ay-01',
  '안양종합운동장 체육시설',
  '경기도 안양시 동안구',
  '경기도 안양시 동안구 평촌대로 389',
  '비산동 안양종합운동장 (수영장·빙상장·실내체육관·주경기장)',
  37.4051410, 126.9477990,
  '안양도시공사를 대표하는 대규모 종합 스포츠 단지로 50m 10레인 공인 실내 수영장, 국제규격 빙상장, 실내 농구·배구 체육관, 축구장 및 헬스장을 운영합니다.',
  '50m 10레인 공인 수영장, 국제규격 실내 빙상장, 다목적 실내체육관(농구·배구), 주·보조 축구장, 피트니스 헬스장 및 대형 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매월 첫째·셋째 일요일, 법정공휴일',
  '• 안양도시공사 감면 기준에 따라 중복 할인은 불가하며 최대 감면율 1개만 적용됩니다.\n• 현장 결제 시 신분증과 감면 증빙서류를 안내데스크에 제시해 주세요.',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-ay-02',
  '호계체육관',
  '경기도 안양시 동안구',
  '경기도 안양시 동안구 귀인로80번길 52',
  '호계동 호계체육관 (볼링·배드민턴·탁구·라지볼)',
  37.3802280, 126.9469130,
  '평촌·호계 생활권의 대표 실내 생활체육 거점 시설로 공인 볼링장, 쾌적한 실내 배드민턴장, 전용 탁구장 및 어르신·초보자에게 인기 높은 라지볼 전용 구장을 운영합니다.',
  '공인 규격 볼링장, 실내 배드민턴 전용 코트, 규격 탁구장·라지볼장, 관람석, 탈의·샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00',
  '06:00 ~ 22:00',
  '07:00 ~ 21:00',
  '매월 첫째·셋째 일요일, 설·추석 연휴',
  '• 종목별 실내 전용화(볼링화·배드민턴화·탁구화) 착용이 필수입니다.\n• 안양시 공공 감면 혜택은 증빙서류 확인 후 현장 결제 시 적용됩니다.',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-ay-03',
  '호계복합청사 체육시설',
  '경기도 안양시 동안구',
  '경기도 안양시 동안구 경수대로 504',
  '호계동 호계복합청사 스포츠센터',
  37.3676820, 126.9587960,
  '호계3동 행정복지센터와 함께 조성된 최신 복합 스포츠센터로 25m 5레인 실내 수영장, 스쿼시 코트 및 최신 웨이트·유산소 헬스장을 갖추고 있습니다.',
  '25m 5레인 실내 수영장, 규격 스쿼시 코트, 최신 피트니스 헬스장, 다목적 스트레칭실, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매월 첫째·셋째 일요일, 법정공휴일',
  '• 모든 감면은 중복 적용 불가하며 가임여성 10% 감면은 수영 정규 강좌 등록 시 적용됩니다.\n• 즉시감면(O) 항목은 최초 1회 증빙 등록 후 재등록 시 간편 적용됩니다.',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-ay-04',
  '호현복합청사 체육시설',
  '경기도 안양시 만안구',
  '경기도 안양시 만안구 박달로 470',
  '박달동 호현복합청사 스포츠센터',
  37.4019570, 126.9047060,
  '박달동 주민의 건강 증진을 위해 건립된 생활밀착형 복합 체육시설로 실내 수영장, 배드민턴 체육관, 옥상 풋살장 및 헬스장을 운영합니다.',
  '25m 실내 수영장, 실내 배드민턴 체육관, 옥상 인조잔디 풋살장, 웨이트·유산소 헬스장, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매월 첫째·셋째 일요일, 법정공휴일',
  '• 안양도시공사 감면 기준에 따라 중복 할인은 불가하며 최대 감면율 1종만 적용됩니다.\n• 이용 요금은 센터 방문 시 현장 결제로 진행됩니다.',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-ay-05',
  '석수체육공원',
  '경기도 안양시 만안구',
  '경기도 안양시 만안구 안양로 595',
  '석수동 석수체육공원 (야구·축구·풋살·배드민턴·농구)',
  37.4227810, 126.9012590,
  '안양천 수변과 맞닿은 만안구 대표 대규모 야외 체육공원으로 사회인 야구장, 인조잔디 축구장, 풋살장, 배드민턴장 및 야외 농구코트를 갖추고 있습니다.',
  '정규 야외 야구장, 인조잔디 축구장, 야외 풋살장, 배드민턴 코트, 야외 농구코트, 야간 조명 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '우천 시 및 경기장 정비일',
  '• 야외 체육공원 특성상 우천·기상특보 시 안전을 위해 이용이 제한될 수 있습니다.\n• 감면 혜택은 증빙서류 제시 후 현장 결제 시 반영됩니다.',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-ay-06',
  '안양새물공원 체육시설',
  '경기도 안양시 만안구',
  '경기도 안양시 만안구 석천로 1',
  '박달동 안양새물공원 (클라이밍·파크골프·테니스)',
  37.4169920, 126.8907050,
  '하수처리장 지하화 상부에 조성된 친환경 생태 체육공원으로 인공암벽 클라이밍장, 쾌적한 파크골프장 및 야외 테니스코트를 즐길 수 있습니다.',
  '국제규격 인공암벽장(클라이밍·암벽등반), 친환경 파크골프장, 야외 테니스코트, 야간 조명, 휴게 쉼터 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '우천 시 및 시설 안전점검일',
  '• 인공암벽장 이용 시 안전벨트·암벽화 착용 및 안전 수칙 준수가 필수입니다.\n• 공공 감면 혜택은 증빙서류 확인 후 현장 결제 시 적용됩니다.',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-ay-07',
  '안양시·경인교대 생활체육시설',
  '경기도 안양시 만안구',
  '경기도 안양시 만안구 삼막로 155',
  '석수동 경인교대 경기캠퍼스 생활체육시설',
  37.4336451, 126.9173336,
  '안양시와 경인교육대학교가 협력해 지역 주민에게 개방 운영하는 생활체육 단지로 정규 인조잔디 축구장, 우레탄 육상 트랙, 야외 농구장 및 족구장을 갖추고 있습니다.',
  '정규 인조잔디 축구장, 400m 우레탄 육상 트랙, 야외 농구코트, 전용 족구장, 야간 조명 및 캠퍼스 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '대학 주요 학사일정 및 우천 시',
  '• 대학 캠퍼스 내 시설로 금연·금주 및 차량 서행 수칙을 준수해 주세요.\n• 안양시 공공 감면 혜택은 증빙서류 확인 후 현장 결제 시 적용됩니다.',
  'APPROVED', 'ACTIVE', 'OPEN'
);

-- ---------------------------------------------------------------------
-- 2. 센터별 제공 종목 (center_sport — 총 29건)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center_sport (center_id, sport) VALUES
('seed-ay-01', '수영'), ('seed-ay-01', '빙상'), ('seed-ay-01', '농구'), ('seed-ay-01', '배구'), ('seed-ay-01', '축구'), ('seed-ay-01', '헬스'),
('seed-ay-02', '볼링'), ('seed-ay-02', '배드민턴'), ('seed-ay-02', '탁구'), ('seed-ay-02', '라지볼'),
('seed-ay-03', '수영'), ('seed-ay-03', '스쿼시'), ('seed-ay-03', '헬스'),
('seed-ay-04', '수영'), ('seed-ay-04', '배드민턴'), ('seed-ay-04', '풋살'), ('seed-ay-04', '헬스'),
('seed-ay-05', '야구'), ('seed-ay-05', '축구'), ('seed-ay-05', '풋살'), ('seed-ay-05', '배드민턴'), ('seed-ay-05', '농구'),
('seed-ay-06', '클라이밍'), ('seed-ay-06', '파크골프'), ('seed-ay-06', '테니스'),
('seed-ay-07', '축구'), ('seed-ay-07', '육상'), ('seed-ay-07', '농구'), ('seed-ay-07', '족구');

-- ---------------------------------------------------------------------
-- 3. 센터 운영자 연결 (7개 센터 모두 demo-operator 소유, ACTIVE)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center_operator (id, user_id, center_id, membership_status, granted_by) VALUES
('op-seed-ay-01', 'demo-operator', 'seed-ay-01', 'ACTIVE', 'demo-admin'),
('op-seed-ay-02', 'demo-operator', 'seed-ay-02', 'ACTIVE', 'demo-admin'),
('op-seed-ay-03', 'demo-operator', 'seed-ay-03', 'ACTIVE', 'demo-admin'),
('op-seed-ay-04', 'demo-operator', 'seed-ay-04', 'ACTIVE', 'demo-admin'),
('op-seed-ay-05', 'demo-operator', 'seed-ay-05', 'ACTIVE', 'demo-admin'),
('op-seed-ay-06', 'demo-operator', 'seed-ay-06', 'ACTIVE', 'demo-admin'),
('op-seed-ay-07', 'demo-operator', 'seed-ay-07', 'ACTIVE', 'demo-admin');

-- ---------------------------------------------------------------------
-- 4. 승인 완료된 센터 등록 신청 이력 (상세 API 공식 연락처 contact 연계용 — 7건)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center_application (
  id, owner_id, proposed_name, proposed_region, proposed_address, proposed_detail_address,
  proposed_latitude, proposed_longitude, proposed_sports, proposed_description, proposed_facilities_info,
  proposed_operating_hours, proposed_weekday_hours, proposed_weekend_hours, proposed_holidays,
  representative_name, contact, approval_status, reviewed_by, reviewed_at, approved_center_id
) VALUES
(
  'app-seed-ay-01', 'demo-operator', '안양종합운동장 체육시설', '경기도 안양시 동안구',
  '경기도 안양시 동안구 평촌대로 389', '비산동 안양종합운동장 (수영장·빙상장·실내체육관·주경기장)',
  37.4051410, 126.9477990, JSON_ARRAY('수영','빙상','농구','배구','축구','헬스'),
  '안양도시공사를 대표하는 대규모 종합 스포츠 단지로 50m 10레인 공인 실내 수영장, 국제규격 빙상장, 실내 농구·배구 체육관, 축구장 및 헬스장을 운영합니다.',
  '50m 10레인 공인 수영장, 국제규격 실내 빙상장, 다목적 실내체육관(농구·배구), 주·보조 축구장, 피트니스 헬스장 및 대형 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매월 첫째·셋째 일요일, 법정공휴일',
  '안양도시공사', '031-389-5234', 'APPROVED', 'demo-admin', NOW(3), 'seed-ay-01'
),
(
  'app-seed-ay-02', 'demo-operator', '호계체육관', '경기도 안양시 동안구',
  '경기도 안양시 동안구 귀인로80번길 52', '호계동 호계체육관 (볼링·배드민턴·탁구·라지볼)',
  37.3802280, 126.9469130, JSON_ARRAY('볼링','배드민턴','탁구','라지볼'),
  '평촌·호계 생활권의 대표 실내 생활체육 거점 시설로 공인 볼링장, 쾌적한 실내 배드민턴장, 전용 탁구장 및 어르신·초보자에게 인기 높은 라지볼 전용 구장을 운영합니다.',
  '공인 규격 볼링장, 실내 배드민턴 전용 코트, 규격 탁구장·라지볼장, 관람석, 탈의·샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00', '06:00 ~ 22:00', '07:00 ~ 21:00', '매월 첫째·셋째 일요일, 설·추석 연휴',
  '안양도시공사', '031-389-5382', 'APPROVED', 'demo-admin', NOW(3), 'seed-ay-02'
),
(
  'app-seed-ay-03', 'demo-operator', '호계복합청사 체육시설', '경기도 안양시 동안구',
  '경기도 안양시 동안구 경수대로 504', '호계동 호계복합청사 스포츠센터',
  37.3676820, 126.9587960, JSON_ARRAY('수영','스쿼시','헬스'),
  '호계3동 행정복지센터와 함께 조성된 최신 복합 스포츠센터로 25m 5레인 실내 수영장, 스쿼시 코트 및 최신 웨이트·유산소 헬스장을 갖추고 있습니다.',
  '25m 5레인 실내 수영장, 규격 스쿼시 코트, 최신 피트니스 헬스장, 다목적 스트레칭실, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매월 첫째·셋째 일요일, 법정공휴일',
  '안양도시공사', '031-400-7860', 'APPROVED', 'demo-admin', NOW(3), 'seed-ay-03'
),
(
  'app-seed-ay-04', 'demo-operator', '호현복합청사 체육시설', '경기도 안양시 만안구',
  '경기도 안양시 만안구 박달로 470', '박달동 호현복합청사 스포츠센터',
  37.4019570, 126.9047060, JSON_ARRAY('수영','배드민턴','풋살','헬스'),
  '박달동 주민의 건강 증진을 위해 건립된 생활밀착형 복합 체육시설로 실내 수영장, 배드민턴 체육관, 옥상 풋살장 및 헬스장을 운영합니다.',
  '25m 실내 수영장, 실내 배드민턴 체육관, 옥상 인조잔디 풋살장, 웨이트·유산소 헬스장, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매월 첫째·셋째 일요일, 법정공휴일',
  '안양도시공사', '031-400-7887', 'APPROVED', 'demo-admin', NOW(3), 'seed-ay-04'
),
(
  'app-seed-ay-05', 'demo-operator', '석수체육공원', '경기도 안양시 만안구',
  '경기도 안양시 만안구 안양로 595', '석수동 석수체육공원 (야구·축구·풋살·배드민턴·농구)',
  37.4227810, 126.9012590, JSON_ARRAY('야구','축구','풋살','배드민턴','농구'),
  '안양천 수변과 맞닿은 만안구 대표 대규모 야외 체육공원으로 사회인 야구장, 인조잔디 축구장, 풋살장, 배드민턴장 및 야외 농구코트를 갖추고 있습니다.',
  '정규 야외 야구장, 인조잔디 축구장, 야외 풋살장, 배드민턴 코트, 야외 농구코트, 야간 조명 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00', '06:00 ~ 22:00', '06:00 ~ 22:00', '우천 시 및 경기장 정비일',
  '안양도시공사', '031-389-5287', 'APPROVED', 'demo-admin', NOW(3), 'seed-ay-05'
),
(
  'app-seed-ay-06', 'demo-operator', '안양새물공원 체육시설', '경기도 안양시 만안구',
  '경기도 안양시 만안구 석천로 1', '박달동 안양새물공원 (클라이밍·파크골프·테니스)',
  37.4169920, 126.8907050, JSON_ARRAY('클라이밍','파크골프','테니스'),
  '하수처리장 지하화 상부에 조성된 친환경 생태 체육공원으로 인공암벽 클라이밍장, 쾌적한 파크골프장 및 야외 테니스코트를 즐길 수 있습니다.',
  '국제규격 인공암벽장(클라이밍·암벽등반), 친환경 파크골프장, 야외 테니스코트, 야간 조명, 휴게 쉼터 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00', '06:00 ~ 22:00', '06:00 ~ 22:00', '우천 시 및 시설 안전점검일',
  '안양도시공사', '031-389-5375', 'APPROVED', 'demo-admin', NOW(3), 'seed-ay-06'
),
(
  'app-seed-ay-07', 'demo-operator', '안양시·경인교대 생활체육시설', '경기도 안양시 만안구',
  '경기도 안양시 만안구 삼막로 155', '석수동 경인교대 경기캠퍼스 생활체육시설',
  37.4336451, 126.9173336, JSON_ARRAY('축구','육상','농구','족구'),
  '안양시와 경인교육대학교가 협력해 지역 주민에게 개방 운영하는 생활체육 단지로 정규 인조잔디 축구장, 우레탄 육상 트랙, 야외 농구장 및 족구장을 갖추고 있습니다.',
  '정규 인조잔디 축구장, 400m 우레탄 육상 트랙, 야외 농구코트, 전용 족구장, 야간 조명 및 캠퍼스 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00', '06:00 ~ 22:00', '06:00 ~ 22:00', '대학 주요 학사일정 및 우천 시',
  '안양도시공사', '031-400-7845', 'APPROVED', 'demo-admin', NOW(3), 'seed-ay-07'
);

-- ---------------------------------------------------------------------
-- 5. 대관 가능 시설 (facility — 총 19개)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO facility (
  id, center_id, name, type, description, rules, location, max_capacity,
  open_time, close_time, slot_minutes, hourly_fee,
  visibility, booking_control, restricted, created_by, updated_by
) VALUES
('fac-ay-01-a', 'seed-ay-01', '안양종합운동장 실내체육관 (농구·배구)', '다목적체육관',
 '프로 경기 규격 마루와 관람석을 갖춘 안양종합운동장 실내 주체육관입니다.',
 '논마킹 실내 전용화 필수, 음식물 반입 금지',
 '종합운동장 실내체육관', 30, '09:00:00', '21:00:00', 60, 42000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-ay-01-b', 'seed-ay-01', '안양종합운동장 실내 빙상장 (단체 대관)', '빙상장',
 '국제규격 링크를 갖춘 안양종합운동장 실내 빙상장 동호회·단체 대관 공간입니다.',
 '헬멧·장갑 착용 필수, 안전요원 지시 준수',
 '종합운동장 빙상장 본관', 30, '09:00:00', '21:00:00', 60, 65000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-ay-01-c', 'seed-ay-01', '안양종합운동장 보조 인조잔디 축구장', '축구장',
 '조기축구회 및 생활체육 리그전에 최적화된 종합운동장 보조 축구장입니다.',
 '인조잔디용 축구화 착용(쇠징 금지), 흡연·취사 금지',
 '종합운동장 보조경기장', 28, '06:00:00', '22:00:00', 120, 50000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-ay-02-a', 'seed-ay-02', '호계체육관 공인 볼링장 (단체 레인)', '볼링장',
 '자동 스코어 설비와 쾌적한 공인 레인을 갖춘 호계체육관 볼링장입니다.',
 '볼링화 착용 필수(현장 대여 가능), 파울라인 준수',
 '호계체육관 1층 볼링장', 16, '07:00:00', '21:00:00', 60, 26000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-ay-02-b', 'seed-ay-02', '호계체육관 실내 배드민턴장', '배드민턴장',
 '탄성 마루와 밝은 조명으로 사계절 쾌적한 실내 배드민턴 전용장입니다.',
 '배드민턴 전용 실내화 필수, 생수 외 음료 금지',
 '호계체육관 2층 배드민턴장', 20, '07:00:00', '21:00:00', 60, 16000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-ay-02-c', 'seed-ay-02', '호계체육관 전용 탁구·라지볼장', '탁구장',
 '일반 탁구와 시니어·초보 친화 라지볼 경기를 모두 지원하는 전용 탁구장입니다.',
 '라켓·공 개인 지참, 실내 운동화 착용',
 '호계체육관 3층 탁구·라지볼장', 16, '07:00:00', '21:00:00', 60, 12000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-ay-03-a', 'seed-ay-03', '호계복합청사 스쿼시 코트 (1·2코트)', '스쿼시장',
 '규격 유리벽과 쾌적한 공조 설비를 갖춘 호계복합청사 스쿼시 코트입니다.',
 '논마킹 실내화 및 보호안경 착용 권장, 라켓·공 개인 지참',
 '호계복합청사 지하 1층 스쿼시장', 4, '09:00:00', '21:00:00', 60, 18000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-ay-03-b', 'seed-ay-03', '호계복합청사 다목적 스트레칭·GX실', '다목적실',
 '소그룹 스트레칭과 체력 증진 모임에 활용되는 다목적 실내 공간입니다.',
 '실내 전용화 또는 매트 이용, 종료 시 조명 소등',
 '호계복합청사 2층 다목적실', 16, '09:00:00', '21:00:00', 60, 17000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-ay-04-a', 'seed-ay-04', '호현복합청사 실내 배드민턴 체육관', '배드민턴장',
 '박달동 호현복합청사 내 쾌적한 다목적 실내 배드민턴 체육관입니다.',
 '논마킹 배드민턴화 필수, 음식물 반입 금지',
 '호현복합청사 3층 체육관', 20, '09:00:00', '21:00:00', 60, 18000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-ay-04-b', 'seed-ay-04', '호현복합청사 옥상 풋살장', '풋살장',
 '안전 그물망과 인조잔디를 갖춘 호현복합청사 옥상 풋살 구장입니다.',
 '풋살화(TF) 착용 필수, 야간 소음 자제',
 '호현복합청사 옥상 풋살장', 14, '09:00:00', '21:00:00', 60, 24000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-ay-04-c', 'seed-ay-04', '호현복합청사 다목적 피트니스룸', '다목적실',
 '동호회 체조와 코어 트레이닝 소그룹 모임에 적합한 실내 멀티룸입니다.',
 '실내 운동화 착용 필수, 종료 시 정리 정돈',
 '호현복합청사 2층 멀티룸', 16, '09:00:00', '21:00:00', 60, 16000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-ay-05-a', 'seed-ay-05', '석수체육공원 정규 야외 야구장', '야구장',
 '안양천 수변 석수체육공원의 사회인·유소년 야구 전용 경기장입니다.',
 '야구 안전장비 착용 필수, 경기 후 더그아웃 정리',
 '석수체육공원 야구장', 28, '06:00:00', '22:00:00', 120, 52000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-ay-05-b', 'seed-ay-05', '석수체육공원 인조잔디 축구·풋살장', '축구장',
 '야간 LED 조명을 갖춘 석수체육공원 정규 인조잔디 축구·풋살 구장입니다.',
 '인조잔디용 축구화·풋살화 착용, 흡연·취사 금지',
 '석수체육공원 축구·풋살장', 28, '06:00:00', '22:00:00', 120, 46000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-ay-05-c', 'seed-ay-05', '석수체육공원 야외 배드민턴·농구장', '농구장',
 '지역 주민과 동호회가 자유롭게 경기를 즐기는 수변 배드민턴·농구 코트입니다.',
 '운동화 착용 필수, 공원 내 금연·금주',
 '석수체육공원 생활체육존', 16, '06:00:00', '22:00:00', 60, 13000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-ay-06-a', 'seed-ay-06', '안양새물공원 인공암벽장 (클라이밍)', '클라이밍장',
 '리드·볼더링 코스를 갖춘 친환경 생태공원 인공암벽 클라이밍장입니다.',
 '안전벨트·암벽화 착용 필수, 안전 관리자 입회 하에 이용',
 '안양새물공원 인공암벽장', 14, '09:00:00', '21:00:00', 60, 22000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-ay-06-b', 'seed-ay-06', '안양새물공원 친환경 파크골프장', '파크골프장',
 '천연 잔디 위에서 시니어와 가족이 함께 즐기는 새물공원 파크골프장입니다.',
 '파크골프 전용 클럽·공 사용, 잔디 보호 및 안전 거리 유지',
 '안양새물공원 파크골프장', 16, '06:00:00', '20:00:00', 60, 14000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-ay-06-c', 'seed-ay-06', '안양새물공원 야외 테니스코트', '테니스장',
 '쾌적한 하드 코트와 야간 조명이 설치된 안양새물공원 테니스코트입니다.',
 '테니스화 착용 필수, 이용 후 코트 브러싱',
 '안양새물공원 테니스장', 12, '06:00:00', '22:00:00', 60, 15000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-ay-07-a', 'seed-ay-07', '안양·경인교대 인조잔디 축구장·육상트랙', '축구장',
 '정규 인조잔디 축구장과 400m 우레탄 육상 트랙을 함께 이용하는 경기장입니다.',
 '인조잔디용 축구화·러닝화 착용, 캠퍼스 내 금연',
 '경인교대 경기캠퍼스 대운동장', 28, '06:00:00', '22:00:00', 120, 44000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-ay-07-b', 'seed-ay-07', '안양·경인교대 야외 농구·족구 다목적구장', '족구장',
 '동호회 족구 경기와 야외 농구 모임에 인기 있는 캠퍼스 생활체육 구장입니다.',
 '운동화 착용 필수, 야간 소음 자제 및 쓰레기 수거',
 '경인교대 경기캠퍼스 다목적구장', 16, '06:00:00', '22:00:00', 60, 14000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator');

-- ---------------------------------------------------------------------
-- 6. 시설별 운영 요일 (facility_weekday: 0=일, 1=월 ... 6=토 — 총 126건)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO facility_weekday (facility_id, weekday) VALUES
-- 실내 복합센터 (월~토: 1~6 — 7개 × 6 = 42건)
('fac-ay-01-a',1),('fac-ay-01-a',2),('fac-ay-01-a',3),('fac-ay-01-a',4),('fac-ay-01-a',5),('fac-ay-01-a',6),
('fac-ay-01-b',1),('fac-ay-01-b',2),('fac-ay-01-b',3),('fac-ay-01-b',4),('fac-ay-01-b',5),('fac-ay-01-b',6),
('fac-ay-03-a',1),('fac-ay-03-a',2),('fac-ay-03-a',3),('fac-ay-03-a',4),('fac-ay-03-a',5),('fac-ay-03-a',6),
('fac-ay-03-b',1),('fac-ay-03-b',2),('fac-ay-03-b',3),('fac-ay-03-b',4),('fac-ay-03-b',5),('fac-ay-03-b',6),
('fac-ay-04-a',1),('fac-ay-04-a',2),('fac-ay-04-a',3),('fac-ay-04-a',4),('fac-ay-04-a',5),('fac-ay-04-a',6),
('fac-ay-04-b',1),('fac-ay-04-b',2),('fac-ay-04-b',3),('fac-ay-04-b',4),('fac-ay-04-b',5),('fac-ay-04-b',6),
('fac-ay-04-c',1),('fac-ay-04-c',2),('fac-ay-04-c',3),('fac-ay-04-c',4),('fac-ay-04-c',5),('fac-ay-04-c',6),
-- 야외 체육공원·전용 체육관 (일~토: 0~6 — 12개 × 7 = 84건)
('fac-ay-01-c',0),('fac-ay-01-c',1),('fac-ay-01-c',2),('fac-ay-01-c',3),('fac-ay-01-c',4),('fac-ay-01-c',5),('fac-ay-01-c',6),
('fac-ay-02-a',0),('fac-ay-02-a',1),('fac-ay-02-a',2),('fac-ay-02-a',3),('fac-ay-02-a',4),('fac-ay-02-a',5),('fac-ay-02-a',6),
('fac-ay-02-b',0),('fac-ay-02-b',1),('fac-ay-02-b',2),('fac-ay-02-b',3),('fac-ay-02-b',4),('fac-ay-02-b',5),('fac-ay-02-b',6),
('fac-ay-02-c',0),('fac-ay-02-c',1),('fac-ay-02-c',2),('fac-ay-02-c',3),('fac-ay-02-c',4),('fac-ay-02-c',5),('fac-ay-02-c',6),
('fac-ay-05-a',0),('fac-ay-05-a',1),('fac-ay-05-a',2),('fac-ay-05-a',3),('fac-ay-05-a',4),('fac-ay-05-a',5),('fac-ay-05-a',6),
('fac-ay-05-b',0),('fac-ay-05-b',1),('fac-ay-05-b',2),('fac-ay-05-b',3),('fac-ay-05-b',4),('fac-ay-05-b',5),('fac-ay-05-b',6),
('fac-ay-05-c',0),('fac-ay-05-c',1),('fac-ay-05-c',2),('fac-ay-05-c',3),('fac-ay-05-c',4),('fac-ay-05-c',5),('fac-ay-05-c',6),
('fac-ay-06-a',0),('fac-ay-06-a',1),('fac-ay-06-a',2),('fac-ay-06-a',3),('fac-ay-06-a',4),('fac-ay-06-a',5),('fac-ay-06-a',6),
('fac-ay-06-b',0),('fac-ay-06-b',1),('fac-ay-06-b',2),('fac-ay-06-b',3),('fac-ay-06-b',4),('fac-ay-06-b',5),('fac-ay-06-b',6),
('fac-ay-06-c',0),('fac-ay-06-c',1),('fac-ay-06-c',2),('fac-ay-06-c',3),('fac-ay-06-c',4),('fac-ay-06-c',5),('fac-ay-06-c',6),
('fac-ay-07-a',0),('fac-ay-07-a',1),('fac-ay-07-a',2),('fac-ay-07-a',3),('fac-ay-07-a',4),('fac-ay-07-a',5),('fac-ay-07-a',6),
('fac-ay-07-b',0),('fac-ay-07-b',1),('fac-ay-07-b',2),('fac-ay-07-b',3),('fac-ay-07-b',4),('fac-ay-07-b',5),('fac-ay-07-b',6);

-- ---------------------------------------------------------------------
-- 7. 모집 중 강좌 프로그램 (program — 총 22개)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO program (
  id, center_id, name, sport, description, fee,
  start_date, end_date, start_time, end_time, capacity,
  application_start, application_end, application_type,
  visibility, recruitment_control, restricted, created_by, updated_by
) VALUES
('prog-ay-01-a', 'seed-ay-01', '안양 50m 롱코스 마스터즈 수영반', '수영',
 '50m 10레인 정규 풀에서 4대 영법 지구력과 턴 기술을 체계적으로 훈련하는 수영반입니다.',
 66000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '06:30:00', '07:20:00', 24,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-01-b', 'seed-ay-01', '안양 빙상장 피겨·쇼트트랙 기초 스케이팅', '빙상',
 '안전하게 일어서기·활주·브레이킹부터 코너링까지 배우는 실내 빙상 정규 강습반입니다.',
 78000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '17:00:00', '17:50:00', 18,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-01-c', 'seed-ay-01', '안양 주말 유소년 실내 농구 아카데미', '농구',
 '드리블·레이업·패스 기본기와 팀플레이를 즐겁게 익히는 주말 실내 농구교실입니다.',
 56000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '11:30:00', 20,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-01-d', 'seed-ay-01', '안양종합운동장 기초 웨이트 근력 헬스반', '헬스',
 '초보자도 부상 없이 머신 사용법과 분할 근력 운동을 익히는 헬스 지도반입니다.',
 58000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:00:00', '19:50:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-ay-02-a', 'seed-ay-02', '호계 공인 볼링 스텝·스페어 교실', '볼링',
 '안정적인 4스텝 어프로치와 릴리즈, 스페어 공략법을 지도하는 정규 볼링 강좌입니다.',
 68000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:00:00', '20:20:00', 14,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-02-b', 'seed-ay-02', '호계 실내 배드민턴 입문·복식 레슨', '배드민턴',
 '올바른 그립과 풋워크, 복식 로테이션 실전 랠리를 익히는 배드민턴 교실입니다.',
 52000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:00:00', '20:20:00', 18,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-02-c', 'seed-ay-02', '시니어·초보 맞춤 라지볼 탁구교실', '라지볼',
 '크고 가벼운 라지볼 공으로 누구나 쉽게 랠리를 이어가는 활력 라지볼 강좌입니다.',
 42000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '11:20:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-ay-03-a', 'seed-ay-03', '호계복합청사 성인 기초·교정 수영반', '수영',
 '25m 5레인 쾌적한 실내 수영장에서 호흡부터 4대 영법까지 배우는 정규 수영반입니다.',
 62000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '07:00:00', '07:50:00', 20,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-03-b', 'seed-ay-03', '호계 퇴근 후 스쿼시 입문·랠리반', '스쿼시',
 '기본 포핸드·백핸드 드라이브와 코트 스텝으로 체력을 끌어올리는 스쿼시 반입니다.',
 66000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:00:00', '19:50:00', 8,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-03-c', 'seed-ay-03', '직장인 코어·근력 강화 헬스 지도반', '헬스',
 '체성분 측정과 개인별 맞춤 루틴으로 바른 자세와 근력을 키우는 저녁 헬스반입니다.',
 58000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '20:00:00', '20:50:00', 14,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-ay-04-a', 'seed-ay-04', '박달동 성인 초·중급 수영반', '수영',
 '물 적응부터 자유형·배영·평영 완주까지 수준별 지도를 제공하는 호현 수영반입니다.',
 62000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '07:00:00', '07:50:00', 20,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-04-b', 'seed-ay-04', '호현 저녁 생활 배드민턴 레슨', '배드민턴',
 '하이클리어·드롭·스매시 기본기를 탄탄하게 다지는 만안구 배드민턴 교실입니다.',
 52000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:00:00', '20:20:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-04-c', 'seed-ay-04', '호현 옥상 주말 유소년 풋살교실', '풋살',
 '쾌적한 옥상 인조잔디 구장에서 기본 드리블과 협동심을 기르는 주말 풋살반입니다.',
 56000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '11:30:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-04-d', 'seed-ay-04', '박달 기초 체력 웨이트 트레이닝반', '헬스',
 '초보자를 위한 기구 사용법과 유산소·근력 복합 운동 루틴을 지도하는 헬스반입니다.',
 56000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:30:00', '20:20:00', 14,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-ay-05-a', 'seed-ay-05', '석수 주말 유소년 리틀 야구교실', '야구',
 '캐치볼·수비 풋워크·타격 기본기를 즐겁고 안전하게 배우는 주말 야구반입니다.',
 62000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '09:30:00', '11:30:00', 18,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-05-b', 'seed-ay-05', '석수 인조잔디 유소년·성인 축구반', '축구',
 '볼 터치·공간 패스 및 11대11 전술 이해를 높이는 주말 생활축구 강좌입니다.',
 55000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '09:30:00', '11:00:00', 20,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-05-c', 'seed-ay-05', '만안 직장인 야간 풋살 기본기 클래스', '풋살',
 '퇴근 후 초보자도 부담 없이 참여하는 풋살 패스·슈팅 훈련 및 5대5 경기반입니다.',
 56000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '20:00:00', '21:20:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-ay-06-a', 'seed-ay-06', '새물공원 인공암벽 클라이밍 입문·안전반', '클라이밍',
 '매듭법·확보 기술부터 기초 홀드 이동과 볼더링까지 안전하게 배우는 클라이밍반입니다.',
 64000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '11:30:00', 12,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-06-b', 'seed-ay-06', '안양 시니어·성인 파크골프 입문교실', '파크골프',
 '기본 그립·어드레스·퍼팅 감각과 라운딩 규칙을 익히는 파크골프 정규반입니다.',
 42000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '09:00:00', '10:30:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-06-c', 'seed-ay-06', '새물공원 아침 야외 테니스 아카데미', '테니스',
 '포핸드·백핸드 스트로크와 서브·발리 기본기를 다지는 아침 테니스 레슨입니다.',
 72000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '07:00:00', '08:00:00', 10,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-ay-07-a', 'seed-ay-07', '경인교대 트랙 러닝 자세·마라톤 입문반', '육상',
 '400m 우레탄 트랙에서 부상 없는 주법 교정과 10km 완주 페이스를 기르는 러닝반입니다.',
 44000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:30:00', '20:40:00', 22,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-ay-07-b', 'seed-ay-07', '안양·경인교대 주말 생활축구 기본기반', '축구',
 '기본 드리블·패스 감각과 실전 미니 경기를 함께 즐기는 주말 생활축구 강좌입니다.',
 52000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '09:30:00', '11:00:00', 20,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator');

-- ---------------------------------------------------------------------
-- 8. 프로그램별 수업 요일 (program_weekday — 총 53건)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO program_weekday (program_id, weekday) VALUES
('prog-ay-01-a', 1), ('prog-ay-01-a', 3), ('prog-ay-01-a', 5),
('prog-ay-01-b', 2), ('prog-ay-01-b', 4),
('prog-ay-01-c', 6), ('prog-ay-01-c', 0),
('prog-ay-01-d', 1), ('prog-ay-01-d', 3), ('prog-ay-01-d', 5),
('prog-ay-02-a', 2), ('prog-ay-02-a', 4),
('prog-ay-02-b', 1), ('prog-ay-02-b', 3), ('prog-ay-02-b', 5),
('prog-ay-02-c', 2), ('prog-ay-02-c', 4),
('prog-ay-03-a', 1), ('prog-ay-03-a', 3), ('prog-ay-03-a', 5),
('prog-ay-03-b', 2), ('prog-ay-03-b', 4),
('prog-ay-03-c', 1), ('prog-ay-03-c', 3), ('prog-ay-03-c', 5),
('prog-ay-04-a', 1), ('prog-ay-04-a', 3), ('prog-ay-04-a', 5),
('prog-ay-04-b', 2), ('prog-ay-04-b', 4),
('prog-ay-04-c', 6), ('prog-ay-04-c', 0),
('prog-ay-04-d', 1), ('prog-ay-04-d', 3), ('prog-ay-04-d', 5),
('prog-ay-05-a', 6), ('prog-ay-05-a', 0),
('prog-ay-05-b', 6), ('prog-ay-05-b', 0),
('prog-ay-05-c', 2), ('prog-ay-05-c', 4),
('prog-ay-06-a', 6), ('prog-ay-06-a', 0),
('prog-ay-06-b', 2), ('prog-ay-06-b', 4),
('prog-ay-06-c', 1), ('prog-ay-06-c', 3), ('prog-ay-06-c', 5),
('prog-ay-07-a', 1), ('prog-ay-07-a', 3), ('prog-ay-07-a', 5),
('prog-ay-07-b', 6), ('prog-ay-07-b', 0);

-- ---------------------------------------------------------------------
-- 9. 센터 월간 공식 일정 (center_schedules — 2026년 12월 · 2027년 1월, 7곳 × 10건 = 70건)
--    ※ 기존 서울 25개 구 및 시연용 빈 센터 2곳(seed-gr-10, seed-gr-11)에는 일절 영향 없음
-- ---------------------------------------------------------------------
-- [2026년 12월 — 5건/센터]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-202612-hol1'), c.id, '정기 휴관일 (시설 방역·안전점검)', 'HOLIDAY',
       '2026-12-06', '2026-12-06', '매월 첫째 주 일요일 정기 휴관 및 시설 방역일입니다.'
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-202612-exreg'), c.id, '2027년 1월 기존회원 재등록 접수', 'EXISTING_REG',
       '2026-12-16', '2026-12-19', '기존 수강 회원 대상 동일 강좌 우선 재등록 기간입니다.'
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-202612-hol2'), c.id, '월중 정기 휴관일', 'HOLIDAY',
       '2026-12-20', '2026-12-20', '매월 셋째 주 일요일 정기 휴관일로 강좌 및 대관이 휴무입니다.'
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-202612-newreg'), c.id, '2027년 1월 신규회원 수강 접수', 'NEW_REG',
       '2026-12-22', '2026-12-25', '잔여 정원 및 신규 강좌 대상 선착순·추첨 접수를 진행합니다.'
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-202612-lot'), c.id, '신규 강좌 추첨 및 당첨자 발표', 'LOTTERY',
       '2026-12-28', '2026-12-28', '오전 10시 추첨 후 문자 알림 발송, 당첨자는 익일까지 현장 결제 등록 바랍니다.'
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

-- [2027년 1월 — 5건/센터]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-202701-hol1'), c.id, '신정 법정공휴일 휴관', 'HOLIDAY',
       '2027-01-01', '2027-01-01', '신정 공휴일로 전 시설 휴관합니다.'
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-202701-hol2'), c.id, '정기 휴관일 (동절기 설비 점검)', 'HOLIDAY',
       '2027-01-17', '2027-01-17', '매월 셋째 주 일요일 정기 휴관 및 난방·수질 설비 점검일입니다.'
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-202701-exreg'), c.id, '2027년 2월 기존회원 재등록 접수', 'EXISTING_REG',
       '2027-01-18', '2027-01-21', '기존 수강생 대상 익월 재등록 우선 접수 기간입니다.'
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-202701-newreg'), c.id, '2027년 2월 신규회원 수강 접수', 'NEW_REG',
       '2027-01-23', '2027-01-26', '2월 신규 개설 및 잔여석 강좌 모집 접수 기간입니다.'
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-202701-lot'), c.id, '2월 신규 강좌 추첨 및 결과 발표', 'LOTTERY',
       '2027-01-28', '2027-01-28', '추첨 결과는 센터 공지사항 및 개별 안내 문자로 확인하실 수 있습니다.'
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

-- ---------------------------------------------------------------------
-- 10. 센터 할인·혜택 표 (center_discounts — 안양시 공공 표준 5행 × 7곳 = 35건)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center_discounts (
  id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order
)
SELECT CONCAT('disc-', c.id, '-01'), c.id,
       '국가유공자 및 보훈대상자', '50%', '국가유공자증 또는 유족증', TRUE,
       '본인 및 유족 대상 정규 프로그램 수강료·시설 이용료 50% 감면 (중복 할인 불가)', 1
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

INSERT IGNORE INTO center_discounts (
  id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order
)
SELECT CONCAT('disc-', c.id, '-02'), c.id,
       '등록 장애인 (심한·심하지 않은 장애)', '50%', '복지카드 또는 장애인증명서', TRUE,
       '장애인 본인 50% 감면 (심한 장애인의 경우 동반 보호자 1인 동일 감면 적용)', 2
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

INSERT IGNORE INTO center_discounts (
  id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order
)
SELECT CONCAT('disc-', c.id, '-03'), c.id,
       '다자녀 가정 (안양시 2자녀 이상)', '30%~50%', '경기 아이플러스카드 또는 주민등록등본', TRUE,
       '2자녀 가정 30%, 3자녀 이상 다자녀 가정 50% 감면 적용 (안양시 다자녀 기준)', 3
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

INSERT IGNORE INTO center_discounts (
  id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order
)
SELECT CONCAT('disc-', c.id, '-04'), c.id,
       '경로우대 (만 65세 이상)', '20%', '신분증 (주민등록증·운전면허증)', TRUE,
       '만 65세 이상 시민 대상 20% 감면 (일부 시니어 전용 강좌는 별도 요금표 적용)', 4
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

INSERT IGNORE INTO center_discounts (
  id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order
)
SELECT CONCAT('disc-', c.id, '-05'), c.id,
       '가임여성 (만 13세~55세 수영 강좌)', '10%', '신분증 (생년월일 확인)', FALSE,
       '수영 정규 프로그램 등록 여성 회원 대상 10% 감면 (최초 등록 시 안내데스크 확인)', 5
  FROM center c
 WHERE c.id LIKE 'seed-ay-%';

COMMIT;
