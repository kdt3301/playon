-- =====================================================================
-- PLAYON 권역 시드 데이터: 서울 서남권 (영등포 10 · 강서 6 · 양천 7 · 구로 11 = 총 34곳)
-- - 기존 seed.sql의 영등포구 10곳 + seed_southwest_gu_centers.sql의 24곳 +
--   patch_center_schedules_discounts.sql의 서남권 32곳 일정·할인 데이터를 통합했습니다.
-- - 모든 INSERT에 INSERT IGNORE를 적용해 중복 실행해도 오류가 발생하지 않습니다(멱등).
-- - 운영자: 전 센터 'demo-operator' (ACTIVE) 연결, 승인 완료(APPROVED) / 공개(ACTIVE, OPEN).
-- - [시연용 빈 센터 2곳 — 의도적 제외 유지]:
--     · seed-gr-10 (오류고가 배드민턴장)
--     · seed-gr-11 (구로누리 배드민턴장)
--   → AI URL·이미지 파싱 자동 입력 시연 및 Empty State 검증을 위해 일정·할인·안내문구를 비워둡니다.
-- - 고정 ID 규칙:
--     · 영등포구: ydp-* (10곳)
--     · 강서구:   seed-gs-01 ~ seed-gs-06 (6곳)
--     · 양천구:   seed-yc-01 ~ seed-yc-07 (7곳)
--     · 구로구:   seed-gr-01 ~ seed-gr-11 (11곳)
-- =====================================================================
SET NAMES utf8mb4;

START TRANSACTION;

-- =====================================================================
-- [PART A] 영등포구 구립 체육시설 10곳 (기존 seed.sql 이관)
-- =====================================================================
-- ---------------------------------------------------------------------
-- 2. 영등포구 구립 체육시설 10곳 (승인 완료·공개·실제 위도/경도 좌표)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center (
  id, name, region, address, detail_address, latitude, longitude,
  description, facilities_info, operating_hours, weekday_hours, weekend_hours, holidays,
  approval_status, operation_status, business_status
) VALUES
(
  'ydp-sports-1',
  '영등포 제1스포츠센터',
  '서울특별시 영등포구',
  '서울특별시 영등포구 신풍로 1',
  '영등포 제1스포츠센터 본관',
  37.5034000, 126.9065000,
  '신길·대림 생활권 주민을 위한 영등포구 대표 종합 실내 스포츠센터로 수영장, 헬스장, 다목적체육관, 골프연습장을 갖추고 있습니다.',
  '실내 수영장, 최신식 헬스장, 다목적체육관(배드민턴·농구 대관), 실내 골프연습장, GX·필라테스실, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'ydp-sports-2',
  '영등포 제2스포츠센터',
  '서울특별시 영등포구',
  '서울특별시 영등포구 국회대로 615',
  '당산동4가 영등포 제2스포츠센터',
  37.5276000, 126.9001000,
  '당산역 인근에 위치한 구립 종합체육센터로 쾌적한 수영장과 피트니스, GX·스피닝 등 다양한 생활체육 강좌를 운영합니다.',
  '25m 실내 수영장, 피트니스센터, 대체육관(농구·탁구 대관), GX·스피닝 전용실, 탈의실 및 사물함',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'ydp-sports-3',
  '영등포 제3스포츠센터',
  '서울특별시 영등포구',
  '서울특별시 영등포구 도신로 19',
  '대림동 영등포 제3스포츠센터',
  37.4985000, 126.8992000,
  '대림동 지역 주민의 건강한 여가 생활을 위해 신설된 최신식 구립 종합체육시설입니다.',
  '실내 수영장, 웨이트·유산소 헬스장, 다목적강당, 실내체육관, 요가·필라테스 전용 스튜디오',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'ydp-singil-maru',
  '신길책마루문화센터 체육시설',
  '서울특별시 영등포구',
  '서울특별시 영등포구 신길로 131',
  '신길책마루문화센터 지하·지상 체육관',
  37.5059000, 126.9122000,
  '도서관과 체육시설이 결합된 복합문화공간으로 25m 5레인 수영장과 대체육관을 이용할 수 있습니다.',
  '25m 5레인 실내 수영장, 대체육관(배드민턴·농구 대관), 문화·요가 프로그램실, 복합 도서관 휴게공간',
  '평일 06:00 ~ 21:30 / 주말 09:00 ~ 18:00',
  '06:00 ~ 21:30',
  '09:00 ~ 18:00',
  '매주 월요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'ydp-badminton',
  '영등포 다목적배드민턴체육관',
  '서울특별시 영등포구',
  '서울특별시 영등포구 도신로15길 5',
  '도림유수지 내 배드민턴 전용관',
  37.5085000, 126.8999000,
  '배드민턴 12코트와 농구장 1코트를 갖춘 실내 라켓스포츠 전용 체육관으로 동호회 대관과 레슨을 운영합니다.',
  '실내 배드민턴 전용 12코트(A~C구역), 실내 농구 1코트, 관람석, 탈의·샤워실 및 공영주차장',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00',
  '06:00 ~ 22:00',
  '07:00 ~ 21:00',
  '둘째·넷째 월요일, 설·추석 연휴',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'ydp-climbing',
  '영등포 스포츠클라이밍 경기장',
  '서울특별시 영등포구',
  '서울특별시 영등포구 도신로15길 11',
  '도림유수지 내 스포츠클라이밍장',
  37.5089000, 126.8994000,
  '국제규격의 실내·외 인공암벽 등반 루트를 갖춘 구립 클라이밍 전용 경기장으로 입문자 체험부터 상급자 강습까지 제공합니다.',
  '실내 볼더링장, 국제규격 리드 클라이밍존, 스피드 월, 장비 대여소 및 안전 매트 구역',
  '평일 10:00 ~ 22:00 / 주말 10:00 ~ 19:00',
  '10:00 ~ 22:00',
  '10:00 ~ 19:00',
  '매주 월요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'ydp-brighten',
  '브라이튼 여의도 스포츠라운지',
  '서울특별시 영등포구',
  '서울특별시 영등포구 국제금융로 39',
  '브라이튼 여의도 3층 스포츠라운지',
  37.5256000, 126.9254000,
  '여의도 도심 속에서 쾌적하게 즐길 수 있는 실내 스크린 파크골프 및 생활체육 특화 공간입니다.',
  '실내 스크린 파크골프 타석 A·B, 소그룹 요가·필라테스 스트레칭존, 라운지 휴게공간',
  '평일 09:00 ~ 21:00 / 주말 09:00 ~ 18:00',
  '09:00 ~ 21:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'ydp-parkgolf',
  '영등포 파크골프장',
  '서울특별시 영등포구',
  '서울특별시 영등포구 양평동 25-1',
  '안양천변 양평동 파크골프장 (36홀)',
  37.5391000, 126.8858000,
  '안양천변에 조성된 36홀 규모의 야외 구립 파크골프장으로 쾌적한 자연 속에서 라운딩을 즐길 수 있습니다.',
  '천연잔디 36홀 코스(A·B코스 18홀, C·D코스 18홀), 클럽하우스, 장비 대여실, 그늘막 휴게 쉼터',
  '평일 07:00 ~ 18:00 / 주말 07:00 ~ 18:00',
  '07:00 ~ 18:00',
  '07:00 ~ 18:00',
  '매주 월요일 (잔디 정비일)',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'ydp-daerim-field',
  '대림운동장 인조잔디구장',
  '서울특별시 영등포구',
  '서울특별시 영등포구 대림동 780',
  '대림운동장 야외 인조잔디구장',
  37.4958000, 126.8965000,
  '야간 조명 시설을 갖춘 구립 야외 인조잔디 축구장 및 족구장으로 생활체육 동호회와 지역 주민에게 개방됩니다.',
  '국제규격 야외 인조잔디 축구장(야간 조명 완비), 풋살 겸용 구역, 야외 족구장, 본부석 및 관람 스탠드',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '설·추석 당일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'ydp-yeolongi-field',
  '영롱이억새구장',
  '서울특별시 영등포구',
  '서울특별시 영등포구 문래동6가 52',
  '안양천변 영롱이억새구장',
  37.5205000, 126.8825000,
  '안양천변에 위치한 개방형 구립 야외 체육시설로 축구장, 야구장, 족구장 대관이 가능합니다.',
  '안양천 야외 축구장, 사회인 야구장, 야외 족구장, 덕아웃 및 안양천변 산책로 연계 주차장',
  '평일 06:00 ~ 20:00 / 주말 06:00 ~ 20:00',
  '06:00 ~ 20:00',
  '06:00 ~ 20:00',
  '우천 시 및 잔디 정비일',
  'APPROVED', 'ACTIVE', 'OPEN'
);

-- ---------------------------------------------------------------------
-- 3. 센터별 제공 운동 종목 (center_sport)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center_sport (center_id, sport) VALUES
('ydp-sports-1', '수영'), ('ydp-sports-1', '헬스'), ('ydp-sports-1', '골프'), ('ydp-sports-1', '배드민턴'),
('ydp-sports-1', '농구'), ('ydp-sports-1', '탁구'), ('ydp-sports-1', '요가'), ('ydp-sports-1', '필라테스'),

('ydp-sports-2', '수영'), ('ydp-sports-2', '헬스'), ('ydp-sports-2', '요가'), ('ydp-sports-2', '필라테스'),
('ydp-sports-2', '농구'), ('ydp-sports-2', '탁구'), ('ydp-sports-2', '스피닝'), ('ydp-sports-2', '댄스'),

('ydp-sports-3', '수영'), ('ydp-sports-3', '헬스'), ('ydp-sports-3', '요가'), ('ydp-sports-3', '필라테스'),
('ydp-sports-3', '배드민턴'),

('ydp-singil-maru', '수영'), ('ydp-singil-maru', '배드민턴'), ('ydp-singil-maru', '농구'), ('ydp-singil-maru', '요가'),

('ydp-badminton', '배드민턴'), ('ydp-badminton', '농구'),

('ydp-climbing', '클라이밍'),

('ydp-brighten', '골프'), ('ydp-brighten', '파크골프'), ('ydp-brighten', '요가'), ('ydp-brighten', '필라테스'),

('ydp-parkgolf', '골프'), ('ydp-parkgolf', '파크골프'),

('ydp-daerim-field', '축구'), ('ydp-daerim-field', '풋살'), ('ydp-daerim-field', '족구'),

('ydp-yeolongi-field', '축구'), ('ydp-yeolongi-field', '야구'), ('ydp-yeolongi-field', '족구');

-- ---------------------------------------------------------------------
-- 4. 센터 운영자 매핑 (모든 10개 센터 → demo-operator 소유)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center_operator (id, user_id, center_id, membership_status, granted_by) VALUES
('op-ydp-sports-1',       'demo-operator', 'ydp-sports-1',       'ACTIVE', 'demo-admin'),
('op-ydp-sports-2',       'demo-operator', 'ydp-sports-2',       'ACTIVE', 'demo-admin'),
('op-ydp-sports-3',       'demo-operator', 'ydp-sports-3',       'ACTIVE', 'demo-admin'),
('op-ydp-singil-maru',    'demo-operator', 'ydp-singil-maru',    'ACTIVE', 'demo-admin'),
('op-ydp-badminton',      'demo-operator', 'ydp-badminton',      'ACTIVE', 'demo-admin'),
('op-ydp-climbing',       'demo-operator', 'ydp-climbing',       'ACTIVE', 'demo-admin'),
('op-ydp-brighten',       'demo-operator', 'ydp-brighten',       'ACTIVE', 'demo-admin'),
('op-ydp-parkgolf',       'demo-operator', 'ydp-parkgolf',       'ACTIVE', 'demo-admin'),
('op-ydp-daerim-field',   'demo-operator', 'ydp-daerim-field',   'ACTIVE', 'demo-admin'),
('op-ydp-yeolongi-field', 'demo-operator', 'ydp-yeolongi-field', 'ACTIVE', 'demo-admin');

-- ---------------------------------------------------------------------
-- 5. 승인 완료된 센터 등록 신청 이력 (상세 API 연락처 contact 연계용)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center_application (
  id, owner_id, proposed_name, proposed_region, proposed_address, proposed_detail_address,
  proposed_latitude, proposed_longitude, proposed_sports, proposed_description, proposed_facilities_info,
  proposed_operating_hours, proposed_weekday_hours, proposed_weekend_hours, proposed_holidays,
  representative_name, contact, approval_status, reviewed_by, reviewed_at, approved_center_id
) VALUES
(
  'app-ydp-sports-1', 'demo-operator', '영등포 제1스포츠센터', '서울특별시 영등포구',
  '서울특별시 영등포구 신풍로 1', '영등포 제1스포츠센터 본관', 37.5034000, 126.9065000,
  JSON_ARRAY('수영','헬스','골프','배드민턴','농구','탁구','요가','필라테스'),
  '신길·대림 생활권 주민을 위한 영등포구 대표 종합 실내 스포츠센터로 수영장, 헬스장, 다목적체육관, 골프연습장을 갖추고 있습니다.',
  '실내 수영장, 최신식 헬스장, 다목적체육관(배드민턴·농구 대관), 실내 골프연습장, GX·필라테스실, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '영등포구시설관리공단', '02-2650-1500', 'APPROVED', 'demo-admin', NOW(3), 'ydp-sports-1'
),
(
  'app-ydp-sports-2', 'demo-operator', '영등포 제2스포츠센터', '서울특별시 영등포구',
  '서울특별시 영등포구 국회대로 615', '당산동4가 영등포 제2스포츠센터', 37.5276000, 126.9001000,
  JSON_ARRAY('수영','헬스','요가','필라테스','농구','탁구','스피닝','댄스'),
  '당산역 인근에 위치한 구립 종합체육센터로 쾌적한 수영장과 피트니스, GX·스피닝 등 다양한 생활체육 강좌를 운영합니다.',
  '25m 실내 수영장, 피트니스센터, 대체육관(농구·탁구 대관), GX·스피닝 전용실, 탈의실 및 사물함',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '영등포구시설관리공단', '02-2630-2900', 'APPROVED', 'demo-admin', NOW(3), 'ydp-sports-2'
),
(
  'app-ydp-sports-3', 'demo-operator', '영등포 제3스포츠센터', '서울특별시 영등포구',
  '서울특별시 영등포구 도신로 19', '대림동 영등포 제3스포츠센터', 37.4985000, 126.8992000,
  JSON_ARRAY('수영','헬스','요가','필라테스','배드민턴'),
  '대림동 지역 주민의 건강한 여가 생활을 위해 신설된 최신식 구립 종합체육시설입니다.',
  '실내 수영장, 웨이트·유산소 헬스장, 다목적강당, 실내체육관, 요가·필라테스 전용 스튜디오',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '영등포구시설관리공단', '02-3017-1800', 'APPROVED', 'demo-admin', NOW(3), 'ydp-sports-3'
),
(
  'app-ydp-singil-maru', 'demo-operator', '신길책마루문화센터 체육시설', '서울특별시 영등포구',
  '서울특별시 영등포구 신길로 131', '신길책마루문화센터 지하·지상 체육관', 37.5059000, 126.9122000,
  JSON_ARRAY('수영','배드민턴','농구','요가'),
  '도서관과 체육시설이 결합된 복합문화공간으로 25m 5레인 수영장과 대체육관을 이용할 수 있습니다.',
  '25m 5레인 실내 수영장, 대체육관(배드민턴·농구 대관), 문화·요가 프로그램실, 복합 도서관 휴게공간',
  '평일 06:00 ~ 21:30 / 주말 09:00 ~ 18:00', '06:00 ~ 21:30', '09:00 ~ 18:00', '매주 월요일, 법정공휴일',
  '영등포구시설관리공단', '02-2650-1595', 'APPROVED', 'demo-admin', NOW(3), 'ydp-singil-maru'
),
(
  'app-ydp-badminton', 'demo-operator', '영등포 다목적배드민턴체육관', '서울특별시 영등포구',
  '서울특별시 영등포구 도신로15길 5', '도림유수지 내 배드민턴 전용관', 37.5085000, 126.8999000,
  JSON_ARRAY('배드민턴','농구'),
  '배드민턴 12코트와 농구장 1코트를 갖춘 실내 라켓스포츠 전용 체육관으로 동호회 대관과 레슨을 운영합니다.',
  '실내 배드민턴 전용 12코트(A~C구역), 실내 농구 1코트, 관람석, 탈의·샤워실 및 공영주차장',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00', '06:00 ~ 22:00', '07:00 ~ 21:00', '둘째·넷째 월요일, 설·추석 연휴',
  '영등포구시설관리공단', '02-2630-2981', 'APPROVED', 'demo-admin', NOW(3), 'ydp-badminton'
),
(
  'app-ydp-climbing', 'demo-operator', '영등포 스포츠클라이밍 경기장', '서울특별시 영등포구',
  '서울특별시 영등포구 도신로15길 11', '도림유수지 내 스포츠클라이밍장', 37.5089000, 126.8994000,
  JSON_ARRAY('클라이밍'),
  '국제규격의 실내·외 인공암벽 등반 루트를 갖춘 구립 클라이밍 전용 경기장으로 입문자 체험부터 상급자 강습까지 제공합니다.',
  '실내 볼더링장, 국제규격 리드 클라이밍존, 스피드 월, 장비 대여소 및 안전 매트 구역',
  '평일 10:00 ~ 22:00 / 주말 10:00 ~ 19:00', '10:00 ~ 22:00', '10:00 ~ 19:00', '매주 월요일, 법정공휴일',
  '영등포구시설관리공단', '02-2630-2991', 'APPROVED', 'demo-admin', NOW(3), 'ydp-climbing'
),
(
  'app-ydp-brighten', 'demo-operator', '브라이튼 여의도 스포츠라운지', '서울특별시 영등포구',
  '서울특별시 영등포구 국제금융로 39', '브라이튼 여의도 3층 스포츠라운지', 37.5256000, 126.9254000,
  JSON_ARRAY('골프','파크골프','요가','필라테스'),
  '여의도 도심 속에서 쾌적하게 즐길 수 있는 실내 스크린 파크골프 및 생활체육 특화 공간입니다.',
  '실내 스크린 파크골프 타석 A·B, 소그룹 요가·필라테스 스트레칭존, 라운지 휴게공간',
  '평일 09:00 ~ 21:00 / 주말 09:00 ~ 18:00', '09:00 ~ 21:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '영등포구시설관리공단', '02-2630-2977', 'APPROVED', 'demo-admin', NOW(3), 'ydp-brighten'
),
(
  'app-ydp-parkgolf', 'demo-operator', '영등포 파크골프장', '서울특별시 영등포구',
  '서울특별시 영등포구 양평동 25-1', '안양천변 양평동 파크골프장 (36홀)', 37.5391000, 126.8858000,
  JSON_ARRAY('골프','파크골프'),
  '안양천변에 조성된 36홀 규모의 야외 구립 파크골프장으로 쾌적한 자연 속에서 라운딩을 즐길 수 있습니다.',
  '천연잔디 36홀 코스(A·B코스 18홀, C·D코스 18홀), 클럽하우스, 장비 대여실, 그늘막 휴게 쉼터',
  '평일 07:00 ~ 18:00 / 주말 07:00 ~ 18:00', '07:00 ~ 18:00', '07:00 ~ 18:00', '매주 월요일 (잔디 정비일)',
  '영등포구시설관리공단', '02-2630-2900', 'APPROVED', 'demo-admin', NOW(3), 'ydp-parkgolf'
),
(
  'app-ydp-daerim-field', 'demo-operator', '대림운동장 인조잔디구장', '서울특별시 영등포구',
  '서울특별시 영등포구 대림동 780', '대림운동장 야외 인조잔디구장', 37.4958000, 126.8965000,
  JSON_ARRAY('축구','풋살','족구'),
  '야간 조명 시설을 갖춘 구립 야외 인조잔디 축구장 및 족구장으로 생활체육 동호회와 지역 주민에게 개방됩니다.',
  '국제규격 야외 인조잔디 축구장(야간 조명 완비), 풋살 겸용 구역, 야외 족구장, 본부석 및 관람 스탠드',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00', '06:00 ~ 22:00', '06:00 ~ 22:00', '설·추석 당일',
  '영등포구시설관리공단', '02-2650-1500', 'APPROVED', 'demo-admin', NOW(3), 'ydp-daerim-field'
),
(
  'app-ydp-yeolongi-field', 'demo-operator', '영롱이억새구장', '서울특별시 영등포구',
  '서울특별시 영등포구 문래동6가 52', '안양천변 영롱이억새구장', 37.5205000, 126.8825000,
  JSON_ARRAY('축구','야구','족구'),
  '안양천변에 위치한 개방형 구립 야외 체육시설로 축구장, 야구장, 족구장 대관이 가능합니다.',
  '안양천 야외 축구장, 사회인 야구장, 야외 족구장, 덕아웃 및 안양천변 산책로 연계 주차장',
  '평일 06:00 ~ 20:00 / 주말 06:00 ~ 20:00', '06:00 ~ 20:00', '06:00 ~ 20:00', '우천 시 및 잔디 정비일',
  '영등포구시설관리공단', '02-2630-2900', 'APPROVED', 'demo-admin', NOW(3), 'ydp-yeolongi-field'
);

