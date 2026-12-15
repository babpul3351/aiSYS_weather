// 야외활동 적합도 점수(0~100) — 자체 규칙(공식 지표 아님)
export const ACTIVITIES = {
  walk: { label: '산책', ideal: [15, 24] },
  run: { label: '러닝', ideal: [8, 18] },
  laundry: { label: '빨래 널기', ideal: [15, 30] },
  carwash: { label: '세차', ideal: [10, 28] },
};

const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
const isRaining = (s) => s.PTY && s.PTY !== 0;

function tempPenalty(t, [lo, hi], perDeg) {
  if (t < lo) return (lo - t) * perDeg;
  if (t > hi) return (t - hi) * perDeg;
  return 0;
}

// slots: 전체 시간대 배열(세차는 이후 24시간 강수 확인에 사용), i: 대상 인덱스
export function scoreSlot(activity, slots, i) {
  const s = slots[i];
  const pop = s.POP ?? 0;
  const wsd = s.WSD ?? 0;
  const reh = s.REH ?? 50;
  const night = s.hour < 6 || s.hour >= 22;
  if (isRaining(s)) return 0;

  let score = 100;
  const cfg = ACTIVITIES[activity];

  switch (activity) {
    case 'walk':
      score -= pop * 0.6;
      score -= tempPenalty(s.TMP, cfg.ideal, 3);
      if (wsd >= 7) score -= 20;
      if (night) score -= 30;
      break;
    case 'run':
      score -= pop * 0.6;
      score -= tempPenalty(s.TMP, cfg.ideal, 4);
      if (reh >= 80) score -= 15;
      if (wsd >= 8) score -= 25;
      if (night) score -= 20;
      break;
    case 'laundry':
      score -= pop * 0.8;
      if (reh > 50) score -= (reh - 50) * 0.8;
      if (s.SKY === 4) score -= 15;
      else if (s.SKY === 3) score -= 5;
      if (s.TMP < 5) score -= 20;
      if (s.hour < 9 || s.hour >= 18) score -= 40; // 해가 없는 시간
      if (wsd >= 2 && wsd <= 6) score += 5;
      break;
    case 'carwash': {
      score -= pop * 0.5;
      if (s.TMP <= 0) score -= 30; // 결빙 위험
      if (night) score -= 30;
      // 세차 후 24시간 안에 비 소식이 있으면 감점
      const next = slots.slice(i + 1, i + 25);
      const maxPopNext = Math.max(0, ...next.map((n) => n.POP ?? 0));
      if (next.some(isRaining) || maxPopNext >= 60) score -= 60;
      else if (maxPopNext >= 30) score -= 25;
      break;
    }
    default:
      return 0;
  }
  return clamp(score);
}

export function grade(score) {
  if (score >= 80) return { text: '좋음', cls: 'good' };
  if (score >= 60) return { text: '보통', cls: 'ok' };
  if (score >= 40) return { text: '별로', cls: 'meh' };
  return { text: '비추천', cls: 'bad' };
}
