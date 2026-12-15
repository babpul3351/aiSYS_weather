// 기상청 단기예보(getVilageFcst) 호출 + 시간대별로 묶기
import { CONFIG } from './config.js';

const pad = (n) => String(n).padStart(2, '0');
export const fmtDate = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;

// 단기예보 발표시각: 02, 05, 08, 11, 14, 17, 20, 23시 (발표 후 약 10분 뒤 제공 → 15분 여유)
export function latestBase(now = new Date()) {
  const t = new Date(now.getTime() - 15 * 60 * 1000);
  const bases = [23, 20, 17, 14, 11, 8, 5, 2];
  let base = bases.find((b) => b <= t.getHours());
  const d = new Date(t);
  if (base === undefined) { // 00:00~02:14 → 전날 23시 발표
    d.setDate(d.getDate() - 1);
    base = 23;
  }
  return { baseDate: fmtDate(d), baseTime: `${pad(base)}00` };
}

function buildUrl(params) {
  const qs = new URLSearchParams(params);
  if (CONFIG.PROXY_URL) {
    return `${CONFIG.PROXY_URL.replace(/\/$/, '')}/getVilageFcst?${qs}`;
  }
  qs.set('serviceKey', CONFIG.SERVICE_KEY); // Decoding 키 → URLSearchParams가 인코딩
  return `${CONFIG.API_BASE}/getVilageFcst?${qs}`;
}

const NUM_KEYS = ['TMP', 'POP', 'PTY', 'SKY', 'WSD', 'REH', 'VEC'];

// 결과: { base, slots: [{date, time, hour, TMP, POP, PTY, SKY, WSD, REH, PCP, SNO}], daily: {날짜: {TMN, TMX}} }
export async function fetchForecast(nx, ny) {
  const base = latestBase();
  const cacheKey = `fcst_${nx}_${ny}_${base.baseDate}${base.baseTime}`;
  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch (_) { /* sessionStorage 사용 불가 시 무시 */ }

  const url = buildUrl({
    pageNo: '1', numOfRows: '1000', dataType: 'JSON',
    base_date: base.baseDate, base_time: base.baseTime, nx: String(nx), ny: String(ny),
  });

  const res = await fetch(url);
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch (_) {
    // 키 오류 등은 XML로 응답되는 경우가 있음
    const msg = (text.match(/<returnAuthMsg>(.*?)<\/returnAuthMsg>/) || text.match(/<resultMsg>(.*?)<\/resultMsg>/) || [])[1];
    throw new Error(`예보를 불러오지 못했습니다. API 응답: ${msg || text.slice(0, 120)}`);
  }

  const header = json?.response?.header;
  if (!header || header.resultCode !== '00') {
    throw new Error(`예보를 불러오지 못했습니다. 오류 코드 ${header?.resultCode ?? '?'}: ${header?.resultMsg ?? '알 수 없는 오류'}`);
  }

  const items = json.response.body?.items?.item ?? [];
  const map = new Map();
  const daily = {};

  for (const it of items) {
    if (it.category === 'TMN' || it.category === 'TMX') {
      daily[it.fcstDate] = daily[it.fcstDate] || {};
      daily[it.fcstDate][it.category] = parseFloat(it.fcstValue);
      continue;
    }
    const key = it.fcstDate + it.fcstTime;
    if (!map.has(key)) {
      map.set(key, { date: it.fcstDate, time: it.fcstTime, hour: parseInt(it.fcstTime.slice(0, 2), 10) });
    }
    const slot = map.get(key);
    slot[it.category] = NUM_KEYS.includes(it.category) ? parseFloat(it.fcstValue) : it.fcstValue;
  }

  const slots = [...map.values()]
    .filter((s) => typeof s.TMP === 'number')
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  const result = { base, slots, daily };
  try { sessionStorage.setItem(cacheKey, JSON.stringify(result)); } catch (_) { /* 무시 */ }
  return result;
}

// ---------------- 표시용 도우미 ----------------
export const SKY_TEXT = { 1: '맑음', 3: '구름많음', 4: '흐림' };
export const PTY_TEXT = { 0: '없음', 1: '비', 2: '비/눈', 3: '눈', 4: '소나기' };

export function weatherText(slot) {
  if (slot.PTY && slot.PTY !== 0) return PTY_TEXT[slot.PTY] ?? '강수';
  return SKY_TEXT[slot.SKY] ?? '-';
}

// 단순한 선 아이콘(SVG). 색은 CSS의 currentColor를 따름
const CLOUD = '<path d="M7 17.5h10a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 8 9.6 3.9 3.9 0 0 0 7 17.5z"/>';
const CLOUD_HIGH = '<path d="M7 14h10a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 8 6.1 3.9 3.9 0 0 0 7 14z"/>';
const ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
  partly: '<path d="M9 4.5v1.3M4.5 9h1.3M5.8 5.8l.9.9"/><path d="M6.6 11.2a3 3 0 0 1 4.6-3.4"/>' + CLOUD,
  cloud: CLOUD,
  rain: CLOUD_HIGH + '<path d="M9 17l-1 3M13 17l-1 3M17 17l-1 3"/>',
  snow: CLOUD_HIGH + '<path d="M9 18h.01M13 20h.01M17 18h.01"/>',
};

export function weatherIconName(slot) {
  if (slot.PTY === 3) return 'snow';
  if (slot.PTY === 2) return 'snow';
  if (slot.PTY && slot.PTY !== 0) return 'rain';
  if (slot.SKY === 1) return 'sun';
  if (slot.SKY === 3) return 'partly';
  return 'cloud';
}

export function weatherIcon(slot) {
  const name = weatherIconName(slot);
  return `<svg class="wx wx-${name}" viewBox="0 0 24 24" role="img" aria-label="${weatherText(slot)}">${ICONS[name]}</svg>`;
}

export function dateLabel(yyyymmdd) {
  const y = +yyyymmdd.slice(0, 4), m = +yyyymmdd.slice(4, 6), d = +yyyymmdd.slice(6, 8);
  const target = new Date(y, m - 1, d);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((target - today) / 86400000);
  const names = { 0: '오늘', 1: '내일', 2: '모레', 3: '글피' };
  const week = '일월화수목금토'[target.getDay()];
  return `${names[diff] ?? ''} ${m}/${d}(${week})`.trim();
}

export const TIME_RANGES = {
  all: { label: '종일', from: 0, to: 23 },
  morning: { label: '오전 (06~11시)', from: 6, to: 11 },
  afternoon: { label: '오후 (12~17시)', from: 12, to: 17 },
  evening: { label: '저녁 (18~23시)', from: 18, to: 23 },
};
