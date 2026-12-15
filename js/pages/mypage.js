import {
  requireAuth, getProfile, listBookmarks, removeBookmark, listSearches, deleteSearch, clearSearches,
} from '../firebase.js';
import { renderNav, esc, toast, formatTime, regionQuery } from '../common.js';
import { TIME_RANGES } from '../weather.js';
import { SENSITIVITY } from '../outfit.js';
import { ACTIVITIES } from '../activity-score.js';

const $ = (id) => document.getElementById(id);
const user = await requireAuth();
renderNav(user, 'mypage');

let history = [];

async function renderProfile() {
  const p = await getProfile(user.uid).catch(() => null);
  $('profile').innerHTML = `
    <h2 class="panel-title">내 정보</h2>
    <dl class="profile">
      <dt>이름</dt><dd>${esc(p?.name || user.displayName || '-')}</dd>
      <dt>이메일</dt><dd>${esc(user.email)}</dd>
      <dt>가입일</dt><dd>${p?.createdAt ? formatTime(p.createdAt) : '-'}</dd>
    </dl>`;
}

async function renderBookmarks() {
  const bms = await listBookmarks(user.uid);
  $('bmCount').textContent = `${bms.length}곳`;
  if (!bms.length) {
    $('bmList').innerHTML = '<li class="empty-text">북마크한 지역이 없습니다. 날씨 코디나 활동 적합도에서 지역을 검색한 뒤 북마크를 누르세요.</li>';
    return;
  }
  $('bmList').innerHTML = bms.map((b) => `
    <li>
      <div class="li-main"><b>${esc(b.name)}</b><small>격자 ${b.nx}, ${b.ny}</small></div>
      <div class="row-actions">
        <a class="btn small quiet" href="index.html?${regionQuery(b)}">옷차림</a>
        <a class="btn small quiet" href="activity.html?${regionQuery(b)}">활동 점수</a>
        <button type="button" class="btn small danger" data-del="${b.nx}_${b.ny}" aria-label="${esc(b.name)} 북마크 삭제">삭제</button>
      </div>
    </li>`).join('');

  $('bmList').querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [nx, ny] = btn.dataset.del.split('_').map(Number);
      await removeBookmark(user.uid, nx, ny);
      toast('북마크를 삭제했습니다');
      renderBookmarks();
    });
  });
}

function describeFilters(h) {
  const f = h.filters || {};
  if (h.page === 'outfit') {
    return `${TIME_RANGES[f.range]?.label ?? '-'}, ${SENSITIVITY[f.sens]?.label ?? '-'}`;
  }
  const parts = [ACTIVITIES[f.activity]?.label ?? '-'];
  if (f.maxPop < 100) parts.push(`강수 ${f.maxPop}% 이하`);
  if (f.minTemp > -50) parts.push(`${f.minTemp}° 이상`);
  if (f.goodOnly) parts.push('60점 이상');
  return parts.join(', ');
}

function renderHistory() {
  const type = $('histFilter').value;
  const list = history.filter((h) => type === 'all' || h.page === type);
  if (!list.length) {
    $('histList').innerHTML = '<li class="empty-text">검색 기록이 없습니다.</li>';
    return;
  }
  $('histList').innerHTML = list.map((h) => {
    const page = h.page === 'outfit' ? 'index.html' : 'activity.html';
    return `
      <li>
        <div class="li-main">
          <span class="tag ${h.page}">${h.page === 'outfit' ? '날씨 코디' : '활동 적합도'}</span>
          <b>${esc(h.name)}</b>
          <small>${esc(describeFilters(h))}</small>
          <time>${formatTime(h.createdAt)}</time>
        </div>
        <div class="row-actions">
          <a class="btn small quiet" href="${page}?${regionQuery(h)}">다시 보기</a>
          <button type="button" class="btn small danger" data-id="${h.id}">삭제</button>
        </div>
      </li>`;
  }).join('');

  $('histList').querySelectorAll('[data-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await deleteSearch(user.uid, btn.dataset.id);
      history = history.filter((h) => h.id !== btn.dataset.id);
      renderHistory();
    });
  });
}

$('histFilter').addEventListener('change', renderHistory);
$('clearBtn').addEventListener('click', async () => {
  if (!history.length) return;
  $('clearBtn').disabled = true;
  await clearSearches(user.uid);
  history = [];
  renderHistory();
  $('clearBtn').disabled = false;
  toast('검색 기록을 모두 삭제했습니다');
});

renderProfile();
renderBookmarks().catch((e) => { $('bmList').innerHTML = `<li class="error">${esc(e.message)}</li>`; });
listSearches(user.uid)
  .then((h) => { history = h; renderHistory(); })
  .catch((e) => { $('histList').innerHTML = `<li class="error">${esc(e.message)}</li>`; });
