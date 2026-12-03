import { lookup as dnsLookup } from 'node:dns/promises';
import net from 'node:net';
import * as cheerio from 'cheerio';
import { HttpError, errors } from '../errors.js';
import { validDate } from '../programs/rules.js';
import { SPORTS } from '../centers/validation.js';
import { AI_ERROR_MESSAGES, DEFAULT_GEMINI_MODEL, createGeminiClient } from './geminiClient.js';

export const ALLOWED_SCHEDULE_TYPES = Object.freeze([
  'HOLIDAY',
  'EXISTING_REG',
  'NEW_REG',
  'LOTTERY',
  'EVENT',
]);

const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 3 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 10_000;
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

// ── SSRF 방지용 사설·로컬 IP 판별 ────────────────────────────────────
function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local / Cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // Multicast & Reserved
  return false;
}

export function isPrivateIp(rawIp) {
  if (!rawIp || typeof rawIp !== 'string') return true;
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const version = net.isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // Unique local fc00::/7
    if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) return true; // fe80::/10
    if (ip.startsWith('ff')) return true; // Multicast
    const mappedV4 = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mappedV4) return isPrivateIpv4(mappedV4[1]);
    return false;
  }
  return true;
}

function isBlockedHostname(hostname) {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!host) return true;
  if (
    host === 'localhost'
    || host.endsWith('.localhost')
    || host.endsWith('.local')
    || host.endsWith('.internal')
    || host === 'metadata.google.internal'
    || host === 'metadata'
  ) {
    return true;
  }
  return false;
}

export async function validatePublicUrl(rawUrl, { lookup = dnsLookup } = {}) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw errors.validation({ url: '분석할 웹페이지 URL을 입력해 주세요.' });
  }
  const trimmedUrl = rawUrl.trim();
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmedUrl);
  const candidateUrl = hasScheme ? trimmedUrl : `https://${trimmedUrl}`;
  let parsed;
  try {
    parsed = new URL(candidateUrl);
  } catch {
    throw errors.validation({ url: '유효한 http:// 또는 https:// 형식의 URL을 입력해 주세요.' });
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw errors.validation({ url: 'http:// 또는 https:// 주소만 분석할 수 있습니다.' });
  }
  if (parsed.username || parsed.password) {
    throw errors.validation({ url: '인증 정보가 포함된 URL은 허용되지 않습니다.' });
  }
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (isBlockedHostname(hostname)) {
    throw new HttpError(400, 'BLOCKED_URL', '로컬 또는 내부 네트워크 주소는 분석할 수 없습니다.', {
      url: '외부에서 접근 가능한 공개 홈페이지 URL을 입력해 주세요.',
    });
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new HttpError(400, 'BLOCKED_URL', '사설 IP 또는 내부 네트워크 주소는 분석할 수 없습니다.', {
        url: '외부에서 접근 가능한 공개 홈페이지 URL을 입력해 주세요.',
      });
    }
    return parsed;
  }

  let addresses;
  try {
    addresses = await lookup(hostname, { all: true });
  } catch {
    throw new HttpError(502, 'URL_FETCH_FAILED', AI_ERROR_MESSAGES.URL_FETCH_FAILED, {
      url: '도메인 주소를 확인할 수 없습니다.',
    });
  }
  if (!Array.isArray(addresses) || addresses.length === 0) {
    throw new HttpError(502, 'URL_FETCH_FAILED', AI_ERROR_MESSAGES.URL_FETCH_FAILED);
  }
  if (addresses.some(entry => isPrivateIp(entry.address))) {
    throw new HttpError(400, 'BLOCKED_URL', '사설 IP 또는 내부 네트워크로 연결되는 주소는 분석할 수 없습니다.', {
      url: '외부에서 접근 가능한 공개 홈페이지 URL을 입력해 주세요.',
    });
  }
  return parsed;
}

