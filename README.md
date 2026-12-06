# 유니클로 한·일 가격 비교 (UNIQLO KR · JP Price Index)

한국 유니클로 현재가(감사제·기간한정·가격인하 포함)와 일본 유니클로 현재가(실시간 환율 + 관광객 면세 10% 토글)를 6자리 품번(`l1Id`) 기준으로 나란히 비교하는 정적 웹 앱입니다.

## 로컬 실행

```bash
npm install
npm run fetch       # 전체 4개 카테고리(WOMEN/MEN/KIDS/BABY) 수집
npm run dev         # 개발 서버 실행
npm run build       # 프로덕션 빌드 (dist/)
```

## Cloudflare Pages 배포 설정

- **Framework preset**: `Vite`
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- **Node version**: `22` (환경변수 `NODE_VERSION=22` 권장)

## 자동 데이터 갱신

- `.github/workflows/daily-fetch.yml`이 매일 오전 8시(KST)에 유니클로 한·일 공식 API와 환율 API를 수집해 `public/data/products.json`을 자동 커밋·푸시합니다.
- `main` 브랜치에 커밋되면 Cloudflare Pages가 자동으로 재배포됩니다.
