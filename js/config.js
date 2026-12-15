// =====================================================
// API 설정
// - SERVICE_KEY: 공공데이터포털에서 받은 "Decoding" 인증키
// - PROXY_URL : Cloudflare Worker 프록시를 쓸 때만 입력 (예: 'https://aisys-weather.xxxx.workers.dev')
//   PROXY_URL을 채우면 SERVICE_KEY는 브라우저에서 사용하지 않습니다(Worker가 키를 붙임).
// =====================================================
export const CONFIG = {
  SERVICE_KEY: 'cf244820ea523bc41a74e46c385f564fa7632f1301f892631445987c1f61ef24',
  PROXY_URL: '',
  API_BASE: 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0',
};