// ── HTML 디코딩(UTF-8 / EUC-KR 대응) 및 본문·표 정제 ─────────────────
function decodeHtmlBuffer(buffer, contentType = '') {
  const lowerCt = String(contentType || '').toLowerCase();
  const isEucKrHeader = /charset\s*=\s*["']?(euc-kr|ks_c_5601|cp949|x-windows-949)/i.test(lowerCt);
  if (isEucKrHeader) {
    try {
      return new TextDecoder('euc-kr').decode(buffer);
    } catch {
      return buffer.toString('utf8');
    }
  }
  const utf8Text = buffer.toString('utf8');
  const headSlice = utf8Text.slice(0, 4096);
  if (/charset\s*=\s*["']?(euc-kr|ks_c_5601|cp949)/i.test(headSlice)) {
    try {
      return new TextDecoder('euc-kr').decode(buffer);
    } catch {
      return utf8Text;
    }
  }
  return utf8Text;
}

function cleanText(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

export function extractStructuredContentFromHtml(html) {
  const $ = cheerio.load(html || '');
  // <br> 태그를 공백으로 치환해 셀/줄바꿈 단어가 붙지 않도록 보정
  $('br').replaceWith(' ');
  // 스크립트·스타일·메뉴·헤더·푸터·사이드바·스킵내비 등 불필요 영역 제거로 토큰 대폭 절감
  $(
    'script, style, noscript, iframe, svg, canvas, nav, footer, header, aside, button, input, select, textarea, link, meta,'
    + ' #gnb, .gnb, #lnb, .lnb, #snb, .snb, #skip, .skip, .skip_nav, .skipNav, .sitemap, .breadcrumb,'
    + ' [role="navigation"], [role="banner"], [role="contentinfo"]',
  ).remove();

  const title = cleanText($('title').first().text());
  const sections = [];
  if (title) sections.push(`[페이지 제목] ${title}`);

  // 1) 표(<table>) 구조 보존 추출
  const tableBlocks = [];
  $('table').each((tableIdx, tableEl) => {
    const rows = [];
    $(tableEl).find('tr').each((_, trEl) => {
      const cells = [];
      $(trEl).children('th, td').each((__, cellEl) => {
        const val = cleanText($(cellEl).text()).replace(/\|/g, '/');
        cells.push(val || '-');
      });
      if (cells.length && cells.some(c => c !== '-')) {
        rows.push(`| ${cells.join(' | ')} |`);
      }
    });
    if (rows.length) {
      const caption = cleanText($(tableEl).find('caption').first().text());
      const header = caption ? `[표 ${tableIdx + 1}: ${caption}]` : `[표 ${tableIdx + 1}]`;
      tableBlocks.push(`${header}\n${rows.join('\n')}`);
    }
  });
  if (tableBlocks.length) {
    sections.push(tableBlocks.join('\n\n'));
  }

  // 2) 표 외 본문 텍스트 추출 (중첩 메뉴 <ul>/<ol>을 품은 li는 제외해 토큰 낭비 차단)
  $('table').remove();
  const textLines = [];
  const seen = new Set();
  $('h1, h2, h3, h4, h5, p, li, dt, dd, blockquote').each((_, el) => {
    if (el.tagName === 'li' && $(el).find('ul, ol').length > 0) return;
    const line = cleanText($(el).text());
    if (line.length >= 2 && line.length <= 600 && !seen.has(line)) {
      seen.add(line);
      textLines.push(line);
    }
  });

  if (textLines.length) {
    sections.push(`[본문 및 안내 문구]\n${textLines.join('\n')}`);
  } else {
    const bodyText = cleanText($('body').text());
    if (bodyText) sections.push(`[본문]\n${bodyText}`);
  }

  const combined = sections.join('\n\n').trim();
  if (combined.length > MAX_EXTRACTED_CHARS) {
    return `${combined.slice(0, MAX_EXTRACTED_CHARS)}\n...(이하 생략)`;
  }
  return combined;
}

async function readLimitedResponseBuffer(response, maxBytes = MAX_HTML_BYTES) {
  if (!response.body) {
    const ab = await response.arrayBuffer();
    return Buffer.from(ab.slice(0, maxBytes));
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      if (total + chunk.length > maxBytes) {
        chunks.push(chunk.subarray(0, maxBytes - total));
        await reader.cancel();
        break;
      }
      chunks.push(chunk);
      total += chunk.length;
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

export async function fetchWebpageHtml(rawUrl, { fetchImpl = fetch, lookup = dnsLookup } = {}) {
  let currentUrl = await validatePublicUrl(rawUrl, { lookup });
  let response;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    try {
      response = await fetchImpl(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new HttpError(504, 'URL_FETCH_FAILED', AI_ERROR_MESSAGES.URL_FETCH_FAILED);
      }
      throw new HttpError(502, 'URL_FETCH_FAILED', AI_ERROR_MESSAGES.URL_FETCH_FAILED);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location || hop === MAX_REDIRECTS) {
        throw new HttpError(502, 'URL_FETCH_FAILED', AI_ERROR_MESSAGES.URL_FETCH_FAILED);
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = await validatePublicUrl(nextUrl, { lookup });
      continue;
    }
    break;
  }

  if (!response || !response.ok) {
    throw new HttpError(502, 'URL_FETCH_FAILED', AI_ERROR_MESSAGES.URL_FETCH_FAILED);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType && !/text\/html|application\/xhtml|text\/plain|application\/xml/i.test(contentType)) {
    throw new HttpError(400, 'URL_FETCH_FAILED', AI_ERROR_MESSAGES.URL_FETCH_FAILED);
  }

  const buffer = await readLimitedResponseBuffer(response, MAX_HTML_BYTES);
  const html = decodeHtmlBuffer(buffer, contentType);
  return { html, finalUrl: currentUrl.toString() };
}

// ── Gemini 응답 정규화 유틸 ──────────────────────────────────────────
function clampString(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function parseBooleanLoose(val) {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const norm = val.trim().toUpperCase();
    if (['TRUE', 'O', 'Y', 'YES', '1', '가능'].includes(norm)) return true;
  }
  return false;
}

const DISCOUNTS_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          target_group: { type: 'STRING' },
          discount_rate: { type: 'STRING' },
          required_docs: { type: 'STRING' },
          is_instant_discount: { type: 'BOOLEAN' },
          details: { type: 'STRING' },
        },
        required: ['target_group', 'discount_rate', 'required_docs', 'is_instant_discount', 'details'],
      },
    },
    note: { type: 'STRING' },
  },
  required: ['items', 'note'],
};

