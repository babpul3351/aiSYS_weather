// 기온 기반 옷차림 추천 로직
// 기온 구간은 널리 쓰이는 "기온별 옷차림" 기준을 참고한 자체 규칙입니다(공식 기준 아님).

// 체감온도(겨울철): 기상청 체감온도 공식 — 기온 10℃ 이하, 풍속 4.8km/h 이상일 때 적용
export function feelsLike(temp, wsdMs) {
  const v = wsdMs * 3.6; // m/s → km/h
  if (temp <= 10 && v >= 4.8) {
    const p = Math.pow(v, 0.16);
    return Math.round((13.12 + 0.6215 * temp - 11.37 * p + 0.3965 * p * temp) * 10) / 10;
  }
  return temp;
}

// 높은 기온 구간부터. color는 화면의 온도 색 눈금에 사용
export const BANDS = [
  { min: 28, label: '한여름 차림', color: '#CF4733', items: ['민소매', '반팔', '반바지', '린넨 소재'] },
  { min: 23, label: '여름 차림', color: '#E27A2F', items: ['반팔', '얇은 셔츠', '반바지', '면바지'] },
  { min: 20, label: '얇은 긴팔', color: '#D9A22B', items: ['얇은 가디건', '긴팔 티', '면바지', '청바지'] },
  { min: 17, label: '가벼운 겉옷', color: '#A9A63A', items: ['얇은 니트', '맨투맨', '가디건', '청바지'] },
  { min: 12, label: '자켓 필요', color: '#6FA35A', items: ['자켓', '가디건', '야상', '청바지'] },
  { min: 9, label: '도톰한 겉옷', color: '#4C9D96', items: ['트렌치코트', '야상', '니트', '기모 바지'] },
  { min: 5, label: '코트 차림', color: '#4A8BB5', items: ['코트', '가죽자켓', '히트텍', '니트'] },
  { min: -100, label: '한겨울 차림', color: '#3B64B0', items: ['패딩', '두꺼운 코트', '목도리', '장갑', '기모 제품'] },
];

export function bandOf(temp) {
  return BANDS.find((b) => temp >= b.min);
}

// sensitivity: 'normal' | 'cold'(추위를 잘 탐) | 'hot'(더위를 잘 탐)
export const SENSITIVITY = {
  normal: { label: '보통', offset: 0 },
  cold: { label: '추위를 잘 탐', offset: -3 },
  hot: { label: '더위를 잘 탐', offset: 3 },
};

export function summarize(slots) {
  if (!slots.length) return null;
  const temps = slots.map((s) => s.TMP);
  const feels = slots.map((s) => feelsLike(s.TMP, s.WSD ?? 0));
  return {
    minTemp: Math.min(...temps),
    maxTemp: Math.max(...temps),
    avgTemp: Math.round((temps.reduce((a, b) => a + b, 0) / temps.length) * 10) / 10,
    minFeels: Math.min(...feels),
    maxPop: Math.max(...slots.map((s) => s.POP ?? 0)),
    maxWsd: Math.max(...slots.map((s) => s.WSD ?? 0)),
    hasRain: slots.some((s) => [1, 2, 4].includes(s.PTY)),
    hasSnow: slots.some((s) => [2, 3].includes(s.PTY)),
  };
}

// 가장 추운 순간(최저 체감온도)을 기준으로 추천 → 하루 동안 춥지 않게
export function recommend(summary, sensitivity = 'normal') {
  const offset = SENSITIVITY[sensitivity]?.offset ?? 0;
  const basis = Math.round((summary.minFeels + offset) * 10) / 10;
  const band = bandOf(basis);
  const extras = [];
  if (summary.maxPop >= 60 || summary.hasRain) extras.push('우산을 챙기세요');
  else if (summary.maxPop >= 30) extras.push('접이식 우산이 있으면 좋아요');
  if (summary.hasSnow) extras.push('미끄럼 방지 신발을 신으세요');
  if (summary.maxWsd >= 7) extras.push('바람이 강해요. 바람막이를 걸치세요');
  if (summary.maxTemp - summary.minTemp >= 8) extras.push('일교차가 커요. 겹쳐 입으세요');
  return { basis, label: band.label, color: band.color, items: band.items, extras };
}
