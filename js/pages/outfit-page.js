import {
  requireAuth, addBookmark, removeBookmark, isBookmarked, listBookmarks, addSearch, listSearches,
} from '../firebase.js';
import {
  renderNav, esc, toast, regionQuery, initialRegion, saveLastRegion, bookmarkLabel,
} from '../common.js';
import { setupRegionPicker } from '../region-picker.js';
import {
  fetchForecast, weatherText, weatherIcon, dateLabel, TIME_RANGES,
} from '../weather.js';
import {
  summarize, recommend, feelsLike, SENSITIVITY, BANDS,
} from '../outfit.js';

const $ = (id) => document.getElementById(id);
const user = await requireAuth();
renderNav(user, 'outfit');

// 필터 옵션 채우기
$('rangeSel').innerHTML = Object.entries(TIME_RANGES)
  .map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
$('sensSel').innerHTML = Object.entries(SENSITIVITY)
  .map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');

let forecast = null;    // 마지막으로 불러온 예보
let shownRegion = null; // 결과에 표시 중인 지역

const picker = setupRegionPicker({
  input: $('regionInput'), list: $('regionList'), geoBtn: $('geoBtn'),
});

// ---------------- 북마크 ----------------
async function refreshBookmarkBtn() {
  const btn = $('bookmarkBtn');
  if (!shownRegion) { btn.disabled = true; return; }
  btn.disabled = false;
  const on = await isBookmarked(user.uid, shownRegion.nx, shownRegion.ny);
  btn.dataset.on = on ? '1' : '';
  btn.innerHTML = bookmarkLabel(on);
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

$('bookmarkBtn').addEventListener('click', async () => {
  if (!shownRegion) return;
  const btn = $('bookmarkBtn');
  btn.disabled = true;
  try {
    if (btn.dataset.on) {
      await removeBookmark(user.uid, shownRegion.nx, shownRegion.ny);
      toast(`${shownRegion.name}을(를) 북마크에서 뺐습니다`);
    } else {
      await addBookmark(user.uid, shownRegion);
      toast(`${shownRegion.name}을(를) 북마크했습니다`);
    }
    await refreshBookmarkBtn();
    await renderQuick();
  } catch (e) {
    toast(`북마크를 저장하지 못했습니다: ${e.message}`);
    btn.disabled = false;
  }
});

// ---------------- 북마크 + 최근 검색 바로가기 ----------------
async function renderQuick() {
  const [bms, searches] = await Promise.all([
    listBookmarks(user.uid).catch(() => []),
    listSearches(user.uid, 20).catch(() => []),
  ]);
  // 이 페이지 검색만, 같은 지역+조건 중복 제거, 최대 5개
  const seen = new Set();
  const recent = searches.filter((s) => {
    if (s.page !== 'outfit') return false;
    const k = `${s.nx}_${s.ny}_${s.filters?.range}_${s.filters?.sens}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 5);

  const chip = (name, sub, data) => `<button type="button" class="chip" data-r='${esc(JSON.stringify(data))}'>
      <span class="chip-name">${esc(name)}</span>${sub ? `<span class="chip-sub">${esc(sub)}</span>` : ''}</button>`;

  $('quickArea').innerHTML = `
    <div class="quick-row"><h2 class="quick-label">북마크</h2>
      <div class="chips">${bms.length
        ? bms.map((b) => chip(b.name, '', { name: b.name, nx: b.nx, ny: b.ny })).join('')
        : '<span class="empty-text">지역을 검색한 뒤 북마크를 누르면 여기에 모입니다</span>'}</div>
    </div>
    <div class="quick-row"><h2 class="quick-label">최근 검색</h2>
      <div class="chips">${recent.length
        ? recent.map((s) => chip(
          s.name,
          `${TIME_RANGES[s.filters?.range]?.label.split(' ')[0] ?? ''}, ${SENSITIVITY[s.filters?.sens]?.label ?? ''}`,
          { name: s.name, nx: s.nx, ny: s.ny, range: s.filters?.range, sens: s.filters?.sens },
        )).join('')
        : '<span class="empty-text">아직 검색 기록이 없습니다</span>'}</div>
    </div>`;

  $('quickArea').querySelectorAll('.chip').forEach((c) => {
    c.addEventListener('click', () => {
      const d = JSON.parse(c.dataset.r);
      picker.set({ name: d.name, nx: d.nx, ny: d.ny });
      if (d.range) $('rangeSel').value = d.range;
      if (d.sens) $('sensSel').value = d.sens;
      search();
    });
  });
}

// ---------------- 검색 ----------------
async function search() {
  const region = picker.get();
  if (!region) { toast('목록에서 지역을 고르거나 현재 위치를 눌러 주세요'); return; }

  $('searchBtn').disabled = true;
  $('result').innerHTML = '<p class="status">예보를 불러오는 중입니다</p>';
  try {
    forecast = await fetchForecast(region.nx, region.ny);
    shownRegion = region;
    saveLastRegion(region);

    const dates = [...new Set(forecast.slots.map((s) => s.date))];
    const prev = $('dateSel').value;
    $('dateSel').innerHTML = dates.map((d) => `<option value="${d}">${dateLabel(d)}</option>`).join('');
    $('dateSel').disabled = false;
    if (dates.includes(prev)) $('dateSel').value = prev;

    render();
    refreshBookmarkBtn();

    await addSearch(user.uid, {
      page: 'outfit', name: region.name, nx: region.nx, ny: region.ny,
      filters: { range: $('rangeSel').value, sens: $('sensSel').value },
    });
    renderQuick();
  } catch (e) {
    $('result').innerHTML = `<p class="status error">${esc(e.message)}</p>`;
  } finally {
    $('searchBtn').disabled = false;
  }
}

// ---------------- 온도 눈금(-10 ~ 35℃) ----------------
const SCALE_MIN = -10;
const SCALE_MAX = 35;
const pct = (t) => ((Math.max(SCALE_MIN, Math.min(SCALE_MAX, t)) - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100;

function scaleBar(basis) {
  const asc = [...BANDS].reverse(); // 낮은 구간부터
  const segs = asc.map((b, i) => {
    const from = Math.max(SCALE_MIN, b.min);
    const to = i + 1 < asc.length ? asc[i + 1].min : SCALE_MAX;
    return `<span class="seg" style="left:${pct(from)}%;width:${pct(to) - pct(from)}%;background:${b.color}" title="${b.label}"></span>`;
  }).join('');
  const ticks = asc.slice(1).map((b) => `<span class="tick" style="left:${pct(b.min)}%">${b.min}°</span>`).join('');
  return `
    <div class="scale" role="img" aria-label="판단 기준 온도 ${basis}도가 온도 눈금에서 차지하는 위치">
      <div class="scale-track">${segs}<span class="marker" style="left:${pct(basis)}%"></span></div>
      <div class="scale-ticks">${ticks}</div>
    </div>`;
}

// ---------------- 시간별 기온 선 그래프 ----------------
const CELL = 88;
// 큰 숫자에서 하이픈(-) 대신 마이너스 기호(−)를 써서 간격을 맞춤
const minus = (n) => String(n).replace('-', '\u2212');
function hourlyBlock(slots) {
  const temps = slots.map((s) => s.TMP);
  const lo = Math.min(...temps);
  const hi = Math.max(...temps);
  const H = 84;
  const y = (t) => (hi === lo ? H / 2 + 6 : 28 + (1 - (t - lo) / (hi - lo)) * (H - 40));
  const pts = slots.map((s, i) => `${i * CELL + CELL / 2},${y(s.TMP).toFixed(1)}`).join(' ');
  const width = slots.length * CELL;

  return `
    <div class="hourly" style="grid-template-columns:repeat(${slots.length}, ${CELL}px)">
      <svg class="spark" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" style="grid-column:1 / -1" aria-hidden="true">
        <polyline points="${pts}" />
        ${slots.map((s, i) => `<circle cx="${i * CELL + CELL / 2}" cy="${y(s.TMP).toFixed(1)}" r="3.5"/>
          <text x="${i * CELL + CELL / 2}" y="${(y(s.TMP) - 10).toFixed(1)}">${minus(s.TMP)}°</text>`).join('')}
      </svg>
      ${slots.map((s) => `
        <div class="hour">
          <span class="h">${s.hour}시</span>
          ${weatherIcon(s)}
          <span class="w">${weatherText(s)}</span>
          <span class="f">체감 ${feelsLike(s.TMP, s.WSD ?? 0)}°</span>
          <span class="p">강수 ${s.POP ?? 0}%</span>
          <span class="p">바람 ${s.WSD ?? 0}m/s</span>
        </div>`).join('')}
    </div>`;
}

// ---------------- 결과 그리기 (필터 변경 시 재조회 없이 다시 그림) ----------------
function render() {
  if (!forecast) return;
  const date = $('dateSel').value;
  const rangeKey = $('rangeSel').value;
  const sens = $('sensSel').value;
  const range = TIME_RANGES[rangeKey];

  const slots = forecast.slots.filter((s) => s.date === date && s.hour >= range.from && s.hour <= range.to);
  const daily = forecast.daily[date] || {};
  const baseText = `${+forecast.base.baseDate.slice(4, 6)}/${+forecast.base.baseDate.slice(6)} ${forecast.base.baseTime.slice(0, 2)}시 발표 예보`;

  if (!slots.length) {
    $('result').innerHTML = '<p class="status">이 날짜와 시간대의 예보가 없습니다. 이미 지난 시간이거나 예보 범위 밖입니다. 다른 시간대를 골라 보세요.</p>';
    return;
  }

  const sum = summarize(slots);
  const rec = recommend(sum, sens);
  const offset = SENSITIVITY[sens].offset;

  // 일 최저/최고(TMN/TMX)가 응답에 없으면 그날 시간별 기온으로 대체
  const dayTemps = forecast.slots.filter((s) => s.date === date).map((s) => s.TMP);
  const hasDaily = typeof daily.TMN === 'number' || typeof daily.TMX === 'number';
  const dayMin = typeof daily.TMN === 'number' ? daily.TMN : Math.min(...dayTemps);
  const dayMax = typeof daily.TMX === 'number' ? daily.TMX : Math.max(...dayTemps);
  const dayLabel = hasDaily ? '하루 최저/최고' : '남은 시간 최저/최고';

  $('result').innerHTML = `
    <article class="rec" style="--band:${rec.color}">
      <header class="rec-top">
        <div>
          <h2 class="rec-place">${esc(shownRegion.name)}</h2>
          <p class="rec-meta"><span>${dateLabel(date)}</span><span>${range.label}</span><span>${baseText}</span></p>
        </div>
        <a class="btn quiet" href="activity.html?${regionQuery(shownRegion)}">이 지역 활동 점수 보기</a>
      </header>

      <div class="rec-grid">
        <div class="rec-temp">
          <p class="rec-num">${minus(rec.basis)}<span class="deg">°</span></p>
          <p class="rec-cap">옷차림 기준 온도. 이 시간대 가장 낮은 체감온도 ${sum.minFeels}°${offset ? `에 ${offset > 0 ? '+' : ''}${offset}°를 보정했습니다` : '입니다'}.</p>
        </div>
        <div class="rec-look">
          <h3 class="rec-label">${rec.label}</h3>
          <ul class="items">${rec.items.map((i) => `<li>${i}</li>`).join('')}</ul>
          ${rec.extras.length ? `<ul class="extras">${rec.extras.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}
        </div>
      </div>

      ${scaleBar(rec.basis)}

      <dl class="stats">
        <div><dt>기온 범위</dt><dd>${sum.minTemp}° ~ ${sum.maxTemp}°</dd></div>
        <div><dt>${dayLabel}</dt><dd>${dayMin}° / ${dayMax}°</dd></div>
        <div><dt>최대 강수확률</dt><dd>${sum.maxPop}%</dd></div>
        <div><dt>최대 풍속</dt><dd>${sum.maxWsd}m/s</dd></div>
      </dl>
    </article>

    <section class="panel">
      <h3 class="panel-title">시간별 예보</h3>
      <div class="hourly-scroll">${hourlyBlock(slots)}</div>
    </section>`;
}

$('searchBtn').addEventListener('click', search);
['dateSel', 'rangeSel', 'sensSel'].forEach((id) => $(id).addEventListener('change', render));

// 주소로 넘겨받은 지역 또는 이 탭에서 마지막으로 본 지역을 바로 검색
renderQuick();
const start = initialRegion();
if (start) {
  picker.set(start);
  search();
}