const SCHEDULES_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          schedule_type: {
            type: 'STRING',
            enum: ['HOLIDAY', 'EXISTING_REG', 'NEW_REG', 'LOTTERY', 'EVENT'],
          },
          start_date: { type: 'STRING' },
          end_date: { type: 'STRING' },
          memo: { type: 'STRING' },
        },
        required: ['title', 'schedule_type', 'start_date', 'end_date', 'memo'],
      },
    },
  },
  required: ['items'],
};

function buildDiscountsPrompt(contentText, sourceUrl) {
  return [
    '당신은 대한민국 공공·민간 스포츠센터 홈페이지에서 할인·감면 혜택 표와 유의사항을 정확하게 구조화하는 데이터 추출기입니다.',
    '',
    '[엄격한 규칙]',
    '1. 제공된 웹페이지 원문에 명시된 할인·감면·혜택 항목만 추출하세요.',
    '2. 원문에 없는 대상자, 감면율, 필요서류, 세부내용은 절대 추측하거나 생성하지 마세요.',
    '3. 원문에서 확인되지 않거나 비어 있는 문자열 필드(required_docs, details, note)는 반드시 빈 문자열("")로 반환하세요.',
    '4. is_instant_discount(즉시감면 가능 여부)는 원문에 즉시감면/자동감면/비대면 자격확인/온라인 감면 가능(O 등)으로 명확히 표기된 경우에만 true, 불명확하거나 현장 확인이 필요하면 반드시 false로 반환하세요.',
    '5. 표 외에 "중복 할인 불가", "증빙서류 지참", "이용 유의사항" 등 할인 관련 추가 안내 문구가 있으면 note 필드에 줄바꿈(\\n)으로 정리하고, 없으면 ""로 반환하세요.',
    '6. 할인·감면 정보가 전혀 없는 페이지라면 {"items": [], "note": ""}로 반환하세요.',
    '',
    `[출처 URL] ${sourceUrl}`,
    '[웹페이지 추출 원문]',
    contentText,
  ].join('\n');
}

