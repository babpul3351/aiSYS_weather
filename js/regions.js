// 검색용 지역 목록 (시·도 대표 지점의 격자 좌표)
// 출처: 기상청 단기예보 격자 위경도 엑셀(공공데이터포털 15084084 첨부파일)
// ※ 사용 전에 엑셀 값과 한 번 대조하세요. 다른 지역(시군구)은 같은 형식으로 추가하면 검색에 바로 반영됩니다.
export const REGIONS = [
  { name: '서울특별시', nx: 60, ny: 127 },
  { name: '부산광역시', nx: 98, ny: 76 },
  { name: '대구광역시', nx: 89, ny: 90 },
  { name: '인천광역시', nx: 55, ny: 124 },
  { name: '광주광역시', nx: 58, ny: 74 },
  { name: '대전광역시', nx: 67, ny: 100 },
  { name: '울산광역시', nx: 102, ny: 84 },
  { name: '세종특별자치시', nx: 66, ny: 103 },
  { name: '경기도', nx: 60, ny: 120 },
  { name: '강원특별자치도', nx: 73, ny: 134 },
  { name: '충청북도', nx: 69, ny: 107 },
  { name: '충청남도', nx: 68, ny: 100 },
  { name: '전북특별자치도', nx: 63, ny: 89 },
  { name: '전라남도', nx: 51, ny: 67 },
  { name: '경상북도', nx: 89, ny: 91 },
  { name: '경상남도', nx: 91, ny: 77 },
  { name: '제주특별자치도', nx: 52, ny: 38 },
];

export function searchRegions(keyword) {
  const k = keyword.trim().replace(/\s/g, '');
  if (!k) return REGIONS;
  return REGIONS.filter((r) => r.name.replace(/\s/g, '').includes(k));
}
