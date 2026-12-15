// 지역 검색 입력 + 자동완성 + 현재 위치 버튼 (날씨 코디/활동 적합도 공용)
import { searchRegions } from './regions.js';
import { latLonToGrid } from './grid.js';
import { esc } from './common.js';

export function setupRegionPicker({ input, list, geoBtn, onSelect }) {
  let current = null;

  function show(items) {
    if (!items.length) {
      list.innerHTML = '<li class="empty">일치하는 지역이 없습니다</li>';
    } else {
      list.innerHTML = items.map((r, i) =>
        `<li data-i="${i}">${esc(r.name)} <small>(${r.nx}, ${r.ny})</small></li>`).join('');
    }
    list.hidden = false;
    list.querySelectorAll('li[data-i]').forEach((li) => {
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        select(items[+li.dataset.i]);
      });
    });
  }

  function select(r) {
    current = r;
    input.value = r.name;
    list.hidden = true;
    onSelect?.(r);
  }

  input.addEventListener('input', () => { current = null; show(searchRegions(input.value)); });
  input.addEventListener('focus', () => show(searchRegions(input.value)));
  input.addEventListener('blur', () => { list.hidden = true; });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const found = searchRegions(input.value);
      if (found.length) select(found[0]);
    }
  });

  geoBtn?.addEventListener('click', () => {
    if (!navigator.geolocation) { alert('이 브라우저는 위치 정보를 지원하지 않습니다.'); return; }
    geoBtn.disabled = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        geoBtn.disabled = false;
        const { nx, ny } = latLonToGrid(pos.coords.latitude, pos.coords.longitude);
        select({ name: '현재 위치', nx, ny });
      },
      (err) => {
        geoBtn.disabled = false;
        alert(`위치를 가져오지 못했습니다: ${err.message}`);
      },
      { timeout: 10000 },
    );
  });

  return {
    get: () => current,
    set: (r) => { current = r; input.value = r.name; },
  };
}