function buildSchedulesPrompt({ year, month }) {
  const refLine = year && month
    ? `참고 기준 연·월: ${year}년 ${month}월 (이미지에 연도 또는 월이 생략된 경우에만 이 기준 연·월로 보정하세요. 이미지에 다른 연·월이 명확히 적혀 있으면 이미지의 연·월을 우선하세요.)`
    : '이미지에 표기된 연·월을 그대로 사용하세요.';

  return [
    '당신은 스포츠센터 월간 일정표·달력·안내문 이미지에서 공식 일정을 정확히 읽어 구조화하는 데이터 추출기입니다.',
    refLine,
    '',
    '[엄격한 규칙]',
    '1. 이미지에서 실제로 읽을 수 있는 공식 일정(정기 휴관일, 공휴일 휴관, 기존회원 재등록/접수, 신규회원 접수, 추첨/발표, 특별 행사/대회 등)만 추출하세요.',
    '2. schedule_type은 반드시 다음 5가지 중 하나를 선택하세요:',
    '   - HOLIDAY: 정기 휴관일, 법정공휴일, 임시 휴관, 시설 점검 휴무',
    '   - EXISTING_REG: 기존회원 재등록, 기존회원 우선 접수',
    '   - NEW_REG: 신규회원 접수, 신규 수강신청, 추가 모집',
    '   - LOTTERY: 추첨, 당첨자 발표, 추첨 결제',
    '   - EVENT: 행사, 대회, 특강, 무료 체험 등 기타 일정',
    '3. 날짜는 반드시 YYYY-MM-DD 형식으로 반환하세요. 하루짜리 일정은 start_date와 end_date를 같은 날짜로 맞추고, 기간 일정(예: 16일~19일)은 시작일과 종료일로 정확히 매핑하세요.',
    '4. 이미지가 흐리거나 잘려 날짜를 확신할 수 없는 항목은 절대 추측하지 말고 결과에서 제외하세요.',
    '5. 부가 시간·장소·안내 문구가 이미지에 적혀 있으면 memo에 담고, 없으면 빈 문자열("")로 반환하세요.',
    '6. 일정 정보가 전혀 없다면 {"items": []}를 반환하세요.',
  ].join('\n');
}

export function normalizeDiscountsResult(parsed, sourceUrl) {
  const warnings = [];
  if (!parsed || typeof parsed !== 'object') {
    warnings.push('AI 응답을 해석하지 못했습니다. 다시 시도하거나 직접 입력해 주세요.');
    return { items: [], note: '', sourceUrl, warnings };
  }

  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const items = [];
  let missingFieldCount = 0;

  for (const row of rawItems) {
    if (!row || typeof row !== 'object') continue;
    const target_group = clampString(row.target_group ?? row.targetGroup, 150);
    const discount_rate = clampString(row.discount_rate ?? row.discountRate, 50);
    const required_docs = clampString(row.required_docs ?? row.requiredDocs, 300);
    const is_instant_discount = parseBooleanLoose(
      row.is_instant_discount !== undefined ? row.is_instant_discount : row.isInstantDiscount,
    );
    const details = clampString(row.details, 2000);

    if (!target_group && !discount_rate) continue;
    if (!target_group || !discount_rate || !required_docs) missingFieldCount += 1;
    items.push({
      target_group,
      discount_rate,
      required_docs,
      is_instant_discount,
      details,
    });
  }

  const note = clampString(parsed.note, 5000);

  if (items.length === 0) {
    warnings.push('웹페이지에서 할인·혜택 표 정보를 찾지 못했습니다. 할인 안내 페이지 URL인지 확인하거나 직접 입력해 주세요.');
  } else if (missingFieldCount > 0) {
    warnings.push(`원문에 명시되지 않은 항목(${missingFieldCount}건)은 빈 값으로 두었습니다. 저장 전 확인 후 필요한 내용을 채워 주세요.`);
  }

  return { items, note, sourceUrl, warnings };
}

