# 오늘 뭐 입지? (aiSYS_weather)

기상청 단기예보를 이용해 **지역별 옷차림을 추천**하고, **산책·러닝·빨래·세차하기 좋은 시간을 점수로 보여주는** 웹앱입니다.
Firebase로 회원 인증, 북마크, 최근 검색 기록을 사용자별로 저장합니다.

- 배포 주소: https://babpul3351.github.io/aiSYS_weather/
- 저장소: https://github.com/babpul3351/aiSYS_weather

## 사용한 Open API

| 항목 | 내용 |
|---|---|
| API | 공공데이터포털 **기상청_단기예보 조회서비스** (데이터 번호 15084084) |
| 사용 기능 | `getVilageFcst` (단기예보조회) |
| 요청 값 | `base_date`, `base_time`(02·05·08·11·14·17·20·23시 발표), 격자 좌표 `nx`, `ny` |
| 사용 항목 | TMP(기온), POP(강수확률), PTY(강수형태), SKY(하늘상태), WSD(풍속), REH(습도), TMN/TMX(일 최저/최고) |

위경도 → 격자 좌표(nx, ny) 변환은 기상청 격자 변환(Lambert Conformal Conic) 공식을 `js/grid.js`에 구현했습니다.

## 주요 기능

### 1. 로그인 / 회원가입 (Firebase Authentication)
- 이메일 형식의 ID, 비밀번호, 이름으로 회원가입
- 이름은 Firestore `users/{uid}` 문서에 함께 저장
- 로그인하지 않으면 모든 페이지에서 로그인 화면으로 이동

### 2. 날씨 코디 (`index.html`)
- 지역 이름 검색(자동완성) 또는 현재 위치(브라우저 위치 정보)로 예보 조회
- 선택한 시간대의 **최저 체감온도**를 기준으로 8단계 옷차림 추천
- 체감온도: 기온 10℃ 이하, 풍속 4.8km/h 이상일 때 겨울철 체감온도 공식 적용
- 우산, 강풍, 일교차 등 추가 안내
- 시간별 기온 선 그래프와 시간별 예보

### 3. 활동 적합도 (`activity.html`)
- 산책, 러닝, 빨래, 세차 각각 시간대별 0~100점 계산
- 날짜별 추천 시간 1~3위 표시
- 세차는 이후 24시간 안의 비 예보까지 반영

### 4. 나만의 북마크 보관함
- 검색한 지역을 북마크하고, 검색 화면과 마이페이지에서 바로 다시 조회
- 마이페이지에서 삭제

### 5. 조건 필터링 + 최근 검색 기록 저장
- 날씨 코디 필터: 날짜, 시간대(종일/오전/오후/저녁), 체감 기준(보통/추위를 잘 탐/더위를 잘 탐)
- 활동 적합도 필터: 활동 종류, 강수확률 상한, 최저 기온, 60점 이상만 보기
- 필터를 바꾸면 API를 다시 호출하지 않고 결과만 다시 계산
- 검색할 때마다 지역과 필터 조건을 Firestore에 사용자별로 저장(최신 20개 유지)
- 최근 검색을 누르면 같은 조건으로 다시 조회, 마이페이지에서 종류별 보기·개별 삭제·전체 삭제

## 기술 스택

| 구분 | 사용 기술 |
|---|---|
| 프론트엔드 | HTML, CSS, Vanilla JavaScript (ES Modules, 빌드 과정 없음) |
| 인증 | Firebase Authentication (이메일/비밀번호) |
| 데이터베이스 | Cloud Firestore |
| 외부 데이터 | 공공데이터포털 기상청 단기예보 조회서비스 |
| 배포 | GitHub Pages |

## Firestore 데이터 구조

```
users/{uid}                     이름, 이메일, 가입일
users/{uid}/bookmarks/{nx_ny}   지역 이름, nx, ny, 저장 시각
users/{uid}/searches/{자동 ID}   페이지 종류, 지역, nx, ny, 필터 조건, 검색 시각
```

보안 규칙(`firestore.rules`): 로그인한 사용자가 본인 `users/{uid}` 아래 데이터만 읽고 쓸 수 있습니다.

## 폴더 구조

```
├── login.html              로그인 / 회원가입
├── index.html              날씨 코디
├── activity.html           활동 적합도
├── mypage.html             마이페이지 (내 정보, 북마크, 검색 기록)
├── css/style.css
├── firestore.rules         Firestore 보안 규칙
└── js/
    ├── config.js           공공데이터포털 인증키
    ├── firebase-config.js  Firebase 웹 앱 설정
    ├── firebase.js         인증, 북마크, 검색 기록 함수
    ├── weather.js          단기예보 호출과 가공
    ├── grid.js             위경도 → 격자 좌표 변환
    ├── regions.js          검색용 지역 목록
    ├── region-picker.js    지역 검색 자동완성, 현재 위치
    ├── outfit.js           체감온도, 옷차림 추천 규칙
    ├── activity-score.js   활동 적합도 점수 규칙
    ├── common.js           내비게이션, 공통 함수
    └── pages/              페이지별 스크립트
```

## 로컬 실행

1. `js/config.js`에 공공데이터포털 Decoding 인증키, `js/firebase-config.js`에 Firebase 설정을 넣습니다.
2. ES Modules를 쓰므로 VS Code Live Server 같은 로컬 서버로 `login.html`을 엽니다. (`file://`로 열면 동작하지 않음)

## 참고 사항
- 옷차림 기온 구간과 활동 적합도 점수는 이 앱에서 정한 기준이며 공식 지표가 아닙니다.
- `js/regions.js`의 지역 격자 좌표는 시·도 대표 지점 값입니다.
- 과제 확인용 저장소이므로 인증키가 코드에 포함되어 있으며, 채점 후 저장소와 키를 삭제할 예정입니다.
