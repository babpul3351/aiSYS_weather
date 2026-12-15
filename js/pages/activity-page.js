import {
  requireAuth, addBookmark, removeBookmark, isBookmarked, listBookmarks, addSearch, listSearches,
} from '../firebase.js';
import {
  renderNav, esc, toast, regionQuery, initialRegion, saveLastRegion, bookmarkLabel,
} from '../common.js';
import { setupRegionPicker } from '../region-picker.js';
import { fetchForecast, weatherIcon, weatherText, dateLabel } from '../weather.js';
import { ACTIVITIES, scoreSlot, grade } from '../activity-score.js';

const $ = (id) => document.getElementById(id);
const user = await requireAuth();
renderNav(user, 'activity');

$('actSel').innerHTML = Object.entries(ACTIVITIES)
  .map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');

let forecast = null;
let shownRegion = null;

const picker = setupRegionPicker({
  input: $('regionInput'), list: $('regionList'), geoBtn: $('geoBtn'),
});

const currentFilters = () => ({
  activity: $('actSel').value,
  maxPop: +$('popSel').value,
  minTemp: +$('minTempSel').value,
  goodOnly: $('goodOnly').checked,
});

function describe(f) {
  const parts = [ACTIVITIES[f.activity]?.label ?? ''];
  if (f.maxPop < 100) parts.push(`강수 ${f.maxPop}% 이하`);
  if (f.minTemp > -50) parts.push(`${f.minTemp}° 이상`);
  if (f.goodOnly) parts.push('60점 이상');
  return parts.join(', ');
}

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

// ---------------- 바로가기 ----------------
async function renderQuick() {
  const [bms, searches] = await Promise.all([
    listBookmarks(user.uid).catch(() => []),
    listSearches(user.uid, 20).catch(() => []),
  ]);
  const seen = new Set();
  const recent = searches.filter((s) => {
    if (s.page !== 'activity') return false;
    const f = s.filters || {};
    const k = `${s.nx}_${s.ny}_${f.activity}_${f.maxPop}_${f.minTemp}_${f.goodOnly}`;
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
        ? recent.map((s) => chip(s.name, describe(s.filters || {}), { name: s.name, nx: s.nx, ny: s.ny, filters: s.filters })).join('')
        : '<span class="empty-text">아직 검색 기록이 없습니다</span>'}</div>
    </div>`;

  $('quickArea').querySelectorAll('.chip').forEach((c) => {
    c.addEventListener('click', () => {
      const d = JSON.parse(c.dataset.r);
      picker.set({ name: d.name, nx: d.nx, ny: d.ny });
      if (d.filters) {
        $('actSel').value = d.filters.activity ?? 'walk';
        $('popSel').value = String(d.filters.maxPop ?? 100);
        $('minTempSel').value = String(d.filters.minTemp ?? -50);
        $('goodOnly').checked = !!d.filters.goodOnly;
      }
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
    render();
    refreshBookmarkBtn();
    await addSearch(user.uid, {
      page: 'activity', name: region.name, nx: region.nx, ny: region.ny, filters: currentFilters(),
    });
    renderQuick();
  } catch (e) {
    $('result').innerHTML = `<p class="status error">${esc(e.message)}</p>`;
  } finally {
    $('searchBtn').disabled = false;
  }
}

// ---------------- 결과 ----------------
function render() {
  if (!forecast) return;
  const f = currentFilters();
  const all = forecast.slots;

  // 점수 계산(전체 배열 기준) 후 조건 필터링
  const scored = all.map((s, i) => ({ ...s, score: scoreSlot(f.activity, all, i) }));
  const filtered = scored.filter((s) =>
    (s.POP ?? 0) <= f.maxPop && s.TMP >= f.minTemp && (!f.goodOnly || s.score >= 60));

  const dates = [...new Set(all.map((s) => s.date))];
  const label = ACTIVITIES[f.activity].label;

  const days = dates.map((date, di) => {
    const list = filtered.filter((s) => s.date === date);
    if (!list.length) {
      return `<section class="panel day"><h3 class="panel-title">${dateLabel(date)}</h3>
        <p class="empty-text">조건에 맞는 시간이 없습니다. 강수확률이나 기온 조건을 넓혀 보세요.</p></section>`;
    }
    const best = [...list].sort((a, b) => b.score - a.score).slice(0, 3);
    return `
      <section class="panel day">
        <div class="day-head">
          <h3 class="panel-title">${dateLabel(date)}</h3>
          <ol class="best" aria-label="${label}하기 좋은 시간 순위">
            ${best.map((s) => {
              const g = grade(s.score);
              return `<li class="${g.cls}"><b>${s.hour}시</b><span>${s.score}점 ${g.text}</span></li>`;
            }).join('')}
          </ol>
        </div>
        <details class="day-detail"${di === 0 ? ' open' : ''}>
          <summary>시간별 점수 ${list.length}개 보기</summary>
          <div class="bars">
          ${list.map((s) => {
            const g = grade(s.score);
            return `<div class="bar-row">
              <span class="bh">${s.hour}시</span>
              ${weatherIcon(s)}
              <div class="bar" role="img" aria-label="${s.score}점"><div class="fill ${g.cls}" style="width:${s.score}%"></div></div>
              <span class="bs">${s.score}</span>
              <span class="bd">${s.TMP}° ${weatherText(s)}, 강수 ${s.POP ?? 0}%, 습도 ${s.REH ?? '-'}%</span>
            </div>`;
          }).join('')}
          </div>
        </details>
      </section>`;
  }).join('');

  $('result').innerHTML = `
    <header class="result-head">
      <div>
        <h2 class="rec-place">${esc(shownRegion.name)}에서 ${label}</h2>
        <p class="rec-meta"><span>조건에 맞는 시간 ${filtered.length}개</span><span>전체 ${all.length}개</span></p>
      </div>
      <a class="btn quiet" href="index.html?${regionQuery(shownRegion)}">이 지역 옷차림 보기</a>
    </header>
    ${days}`;
}

$('searchBtn').addEventListener('click', search);
['actSel', 'popSel', 'minTempSel', 'goodOnly'].forEach((id) => $(id).addEventListener('change', render));

// 주소로 넘겨받은 지역 또는 이 탭에서 마지막으로 본 지역을 바로 검색
renderQuick();
const start = initialRegion();
if (start) {
  picker.set(start);
  search();
}