export function normalizeSchedulesResult(parsed) {
  const warnings = [];
  if (!parsed || typeof parsed !== 'object') {
    warnings.push('AI 응답을 해석하지 못했습니다. 이미지 선명도를 확인한 뒤 다시 시도해 주세요.');
    return { items: [], warnings };
  }

  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const items = [];
  const seen = new Set();
  let droppedInvalidDate = 0;

  for (const row of rawItems) {
    if (!row || typeof row !== 'object') continue;
    const title = clampString(row.title, 150);
    const rawType = String(row.schedule_type ?? row.scheduleType ?? '').trim().toUpperCase();
    const schedule_type = ALLOWED_SCHEDULE_TYPES.includes(rawType) ? rawType : 'EVENT';
    const start_date = clampString(row.start_date ?? row.startDate, 20);
    const rawEnd = clampString(row.end_date ?? row.endDate, 20);
    const end_date = rawEnd || start_date;
    const memo = clampString(row.memo, 2000);

    if (!title || !validDate(start_date) || !validDate(end_date) || start_date > end_date) {
      droppedInvalidDate += 1;
      continue;
    }

    const dedupeKey = `${title}|${schedule_type}|${start_date}|${end_date}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    items.push({
      title,
      schedule_type,
      start_date,
      end_date,
      memo,
    });
  }

  items.sort((a, b) => a.start_date.localeCompare(b.start_date) || a.end_date.localeCompare(b.end_date));

  if (droppedInvalidDate > 0) {
    warnings.push(`날짜 형식이 불명확한 ${droppedInvalidDate}건은 안전을 위해 자동 제외했습니다.`);
  }
  if (items.length === 0) {
    warnings.push('이미지에서 날짜가 명확한 일정을 찾지 못했습니다. 글자가 선명한 일정표 이미지를 올려 다시 시도해 주세요.');
  }

  return { items, warnings };
}

const CENTER_INFO_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    name: { type: 'STRING' },
    address: { type: 'STRING' },
    detailAddress: { type: 'STRING' },
    phone: { type: 'STRING' },
    weekdayHours: { type: 'STRING' },
    weekendHours: { type: 'STRING' },
    closedDays: { type: 'STRING' },
    sports: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    description: { type: 'STRING' },
    facilities: { type: 'STRING' },
  },
  required: [
    'name',
    'address',
    'detailAddress',
    'phone',
    'weekdayHours',
    'weekendHours',
    'closedDays',
    'sports',
    'description',
    'facilities',
  ],
};

function buildCenterInfoPrompt(contentText, sourceUrl) {
  return [
    '당신은 대한민국 공공·민간 스포츠센터 홈페이지에서 체육시설 기본 정보를 정확하게 추출하는 데이터 파서입니다.',
    '',
    '[엄격한 규칙]',
    '1. 제공된 웹페이지 원문에 명시된 사실만 추출하세요. 원문에 없는 정보는 절대 추측·생성하지 말고 빈 문자열("") 또는 빈 배열([])로 반환하세요.',
    '2. name: 체육시설·스포츠센터의 공식 명칭만 간결하게 추출하세요 (사이트 전체 제목의 접미사는 제외).',
    '3. address: 도로명 주소 또는 지번 주소만 추출하세요 (예: "서울특별시 강남구 삼성동 75", "서울특별시 영등포구 국회대로 615"). 층·호수·건물 내부 위치는 detailAddress에 분리하세요.',
    '4. phone: 대표 전화번호를 하이픈 포함 형식으로 추출하세요 (예: "02-2176-0890").',
    '5. weekdayHours / weekendHours: 가능한 "HH:MM ~ HH:MM" 형식(예: "06:00 ~ 22:00") 또는 쉬는 날이면 "휴무"로 추출하세요. 원문에 단일 운영시간(예: "06:00~22:00")만 있고 평일/주말 구분이 없다면 weekdayHours에 넣고, 주말 운영이 명확하지 않으면 weekendHours는 ""로 두세요.',
    '6. closedDays: 정기 휴관일·휴무일 안내를 간결하게 추출하세요 (예: "매월 둘째·넷째 일요일, 법정공휴일").',
    `7. sports: 원문에 등장하는 운영 종목을 다음 허용 목록에서 일치하는 것만 골라 배열로 반환하세요: [${SPORTS.join(', ')}]`,
    '8. description: 시설의 특징과 이용 안내를 1~2문장으로 간결하게 요약하세요.',
    '9. facilities: 원문에 명시된 주요 보유 시설(예: "테니스 코트 4면, 사무실, 탈의실")을 쉼표로 요약하세요.',
    '',
    `[출처 URL] ${sourceUrl}`,
    '[웹페이지 추출 원문]',
    contentText,
  ].join('\n');
}

const SPORT_SYNONYM_MAP = [
  ['파크골프', /파크\s*골프/],
  ['아쿠아로빅', /아쿠아\s*로빅|수중\s*에어로빅/],
  ['클라이밍', /클라이밍|인공\s*암벽|볼더링/],
  ['배드민턴', /배드민턴/],
  ['필라테스', /필라테스/],
  ['에어로빅', /에어로빅/],
  ['스피닝', /스피닝/],
  ['수영', /수영/],
  ['헬스', /헬스|피트니스|웨이트|체력단련/],
  ['요가', /요가/],
  ['테니스', /테니스/],
  ['축구', /축구/],
  ['풋살', /풋살/],
  ['탁구', /탁구/],
  ['농구', /농구/],
  ['댄스', /댄스|줌바|밸리/],
  ['족구', /족구/],
  ['야구', /야구/],
  ['체조', /체조/],
  ['유도', /유도/],
  ['볼링', /볼링/],
  ['골프', /골프/],
];

function normalizeHoursValue(raw) {
  const s = clampString(raw, 200);
  if (!s) return null;
  if (/^(?:(?:평일|주말|매일|공휴일)\s*)?휴무$/.test(s)) return s;
  const match = /^(\d{1,2}):(\d{2})\s*[~～\-–—]\s*(익일\s*)?(\d{1,2}):(\d{2})$/.exec(s);
  if (match) {
    const [, h1, m1, nextDay, h2, m2] = match;
    return `${h1.padStart(2, '0')}:${m1} ~ ${nextDay ? '익일 ' : ''}${h2.padStart(2, '0')}:${m2}`;
  }
  return s;
}

function normalizePhoneValue(raw) {
  const s = clampString(raw, 40)
    .replace(/[)\s.]+/g, '-')
    .replace(/[^0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (!s) return null;
  const m = s.match(/0\d{1,2}-?\d{3,4}-?\d{4}/);
  return m ? m[0] : s.slice(0, 20);
}

function normalizeSportsList(rawSports) {
  const list = Array.isArray(rawSports)
    ? rawSports
    : typeof rawSports === 'string'
      ? rawSports.split(/[,/·\n]/)
      : [];
  const matched = new Set();
  for (const item of list) {
    const token = cleanText(item);
    if (!token) continue;
    if (SPORTS.includes(token)) {
      matched.add(token);
      continue;
    }
    for (const [sportName, pattern] of SPORT_SYNONYM_MAP) {
      if (sportName === '골프' && /파크\s*골프/.test(token)) continue;
      if (sportName === '에어로빅' && /아쿠아\s*로빅/.test(token)) continue;
      if (pattern.test(token)) {
        matched.add(sportName);
      }
    }
  }
  return [...matched];
}

export function normalizeCenterInfoResult(parsed, sourceUrl) {
  const warnings = [];
  if (!parsed || typeof parsed !== 'object') {
    warnings.push('AI 응답을 해석하지 못했습니다. 다시 시도하거나 직접 입력해 주세요.');
    return {
      name: null,
      address: null,
      detailAddress: null,
      phone: null,
      weekdayHours: null,
      weekendHours: null,
      closedDays: null,
      sports: [],
      description: null,
      facilities: null,
      sourceUrl,
      warnings,
    };
  }

  const result = {
    name: clampString(parsed.name, 150) || null,
    address: clampString(parsed.address, 300) || null,
    detailAddress: clampString(parsed.detailAddress ?? parsed.detail_address, 200) || null,
    phone: normalizePhoneValue(parsed.phone ?? parsed.contact),
    weekdayHours: normalizeHoursValue(parsed.weekdayHours ?? parsed.weekday_hours),
    weekendHours: normalizeHoursValue(parsed.weekendHours ?? parsed.weekend_hours),
    closedDays: clampString(parsed.closedDays ?? parsed.holidays ?? parsed.closed_days, 500) || null,
    sports: normalizeSportsList(parsed.sports),
    description: clampString(parsed.description, 2000) || null,
    facilities: clampString(parsed.facilities ?? parsed.facilitiesInfo, 2000) || null,
    sourceUrl,
    warnings,
  };

  const filledCount = [
    result.name,
    result.address,
    result.phone,
    result.weekdayHours,
    result.weekendHours,
    result.closedDays,
    result.description,
    result.facilities,
  ].filter(Boolean).length + (result.sports.length > 0 ? 1 : 0);

  if (filledCount === 0) {
    warnings.push('웹페이지에서 체육센터 기본 정보를 찾지 못했습니다. 시설 안내 페이지 URL인지 확인하거나 직접 입력해 주세요.');
  }
  return result;
}

// ── 팩토리: 테스트 시 Gemini 호출·fetch·DNS를 손쉽게 모킹 가능 ───────
export function createAiParserService({
  apiKey = '',
  model = DEFAULT_GEMINI_MODEL,
  useVertexAi = false,
  fetchImpl = fetch,
  lookup = dnsLookup,
  generateContent = null,
} = {}) {
  const gemini = createGeminiClient({ apiKey, model, useVertexAi, generateContent });

  async function parseDiscountsFromUrl(url) {
    gemini.ensureConfigured();

    const { html, finalUrl } = await fetchWebpageHtml(url, { fetchImpl, lookup });
    const extracted = extractStructuredContentFromHtml(html);
    if (!extracted || extracted.length < 10) {
      return {
        items: [],
        note: '',
        sourceUrl: finalUrl,
        warnings: ['웹페이지에서 읽을 수 있는 텍스트를 찾지 못했습니다. 로그인 필요 페이지이거나 이미지 전용 페이지일 수 있습니다.'],
      };
    }

    const { parsed } = await gemini.generateJson({
      contents: buildDiscountsPrompt(extracted, finalUrl),
      responseSchema: DISCOUNTS_RESPONSE_SCHEMA,
      temperature: 0.1,
      stage: 'parse-discounts-url',
      defaultErrorMessage: AI_ERROR_MESSAGES.AI_UNKNOWN_ERROR,
    });
    return normalizeDiscountsResult(parsed, finalUrl);
  }

  async function parseCenterInfoFromUrl(url) {
    gemini.ensureConfigured();

    const { html, finalUrl } = await fetchWebpageHtml(url, { fetchImpl, lookup });
    const extracted = extractStructuredContentFromHtml(html);
    if (!extracted || extracted.length < 10) {
      return {
        name: null,
        address: null,
        detailAddress: null,
        phone: null,
        weekdayHours: null,
        weekendHours: null,
        closedDays: null,
        sports: [],
        description: null,
        facilities: null,
        sourceUrl: finalUrl,
        warnings: ['웹페이지에서 읽을 수 있는 텍스트를 찾지 못했습니다. 로그인 필요 페이지이거나 이미지 전용 페이지일 수 있습니다.'],
      };
    }

    const { parsed } = await gemini.generateJson({
      contents: buildCenterInfoPrompt(extracted, finalUrl),
      responseSchema: CENTER_INFO_RESPONSE_SCHEMA,
      temperature: 0.1,
      stage: 'parse-center-info',
      defaultErrorMessage: AI_ERROR_MESSAGES.AI_UNKNOWN_ERROR,
    });
    return normalizeCenterInfoResult(parsed, finalUrl);
  }

  async function parseSchedulesFromImage({ buffer, mimeType, year = null, month = null }) {
    gemini.ensureConfigured();
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw errors.validation({ image: '분석할 일정표 이미지 파일을 첨부해 주세요.' });
    }

    const base64Data = buffer.toString('base64');
    const prompt = buildSchedulesPrompt({ year, month });
    const { parsed } = await gemini.generateJson({
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            { inlineData: { mimeType, data: base64Data } },
          ],
        },
      ],
      responseSchema: SCHEDULES_RESPONSE_SCHEMA,
      temperature: 0.1,
      stage: 'parse-schedules-image',
      defaultErrorMessage: AI_ERROR_MESSAGES.AI_UNKNOWN_ERROR,
    });
    return normalizeSchedulesResult(parsed);
  }

  return {
    parseDiscountsFromUrl,
    parseCenterInfoFromUrl,
    parseSchedulesFromImage,
  };
}
