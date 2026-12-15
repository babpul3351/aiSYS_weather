// 공통 UI: 상단 내비게이션, 이스케이프, 토스트, 지역 전달
import { logout, getProfile } from './firebase.js';

export function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

export async function renderNav(user, active) {
  const nav = document.getElementById('nav');
  if (!nav) return;
  let name = user.displayName;
  if (!name) {
    try { name = (await getProfile(user.uid))?.name; } catch (_) { /* 무시 */ }
  }
  const link = (href, key, label) =>
    `<a href="${href}" class="nav-link${active === key ? ' active' : ''}"${active === key ? ' aria-current="page"' : ''}>${label}</a>`;
  nav.innerHTML = `
    <div class="nav-inner">
      <a class="brand" href="index.html">오늘 뭐 입지?</a>
      <div class="nav-links">
        ${link('index.html', 'outfit', '날씨 코디')}
        ${link('activity.html', 'activity', '활동 적합도')}
        ${link('mypage.html', 'mypage', '마이페이지')}
      </div>
      <div class="nav-user">
        <span class="nav-name">${esc(name || user.email)}님</span>
        <button id="logoutBtn" class="btn small quiet" type="button">로그아웃</button>
      </div>
    </div>`;
  document.getElementById('logoutBtn').addEventListener('click', async () => {
    clearLastRegion();
    await logout();
    location.replace('login.html');
  });
}

export function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2200);
}

export function formatTime(ts) {
  if (!ts?.toDate) return '';
  const d = ts.toDate();
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ---------------- 페이지 간 지역 전달 ----------------
// 1) 주소의 ?name=..&nx=..&ny=..  2) 같은 탭에서 마지막으로 검색한 지역(sessionStorage)
export function regionFromQuery() {
  const p = new URLSearchParams(location.search);
  const nx = parseInt(p.get('nx'), 10);
  const ny = parseInt(p.get('ny'), 10);
  if (!p.get('name') || Number.isNaN(nx) || Number.isNaN(ny)) return null;
  return { name: p.get('name'), nx, ny };
}

export function regionQuery(r) {
  return new URLSearchParams({ name: r.name, nx: r.nx, ny: r.ny }).toString();
}

const LAST_KEY = 'aisys_last_region';

export function saveLastRegion(r) {
  try { sessionStorage.setItem(LAST_KEY, JSON.stringify({ name: r.name, nx: r.nx, ny: r.ny })); } catch (_) { /* 무시 */ }
}

export function loadLastRegion() {
  try {
    const r = JSON.parse(sessionStorage.getItem(LAST_KEY));
    return r && typeof r.nx === 'number' && typeof r.ny === 'number' ? r : null;
  } catch (_) { return null; }
}

export function clearLastRegion() {
  try { sessionStorage.removeItem(LAST_KEY); } catch (_) { /* 무시 */ }
}

// 페이지 첫 진입 시 자동 검색할 지역
export function initialRegion() {
  return regionFromQuery() || loadLastRegion();
}

// 북마크 버튼 내용
const STAR = '<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>';
export function bookmarkLabel(on) {
  return `${STAR}<span>${on ? '북마크됨' : '북마크'}</span>`;
}