-- ---------------------------------------------------------------------
-- 6. 공개 대관 시설 20개 (센터당 2개, 즉시 예약 가능 PUBLIC/ACTIVE)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO facility (
  id, center_id, name, type, description, rules, location, max_capacity,
  open_time, close_time, slot_minutes, hourly_fee, visibility, booking_control, created_by, updated_by
) VALUES
-- 1. 영등포 제1스포츠센터
('fac-ydp1-gym', 'ydp-sports-1', '다목적체육관 (배드민턴/농구)', '실내체육관',
 '배드민턴과 농구 동호회 경기·연습에 적합한 실내 마루 다목적체육관입니다.',
 '실내 전용 운동화 착용 필수, 음식물 반입 금지, 이용 종료 5분 전 정리 정돈',
 '본관 3층 다목적체육관', 24, '06:00', '22:00', 60, 30000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('fac-ydp1-golf', 'ydp-sports-1', '실내 골프연습장', '골프연습장',
 '스윙 분석 장비와 자동 티업 시스템을 갖춘 쾌적한 실내 골프 타석입니다.',
 '골프화 또는 실내 운동화 착용 필수, 타석 안전거리 준수',
 '본관 지하 1층 골프연습장', 12, '06:00', '22:00', 60, 15000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 2. 영등포 제2스포츠센터
('fac-ydp2-gym', 'ydp-sports-2', '대체육관 (농구/탁구)', '실내체육관',
 '정규 농구 코트와 탁구대 세팅이 가능한 넓은 실내 대체육관입니다.',
 '실내화 착용 필수, 대여 장비 사용 후 원위치 반납',
 '2층 대체육관', 30, '06:00', '22:00', 60, 35000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('fac-ydp2-gx', 'ydp-sports-2', '다목적 GX룸', 'GX룸',
 '전면 거울과 음향 시스템을 갖춘 요가·필라테스·댄스 연습 전용 스튜디오입니다.',
 '실내 전용화 또는 맨발 이용, 음향 볼륨 적정 유지',
 '3층 GX룸', 20, '09:00', '21:00', 60, 20000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 3. 영등포 제3스포츠센터
('fac-ydp3-hall', 'ydp-sports-3', '다목적강당', '다목적강당',
 '생활체육 소모임·단체 스트레칭·레크리에이션에 적합한 최신식 강당입니다.',
 '실내화 착용 필수, 시설물 훼손 주의 및 퇴실 시 소등 확인',
 '지상 3층 다목적강당', 30, '06:00', '22:00', 60, 30000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('fac-ydp3-gym', 'ydp-sports-3', '실내체육관', '실내체육관',
 '배드민턴 및 실내 구기 종목 경기에 최적화된 신축 실내체육관입니다.',
 '비마킹 실내 운동화 착용 필수, 생수 외 음료 반입 제한',
 '지상 4층 실내체육관', 24, '06:00', '22:00', 60, 32000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 4. 신길책마루문화센터 체육시설
('fac-singil-pool', 'ydp-singil-maru', '25m 5레인 수영장 (단체 레인)', '수영장',
 '수질 관리가 철저한 25m 5레인 수영장 내 동호회·단체 전용 레인 대관입니다.',
 '수영복·수모·수경 필수 착용, 입장 전 샤워 필수, 안전요원 지시 준수',
 '지하 1층 수영장', 20, '09:00', '21:00', 60, 50000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('fac-singil-gym', 'ydp-singil-maru', '대체육관 (배드민턴/농구)', '실내체육관',
 '배드민턴과 농구를 함께 즐길 수 있는 신길책마루문화센터 지상 대체육관입니다.',
 '실내 전용 운동화 착용 필수, 이용 시간 종료 후 네트·공 정리',
 '지상 2층 대체육관', 24, '09:00', '21:00', 60, 28000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 5. 영등포 다목적배드민턴체육관
('fac-badminton-abc', 'ydp-badminton', '배드민턴 A~C코트', '배드민턴코트',
 '충격 흡수 전용 바닥재와 눈부심 방지 조명을 갖춘 배드민턴 전용 코트입니다.',
 '배드민턴 전용 실내화 필수, 셔틀콕·라켓 개인 지참',
 '1층 배드민턴장 A~C구역', 12, '06:00', '22:00', 60, 12000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('fac-badminton-basket', 'ydp-badminton', '실내 농구코트', '농구코트',
 '정규 규격 실내 농구 1코트로 동호회 친선 경기 및 연습 대관이 가능합니다.',
 '실내 농구화 착용 필수, 림 매달리기 금지',
 '1층 실내 농구코트', 20, '06:00', '22:00', 60, 35000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 6. 영등포 스포츠클라이밍 경기장
('fac-climbing-boulder', 'ydp-climbing', '실내 볼더링장', '클라이밍장',
 '초급부터 상급까지 다양한 난이도의 문제가 세팅된 실내 볼더링 전용 구역입니다.',
 '암벽화 착용 필수, 추락 구역 안전거리 확보, 초크백 사용 후 정리',
 '실내 볼더링동 1층', 16, '10:00', '22:00', 60, 18000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('fac-climbing-lead', 'ydp-climbing', '리드 클라이밍존', '클라이밍장',
 '국제규격 인공암벽 리드 등반 루트를 갖춘 전문 클라이밍 존입니다.',
 '안전벨트·확보장비 착용 필수, 2인 1조 안전 수칙 준수',
 '실외·실내 리드 경기벽', 12, '10:00', '22:00', 60, 25000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 7. 브라이튼 여의도 스포츠라운지
('fac-brighten-a', 'ydp-brighten', '실내 스크린 파크골프 타석 A', '스크린 파크골프',
 '최신 시뮬레이터로 계절과 날씨에 관계없이 즐기는 실내 스크린 파크골프 타석입니다.',
 '실내 운동화 착용, 클럽 대여 가능, 예약 시간 10분 전 도착 권장',
 '3층 스포츠라운지 A타석', 4, '09:00', '21:00', 60, 16000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('fac-brighten-b', 'ydp-brighten', '실내 스크린 파크골프 타석 B', '스크린 파크골프',
 '소규모 모임·직장인 라운딩에 적합한 프라이빗 실내 스크린 파크골프 타석입니다.',
 '실내 운동화 착용, 음료는 뚜껑이 있는 용기만 반입 가능',
 '3층 스포츠라운지 B타석', 4, '09:00', '21:00', 60, 16000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 8. 영등포 파크골프장
('fac-parkgolf-ab', 'ydp-parkgolf', 'A·B코스 (18홀)', '파크골프장',
 '안양천변 탁 트인 전망과 완만한 천연잔디가 조성된 A·B 18홀 코스입니다.',
 '운동화 착용(구두·스파이크 불가), 4인 1조 라운딩, 코스 내 금연',
 '양평동 파크골프장 A·B코스', 16, '07:00', '18:00', 60, 8000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('fac-parkgolf-cd', 'ydp-parkgolf', 'C·D코스 (18홀)', '파크골프장',
 '전략적인 도그레그와 벙커 구간이 포함된 중·상급자 인기 C·D 18홀 코스입니다.',
 '운동화 착용 필수, 앞 팀 안전거리 확인 후 티샷 진행',
 '양평동 파크골프장 C·D코스', 16, '07:00', '18:00', 60, 8000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 9. 대림운동장 인조잔디구장
('fac-daerim-soccer', 'ydp-daerim-field', '인조잔디 축구장', '축구장',
 '야간 LED 조명을 갖춘 정규 규격 야외 인조잔디 축구장입니다.',
 '축구화(TF/AG 권장, 쇠스터드 금지), 음식물·주류 반입 금지, 쓰레기 되가져가기',
 '대림운동장 메인 인조잔디구장', 30, '06:00', '22:00', 120, 60000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('fac-daerim-jokgu', 'ydp-daerim-field', '야외 족구장', '족구장',
 '배수가 잘되는 야외 전용 족구장으로 동호회 정기전과 연습에 적합합니다.',
 '운동화 착용 필수, 네트 및 라인 정리 후 퇴장',
 '대림운동장 보조 족구장', 12, '06:00', '22:00', 60, 15000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 10. 영롱이억새구장
('fac-yeolongi-soccer', 'ydp-yeolongi-field', '안양천 축구장', '축구장',
 '안양천변 억새밭과 어우러진 개방형 구립 야외 축구장입니다.',
 '축구화 착용(쇠스터드 금지), 우천 시 구장 보호를 위해 이용이 제한될 수 있음',
 '안양천변 영롱이억새구장 축구장', 30, '06:00', '20:00', 120, 55000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('fac-yeolongi-baseball', 'ydp-yeolongi-field', '사회인 야구장', '야구장',
 '사회인 야구 리그 및 동호회 친선 경기가 가능한 안양천변 야외 야구장입니다.',
 '안전 헬멧·포수 장비 필수 착용, 경기 종료 후 덕아웃 정리 정돈',
 '안양천변 영롱이억새구장 야구장', 30, '06:00', '20:00', 120, 65000, 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator');

-- ---------------------------------------------------------------------
-- 7. 시설 운영 요일 (facility_weekday: 0=일, 1=월, 2=화, 3=수, 4=목, 5=금, 6=토)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO facility_weekday (facility_id, weekday) VALUES
-- 일요일 휴무 (월~토: 1~6)
('fac-ydp1-gym', 1), ('fac-ydp1-gym', 2), ('fac-ydp1-gym', 3), ('fac-ydp1-gym', 4), ('fac-ydp1-gym', 5), ('fac-ydp1-gym', 6),
('fac-ydp1-golf', 1), ('fac-ydp1-golf', 2), ('fac-ydp1-golf', 3), ('fac-ydp1-golf', 4), ('fac-ydp1-golf', 5), ('fac-ydp1-golf', 6),
('fac-ydp2-gym', 1), ('fac-ydp2-gym', 2), ('fac-ydp2-gym', 3), ('fac-ydp2-gym', 4), ('fac-ydp2-gym', 5), ('fac-ydp2-gym', 6),
('fac-ydp2-gx', 1), ('fac-ydp2-gx', 2), ('fac-ydp2-gx', 3), ('fac-ydp2-gx', 4), ('fac-ydp2-gx', 5), ('fac-ydp2-gx', 6),
('fac-ydp3-hall', 1), ('fac-ydp3-hall', 2), ('fac-ydp3-hall', 3), ('fac-ydp3-hall', 4), ('fac-ydp3-hall', 5), ('fac-ydp3-hall', 6),
('fac-ydp3-gym', 1), ('fac-ydp3-gym', 2), ('fac-ydp3-gym', 3), ('fac-ydp3-gym', 4), ('fac-ydp3-gym', 5), ('fac-ydp3-gym', 6),
('fac-brighten-a', 1), ('fac-brighten-a', 2), ('fac-brighten-a', 3), ('fac-brighten-a', 4), ('fac-brighten-a', 5), ('fac-brighten-a', 6),
('fac-brighten-b', 1), ('fac-brighten-b', 2), ('fac-brighten-b', 3), ('fac-brighten-b', 4), ('fac-brighten-b', 5), ('fac-brighten-b', 6),

-- 월요일 휴무 (화~일: 0, 2~6)
('fac-singil-pool', 0), ('fac-singil-pool', 2), ('fac-singil-pool', 3), ('fac-singil-pool', 4), ('fac-singil-pool', 5), ('fac-singil-pool', 6),
('fac-singil-gym', 0), ('fac-singil-gym', 2), ('fac-singil-gym', 3), ('fac-singil-gym', 4), ('fac-singil-gym', 5), ('fac-singil-gym', 6),
('fac-climbing-boulder', 0), ('fac-climbing-boulder', 2), ('fac-climbing-boulder', 3), ('fac-climbing-boulder', 4), ('fac-climbing-boulder', 5), ('fac-climbing-boulder', 6),
('fac-climbing-lead', 0), ('fac-climbing-lead', 2), ('fac-climbing-lead', 3), ('fac-climbing-lead', 4), ('fac-climbing-lead', 5), ('fac-climbing-lead', 6),
('fac-parkgolf-ab', 0), ('fac-parkgolf-ab', 2), ('fac-parkgolf-ab', 3), ('fac-parkgolf-ab', 4), ('fac-parkgolf-ab', 5), ('fac-parkgolf-ab', 6),
('fac-parkgolf-cd', 0), ('fac-parkgolf-cd', 2), ('fac-parkgolf-cd', 3), ('fac-parkgolf-cd', 4), ('fac-parkgolf-cd', 5), ('fac-parkgolf-cd', 6),

-- 연중 운영 (매일: 0~6)
('fac-badminton-abc', 0), ('fac-badminton-abc', 1), ('fac-badminton-abc', 2), ('fac-badminton-abc', 3), ('fac-badminton-abc', 4), ('fac-badminton-abc', 5), ('fac-badminton-abc', 6),
('fac-badminton-basket', 0), ('fac-badminton-basket', 1), ('fac-badminton-basket', 2), ('fac-badminton-basket', 3), ('fac-badminton-basket', 4), ('fac-badminton-basket', 5), ('fac-badminton-basket', 6),
('fac-daerim-soccer', 0), ('fac-daerim-soccer', 1), ('fac-daerim-soccer', 2), ('fac-daerim-soccer', 3), ('fac-daerim-soccer', 4), ('fac-daerim-soccer', 5), ('fac-daerim-soccer', 6),
('fac-daerim-jokgu', 0), ('fac-daerim-jokgu', 1), ('fac-daerim-jokgu', 2), ('fac-daerim-jokgu', 3), ('fac-daerim-jokgu', 4), ('fac-daerim-jokgu', 5), ('fac-daerim-jokgu', 6),
('fac-yeolongi-soccer', 0), ('fac-yeolongi-soccer', 1), ('fac-yeolongi-soccer', 2), ('fac-yeolongi-soccer', 3), ('fac-yeolongi-soccer', 4), ('fac-yeolongi-soccer', 5), ('fac-yeolongi-soccer', 6),
('fac-yeolongi-baseball', 0), ('fac-yeolongi-baseball', 1), ('fac-yeolongi-baseball', 2), ('fac-yeolongi-baseball', 3), ('fac-yeolongi-baseball', 4), ('fac-yeolongi-baseball', 5), ('fac-yeolongi-baseball', 6);

-- ---------------------------------------------------------------------
-- 8. 모집 중 강좌 프로그램 20개 (현재 시각 기준 상시 모집 중, PUBLIC/ACTIVE)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO program (
  id, center_id, name, sport, description, fee,
  start_date, end_date, start_time, end_time, capacity,
  application_start, application_end, application_type, visibility, recruitment_control,
  created_by, updated_by
) VALUES
-- 1. 영등포 제1스포츠센터 (3개)
('prog-ydp1-swim', 'ydp-sports-1', '새벽·저녁 성인 수영반', '수영',
 '호흡법부터 자유형·배영 기본 자세까지 체계적으로 배우는 성인 맞춤 수영 강좌입니다.',
 65000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '07:00', '08:00', 20, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('prog-ydp1-pilates', 'ydp-sports-1', '직장인 필라테스', '필라테스',
 '퇴근 후 굳은 어깨와 척추를 풀어주고 코어 근력을 강화하는 소도구 필라테스 수업입니다.',
 75000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '19:00', '20:00', 15, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('prog-ydp1-badminton', 'ydp-sports-1', '생활 배드민턴 초급반', '배드민턴',
 '그립 잡기, 하이클리어, 기본 풋워크 등 입문자를 위한 생활체육 배드민턴 레슨입니다.',
 55000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '19:30', '20:30', 16, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 2. 영등포 제2스포츠센터 (3개)
('prog-ydp2-yoga', 'ydp-sports-2', '아침 요가', '요가',
 '하루를 상쾌하게 시작하는 호흡 명상과 전신 유연성 향상 하타·빈야사 요가 클래스입니다.',
 60000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '09:30', '10:30', 18, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('prog-ydp2-spinning', 'ydp-sports-2', '저녁 스피닝', '스피닝',
 '신나는 음악에 맞춰 고강도 유산소 운동으로 체지방을 연소하는 인기 저녁 스피닝 반입니다.',
 70000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '20:00', '21:00', 20, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('prog-ydp2-swim', 'ydp-sports-2', '중급 수영 교정반', '수영',
 '평영·접영 영법 교정과 스타트·턴 기술 향상을 목표로 하는 중급 성인 수영 강좌입니다.',
 72000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '18:30', '19:30', 16, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 3. 영등포 제3스포츠센터 (3개)
('prog-ydp3-swim', 'ydp-sports-3', '기초 수영반', '수영',
 '물과 친해지기부터 발차기·자유형 25m 완주까지 단계별로 지도하는 기초 수영반입니다.',
 60000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '10:00', '11:00', 20, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('prog-ydp3-pilates', 'ydp-sports-3', '코어 필라테스', '필라테스',
 '체형 불균형 개선과 속근육 안정화에 집중하는 오전 코어 필라테스 프로그램입니다.',
 78000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '10:30', '11:30', 14, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('prog-ydp3-health', 'ydp-sports-3', '저녁 헬스 PT 그룹반', '헬스',
 '전문 트레이너가 체성분 분석 후 개인별 맞춤 웨이트 루틴을 지도하는 소규모 그룹 PT입니다. (상담 후 반 배정)',
 110000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '19:00', '20:00', 10, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'CONSULTATION', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 4. 신길책마루문화센터 체육시설 (2개)
('prog-singil-kids-swim', 'ydp-singil-maru', '어린이 수영 교실', '수영',
 '초등학생을 대상으로 생존수영과 기본 영법을 안전하고 즐겁게 익히는 어린이 수영 강좌입니다.',
 55000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '16:00', '17:00', 16, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('prog-singil-aqua', 'ydp-singil-maru', '주부 아쿠아로빅', '수영',
 '물의 부력을 이용해 관절 부담 없이 유산소·근력 운동을 함께하는 활기찬 아쿠아로빅 반입니다.',
 50000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '11:00', '12:00', 20, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 5. 영등포 다목적배드민턴체육관 (2개)
('prog-badminton-worker', 'ydp-badminton', '직장인 배드민턴 레슨', '배드민턴',
 '복식 로테이션, 드롭·스매시 실전 기술까지 집중 훈련하는 직장인 저녁 배드민턴 레슨입니다.',
 65000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '19:30', '21:00', 16, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('prog-badminton-weekend', 'ydp-badminton', '주말 동호회 기초반', '배드민턴',
 '주말 오전에 부담 없이 참여해 기초 스트로크와 미니 게임을 즐기는 동호회 입문반입니다.',
 58000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '10:00', '11:30', 16, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 6. 영등포 스포츠클라이밍 경기장 (2개)
('prog-climbing-intro', 'ydp-climbing', '클라이밍 입문 강습', '클라이밍',
 '기본 안전 수칙, 홀드 잡기, 밸런스 이동 등 암벽등반을 처음 시작하는 성인 입문 강습입니다.',
 80000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '19:00', '20:30', 12, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('prog-climbing-youth', 'ydp-climbing', '청소년 스포츠클라이밍반', '클라이밍',
 '성장기 청소년의 집중력과 전신 근력을 기르는 전문 지도자 강습 프로그램입니다. (사전 안전 상담 진행)',
 70000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '14:00', '15:30', 12, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'CONSULTATION', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 7. 브라이튼 여의도 스포츠라운지 (2개)
('prog-brighten-golf', 'ydp-brighten', '스크린 파크골프 기초반', '파크골프',
 '어드레스, 퍼팅 거리감, 코스 공략법을 실내 스크린으로 쉽게 배우는 파크골프 기초반입니다.',
 65000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '10:00', '11:00', 8, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),
('prog-brighten-stretch', 'ydp-brighten', '점심 직장인 스트레칭', '요가',
 '여의도 직장인을 위해 점심시간 40분 동안 거북목과 허리 피로를 풀어주는 리프레시 요가·스트레칭입니다.',
 45000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '12:10', '12:50', 15, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 8. 영등포 파크골프장 (1개)
('prog-parkgolf-senior', 'ydp-parkgolf', '시니어 파크골프 입문반', '파크골프',
 '안양천변 36홀 천연잔디 코스에서 규칙·에티켓과 기본 스윙을 익히는 시니어 입문 프로그램입니다.',
 40000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '09:00', '10:30', 16, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 9. 대림운동장 인조잔디구장 (1개)
('prog-daerim-youth', 'ydp-daerim-field', '주말 유소년 축구교실', '축구',
 '기본 드리블·패스·협동 미니게임을 통해 즐겁게 배우는 초등 유소년 주말 축구교실입니다.',
 50000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '09:30', '11:00', 24, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator'),

-- 10. 영롱이억새구장 (1개)
('prog-yeolongi-soccer', 'ydp-yeolongi-field', '주말 생활축구 기초 클리닉', '축구',
 '안양천변 야외 구장에서 기본기 패스·슈팅과 실전 포지션 플레이를 배우는 주말 성인 축구 클리닉입니다.',
 45000, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY),
 '08:00', '09:30', 22, NOW(3) - INTERVAL 1 DAY, NOW(3) + INTERVAL 30 DAY,
 'DIRECT', 'PUBLIC', 'ACTIVE', 'demo-operator', 'demo-operator');

-- ---------------------------------------------------------------------
-- 9. 프로그램 수업 요일 (program_weekday: 0=일, 1=월, 2=화, 3=수, 4=목, 5=금, 6=토)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO program_weekday (program_id, weekday) VALUES
('prog-ydp1-swim', 1), ('prog-ydp1-swim', 3), ('prog-ydp1-swim', 5),
('prog-ydp1-pilates', 2), ('prog-ydp1-pilates', 4),
('prog-ydp1-badminton', 1), ('prog-ydp1-badminton', 3), ('prog-ydp1-badminton', 5),

('prog-ydp2-yoga', 1), ('prog-ydp2-yoga', 3), ('prog-ydp2-yoga', 5),
('prog-ydp2-spinning', 2), ('prog-ydp2-spinning', 4),
('prog-ydp2-swim', 1), ('prog-ydp2-swim', 3), ('prog-ydp2-swim', 5),

('prog-ydp3-swim', 1), ('prog-ydp3-swim', 3), ('prog-ydp3-swim', 5),
('prog-ydp3-pilates', 2), ('prog-ydp3-pilates', 4),
('prog-ydp3-health', 1), ('prog-ydp3-health', 3), ('prog-ydp3-health', 5),

('prog-singil-kids-swim', 2), ('prog-singil-kids-swim', 4),
('prog-singil-aqua', 2), ('prog-singil-aqua', 4), ('prog-singil-aqua', 5),

('prog-badminton-worker', 2), ('prog-badminton-worker', 4),
('prog-badminton-weekend', 0), ('prog-badminton-weekend', 6),

('prog-climbing-intro', 3), ('prog-climbing-intro', 5),
('prog-climbing-youth', 0), ('prog-climbing-youth', 6),

('prog-brighten-golf', 2), ('prog-brighten-golf', 4),
('prog-brighten-stretch', 1), ('prog-brighten-stretch', 3), ('prog-brighten-stretch', 5),

('prog-parkgolf-senior', 2), ('prog-parkgolf-senior', 4),

('prog-daerim-youth', 0), ('prog-daerim-youth', 6),

('prog-yeolongi-soccer', 6);

-- =====================================================================
-- [PART B] 강서구(6) · 양천구(7) · 구로구(11) 구립 체육시설 24곳
-- =====================================================================
-- ---------------------------------------------------------------------
-- 1. 센터 24곳 (강서구 6 · 양천구 7 · 구로구 11)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center (
  id, name, region, address, detail_address, latitude, longitude,
  description, facilities_info, operating_hours, weekday_hours, weekend_hours, holidays,
  approval_status, operation_status, business_status
) VALUES
-- [강서구 — 6곳]
(
  'seed-gs-01',
  '강서구민올림픽체육센터',
  '서울특별시 강서구',
  '서울특별시 강서구 화곡로65길 62',
  '등촌동 강서구민올림픽체육센터 본관',
  37.5528000, 126.8524000,
  '강서구민의 건강한 여가와 생활체육 증진을 위해 운영되는 대표 종합 실내체육센터로 수영장, 헬스장, 실내골프연습장, 대체육관 및 다양한 GX 강좌를 제공합니다.',
  '25m 6레인 실내 수영장, 최신식 헬스장, 실내 골프연습장, 대체육관(배드민턴·농구), 다목적 탁구장, 요가·필라테스 GX룸, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gs-02',
  '마곡레포츠센터',
  '서울특별시 강서구',
  '서울특별시 강서구 양천로 251',
  '마곡동 마곡레포츠센터 본관',
  37.5681000, 126.8392000,
  '마곡지구 인근의 복합 생활체육센터로 수영장, 헬스장, 실내 인공암벽등반(클라이밍) 시설과 탁구·요가·필라테스·에어로빅 강좌를 함께 운영합니다.',
  '실내 수영장, 피트니스 헬스장, 실내 인공암벽 클라이밍장, 생활 탁구장, GX 스튜디오(요가·필라테스·에어로빅), 탈의·샤워실 및 부설주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gs-03',
  '가양레포츠센터',
  '서울특별시 강서구',
  '서울특별시 강서구 양천로61길 101',
  '가양동 가양유수지 내 가양레포츠센터',
  37.5602000, 126.8653000,
  '가양유수지 부지에 조성된 종합 레포츠 시설로 야외 인조잔디 축구장·야구장·족구장과 실내 다목적체육관을 갖추어 구민과 동호인 모두 이용하기 좋습니다.',
  '야외 인조잔디 축구장, 야구·족구 겸용 운동장, 다목적 실내체육관(농구·탁구·체조), 야간 조명시설, 탈의실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00',
  '06:00 ~ 22:00',
  '07:00 ~ 21:00',
  '둘째·넷째 월요일, 설·추석 연휴',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gs-04',
  '공항동문화체육센터',
  '서울특별시 강서구',
  '서울특별시 강서구 송정로 45',
  '공항동 복합문화체육센터 체육시설',
  37.5562000, 126.8125000,
  '공항동 생활권 주민을 위한 문화·체육 복합시설로 쾌적한 실내 수영장과 헬스장, 중장년층에 인기 있는 아쿠아로빅 프로그램을 운영합니다.',
  '실내 수영장(성인·유아풀), 웨이트·유산소 헬스장, 다목적 GX·피트니스 룸, 탈의실, 샤워실 및 공영주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gs-05',
  '마곡 실내배드민턴장',
  '서울특별시 강서구',
  '서울특별시 강서구 양천로 251',
  '마곡동 실내배드민턴 전용관',
  37.5684000, 126.8396000,
  '높은 층고와 전용 탄성 마루바닥, 눈부심 방지 LED 조명을 갖춘 마곡동 실내배드민턴 전용 체육관으로 동호인 대관과 레슨 프로그램을 운영합니다.',
  '실내 배드민턴 전용 12코트(A·B구역), 관람석, 준비운동 공간, 탈의·샤워실 및 마곡레포츠 부설주차장',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00',
  '06:00 ~ 22:00',
  '07:00 ~ 21:00',
  '매월 첫째·셋째 월요일, 설·추석 연휴',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gs-06',
  '우장산공원 체육시설',
  '서울특별시 강서구',
  '서울특별시 강서구 화곡로 302',
  '화곡동 우장산근린공원 야외 체육시설',
  37.5513000, 126.8423000,
  '도심 속 숲길과 어우러진 우장산근린공원 내 야외 체육시설로 정규 인조잔디 축구장과 야외 테니스코트를 갖추고 있습니다.',
  '우장산 인조잔디 축구장, 야외 테니스코트 4면, 야간 LED 조명탑, 관람 스탠드, 음수대 및 공원 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '우천 시 및 시설 정비일',
  'APPROVED', 'ACTIVE', 'OPEN'
),

-- [양천구 — 7곳]
(
  'seed-yc-01',
  '양천구민체육센터',
  '서울특별시 양천구',
  '서울특별시 양천구 목동동로 87',
  '신정동 양천구민체육센터 본관',
  37.5164760, 126.8644110,
  '양천구시설관리공단이 운영하는 대표 종합 실내체육센터로 수영, 헬스, 필라테스, 요가, 배드민턴, 농구, 탁구 등 전 연령층 생활체육 프로그램을 제공합니다.',
  '25m 6레인 실내 수영장, 최신 피트니스 헬스장, 대체육관(배드민턴·농구), 지하 탁구장, 요가·필라테스 전용실, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-yc-02',
  '신월문화체육센터',
  '서울특별시 양천구',
  '서울특별시 양천구 지양로 47',
  '신월동 신월문화체육센터 본관',
  37.5198560, 126.8350650,
  '신월동 지역 주민을 위한 문화·체육 거점 시설로 쾌적한 수질 관리의 실내 수영장과 헬스, 요가·필라테스 프로그램을 운영합니다.',
  '실내 수영장, 웨이트·유산소 헬스장, 다목적 요가·GX 스튜디오, 탈의실, 사물함 및 지하주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-yc-03',
  '목동문화체육센터',
  '서울특별시 양천구',
  '서울특별시 양천구 목동중앙본로 73',
  '목동 목동문화체육센터 본관',
  37.5428330, 126.8691250,
  '목동 생활권 구민의 건강 증진을 위한 종합 체육센터로 실내 수영장, 헬스장, 실내 골프연습장 및 필라테스 스튜디오를 갖추고 있습니다.',
  '실내 수영장, 피트니스 헬스장, 실내 골프연습장, 다목적 필라테스 홀, 샤워실 및 부설주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-yc-04',
  '계남다목적체육관',
  '서울특별시 양천구',
  '서울특별시 양천구 신정로 273-5',
  '신정동 계남근린공원 내 다목적체육관',
  37.5090120, 126.8481230,
  '계남근린공원 자연환경 속에 자리한 실내 전용 구기 체육관으로 배드민턴과 농구 동호회 대관 및 생활체육 레슨에 최적화되어 있습니다.',
  '다목적 실내체육관(배드민턴 코트·정규 실내 농구장), 관람석, 음향장비, 탈의·샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00',
  '06:00 ~ 22:00',
  '07:00 ~ 21:00',
  '둘째·넷째 월요일, 설·추석 연휴',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-yc-05',
  '건강힐링문화관',
  '서울특별시 양천구',
  '서울특별시 양천구 남부순환로83길 54',
  '신월동 건강힐링문화관 웰니스동',
  37.5171380, 126.8489920,
  '체형 교정과 심신 치유에 특화된 양천구 웰니스 체육시설로 요가, 필라테스, 맞춤 체력 단련 헬스 프로그램을 운영합니다.',
  '웰니스 요가·명상 스튜디오, 소도구 필라테스실, 재활·체력단련 헬스장, 인바디 측정실 및 휴게 라운지',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-yc-06',
  '목동테니스장',
  '서울특별시 양천구',
  '서울특별시 양천구 목동동로 298',
  '목동종합운동장 내 야외 하드코트 18면',
  37.5281320, 126.8765210,
  '서울 서남권 최대 규모인 야외 하드코트 18면을 보유한 목동종합운동장 내 구립 테니스장으로 동호인 경기 및 체계적인 레슨을 운영합니다.',
  '야외 하드코트 18면(A구역 1~9번, B구역 10~18번), 야간 조명시설, 휴게 쉼터, 탈의실 및 대형 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '우천 시 및 시설 정비일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-yc-07',
  '해누리체육공원',
  '서울특별시 양천구',
  '서울특별시 양천구 안양천로 711',
  '신정동 안양천변 해누리체육공원',
  37.5117420, 126.8738330,
  '안양천 수변 생태공원과 맞닿아 개방감이 뛰어난 야외 종합 구기 체육공원으로 축구장, 풋살장, 족구장, 야외 농구장을 갖추고 있습니다.',
  '정규 인조잔디 축구장, 야외 풋살장, 전용 족구장, 야외 농구코트, 야간 조명탑, 화장실 및 공원 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '우천 시 및 시설 정비일',
  'APPROVED', 'ACTIVE', 'OPEN'
),

-- [구로구 — 11곳]
(
  'seed-gr-01',
  '구로구민체육센터',
  '서울특별시 구로구',
  '서울특별시 구로구 고척로45길 39',
  '고척동 구로구민체육센터 본관',
  37.5065810, 126.8532760,
  '구로구시설관리공단이 운영하는 대표 종합체육센터로 수영, 헬스, 필라테스, 요가뿐 아니라 스피닝과 유도까지 폭넓은 강좌를 제공합니다.',
  '25m 실내 수영장, 최신 웨이트·유산소 헬스장, 유도·다목적 무도장, 스피닝 전용실, 요가·필라테스실, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gr-02',
  '신도림생활체육관',
  '서울특별시 구로구',
  '서울특별시 구로구 경인로67길 149',
  '신도림동 신도림생활체육관',
  37.5091700, 126.8911100,
  '신도림역 인근의 교통 접근성이 우수한 구립 종합생활체육관으로 수영, 헬스, 실내 골프, 탁구, 필라테스, 요가 시설을 두루 갖추고 있습니다.',
  '실내 수영장, 피트니스 헬스장, 실내 골프연습장, 전용 탁구장, GX·필라테스·요가실, 샤워실 및 부설주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gr-03',
  '구로G밸리체육관',
  '서울특별시 구로구',
  '서울특별시 구로구 디지털로26길 87',
  '구로동 G밸리 직장인 체육관',
  37.4832000, 126.8965000,
  '구로디지털단지(G밸리) 직장인과 인근 주민을 위한 도심형 실내체육관으로 헬스, 필라테스, 실내 골프 연습 프로그램을 운영합니다.',
  '프리미엄 피트니스 헬스장, 기구·소도구 필라테스 스튜디오, 실내 골프 스윙 분석실, 개인 락커 및 샤워실',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gr-04',
  '항동생활체육관',
  '서울특별시 구로구',
  '서울특별시 구로구 항동로 24',
  '항동 항동생활체육관 본관',
  37.4789000, 126.8242000,
  '항동지구 주민들을 위해 조성된 신설 생활체육관으로 배드민턴·농구 다목적체육관과 탁구장, 그리고 구립 실내 볼링장을 함께 운영합니다.',
  '다목적 실내체육관(배드민턴·농구), 구립 실내 볼링장(자동 스코어 레인), 주민 탁구장, 관람석 및 지하주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 월요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gr-05',
  '개웅산생활체육관',
  '서울특별시 구로구',
  '서울특별시 구로구 개봉로3길 108-20',
  '개봉동 개웅산근린공원 생활체육관',
  37.4853100, 126.8496000,
  '개웅산근린공원 숲세권에 위치한 쾌적한 생활체육관으로 헬스, 필라테스, 요가, 줌바 댄스 및 실내 배드민턴 코트를 이용할 수 있습니다.',
  '실내 배드민턴 다목적코트, 피트니스 헬스장, GX·줌바 댄스 홀, 요가·필라테스실, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gr-06',
  '구로구민생활체육관',
  '서울특별시 구로구',
  '서울특별시 구로구 새말로18길 31',
  '구로동 구로구민생활체육관',
  37.5052300, 126.8928060,
  '구로동 생활권 중심에 위치한 구민 친화형 체육관으로 활기찬 에어로빅·댄스·요가 GX 강좌와 전용 탁구장을 운영합니다.',
  '구민 생활 탁구장, 다목적 GX·댄스실(에어로빅·방송·라인댄스), 요가 스튜디오, 탈의실 및 휴게공간',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 22:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gr-07',
  '50플러스수영장',
  '서울특별시 구로구',
  '서울특별시 구로구 오류로 36-25',
  '천왕동 50플러스 남부캠퍼스 수영장',
  37.4821000, 126.8398000,
  '서울시50플러스 남부캠퍼스 내에 마련된 실내 수영 전용 시설로 중장년층과 지역 주민의 관절 친화적 수영·아쿠아로빅 강좌를 운영합니다.',
  '실내 25m 수영장(수온 유지 시스템), 수중 재활·아쿠아로빅 전용 레인, 배리어프리 탈의·샤워실 및 주차장',
  '평일 06:00 ~ 21:00 / 주말 09:00 ~ 18:00',
  '06:00 ~ 21:00',
  '09:00 ~ 18:00',
  '매주 일요일, 법정공휴일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gr-08',
  '계남근린공원 테니스장',
  '서울특별시 구로구',
  '서울특별시 구로구 중앙로17길 10',
  '고척동 계남근린공원 테니스장 (실내 3면·실외 1면)',
  37.5021000, 126.8525000,
  '사계절 내내 날씨 제약 없이 이용할 수 있는 실내 테니스코트 3면과 쾌적한 실외 코트 1면을 함께 갖춘 고척동 구립 테니스장입니다.',
  '전천후 실내 테니스코트 3면, 실외 테니스코트 1면, 야간 LED 조명, 선수 휴게실, 샤워실 및 공원 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '둘째·넷째 월요일, 시설 정비일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gr-09',
  '신도림 테니스장',
  '서울특별시 구로구',
  '서울특별시 구로구 신도림동 276-4',
  '신도림동 실내 테니스장 (실내 4면)',
  37.5105000, 126.8867000,
  '신도림 생활권에서 우천·미세먼지 걱정 없이 즐길 수 있는 실내 4면 전용 테니스장으로 코트 대관과 직장인·동호인 레슨을 운영합니다.',
  '실내 하드코트 4면(A·B구역), 냉난방 및 환기 시스템, 휴게 데크, 탈의·샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '06:00 ~ 22:00',
  '매월 첫째·셋째 월요일, 설·추석 연휴',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gr-10',
  '오류고가 배드민턴장',
  '서울특별시 구로구',
  '서울특별시 구로구 오류동 90-22',
  '오류동 오류고가 하부 실내배드민턴장 (실내 10면)',
  37.4912000, 126.8374000,
  '오류고가 하부 유휴공간을 쾌적한 실내 생활체육 공간으로 탈바꿈시킨 10면 규모의 구립 배드민턴 전용 체육관입니다.',
  '실내 배드민턴 전용 10코트(1~10번), 충격흡수 바닥재, 조명·환기 설비, 휴게 벤치 및 탈의실',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00',
  '06:00 ~ 22:00',
  '07:00 ~ 21:00',
  '둘째·넷째 월요일, 시설 정비일',
  'APPROVED', 'ACTIVE', 'OPEN'
),
(
  'seed-gr-11',
  '구로누리 배드민턴장',
  '서울특별시 구로구',
  '서울특별시 구로구 새말로18길 39',
  '구로동 구로누리 실내배드민턴장 (실내 7면)',
  37.5055000, 126.8931000,
  '구로구민생활체육관 바로 옆에 조성된 실내 7면 배드민턴 전용관으로 쾌적한 코트 간격과 밝은 조명을 갖추고 있습니다.',
  '실내 배드민턴 전용 7코트(1~7번), 냉난방 설비, 관람 휴게공간, 탈의실 및 인근 공영주차장',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00',
  '06:00 ~ 22:00',
  '07:00 ~ 21:00',
  '둘째·넷째 월요일, 시설 정비일',
  'APPROVED', 'ACTIVE', 'OPEN'
);

-- ---------------------------------------------------------------------
-- 2. 센터별 제공 종목 (center_sport — 총 88건)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center_sport (center_id, sport) VALUES
-- 강서구
('seed-gs-01', '수영'), ('seed-gs-01', '헬스'), ('seed-gs-01', '골프'), ('seed-gs-01', '배드민턴'),
('seed-gs-01', '농구'), ('seed-gs-01', '탁구'), ('seed-gs-01', '요가'), ('seed-gs-01', '필라테스'),
('seed-gs-02', '수영'), ('seed-gs-02', '헬스'), ('seed-gs-02', '클라이밍'), ('seed-gs-02', '탁구'),
('seed-gs-02', '요가'), ('seed-gs-02', '필라테스'), ('seed-gs-02', '에어로빅'),
('seed-gs-03', '축구'), ('seed-gs-03', '야구'), ('seed-gs-03', '족구'), ('seed-gs-03', '탁구'),
('seed-gs-03', '농구'), ('seed-gs-03', '체조'),
('seed-gs-04', '수영'), ('seed-gs-04', '헬스'), ('seed-gs-04', '아쿠아로빅'),
('seed-gs-05', '배드민턴'),
('seed-gs-06', '축구'), ('seed-gs-06', '테니스'),
-- 양천구
('seed-yc-01', '수영'), ('seed-yc-01', '헬스'), ('seed-yc-01', '필라테스'), ('seed-yc-01', '배드민턴'),
('seed-yc-01', '농구'), ('seed-yc-01', '탁구'), ('seed-yc-01', '요가'),
('seed-yc-02', '수영'), ('seed-yc-02', '헬스'), ('seed-yc-02', '요가'), ('seed-yc-02', '필라테스'),
('seed-yc-03', '수영'), ('seed-yc-03', '헬스'), ('seed-yc-03', '골프'), ('seed-yc-03', '필라테스'),
('seed-yc-04', '배드민턴'), ('seed-yc-04', '농구'),
('seed-yc-05', '요가'), ('seed-yc-05', '필라테스'), ('seed-yc-05', '헬스'),
('seed-yc-06', '테니스'),
('seed-yc-07', '축구'), ('seed-yc-07', '풋살'), ('seed-yc-07', '족구'), ('seed-yc-07', '농구'),
-- 구로구
('seed-gr-01', '수영'), ('seed-gr-01', '헬스'), ('seed-gr-01', '필라테스'), ('seed-gr-01', '요가'),
('seed-gr-01', '스피닝'), ('seed-gr-01', '유도'),
('seed-gr-02', '수영'), ('seed-gr-02', '헬스'), ('seed-gr-02', '골프'), ('seed-gr-02', '탁구'),
('seed-gr-02', '필라테스'), ('seed-gr-02', '요가'),
('seed-gr-03', '헬스'), ('seed-gr-03', '필라테스'), ('seed-gr-03', '골프'),
('seed-gr-04', '배드민턴'), ('seed-gr-04', '농구'), ('seed-gr-04', '탁구'), ('seed-gr-04', '볼링'),
('seed-gr-05', '헬스'), ('seed-gr-05', '필라테스'), ('seed-gr-05', '요가'), ('seed-gr-05', '댄스'), ('seed-gr-05', '배드민턴'),
('seed-gr-06', '에어로빅'), ('seed-gr-06', '탁구'), ('seed-gr-06', '댄스'), ('seed-gr-06', '요가'),
('seed-gr-07', '수영'), ('seed-gr-07', '아쿠아로빅'),
('seed-gr-08', '테니스'),
('seed-gr-09', '테니스'),
('seed-gr-10', '배드민턴'),
('seed-gr-11', '배드민턴');

-- ---------------------------------------------------------------------
-- 3. 센터 운영자 연결 (24개 센터 모두 demo-operator 소유, ACTIVE)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center_operator (id, user_id, center_id, membership_status, granted_by) VALUES
('op-seed-gs-01', 'demo-operator', 'seed-gs-01', 'ACTIVE', 'demo-admin'),
('op-seed-gs-02', 'demo-operator', 'seed-gs-02', 'ACTIVE', 'demo-admin'),
('op-seed-gs-03', 'demo-operator', 'seed-gs-03', 'ACTIVE', 'demo-admin'),
('op-seed-gs-04', 'demo-operator', 'seed-gs-04', 'ACTIVE', 'demo-admin'),
('op-seed-gs-05', 'demo-operator', 'seed-gs-05', 'ACTIVE', 'demo-admin'),
('op-seed-gs-06', 'demo-operator', 'seed-gs-06', 'ACTIVE', 'demo-admin'),
('op-seed-yc-01', 'demo-operator', 'seed-yc-01', 'ACTIVE', 'demo-admin'),
('op-seed-yc-02', 'demo-operator', 'seed-yc-02', 'ACTIVE', 'demo-admin'),
('op-seed-yc-03', 'demo-operator', 'seed-yc-03', 'ACTIVE', 'demo-admin'),
('op-seed-yc-04', 'demo-operator', 'seed-yc-04', 'ACTIVE', 'demo-admin'),
('op-seed-yc-05', 'demo-operator', 'seed-yc-05', 'ACTIVE', 'demo-admin'),
('op-seed-yc-06', 'demo-operator', 'seed-yc-06', 'ACTIVE', 'demo-admin'),
('op-seed-yc-07', 'demo-operator', 'seed-yc-07', 'ACTIVE', 'demo-admin'),
('op-seed-gr-01', 'demo-operator', 'seed-gr-01', 'ACTIVE', 'demo-admin'),
('op-seed-gr-02', 'demo-operator', 'seed-gr-02', 'ACTIVE', 'demo-admin'),
('op-seed-gr-03', 'demo-operator', 'seed-gr-03', 'ACTIVE', 'demo-admin'),
('op-seed-gr-04', 'demo-operator', 'seed-gr-04', 'ACTIVE', 'demo-admin'),
('op-seed-gr-05', 'demo-operator', 'seed-gr-05', 'ACTIVE', 'demo-admin'),
('op-seed-gr-06', 'demo-operator', 'seed-gr-06', 'ACTIVE', 'demo-admin'),
('op-seed-gr-07', 'demo-operator', 'seed-gr-07', 'ACTIVE', 'demo-admin'),
('op-seed-gr-08', 'demo-operator', 'seed-gr-08', 'ACTIVE', 'demo-admin'),
('op-seed-gr-09', 'demo-operator', 'seed-gr-09', 'ACTIVE', 'demo-admin'),
('op-seed-gr-10', 'demo-operator', 'seed-gr-10', 'ACTIVE', 'demo-admin'),
('op-seed-gr-11', 'demo-operator', 'seed-gr-11', 'ACTIVE', 'demo-admin');

-- ---------------------------------------------------------------------
-- 4. 승인 완료된 센터 등록 신청 이력 (상세 API 연락처 contact 연계용)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO center_application (
  id, owner_id, proposed_name, proposed_region, proposed_address, proposed_detail_address,
  proposed_latitude, proposed_longitude, proposed_sports, proposed_description, proposed_facilities_info,
  proposed_operating_hours, proposed_weekday_hours, proposed_weekend_hours, proposed_holidays,
  representative_name, contact, approval_status, reviewed_by, reviewed_at, approved_center_id
) VALUES
-- 강서구
(
  'app-seed-gs-01', 'demo-operator', '강서구민올림픽체육센터', '서울특별시 강서구',
  '서울특별시 강서구 화곡로65길 62', '등촌동 강서구민올림픽체육센터 본관',
  37.5528000, 126.8524000, JSON_ARRAY('수영','헬스','골프','배드민턴','농구','탁구','요가','필라테스'),
  '강서구민의 건강한 여가와 생활체육 증진을 위해 운영되는 대표 종합 실내체육센터로 수영장, 헬스장, 실내골프연습장, 대체육관 및 다양한 GX 강좌를 제공합니다.',
  '25m 6레인 실내 수영장, 최신식 헬스장, 실내 골프연습장, 대체육관(배드민턴·농구), 다목적 탁구장, 요가·필라테스 GX룸, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '강서구시설관리공단', '02-3661-1999', 'APPROVED', 'demo-admin', NOW(3), 'seed-gs-01'
),
(
  'app-seed-gs-02', 'demo-operator', '마곡레포츠센터', '서울특별시 강서구',
  '서울특별시 강서구 양천로 251', '마곡동 마곡레포츠센터 본관',
  37.5681000, 126.8392000, JSON_ARRAY('수영','헬스','클라이밍','탁구','요가','필라테스','에어로빅'),
  '마곡지구 인근의 복합 생활체육센터로 수영장, 헬스장, 실내 인공암벽등반(클라이밍) 시설과 탁구·요가·필라테스·에어로빅 강좌를 함께 운영합니다.',
  '실내 수영장, 피트니스 헬스장, 실내 인공암벽 클라이밍장, 생활 탁구장, GX 스튜디오(요가·필라테스·에어로빅), 탈의·샤워실 및 부설주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '강서구시설관리공단', '02-3663-7171', 'APPROVED', 'demo-admin', NOW(3), 'seed-gs-02'
),
(
  'app-seed-gs-03', 'demo-operator', '가양레포츠센터', '서울특별시 강서구',
  '서울특별시 강서구 양천로61길 101', '가양동 가양유수지 내 가양레포츠센터',
  37.5602000, 126.8653000, JSON_ARRAY('축구','야구','족구','탁구','농구','체조'),
  '가양유수지 부지에 조성된 종합 레포츠 시설로 야외 인조잔디 축구장·야구장·족구장과 실내 다목적체육관을 갖추어 구민과 동호인 모두 이용하기 좋습니다.',
  '야외 인조잔디 축구장, 야구·족구 겸용 운동장, 다목적 실내체육관(농구·탁구·체조), 야간 조명시설, 탈의실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00', '06:00 ~ 22:00', '07:00 ~ 21:00', '둘째·넷째 월요일, 설·추석 연휴',
  '강서구시설관리공단', '02-3662-9081', 'APPROVED', 'demo-admin', NOW(3), 'seed-gs-03'
),
(
  'app-seed-gs-04', 'demo-operator', '공항동문화체육센터', '서울특별시 강서구',
  '서울특별시 강서구 송정로 45', '공항동 복합문화체육센터 체육시설',
  37.5562000, 126.8125000, JSON_ARRAY('수영','헬스','아쿠아로빅'),
  '공항동 생활권 주민을 위한 문화·체육 복합시설로 쾌적한 실내 수영장과 헬스장, 중장년층에 인기 있는 아쿠아로빅 프로그램을 운영합니다.',
  '실내 수영장(성인·유아풀), 웨이트·유산소 헬스장, 다목적 GX·피트니스 룸, 탈의실, 샤워실 및 공영주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '강서구시설관리공단', '02-2666-9003', 'APPROVED', 'demo-admin', NOW(3), 'seed-gs-04'
),
(
  'app-seed-gs-05', 'demo-operator', '마곡 실내배드민턴장', '서울특별시 강서구',
  '서울특별시 강서구 양천로 251', '마곡동 실내배드민턴 전용관',
  37.5684000, 126.8396000, JSON_ARRAY('배드민턴'),
  '높은 층고와 전용 탄성 마루바닥, 눈부심 방지 LED 조명을 갖춘 마곡동 실내배드민턴 전용 체육관으로 동호인 대관과 레슨 프로그램을 운영합니다.',
  '실내 배드민턴 전용 12코트(A·B구역), 관람석, 준비운동 공간, 탈의·샤워실 및 마곡레포츠 부설주차장',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00', '06:00 ~ 22:00', '07:00 ~ 21:00', '매월 첫째·셋째 월요일, 설·추석 연휴',
  '강서구시설관리공단', '02-2607-9113', 'APPROVED', 'demo-admin', NOW(3), 'seed-gs-05'
),
(
  'app-seed-gs-06', 'demo-operator', '우장산공원 체육시설', '서울특별시 강서구',
  '서울특별시 강서구 화곡로 302', '화곡동 우장산근린공원 야외 체육시설',
  37.5513000, 126.8423000, JSON_ARRAY('축구','테니스'),
  '도심 속 숲길과 어우러진 우장산근린공원 내 야외 체육시설로 정규 인조잔디 축구장과 야외 테니스코트를 갖추고 있습니다.',
  '우장산 인조잔디 축구장, 야외 테니스코트 4면, 야간 LED 조명탑, 관람 스탠드, 음수대 및 공원 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00', '06:00 ~ 22:00', '06:00 ~ 22:00', '우천 시 및 시설 정비일',
  '강서구시설관리공단', '010-0000-0001', -- 임시번호
  'APPROVED', 'demo-admin', NOW(3), 'seed-gs-06'
),
-- 양천구
(
  'app-seed-yc-01', 'demo-operator', '양천구민체육센터', '서울특별시 양천구',
  '서울특별시 양천구 목동동로 87', '신정동 양천구민체육센터 본관',
  37.5164760, 126.8644110, JSON_ARRAY('수영','헬스','필라테스','배드민턴','농구','탁구','요가'),
  '양천구시설관리공단이 운영하는 대표 종합 실내체육센터로 수영, 헬스, 필라테스, 요가, 배드민턴, 농구, 탁구 등 전 연령층 생활체육 프로그램을 제공합니다.',
  '25m 6레인 실내 수영장, 최신 피트니스 헬스장, 대체육관(배드민턴·농구), 지하 탁구장, 요가·필라테스 전용실, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '양천구시설관리공단', '02-2652-1792', 'APPROVED', 'demo-admin', NOW(3), 'seed-yc-01'
),
(
  'app-seed-yc-02', 'demo-operator', '신월문화체육센터', '서울특별시 양천구',
  '서울특별시 양천구 지양로 47', '신월동 신월문화체육센터 본관',
  37.5198560, 126.8350650, JSON_ARRAY('수영','헬스','요가','필라테스'),
  '신월동 지역 주민을 위한 문화·체육 거점 시설로 쾌적한 수질 관리의 실내 수영장과 헬스, 요가·필라테스 프로그램을 운영합니다.',
  '실내 수영장, 웨이트·유산소 헬스장, 다목적 요가·GX 스튜디오, 탈의실, 사물함 및 지하주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '양천구시설관리공단', '02-2605-4093', 'APPROVED', 'demo-admin', NOW(3), 'seed-yc-02'
),
(
  'app-seed-yc-03', 'demo-operator', '목동문화체육센터', '서울특별시 양천구',
  '서울특별시 양천구 목동중앙본로 73', '목동 목동문화체육센터 본관',
  37.5428330, 126.8691250, JSON_ARRAY('수영','헬스','골프','필라테스'),
  '목동 생활권 구민의 건강 증진을 위한 종합 체육센터로 실내 수영장, 헬스장, 실내 골프연습장 및 필라테스 스튜디오를 갖추고 있습니다.',
  '실내 수영장, 피트니스 헬스장, 실내 골프연습장, 다목적 필라테스 홀, 샤워실 및 부설주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '양천구시설관리공단', '02-2062-1862', 'APPROVED', 'demo-admin', NOW(3), 'seed-yc-03'
),
(
  'app-seed-yc-04', 'demo-operator', '계남다목적체육관', '서울특별시 양천구',
  '서울특별시 양천구 신정로 273-5', '신정동 계남근린공원 내 다목적체육관',
  37.5090120, 126.8481230, JSON_ARRAY('배드민턴','농구'),
  '계남근린공원 자연환경 속에 자리한 실내 전용 구기 체육관으로 배드민턴과 농구 동호회 대관 및 생활체육 레슨에 최적화되어 있습니다.',
  '다목적 실내체육관(배드민턴 코트·정규 실내 농구장), 관람석, 음향장비, 탈의·샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00', '06:00 ~ 22:00', '07:00 ~ 21:00', '둘째·넷째 월요일, 설·추석 연휴',
  '양천구시설관리공단', '02-2606-9301', 'APPROVED', 'demo-admin', NOW(3), 'seed-yc-04'
),
(
  'app-seed-yc-05', 'demo-operator', '건강힐링문화관', '서울특별시 양천구',
  '서울특별시 양천구 남부순환로83길 54', '신월동 건강힐링문화관 웰니스동',
  37.5171380, 126.8489920, JSON_ARRAY('요가','필라테스','헬스'),
  '체형 교정과 심신 치유에 특화된 양천구 웰니스 체육시설로 요가, 필라테스, 맞춤 체력 단련 헬스 프로그램을 운영합니다.',
  '웰니스 요가·명상 스튜디오, 소도구 필라테스실, 재활·체력단련 헬스장, 인바디 측정실 및 휴게 라운지',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '양천구시설관리공단', '02-2691-9810', 'APPROVED', 'demo-admin', NOW(3), 'seed-yc-05'
),
(
  'app-seed-yc-06', 'demo-operator', '목동테니스장', '서울특별시 양천구',
  '서울특별시 양천구 목동동로 298', '목동종합운동장 내 야외 하드코트 18면',
  37.5281320, 126.8765210, JSON_ARRAY('테니스'),
  '서울 서남권 최대 규모인 야외 하드코트 18면을 보유한 목동종합운동장 내 구립 테니스장으로 동호인 경기 및 체계적인 레슨을 운영합니다.',
  '야외 하드코트 18면(A구역 1~9번, B구역 10~18번), 야간 조명시설, 휴게 쉼터, 탈의실 및 대형 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00', '06:00 ~ 22:00', '06:00 ~ 22:00', '우천 시 및 시설 정비일',
  '양천구시설관리공단', '010-0000-0002', -- 임시번호
  'APPROVED', 'demo-admin', NOW(3), 'seed-yc-06'
),
(
  'app-seed-yc-07', 'demo-operator', '해누리체육공원', '서울특별시 양천구',
  '서울특별시 양천구 안양천로 711', '신정동 안양천변 해누리체육공원',
  37.5117420, 126.8738330, JSON_ARRAY('축구','풋살','족구','농구'),
  '안양천 수변 생태공원과 맞닿아 개방감이 뛰어난 야외 종합 구기 체육공원으로 축구장, 풋살장, 족구장, 야외 농구장을 갖추고 있습니다.',
  '정규 인조잔디 축구장, 야외 풋살장, 전용 족구장, 야외 농구코트, 야간 조명탑, 화장실 및 공원 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00', '06:00 ~ 22:00', '06:00 ~ 22:00', '우천 시 및 시설 정비일',
  '양천구시설관리공단', '010-0000-0003', -- 임시번호
  'APPROVED', 'demo-admin', NOW(3), 'seed-yc-07'
),
-- 구로구
(
  'app-seed-gr-01', 'demo-operator', '구로구민체육센터', '서울특별시 구로구',
  '서울특별시 구로구 고척로45길 39', '고척동 구로구민체육센터 본관',
  37.5065810, 126.8532760, JSON_ARRAY('수영','헬스','필라테스','요가','스피닝','유도'),
  '구로구시설관리공단이 운영하는 대표 종합체육센터로 수영, 헬스, 필라테스, 요가뿐 아니라 스피닝과 유도까지 폭넓은 강좌를 제공합니다.',
  '25m 실내 수영장, 최신 웨이트·유산소 헬스장, 유도·다목적 무도장, 스피닝 전용실, 요가·필라테스실, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '구로구시설관리공단', '02-2681-9595', 'APPROVED', 'demo-admin', NOW(3), 'seed-gr-01'
),
(
  'app-seed-gr-02', 'demo-operator', '신도림생활체육관', '서울특별시 구로구',
  '서울특별시 구로구 경인로67길 149', '신도림동 신도림생활체육관',
  37.5091700, 126.8911100, JSON_ARRAY('수영','헬스','골프','탁구','필라테스','요가'),
  '신도림역 인근의 교통 접근성이 우수한 구립 종합생활체육관으로 수영, 헬스, 실내 골프, 탁구, 필라테스, 요가 시설을 두루 갖추고 있습니다.',
  '실내 수영장, 피트니스 헬스장, 실내 골프연습장, 전용 탁구장, GX·필라테스·요가실, 샤워실 및 부설주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '구로구시설관리공단', '1899-9912', 'APPROVED', 'demo-admin', NOW(3), 'seed-gr-02'
),
(
  'app-seed-gr-03', 'demo-operator', '구로G밸리체육관', '서울특별시 구로구',
  '서울특별시 구로구 디지털로26길 87', '구로동 G밸리 직장인 체육관',
  37.4832000, 126.8965000, JSON_ARRAY('헬스','필라테스','골프'),
  '구로디지털단지(G밸리) 직장인과 인근 주민을 위한 도심형 실내체육관으로 헬스, 필라테스, 실내 골프 연습 프로그램을 운영합니다.',
  '프리미엄 피트니스 헬스장, 기구·소도구 필라테스 스튜디오, 실내 골프 스윙 분석실, 개인 락커 및 샤워실',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '구로구시설관리공단', '070-4119-6082', 'APPROVED', 'demo-admin', NOW(3), 'seed-gr-03'
),
(
  'app-seed-gr-04', 'demo-operator', '항동생활체육관', '서울특별시 구로구',
  '서울특별시 구로구 항동로 24', '항동 항동생활체육관 본관',
  37.4789000, 126.8242000, JSON_ARRAY('배드민턴','농구','탁구','볼링'),
  '항동지구 주민들을 위해 조성된 신설 생활체육관으로 배드민턴·농구 다목적체육관과 탁구장, 그리고 구립 실내 볼링장을 함께 운영합니다.',
  '다목적 실내체육관(배드민턴·농구), 구립 실내 볼링장(자동 스코어 레인), 주민 탁구장, 관람석 및 지하주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 월요일, 법정공휴일',
  '구로구시설관리공단', '02-2066-3002', 'APPROVED', 'demo-admin', NOW(3), 'seed-gr-04'
),
(
  'app-seed-gr-05', 'demo-operator', '개웅산생활체육관', '서울특별시 구로구',
  '서울특별시 구로구 개봉로3길 108-20', '개봉동 개웅산근린공원 생활체육관',
  37.4853100, 126.8496000, JSON_ARRAY('헬스','필라테스','요가','댄스','배드민턴'),
  '개웅산근린공원 숲세권에 위치한 쾌적한 생활체육관으로 헬스, 필라테스, 요가, 줌바 댄스 및 실내 배드민턴 코트를 이용할 수 있습니다.',
  '실내 배드민턴 다목적코트, 피트니스 헬스장, GX·줌바 댄스 홀, 요가·필라테스실, 샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '구로구시설관리공단', '02-3666-0287', 'APPROVED', 'demo-admin', NOW(3), 'seed-gr-05'
),
(
  'app-seed-gr-06', 'demo-operator', '구로구민생활체육관', '서울특별시 구로구',
  '서울특별시 구로구 새말로18길 31', '구로동 구로구민생활체육관',
  37.5052300, 126.8928060, JSON_ARRAY('에어로빅','탁구','댄스','요가'),
  '구로동 생활권 중심에 위치한 구민 친화형 체육관으로 활기찬 에어로빅·댄스·요가 GX 강좌와 전용 탁구장을 운영합니다.',
  '구민 생활 탁구장, 다목적 GX·댄스실(에어로빅·방송·라인댄스), 요가 스튜디오, 탈의실 및 휴게공간',
  '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '구로구시설관리공단', '02-858-5150', 'APPROVED', 'demo-admin', NOW(3), 'seed-gr-06'
),
(
  'app-seed-gr-07', 'demo-operator', '50플러스수영장', '서울특별시 구로구',
  '서울특별시 구로구 오류로 36-25', '천왕동 50플러스 남부캠퍼스 수영장',
  37.4821000, 126.8398000, JSON_ARRAY('수영','아쿠아로빅'),
  '서울시50플러스 남부캠퍼스 내에 마련된 실내 수영 전용 시설로 중장년층과 지역 주민의 관절 친화적 수영·아쿠아로빅 강좌를 운영합니다.',
  '실내 25m 수영장(수온 유지 시스템), 수중 재활·아쿠아로빅 전용 레인, 배리어프리 탈의·샤워실 및 주차장',
  '평일 06:00 ~ 21:00 / 주말 09:00 ~ 18:00', '06:00 ~ 21:00', '09:00 ~ 18:00', '매주 일요일, 법정공휴일',
  '구로구시설관리공단', '02-2066-1515', 'APPROVED', 'demo-admin', NOW(3), 'seed-gr-07'
),
(
  'app-seed-gr-08', 'demo-operator', '계남근린공원 테니스장', '서울특별시 구로구',
  '서울특별시 구로구 중앙로17길 10', '고척동 계남근린공원 테니스장 (실내 3면·실외 1면)',
  37.5021000, 126.8525000, JSON_ARRAY('테니스'),
  '사계절 내내 날씨 제약 없이 이용할 수 있는 실내 테니스코트 3면과 쾌적한 실외 코트 1면을 함께 갖춘 고척동 구립 테니스장입니다.',
  '전천후 실내 테니스코트 3면, 실외 테니스코트 1면, 야간 LED 조명, 선수 휴게실, 샤워실 및 공원 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00', '06:00 ~ 22:00', '06:00 ~ 22:00', '둘째·넷째 월요일, 시설 정비일',
  '구로구시설관리공단', '02-2611-9007', 'APPROVED', 'demo-admin', NOW(3), 'seed-gr-08'
),
(
  'app-seed-gr-09', 'demo-operator', '신도림 테니스장', '서울특별시 구로구',
  '서울특별시 구로구 신도림동 276-4', '신도림동 실내 테니스장 (실내 4면)',
  37.5105000, 126.8867000, JSON_ARRAY('테니스'),
  '신도림 생활권에서 우천·미세먼지 걱정 없이 즐길 수 있는 실내 4면 전용 테니스장으로 코트 대관과 직장인·동호인 레슨을 운영합니다.',
  '실내 하드코트 4면(A·B구역), 냉난방 및 환기 시스템, 휴게 데크, 탈의·샤워실 및 주차장',
  '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00', '06:00 ~ 22:00', '06:00 ~ 22:00', '매월 첫째·셋째 월요일, 설·추석 연휴',
  '구로구시설관리공단', '02-2636-4503', 'APPROVED', 'demo-admin', NOW(3), 'seed-gr-09'
),
(
  'app-seed-gr-10', 'demo-operator', '오류고가 배드민턴장', '서울특별시 구로구',
  '서울특별시 구로구 오류동 90-22', '오류동 오류고가 하부 실내배드민턴장 (실내 10면)',
  37.4912000, 126.8374000, JSON_ARRAY('배드민턴'),
  '오류고가 하부 유휴공간을 쾌적한 실내 생활체육 공간으로 탈바꿈시킨 10면 규모의 구립 배드민턴 전용 체육관입니다.',
  '실내 배드민턴 전용 10코트(1~10번), 충격흡수 바닥재, 조명·환기 설비, 휴게 벤치 및 탈의실',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00', '06:00 ~ 22:00', '07:00 ~ 21:00', '둘째·넷째 월요일, 시설 정비일',
  '구로구시설관리공단', '010-0000-0004', -- 임시번호
  'APPROVED', 'demo-admin', NOW(3), 'seed-gr-10'
),
(
  'app-seed-gr-11', 'demo-operator', '구로누리 배드민턴장', '서울특별시 구로구',
  '서울특별시 구로구 새말로18길 39', '구로동 구로누리 실내배드민턴장 (실내 7면)',
  37.5055000, 126.8931000, JSON_ARRAY('배드민턴'),
  '구로구민생활체육관 바로 옆에 조성된 실내 7면 배드민턴 전용관으로 쾌적한 코트 간격과 밝은 조명을 갖추고 있습니다.',
  '실내 배드민턴 전용 7코트(1~7번), 냉난방 설비, 관람 휴게공간, 탈의실 및 인근 공영주차장',
  '평일 06:00 ~ 22:00 / 주말 07:00 ~ 21:00', '06:00 ~ 22:00', '07:00 ~ 21:00', '둘째·넷째 월요일, 시설 정비일',
  '구로구시설관리공단', '010-0000-0005', -- 임시번호
  'APPROVED', 'demo-admin', NOW(3), 'seed-gr-11'
);

-- ---------------------------------------------------------------------
-- 5. 공개 대관 시설 (총 43개, 센터별 1~2개)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO facility (
  id, center_id, name, type, description, rules, location, max_capacity,
  open_time, close_time, slot_minutes, hourly_fee,
  visibility, booking_control, restricted, created_by, updated_by
) VALUES
-- [강서구 — 11개]
('fac-gs-01-a', 'seed-gs-01', '올림픽 대체육관 (배드민턴·농구)', '다목적체육관',
 '배드민턴과 농구 동호회 경기가 가능한 강서구민올림픽체육센터 주 체육관입니다.',
 '실내 전용 운동화 착용 필수, 음식물 반입 금지, 종료 5분 전 코트 정리',
 '본관 2층 대체육관', 24, '09:00:00', '21:00:00', 60, 28000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gs-01-b', 'seed-gs-01', '다목적 생활 탁구장', '탁구장',
 '정규 탁구대 6대가 구비된 쾌적한 실내 탁구장입니다.',
 '라켓·공 개인 지참, 실내 운동화 착용 필수',
 '본관 지하 1층 탁구장', 12, '09:00:00', '21:00:00', 60, 12000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gs-02-a', 'seed-gs-02', '마곡 실내 클라이밍장', '클라이밍장',
 '초급부터 상급까지 다양한 볼더링·리드 루트를 갖춘 실내 인공암벽장입니다.',
 '암벽화 착용 및 안전수칙 서명 필수, 초크 가루 비산 주의',
 '본관 1층 클라이밍존', 16, '09:00:00', '21:00:00', 60, 22000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gs-02-b', 'seed-gs-02', '마곡 생활 탁구장', '탁구장',
 '동호회 및 가족 단위 연습에 적합한 실내 탁구 전용 공간입니다.',
 '실내화 착용 필수, 이용 후 탁구대 정리',
 '본관 2층 탁구장', 10, '09:00:00', '21:00:00', 60, 11000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gs-03-a', 'seed-gs-03', '가양 야외 인조잔디 축구장', '축구장',
 '가양유수지 내 야간 조명이 완비된 정규 인조잔디 축구장입니다.',
 '인조잔디 전용 풋살화·축구화 착용(쇠징 금지), 흡연 및 취사 금지',
 '가양레포츠센터 야외 주경기장', 28, '07:00:00', '21:00:00', 120, 45000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gs-03-b', 'seed-gs-03', '가양 다목적 실내체육관', '다목적체육관',
 '농구, 탁구 및 생활 체조 단체 대관이 가능한 실내 체육관입니다.',
 '논마킹 실내화 착용 필수, 시설물 파손 주의',
 '실내체육관 1층', 20, '09:00:00', '21:00:00', 60, 26000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gs-04-a', 'seed-gs-04', '공항동 GX·피트니스 다목적룸', '다목적실',
 '소규모 스트레칭·체조 동호회 대관이 가능한 전면 거울 멀티룸입니다.',
 '실내 운동화 착용, 음향기기 사용 시 적정 음량 유지',
 '문화체육센터 3층 GX룸', 15, '09:00:00', '21:00:00', 60, 18000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gs-05-a', 'seed-gs-05', '마곡 배드민턴 A구역 (1~6코트)', '배드민턴장',
 '탄성 마루바닥과 LED 조명을 갖춘 배드민턴 전용 A구역 코트입니다.',
 '배드민턴 전용 실내화 필수, 코트 내 생수 외 음료 반입 금지',
 '실내배드민턴 전용관 A구역', 24, '07:00:00', '21:00:00', 60, 15000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gs-05-b', 'seed-gs-05', '마곡 배드민턴 B구역 (7~12코트)', '배드민턴장',
 '동호회 자체전 및 복식 경기에 적합한 B구역 배드민턴 코트입니다.',
 '배드민턴 전용 실내화 필수, 이용 종료 후 셔틀콕 정리',
 '실내배드민턴 전용관 B구역', 24, '07:00:00', '21:00:00', 60, 15000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gs-06-a', 'seed-gs-06', '우장산 인조잔디 축구장', '축구장',
 '우장산근린공원 숲에 둘러싸인 야외 인조잔디 축구장입니다.',
 '축구화(TF/AG) 착용 권장, 쇠징 축구화 금지, 경기 후 쓰레기 수거',
 '우장산공원 축구경기장', 26, '07:00:00', '21:00:00', 120, 42000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gs-06-b', 'seed-gs-06', '우장산 야외 테니스코트 (1~4면)', '테니스장',
 '조명탑이 설치된 우장산공원 야외 테니스코트입니다.',
 '테니스화 착용 필수, 이용 후 코트 브러싱 및 네트 점검',
 '우장산공원 테니스장', 16, '07:00:00', '21:00:00', 60, 14000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

-- [양천구 — 12개]
('fac-yc-01-a', 'seed-yc-01', '양천 대체육관 (배드민턴·농구)', '다목적체육관',
 '배드민턴 및 실내 농구 경기가 가능한 양천구민체육센터 주 체육관입니다.',
 '실내 운동화 착용 필수, 음료 및 음식물 반입 금지',
 '본관 2층 대체육관', 24, '09:00:00', '21:00:00', 60, 28000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-yc-01-b', 'seed-yc-01', '양천 지하 생활 탁구장', '탁구장',
 '냉난방이 쾌적한 지하 탁구 전용 대관 공간입니다.',
 '라켓·공 개인 지참, 실내화 착용 필수',
 '본관 지하 1층 탁구장', 12, '09:00:00', '21:00:00', 60, 12000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-yc-02-a', 'seed-yc-02', '신월 요가·GX 스튜디오', '다목적실',
 '전면 거울과 탄성 바닥을 갖춘 요가·필라테스 동호회 대관실입니다.',
 '개인 매트 지참 권장, 실내 양말 또는 맨발 이용',
 '본관 3층 GX 스튜디오', 16, '09:00:00', '21:00:00', 60, 18000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-yc-03-a', 'seed-yc-03', '목동 실내 골프 연습 타석', '골프연습장',
 '스윙 연습과 소규모 그룹 클리닉이 가능한 실내 골프 타석입니다.',
 '골프화 또는 운동화 착용, 타석 외 빈스윙 금지',
 '본관 지하 1층 실내골프장', 8, '09:00:00', '21:00:00', 60, 20000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-yc-03-b', 'seed-yc-03', '목동 필라테스 멀티홀', '다목적실',
 '소도구 필라테스와 체형 교정 모임에 적합한 밝은 스튜디오입니다.',
 '미끄럼 방지 양말 착용, 비품 사용 후 원위치 정리',
 '본관 2층 멀티홀', 14, '09:00:00', '21:00:00', 60, 19000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-yc-04-a', 'seed-yc-04', '계남 체육관 배드민턴 코트', '배드민턴장',
 '계남다목적체육관 내 전용 규격 배드민턴 코트입니다.',
 '배드민턴 전용 실내화 필수, 음식물 반입 금지',
 '계남다목적체육관 1층 코트', 20, '07:00:00', '21:00:00', 60, 15000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-yc-04-b', 'seed-yc-04', '계남 실내 정규 농구장', '농구장',
 '동호회 5대5 경기 및 연습에 적합한 정규 마루 농구코트입니다.',
 '논마킹 농구화 착용 필수, 림 매달리기 금지',
 '계남다목적체육관 주경기장', 18, '07:00:00', '21:00:00', 60, 30000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-yc-05-a', 'seed-yc-05', '웰니스 요가·명상 스튜디오', '다목적실',
 '자연 채광과 온돌 난방이 적용된 힐링 요가·스트레칭 전용관입니다.',
 '실내 정숙 유지, 매트 소독 후 반납',
 '웰니스동 2층 스튜디오', 14, '09:00:00', '21:00:00', 60, 18000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-yc-06-a', 'seed-yc-06', '목동 야외 하드코트 A구역 (1~9면)', '테니스장',
 '국제 규격 하드 표면과 야간 조명을 갖춘 목동테니스장 A구역 코트입니다.',
 '테니스화 필수 착용, 코트 내 취식 및 흡연 금지',
 '목동테니스장 A구역', 16, '06:00:00', '22:00:00', 60, 15000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-yc-06-b', 'seed-yc-06', '목동 야외 하드코트 B구역 (10~18면)', '테니스장',
 '동호인 친선 경기와 복식 연습에 쾌적한 B구역 하드코트입니다.',
 '테니스화 필수 착용, 종료 시간 준수 및 쓰레기 되가져가기',
 '목동테니스장 B구역', 16, '06:00:00', '22:00:00', 60, 15000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-yc-07-a', 'seed-yc-07', '해누리 인조잔디 축구장', '축구장',
 '안양천변 탁 트인 시야를 자랑하는 해누리체육공원 정규 축구장입니다.',
 '풋살화·인조잔디용 축구화 착용, 야간 소음 자제',
 '해누리체육공원 주축구장', 28, '06:00:00', '22:00:00', 120, 44000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-yc-07-b', 'seed-yc-07', '해누리 야외 풋살·족구장', '풋살장',
 '5대5 풋살 경기와 동호회 족구 경기를 모두 소화하는 다목적 구장입니다.',
 '풋살화 착용 권장, 네트 및 골대 안전 확인 후 이용',
 '해누리체육공원 보조구장', 14, '06:00:00', '22:00:00', 60, 22000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

-- [구로구 — 20개]
('fac-gr-01-a', 'seed-gr-01', '구로 유도·다목적 무도장', '다목적체육관',
 '충격 흡수 전용 매트가 깔린 유도 수련 및 무도 동호회 대관 공간입니다.',
 '도복 또는 운동복 착용, 매트 위 신발 착용 금지',
 '본관 3층 무도장', 20, '09:00:00', '21:00:00', 60, 22000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gr-01-b', 'seed-gr-01', '구로 GX·스피닝 스튜디오', '다목적실',
 '스피닝 바이크와 음향 시설이 설치된 그룹 피트니스 대관 스튜디오입니다.',
 '실내 운동화 필수, 이용 후 장비 땀 닦기',
 '본관 2층 GX스튜디오', 18, '09:00:00', '21:00:00', 60, 20000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gr-02-a', 'seed-gr-02', '신도림 실내 탁구 전용장', '탁구장',
 '신도림역 도보권의 쾌적한 냉난방 실내 탁구장입니다.',
 '실내 운동화 필수, 탁구공·라켓 개인 지참',
 '신도림생활체육관 2층 탁구장', 12, '09:00:00', '21:00:00', 60, 12000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gr-02-b', 'seed-gr-02', '신도림 실내 골프 연습 타석', '골프연습장',
 '퇴근 후 연습하기 좋은 실내 골프 연습 타석 대관 공간입니다.',
 '운동화·골프화 착용, 안전선 준수',
 '신도림생활체육관 지하 1층', 8, '09:00:00', '21:00:00', 60, 18000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gr-03-a', 'seed-gr-03', 'G밸리 골프 스윙 분석실', '골프연습장',
 '스윙 센서와 스크린 연습 장비를 갖춘 G밸리 직장인 맞춤 골프룸입니다.',
 '실내 운동화 착용, 타석 장비 임의 조작 금지',
 'G밸리체육관 2층 골프존', 6, '09:00:00', '21:00:00', 60, 24000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gr-04-a', 'seed-gr-04', '항동 다목적체육관 (배드민턴·농구)', '다목적체육관',
 '항동생활체육관의 최신식 마루바닥 다목적 실내체육관입니다.',
 '실내 전용화 착용 필수, 음식물 반입 금지',
 '본관 2층 다목적체육관', 24, '09:00:00', '21:00:00', 60, 26000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gr-04-b', 'seed-gr-04', '항동 구립 실내 볼링장 레인', '볼링장',
 '자동 핀세터와 스코어 시스템을 갖춘 구립 실내 볼링장 단체 레인입니다.',
 '볼링화 착용 필수(현장 대여 가능), 파울라인 준수',
 '본관 지하 1층 볼링장', 12, '09:00:00', '21:00:00', 60, 25000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gr-05-a', 'seed-gr-05', '개웅산 실내 배드민턴 코트', '배드민턴장',
 '개웅산 숲 조망과 함께 쾌적하게 즐기는 실내 배드민턴 코트입니다.',
 '배드민턴화 착용 필수, 코트 내 생수 외 음료 금지',
 '개웅산생활체육관 1층', 16, '09:00:00', '21:00:00', 60, 14000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gr-05-b', 'seed-gr-05', '개웅산 GX·줌바 댄스 홀', '다목적실',
 '충격흡수 마루와 대형 거울을 갖춘 댄스·요가 다목적 홀입니다.',
 '실내 운동화 착용, 종료 시 냉난방 및 조명 소등',
 '개웅산생활체육관 2층', 18, '09:00:00', '21:00:00', 60, 18000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gr-06-a', 'seed-gr-06', '구로구민 생활 탁구장', '탁구장',
 '지역 동호인과 주민들이 자유롭게 이용하는 전용 탁구장입니다.',
 '실내화 착용 필수, 라켓·공 개인 지참',
 '구로구민생활체육관 1층', 12, '09:00:00', '21:00:00', 60, 11000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gr-06-b', 'seed-gr-06', '구로구민 GX·댄스 멀티실', '다목적실',
 '에어로빅, 댄스, 요가 동호회 연습에 적합한 멀티룸입니다.',
 '실내 운동화 착용, 바닥 훼손 주의',
 '구로구민생활체육관 2층', 16, '09:00:00', '21:00:00', 60, 17000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gr-07-a', 'seed-gr-07', '50플러스 수영장 단체 대관 레인', '수영장',
 '수중 재활·동호회 훈련용으로 예약 가능한 25m 실내 수영장 전용 레인입니다.',
 '수영복·수모·수경 착용 필수, 입수 전 샤워 의무',
 '50플러스 남부캠퍼스 지하 수영장', 16, '09:00:00', '20:00:00', 60, 32000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gr-08-a', 'seed-gr-08', '계남 실내 테니스코트 (1~3면)', '테니스장',
 '날씨에 구애받지 않고 이용 가능한 계남근린공원 실내 테니스코트입니다.',
 '실내 전용 테니스화 착용 필수, 음식물 반입 금지',
 '계남테니스장 실내동', 12, '06:00:00', '22:00:00', 60, 22000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gr-08-b', 'seed-gr-08', '계남 실외 테니스코트 (4면)', '테니스장',
 '계남근린공원 자연과 맞닿은 실외 전용 테니스코트입니다.',
 '테니스화 착용 필수, 우천 시 이용 제한',
 '계남테니스장 실외코트', 4, '06:00:00', '22:00:00', 60, 14000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gr-09-a', 'seed-gr-09', '신도림 실내 테니스 A코트 (1~2면)', '테니스장',
 '쾌적한 실내 냉난방 시설을 갖춘 신도림 실내 테니스 A구역 코트입니다.',
 '테니스화 필수 착용, 이용 종료 5분 전 코트 정리',
 '신도림 테니스장 실내 A구역', 8, '06:00:00', '22:00:00', 60, 24000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gr-09-b', 'seed-gr-09', '신도림 실내 테니스 B코트 (3~4면)', '테니스장',
 '복식 경기 및 레슨에 최적화된 신도림 실내 테니스 B구역 코트입니다.',
 '테니스화 필수 착용, 생수 외 음료 반입 금지',
 '신도림 테니스장 실내 B구역', 8, '06:00:00', '22:00:00', 60, 24000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gr-10-a', 'seed-gr-10', '오류고가 배드민턴 1~5코트', '배드민턴장',
 '오류고가 하부에 조성된 실내 배드민턴 1~5번 전용 코트입니다.',
 '배드민턴 전용 실내화 필수, 흡연 및 취식 금지',
 '오류고가 배드민턴장 A구역', 20, '07:00:00', '21:00:00', 60, 13000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gr-10-b', 'seed-gr-10', '오류고가 배드민턴 6~10코트', '배드민턴장',
 '동호회 정기 모임 및 친선전에 적합한 6~10번 전용 코트입니다.',
 '배드민턴 전용 실내화 필수, 이용 후 셔틀콕 정리',
 '오류고가 배드민턴장 B구역', 20, '07:00:00', '21:00:00', 60, 13000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('fac-gr-11-a', 'seed-gr-11', '구로누리 배드민턴 1~4코트', '배드민턴장',
 '높은 천장과 밝은 조명의 구로누리 실내 배드민턴 1~4번 코트입니다.',
 '배드민턴 전용 실내화 필수, 코트 내 음식물 반입 금지',
 '구로누리 배드민턴장 A구역', 16, '07:00:00', '21:00:00', 60, 14000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('fac-gr-11-b', 'seed-gr-11', '구로누리 배드민턴 5~7코트', '배드민턴장',
 '쾌적한 코트 간격으로 동호회 대관에 인기 있는 5~7번 코트입니다.',
 '배드민턴 전용 실내화 필수, 종료 시간 준수',
 '구로누리 배드민턴장 B구역', 12, '07:00:00', '21:00:00', 60, 14000.00, 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator');

-- ---------------------------------------------------------------------
-- 6. 시설별 운영 요일 (facility_weekday: 0=일, 1=월 ... 6=토)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO facility_weekday (facility_id, weekday) VALUES
-- 일요일 휴무 종합 실내센터 (월~토: 1~6)
('fac-gs-01-a',1),('fac-gs-01-a',2),('fac-gs-01-a',3),('fac-gs-01-a',4),('fac-gs-01-a',5),('fac-gs-01-a',6),
('fac-gs-01-b',1),('fac-gs-01-b',2),('fac-gs-01-b',3),('fac-gs-01-b',4),('fac-gs-01-b',5),('fac-gs-01-b',6),
('fac-gs-02-a',1),('fac-gs-02-a',2),('fac-gs-02-a',3),('fac-gs-02-a',4),('fac-gs-02-a',5),('fac-gs-02-a',6),
('fac-gs-02-b',1),('fac-gs-02-b',2),('fac-gs-02-b',3),('fac-gs-02-b',4),('fac-gs-02-b',5),('fac-gs-02-b',6),
('fac-gs-04-a',1),('fac-gs-04-a',2),('fac-gs-04-a',3),('fac-gs-04-a',4),('fac-gs-04-a',5),('fac-gs-04-a',6),
('fac-yc-01-a',1),('fac-yc-01-a',2),('fac-yc-01-a',3),('fac-yc-01-a',4),('fac-yc-01-a',5),('fac-yc-01-a',6),
('fac-yc-01-b',1),('fac-yc-01-b',2),('fac-yc-01-b',3),('fac-yc-01-b',4),('fac-yc-01-b',5),('fac-yc-01-b',6),
('fac-yc-02-a',1),('fac-yc-02-a',2),('fac-yc-02-a',3),('fac-yc-02-a',4),('fac-yc-02-a',5),('fac-yc-02-a',6),
('fac-yc-03-a',1),('fac-yc-03-a',2),('fac-yc-03-a',3),('fac-yc-03-a',4),('fac-yc-03-a',5),('fac-yc-03-a',6),
('fac-yc-03-b',1),('fac-yc-03-b',2),('fac-yc-03-b',3),('fac-yc-03-b',4),('fac-yc-03-b',5),('fac-yc-03-b',6),
('fac-yc-05-a',1),('fac-yc-05-a',2),('fac-yc-05-a',3),('fac-yc-05-a',4),('fac-yc-05-a',5),('fac-yc-05-a',6),
('fac-gr-01-a',1),('fac-gr-01-a',2),('fac-gr-01-a',3),('fac-gr-01-a',4),('fac-gr-01-a',5),('fac-gr-01-a',6),
('fac-gr-01-b',1),('fac-gr-01-b',2),('fac-gr-01-b',3),('fac-gr-01-b',4),('fac-gr-01-b',5),('fac-gr-01-b',6),
('fac-gr-02-a',1),('fac-gr-02-a',2),('fac-gr-02-a',3),('fac-gr-02-a',4),('fac-gr-02-a',5),('fac-gr-02-a',6),
('fac-gr-02-b',1),('fac-gr-02-b',2),('fac-gr-02-b',3),('fac-gr-02-b',4),('fac-gr-02-b',5),('fac-gr-02-b',6),
('fac-gr-03-a',1),('fac-gr-03-a',2),('fac-gr-03-a',3),('fac-gr-03-a',4),('fac-gr-03-a',5),('fac-gr-03-a',6),
('fac-gr-05-a',1),('fac-gr-05-a',2),('fac-gr-05-a',3),('fac-gr-05-a',4),('fac-gr-05-a',5),('fac-gr-05-a',6),
('fac-gr-05-b',1),('fac-gr-05-b',2),('fac-gr-05-b',3),('fac-gr-05-b',4),('fac-gr-05-b',5),('fac-gr-05-b',6),
('fac-gr-06-a',1),('fac-gr-06-a',2),('fac-gr-06-a',3),('fac-gr-06-a',4),('fac-gr-06-a',5),('fac-gr-06-a',6),
('fac-gr-06-b',1),('fac-gr-06-b',2),('fac-gr-06-b',3),('fac-gr-06-b',4),('fac-gr-06-b',5),('fac-gr-06-b',6),
('fac-gr-07-a',1),('fac-gr-07-a',2),('fac-gr-07-a',3),('fac-gr-07-a',4),('fac-gr-07-a',5),('fac-gr-07-a',6),
-- 월요일 휴무 시설 (화~일: 0,2,3,4,5,6)
('fac-gr-04-a',0),('fac-gr-04-a',2),('fac-gr-04-a',3),('fac-gr-04-a',4),('fac-gr-04-a',5),('fac-gr-04-a',6),
('fac-gr-04-b',0),('fac-gr-04-b',2),('fac-gr-04-b',3),('fac-gr-04-b',4),('fac-gr-04-b',5),('fac-gr-04-b',6),
-- 연중(주말 포함) 운영 야외 구장·전용관 (일~토: 0~6)
('fac-gs-03-a',0),('fac-gs-03-a',1),('fac-gs-03-a',2),('fac-gs-03-a',3),('fac-gs-03-a',4),('fac-gs-03-a',5),('fac-gs-03-a',6),
('fac-gs-03-b',0),('fac-gs-03-b',1),('fac-gs-03-b',2),('fac-gs-03-b',3),('fac-gs-03-b',4),('fac-gs-03-b',5),('fac-gs-03-b',6),
('fac-gs-05-a',0),('fac-gs-05-a',1),('fac-gs-05-a',2),('fac-gs-05-a',3),('fac-gs-05-a',4),('fac-gs-05-a',5),('fac-gs-05-a',6),
('fac-gs-05-b',0),('fac-gs-05-b',1),('fac-gs-05-b',2),('fac-gs-05-b',3),('fac-gs-05-b',4),('fac-gs-05-b',5),('fac-gs-05-b',6),
('fac-gs-06-a',0),('fac-gs-06-a',1),('fac-gs-06-a',2),('fac-gs-06-a',3),('fac-gs-06-a',4),('fac-gs-06-a',5),('fac-gs-06-a',6),
('fac-gs-06-b',0),('fac-gs-06-b',1),('fac-gs-06-b',2),('fac-gs-06-b',3),('fac-gs-06-b',4),('fac-gs-06-b',5),('fac-gs-06-b',6),
('fac-yc-04-a',0),('fac-yc-04-a',1),('fac-yc-04-a',2),('fac-yc-04-a',3),('fac-yc-04-a',4),('fac-yc-04-a',5),('fac-yc-04-a',6),
('fac-yc-04-b',0),('fac-yc-04-b',1),('fac-yc-04-b',2),('fac-yc-04-b',3),('fac-yc-04-b',4),('fac-yc-04-b',5),('fac-yc-04-b',6),
('fac-yc-06-a',0),('fac-yc-06-a',1),('fac-yc-06-a',2),('fac-yc-06-a',3),('fac-yc-06-a',4),('fac-yc-06-a',5),('fac-yc-06-a',6),
('fac-yc-06-b',0),('fac-yc-06-b',1),('fac-yc-06-b',2),('fac-yc-06-b',3),('fac-yc-06-b',4),('fac-yc-06-b',5),('fac-yc-06-b',6),
('fac-yc-07-a',0),('fac-yc-07-a',1),('fac-yc-07-a',2),('fac-yc-07-a',3),('fac-yc-07-a',4),('fac-yc-07-a',5),('fac-yc-07-a',6),
('fac-yc-07-b',0),('fac-yc-07-b',1),('fac-yc-07-b',2),('fac-yc-07-b',3),('fac-yc-07-b',4),('fac-yc-07-b',5),('fac-yc-07-b',6),
('fac-gr-08-a',0),('fac-gr-08-a',1),('fac-gr-08-a',2),('fac-gr-08-a',3),('fac-gr-08-a',4),('fac-gr-08-a',5),('fac-gr-08-a',6),
('fac-gr-08-b',0),('fac-gr-08-b',1),('fac-gr-08-b',2),('fac-gr-08-b',3),('fac-gr-08-b',4),('fac-gr-08-b',5),('fac-gr-08-b',6),
('fac-gr-09-a',0),('fac-gr-09-a',1),('fac-gr-09-a',2),('fac-gr-09-a',3),('fac-gr-09-a',4),('fac-gr-09-a',5),('fac-gr-09-a',6),
('fac-gr-09-b',0),('fac-gr-09-b',1),('fac-gr-09-b',2),('fac-gr-09-b',3),('fac-gr-09-b',4),('fac-gr-09-b',5),('fac-gr-09-b',6),
('fac-gr-10-a',0),('fac-gr-10-a',1),('fac-gr-10-a',2),('fac-gr-10-a',3),('fac-gr-10-a',4),('fac-gr-10-a',5),('fac-gr-10-a',6),
('fac-gr-10-b',0),('fac-gr-10-b',1),('fac-gr-10-b',2),('fac-gr-10-b',3),('fac-gr-10-b',4),('fac-gr-10-b',5),('fac-gr-10-b',6),
('fac-gr-11-a',0),('fac-gr-11-a',1),('fac-gr-11-a',2),('fac-gr-11-a',3),('fac-gr-11-a',4),('fac-gr-11-a',5),('fac-gr-11-a',6),
('fac-gr-11-b',0),('fac-gr-11-b',1),('fac-gr-11-b',2),('fac-gr-11-b',3),('fac-gr-11-b',4),('fac-gr-11-b',5),('fac-gr-11-b',6);

-- ---------------------------------------------------------------------
-- 7. 모집 중 강좌 프로그램 (총 44개 — CURDATE()/NOW(3) 기준 항상 '신청 가능')
-- ---------------------------------------------------------------------
INSERT IGNORE INTO program (
  id, center_id, name, sport, description, fee,
  start_date, end_date, start_time, end_time, capacity,
  application_start, application_end, application_type,
  visibility, recruitment_control, restricted, created_by, updated_by
) VALUES
-- [강서구 — 12개]
('prog-gs-01-a', 'seed-gs-01', '새벽 자유·교정 수영반', '수영',
 '출근 전 활력을 깨우는 자유형·배영 자세 교정 및 지구력 향상 수영 강좌입니다.',
 62000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '07:00:00', '07:50:00', 22,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gs-01-b', 'seed-gs-01', '오후 매트·소도구 필라테스', '필라테스',
 '코어 근육 강화와 바른 자세 정렬을 돕는 오후 필라테스 정규 강좌입니다.',
 55000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '14:00:00', '14:50:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gs-01-c', 'seed-gs-01', '실내 골프 스윙 입문반', '골프',
 '그립과 어드레스부터 아이언 스윙 기초까지 단계별로 배우는 입문 강좌입니다.',
 78000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:00:00', '20:00:00', 10,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gs-02-a', 'seed-gs-02', '성인 중급 수영반', '수영',
 '평영·접영 영법 완성과 턴 기술을 집중 지도하는 중급 수영 클래스입니다.',
 64000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '10:50:00', 20,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gs-02-b', 'seed-gs-02', '실내 암벽등반 클라이밍 입문', '클라이밍',
 '안전 확보법과 홀드 파지, 기초 볼더링 무브를 배우는 입문자 클라이밍 강좌입니다.',
 68000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:00:00', '20:30:00', 12,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gs-02-c', 'seed-gs-02', '활력 리듬 에어로빅 클래스', '에어로빅',
 '경쾌한 음악에 맞춰 심폐 지구력과 체지방 연소를 돕는 유산소 에어로빅 반입니다.',
 45000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '11:00:00', '11:50:00', 20,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gs-03-a', 'seed-gs-03', '주말 사회인 축구 아카데미', '축구',
 '패스·트래핑 기본기와 미니게임 전술 훈련을 병행하는 주말 축구 강좌입니다.',
 55000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '09:00:00', '10:30:00', 24,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gs-03-b', 'seed-gs-03', '시니어 건강 활력 체조 교실', '체조',
 '관절 가동 범위 확대와 낙상 예방 균형 훈련 중심의 건강 체조 강좌입니다.',
 35000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '10:50:00', 25,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gs-04-a', 'seed-gs-04', '오전 초급 수영 교실', '수영',
 '물 적응과 호흡법부터 자유형 기초까지 차근차근 배우는 초급 수영 강좌입니다.',
 60000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '09:00:00', '09:50:00', 20,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gs-04-b', 'seed-gs-04', '관절건강 아쿠아로빅', '아쿠아로빅',
 '물의 부력을 활용해 무릎·허리 부담 없이 전신 유산소 운동을 즐기는 강좌입니다.',
 52000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '11:00:00', '11:50:00', 22,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gs-05-a', 'seed-gs-05', '직장인 저녁 배드민턴 레슨', '배드민턴',
 '하이클리어, 드롭, 스매시와 복식 로테이션을 익히는 퇴근 후 배드민턴 레슨입니다.',
 60000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:30:00', '21:00:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gs-06-a', 'seed-gs-06', '아침 우장산 테니스 입문 레슨', '테니스',
 '포핸드·백핸드 기본 스트로크와 랠리 감각을 기르는 야외 테니스 입문반입니다.',
 65000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '08:00:00', '09:00:00', 8,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

-- [양천구 — 12개]
('prog-yc-01-a', 'seed-yc-01', '성인 새벽 수영반', '수영',
 '기초 영법 다지기와 유산소 수영 루틴으로 하루를 시작하는 새벽 수영 강좌입니다.',
 62000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '06:30:00', '07:20:00', 22,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-yc-01-b', 'seed-yc-01', '코어 강화 소도구 필라테스', '필라테스',
 '써클링·폼롤러를 활용해 복부 코어와 유연성을 함께 키우는 필라테스 반입니다.',
 56000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '10:50:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-yc-01-c', 'seed-yc-01', '힐링 하타 요가', '요가',
 '깊은 호흡과 아사나 수련으로 일상의 긴장을 푸는 저녁 하타 요가 강좌입니다.',
 48000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:00:00', '19:50:00', 18,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-yc-02-a', 'seed-yc-02', '신월 오전 기초 수영 교실', '수영',
 '수영 입문자를 위한 발차기·호흡·자유형 집중 기초 강좌입니다.',
 60000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '09:30:00', '10:20:00', 20,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-yc-02-b', 'seed-yc-02', '저녁 릴랙스 테라피 요가', '요가',
 '어깨·골반 이완과 숙면을 돕는 저녁 테라피 요가 프로그램입니다.',
 46000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '20:00:00', '20:50:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-yc-03-a', 'seed-yc-03', '목동 마스터즈 수영 교정반', '수영',
 '4대 영법 기록 단축과 스타트·플립턴 완성도를 높이는 상급 수영반입니다.',
 66000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '07:00:00', '07:50:00', 18,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-yc-03-b', 'seed-yc-03', '목동 실내 골프 기초반', '골프',
 '올바른 스윙 궤도와 일관된 임팩트를 다지는 실내 골프 그룹 레슨입니다.',
 80000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '18:30:00', '19:30:00', 10,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-yc-04-a', 'seed-yc-04', '주말 배드민턴 복식 전술 레슨', '배드민턴',
 '실전 복식 수비·공격 전환과 네트 플레이를 집중 훈련하는 주말 레슨입니다.',
 58000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '11:30:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-yc-05-a', 'seed-yc-05', '척추 교정 소도구 필라테스', '필라테스',
 '거북목·라운드숄더 완화와 척추 안정화를 돕는 웰니스 필라테스 강좌입니다.',
 58000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:30:00', '11:20:00', 14,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-yc-05-b', 'seed-yc-05', '맞춤 체력 증진 헬스 PT 상담반', '헬스',
 '체성분 측정과 운동 목표 상담 후 1:1 맞춤 웨이트 루틴을 구성해 드립니다.',
 110000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '15:00:00', '16:00:00', 8,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'CONSULTATION', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-yc-06-a', 'seed-yc-06', '목동 주말 테니스 스트로크·서브반', '테니스',
 '하드코트에서의 스텝워크와 안정적인 서브 구사를 지도하는 주말 레슨입니다.',
 72000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '09:00:00', '10:30:00', 10,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-yc-07-a', 'seed-yc-07', '해누리 유소년 주말 풋살 아카데미', '풋살',
 '드리블·패스 기본기와 협동심을 기르는 초등 유소년 주말 풋살 교실입니다.',
 48000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '11:30:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

-- [구로구 — 20개]
('prog-gr-01-a', 'seed-gr-01', '구로 아침 성인 수영반', '수영',
 '기초 체력 증진과 자유형·배영 숙달을 목표로 하는 구로구민체육센터 대표 강좌입니다.',
 60000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '08:00:00', '08:50:00', 22,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gr-01-b', 'seed-gr-01', '파워 바이크 스피닝', '스피닝',
 '신나는 비트에 맞춰 단시간 고효율 칼로리를 소모하는 실내 사이클 스피닝 반입니다.',
 58000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:30:00', '20:20:00', 18,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gr-01-c', 'seed-gr-01', '생활체육 유도 입문반', '유도',
 '안전한 낙법부터 기본 메치기·호신술까지 단계적으로 배우는 생활체육 유도 강좌입니다.',
 55000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:00:00', '20:30:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gr-02-a', 'seed-gr-02', '신도림 직장인 저녁 수영반', '수영',
 '퇴근 후 스트레스를 해소하며 체력을 다지는 직장인 맞춤형 저녁 수영 강좌입니다.',
 64000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:30:00', '20:20:00', 20,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gr-02-b', 'seed-gr-02', '체형 교정 소도구 필라테스', '필라테스',
 '골반 정렬과 코어 근력을 강화하는 신도림생활체육관 인기 필라테스 반입니다.',
 56000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '11:00:00', '11:50:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gr-02-c', 'seed-gr-02', '원포인트 실내 골프 레슨', '골프',
 '개별 스윙 진단과 드라이버·아이언 교정을 집중 지도하는 소수정예 골프 반입니다.',
 82000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '20:00:00', '21:00:00', 8,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gr-03-a', 'seed-gr-03', 'G밸리 직장인 퇴근 필라테스', '필라테스',
 '장시간 데스크 업무로 굳은 목·허리를 풀어주는 직장인 특화 필라테스 강좌입니다.',
 62000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:00:00', '19:50:00', 14,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gr-03-b', 'seed-gr-03', 'G밸리 바디체인지 맞춤 헬스 상담반', '헬스',
 '전문 트레이너와 체력·식단 사전 상담 후 체계적으로 진행하는 헬스 PT 프로그램입니다.',
 120000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '20:00:00', '21:00:00', 8,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'CONSULTATION', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gr-04-a', 'seed-gr-04', '항동 주말 생활 볼링 클리닉', '볼링',
 '스텝·스윙 밸런스부터 스페어 처리 공략까지 배우는 구립 볼링장 전문 클리닉입니다.',
 58000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '14:00:00', '15:30:00', 12,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gr-04-b', 'seed-gr-04', '항동 주민 탁구 기초 레슨', '탁구',
 '포핸드 드라이브와 서브·리시브 기본기를 다지는 입문자 탁구 교실입니다.',
 45000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '11:00:00', 12,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gr-05-a', 'seed-gr-05', '개웅산 신나는 줌바 댄스', '댄스',
 '라틴·팝 리듬에 맞춰 즐겁게 땀 흘리는 유산소 줌바 댄스 피트니스 강좌입니다.',
 48000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:00:00', '19:50:00', 18,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gr-05-b', 'seed-gr-05', '개웅산 오전 밸런스 요가', '요가',
 '근력 균형과 유연성을 고루 향상시키는 상쾌한 오전 요가 프로그램입니다.',
 45000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '10:50:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gr-06-a', 'seed-gr-06', '구로구민 오전 리듬 에어로빅', '에어로빅',
 '경쾌한 안무와 스트레칭으로 기초 체력을 높이는 오전 에어로빅 강좌입니다.',
 42000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '10:50:00', 20,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gr-06-b', 'seed-gr-06', '저녁 라인·방송 댄스 클래스', '댄스',
 '초보자도 쉽게 따라 할 수 있는 최신 트렌드 방송·라인 댄스 프로그램입니다.',
 46000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:30:00', '20:20:00', 16,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gr-07-a', 'seed-gr-07', '50+ 중장년 기초 수영반', '수영',
 '중장년 세대의 체력 수준에 맞춰 천천히 안전하게 배우는 기초 수영 강좌입니다.',
 55000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '10:00:00', '10:50:00', 18,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),
('prog-gr-07-b', 'seed-gr-07', '수중 힐링 아쿠아로빅', '아쿠아로빅',
 '관절 충격 없이 근력과 심폐지구력을 키우는 50플러스수영장 인기 아쿠아로빅입니다.',
 50000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '14:00:00', '14:50:00', 20,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gr-08-a', 'seed-gr-08', '계남 실내 테니스 초급 레슨', '테니스',
 '사계절 전천후 실내 코트에서 기본 그립과 안정적인 랠리를 익히는 초급반입니다.',
 75000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '09:00:00', '10:00:00', 8,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gr-09-a', 'seed-gr-09', '신도림 퇴근 후 테니스 중급반', '테니스',
 '발리·스매시와 복식 경기 운영 능력을 높이는 직장인 저녁 실내 테니스 레슨입니다.',
 78000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '20:00:00', '21:00:00', 8,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gr-10-a', 'seed-gr-10', '오류동 배드민턴 풋워크 레슨', '배드민턴',
 '기초 스텝워크와 정확한 타점 형성을 지도하는 오류고가 배드민턴장 레슨입니다.',
 54000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:00:00', '20:30:00', 14,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator'),

('prog-gr-11-a', 'seed-gr-11', '구로누리 배드민턴 기초 스매시반', '배드민턴',
 '스윙 메커니즘과 클리어·스매시 타구를 익히는 입문·초급 배드민턴 강좌입니다.',
 55000.00, DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 67 DAY), '19:30:00', '21:00:00', 14,
 DATE_SUB(NOW(3), INTERVAL 7 DAY), DATE_ADD(NOW(3), INTERVAL 30 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, 'demo-operator', 'demo-operator');

-- ---------------------------------------------------------------------
-- 8. 프로그램별 수업 요일 (program_weekday: 0=일, 1=월 ... 6=토)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO program_weekday (program_id, weekday) VALUES
-- 강서구
('prog-gs-01-a', 1), ('prog-gs-01-a', 3), ('prog-gs-01-a', 5),
('prog-gs-01-b', 2), ('prog-gs-01-b', 4),
('prog-gs-01-c', 1), ('prog-gs-01-c', 3), ('prog-gs-01-c', 5),
('prog-gs-02-a', 1), ('prog-gs-02-a', 3), ('prog-gs-02-a', 5),
('prog-gs-02-b', 2), ('prog-gs-02-b', 4),
('prog-gs-02-c', 1), ('prog-gs-02-c', 3), ('prog-gs-02-c', 5),
('prog-gs-03-a', 6), ('prog-gs-03-a', 0),
('prog-gs-03-b', 2), ('prog-gs-03-b', 4),
('prog-gs-04-a', 1), ('prog-gs-04-a', 3), ('prog-gs-04-a', 5),
('prog-gs-04-b', 2), ('prog-gs-04-b', 4),
('prog-gs-05-a', 2), ('prog-gs-05-a', 4),
('prog-gs-06-a', 1), ('prog-gs-06-a', 3), ('prog-gs-06-a', 5),
-- 양천구
('prog-yc-01-a', 1), ('prog-yc-01-a', 3), ('prog-yc-01-a', 5),
('prog-yc-01-b', 2), ('prog-yc-01-b', 4),
('prog-yc-01-c', 1), ('prog-yc-01-c', 3),
('prog-yc-02-a', 1), ('prog-yc-02-a', 3), ('prog-yc-02-a', 5),
('prog-yc-02-b', 2), ('prog-yc-02-b', 4),
('prog-yc-03-a', 1), ('prog-yc-03-a', 3), ('prog-yc-03-a', 5),
('prog-yc-03-b', 2), ('prog-yc-03-b', 4),
('prog-yc-04-a', 6), ('prog-yc-04-a', 0),
('prog-yc-05-a', 1), ('prog-yc-05-a', 3), ('prog-yc-05-a', 5),
('prog-yc-05-b', 2), ('prog-yc-05-b', 4),
('prog-yc-06-a', 6), ('prog-yc-06-a', 0),
('prog-yc-07-a', 6), ('prog-yc-07-a', 0),
-- 구로구
('prog-gr-01-a', 1), ('prog-gr-01-a', 3), ('prog-gr-01-a', 5),
('prog-gr-01-b', 1), ('prog-gr-01-b', 3), ('prog-gr-01-b', 5),
('prog-gr-01-c', 2), ('prog-gr-01-c', 4),
('prog-gr-02-a', 1), ('prog-gr-02-a', 3), ('prog-gr-02-a', 5),
('prog-gr-02-b', 2), ('prog-gr-02-b', 4),
('prog-gr-02-c', 2), ('prog-gr-02-c', 4),
('prog-gr-03-a', 1), ('prog-gr-03-a', 3),
('prog-gr-03-b', 2), ('prog-gr-03-b', 4),
('prog-gr-04-a', 6), ('prog-gr-04-a', 0),
('prog-gr-04-b', 2), ('prog-gr-04-b', 4),
('prog-gr-05-a', 1), ('prog-gr-05-a', 3), ('prog-gr-05-a', 5),
('prog-gr-05-b', 2), ('prog-gr-05-b', 4),
('prog-gr-06-a', 1), ('prog-gr-06-a', 3), ('prog-gr-06-a', 5),
('prog-gr-06-b', 2), ('prog-gr-06-b', 4),
('prog-gr-07-a', 1), ('prog-gr-07-a', 3), ('prog-gr-07-a', 5),
('prog-gr-07-b', 2), ('prog-gr-07-b', 4),
('prog-gr-08-a', 1), ('prog-gr-08-a', 3), ('prog-gr-08-a', 5),
('prog-gr-09-a', 2), ('prog-gr-09-a', 4),
('prog-gr-10-a', 1), ('prog-gr-10-a', 3),
('prog-gr-11-a', 2), ('prog-gr-11-a', 4);

-- =====================================================================
-- [PART C] 서남권 32개 센터 공식 일정(352건) · 할인·혜택(160건) · 추가 안내 문구(32건)
--          (시연용 빈 센터 seed-gr-10, seed-gr-11 제외)
-- =====================================================================
-- 4. 시드 데이터: 센터 일정 (시연용 빈 센터 seed-gr-10, seed-gr-11 제외 32개 센터)
--    현재 월(M0) + 다음 월(M1) 기준 각 5~6건 (휴관일 2 + 기존회원 접수 + 신규회원 접수 + 추첨·발표 + 행사)
SET @m0_first := STR_TO_DATE(DATE_FORMAT(CURDATE(), '%Y-%m-01'), '%Y-%m-%d');
SET @m1_first := DATE_ADD(@m0_first, INTERVAL 1 MONTH);

-- [현재 월 — 정기 휴관일 1차 (1일)]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-m0-hol1'), c.id, '정기 휴관일 (시설 방역·정비)', 'HOLIDAY',
       @m0_first, @m0_first, '시설 안전 점검 및 대청소로 전 시설 휴관합니다.'
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

-- [현재 월 — 정기 휴관일 2차 (15일)]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-m0-hol2'), c.id, '월중 정기 휴관일', 'HOLIDAY',
       DATE_ADD(@m0_first, INTERVAL 14 DAY), DATE_ADD(@m0_first, INTERVAL 14 DAY), '정기 수질·설비 점검일로 강좌 및 대관이 휴무입니다.'
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

-- [현재 월 — 기존회원 재등록 접수 (16일~19일)]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-m0-exreg'), c.id, '기존회원 재등록 접수 기간', 'EXISTING_REG',
       DATE_ADD(@m0_first, INTERVAL 15 DAY), DATE_ADD(@m0_first, INTERVAL 18 DAY), '동일 강좌 재수강 회원은 현장 안내데스크 및 온라인으로 우선 접수 가능합니다.'
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

-- [현재 월 — 신규회원 접수 (21일~24일)]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-m0-newreg'), c.id, '신규회원 수강 접수 기간', 'NEW_REG',
       DATE_ADD(@m0_first, INTERVAL 20 DAY), DATE_ADD(@m0_first, INTERVAL 23 DAY), '잔여 정원 및 신규 개설 강좌 대상 선착순·추첨 접수를 진행합니다.'
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

-- [현재 월 — 추첨·당첨자 발표 (26일)]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-m0-lot'), c.id, '신규 강좌 추첨 및 당첨자 발표', 'LOTTERY',
       DATE_ADD(@m0_first, INTERVAL 25 DAY), DATE_ADD(@m0_first, INTERVAL 25 DAY), '오전 10시 추첨 후 문자 알림 발송, 당첨자는 익일까지 현장 결제 등록 바랍니다.'
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

-- [현재 월 — 기타·행사 (28일)]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-m0-evt'), c.id, '지역 주민 생활체육 무료 체험의 날', 'EVENT',
       DATE_ADD(@m0_first, INTERVAL 27 DAY), DATE_ADD(@m0_first, INTERVAL 27 DAY), '인바디 무료 측정 및 인기 종목 일일 체험 부스를 운영합니다.'
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

-- [다음 월 — 정기 휴관일 1차 (1일)]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-m1-hol1'), c.id, '정기 휴관일 (시설 점검)', 'HOLIDAY',
       @m1_first, @m1_first, '월초 정기 시설 점검 및 환경 정비로 휴관합니다.'
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

-- [다음 월 — 정기 휴관일 2차 (15일)]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-m1-hol2'), c.id, '월중 정기 휴관일', 'HOLIDAY',
       DATE_ADD(@m1_first, INTERVAL 14 DAY), DATE_ADD(@m1_first, INTERVAL 14 DAY), '정기 휴관일입니다. 이용에 참고 바랍니다.'
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

-- [다음 월 — 기존회원 재등록 접수 (16일~19일)]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-m1-exreg'), c.id, '기존회원 재등록 접수 기간', 'EXISTING_REG',
       DATE_ADD(@m1_first, INTERVAL 15 DAY), DATE_ADD(@m1_first, INTERVAL 18 DAY), '기존 수강생 대상 익월 재등록 우선 접수 기간입니다.'
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

-- [다음 월 — 신규회원 접수 (21일~24일)]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-m1-newreg'), c.id, '신규회원 수강 접수 기간', 'NEW_REG',
       DATE_ADD(@m1_first, INTERVAL 20 DAY), DATE_ADD(@m1_first, INTERVAL 23 DAY), '익월 신규 강좌 모집 접수 기간입니다.'
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

-- [다음 월 — 추첨·당첨자 발표 (26일)]
INSERT IGNORE INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
SELECT CONCAT('sch-', c.id, '-m1-lot'), c.id, '신규 강좌 추첨 및 결과 발표', 'LOTTERY',
       DATE_ADD(@m1_first, INTERVAL 25 DAY), DATE_ADD(@m1_first, INTERVAL 25 DAY), '추첨 결과는 센터 공지 및 개별 알림으로 안내드립니다.'
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

-- 5. 시드 데이터: 할인·혜택 표 (시연용 빈 센터 seed-gr-10, seed-gr-11 제외 32개 센터, 각 5행)
INSERT IGNORE INTO center_discounts (
  id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order
)
SELECT CONCAT('disc-', c.id, '-01'), c.id,
       '국가유공자 및 보훈대상자', '50%', '국가유공자증 또는 유족증', TRUE,
       '본인 및 유족 대상 정규 프로그램 수강료·시설 이용료 50% 감면 (중복 할인 불가)', 1
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

INSERT IGNORE INTO center_discounts (
  id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order
)
SELECT CONCAT('disc-', c.id, '-02'), c.id,
       '등록 장애인 (심한·심하지 않은 장애)', '50%', '복지카드 또는 장애인증명서', TRUE,
       '장애인 본인 50% 감면 (심한 장애인은 동반 보호자 1인 동일 감면 적용)', 2
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

INSERT IGNORE INTO center_discounts (
  id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order
)
SELECT CONCAT('disc-', c.id, '-03'), c.id,
       '다둥이 행복카드 소지자 (2자녀 이상)', '30%', '다둥이 행복카드, 주민등록등본', TRUE,
       '서울특별시 다둥이 행복카드 소지 가정 대상 30% 감면 (3자녀 이상 일부 강좌 최대 50%)', 3
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

INSERT IGNORE INTO center_discounts (
  id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order
)
SELECT CONCAT('disc-', c.id, '-04'), c.id,
       '국민기초생활수급자·차상위계층', '50%', '수급자증명서 또는 차상위계층확인서', FALSE,
       '최초 등록 시 안내데스크에서 증빙서류 확인 후 현장 결제 시 50% 감면 적용', 4
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

INSERT IGNORE INTO center_discounts (
  id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order
)
SELECT CONCAT('disc-', c.id, '-05'), c.id,
       '경로우대 (만 65세 이상)', '20%', '신분증 (주민등록증·운전면허증)', TRUE,
       '만 65세 이상 지역 주민 대상 20% 감면 (일부 시니어 전용 강좌는 별도 요금표 적용)', 5
  FROM center c
 WHERE c.deleted_at IS NULL
   AND (c.id LIKE 'ydp-%' OR c.id LIKE 'seed-gs-%' OR c.id LIKE 'seed-yc-%' OR c.id LIKE 'seed-gr-%')
   AND c.id NOT IN ('seed-gr-10', 'seed-gr-11');

-- 6. 시드 데이터: 센터별 추가 할인·혜택 안내 문구 (시연용 2곳 제외, 아직 비어 있는 센터만 채움)
UPDATE center
   SET discount_note = '• 모든 감면 혜택은 중복 적용이 불가하며, 가장 유리한 감면율 1가지만 적용됩니다.\n• 즉시감면(O) 항목은 최초 1회 증빙 확인 후 재등록 시 자동 적용되며, 현장 결제 시 신분증을 지참해 주세요.\n• 지역 주민 우선 접수 및 계절별 프로모션 강좌는 센터 안내데스크로 문의 바랍니다.'
 WHERE deleted_at IS NULL
   AND (id LIKE 'ydp-%' OR id LIKE 'seed-gs-%' OR id LIKE 'seed-yc-%' OR id LIKE 'seed-gr-%')
   AND id NOT IN ('seed-gr-10', 'seed-gr-11')
   AND discount_note IS NULL;

COMMIT;
