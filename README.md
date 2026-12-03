# 🐱 냥냥 블록 팝! (Nyang Block Pop)

치즈냥 · 흰댕댕이 · 분홍토끼 · 레몬병아리 · 민트개구리 · 라벤더곰
말랑모찌 블록을 8×8 보드에 맞춰 한 줄을 가득 채우면 **팡!** 터지는 캐주얼 퍼즐 웹앱입니다.
(애니팡의 손맛 + 1010! 의 규칙)

- 모바일 우선: 아이폰 18 프로 맥스 세로 화면에서 `100dvh` + `env(safe-area-inset-*)` 로 스크롤 없이 한 화면
- PC 에서는 가운데 정렬된 모바일 프레임으로 표시
- **설치형 PWA**: 홈 화면에 추가하면 전체화면 앱처럼 실행되고, 한 번 열면 오프라인에서도 플레이

### ▶ 바로 플레이
**https://juwoojin-cpu.github.io/nyang-block-pop/**
(아이폰 Safari → 공유 → 홈 화면에 추가 하면 앱처럼 실행됩니다)

---

## 1. 바로 실행하기

```bash
cd nyang-block-pop
python3 -m http.server 8000
# 아이폰/PC 브라우저에서 http://localhost:8000
```

> `index.html` 을 파일로 직접 열어도 게임은 돌지만, PWA(서비스워커·홈화면 추가)는
> `http://` 또는 `https://` 에서만 동작합니다.

## 2. 파일 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 화면 마크업 (타이틀 · 보드 · 트레이 · 아이템 · 광고 슬롯 · 모달) |
| `styles.css` | 파스텔 민트/레몬/크림 UI, 모찌 블록 애니메이션, 반응형·세이프에어리어 |
| `game.js` | 8×8 보드 로직, 조각 생성기, 드래그&드롭·탭탭 입력, 콤보/피버/점수, 아이템, 저장 |
| `sound.js` | Web Audio API 신디사이저 (외부 mp3 없음) — 첫 터치에서 자동 unlock |
| `ads-config.js` | **광고 설정 파일** — 여기만 고치면 실제 광고가 붙습니다 |
| `manifest.json` | PWA 매니페스트 (이름·아이콘·테마색) |
| `sw.js` | 오프라인 캐시 서비스워커 |
| `assets/mascot.png` | 컨셉 아트 원본 (타이틀/PWA 아이콘 소스) |
| `assets/mascot-sm.jpg` | 웹용 경량 이미지 (76KB) |
| `assets/icon-192.png`, `icon-512.png` | 홈 화면 아이콘 |
| `tests/verify.py` | Playwright 자동 검증 43항목 (실제 클릭으로 플레이) — 로컬 전용, 저장소 제외 |
| `tests/make_screenshots.py` | `preview-home.png`, `preview-play.png` 재촬영 — 로컬 전용, 저장소 제외 |
| `tests/layout_check.py` | 기기별(SE~Pro Max·Galaxy·데스크톱) 레이아웃/스크롤 검사 — 로컬 전용, 저장소 제외 |

## 3. 게임 규칙

- 8×8 보드 아래 **3개 블록 트레이**가 매 턴 채워집니다. (1×1 ~ 3×3, L·ㄱ자·T·S자 등)
- **현재 보드에 놓을 수 있는 조각이 최소 1개** 나오도록 생성기를 보정합니다. (보드가 꽉 차면 자연스럽게 게임오버)
- 가로 또는 세로 8칸을 가득 채우면 줄이 터지고 점수가 쌓입니다.
- **콤보**: 연속으로 터뜨리면 배수 점수. 3콤보 또는 3줄 동시 클리어부터 🔥 **FEVER** 연출.
- 점수 = 배치 점수 + (줄당 100점 + 멀티라인 보너스) × 콤보 배수. 최고점수·코인은 `localStorage` 에 자동 저장.

### 조작 (둘 다 지원)
1. **드래그 & 드롭** — 조각을 집으면 손가락에 가리지 않게 위로 떠오르고, 놓일 자리가 민트색으로 반짝입니다. 놓을 수 없으면 흔들리며 돌아옵니다.
2. **탭-탭** — 조각을 톡! 고르고, 보드의 원하는 칸을 톡! (보드 밖으로 나가지 않게 자동 보정)

### 아이템
| 아이템 | 효과 | 시작 지급 |
| --- | --- | --- |
| 💣 냥폭탄 | 선택한 칸 중심 3×3 터뜨리기 | 1개 |
| 🔄 블록 새로고침 | 트레이 3개 교체 | 1개 |

아이템이 0개일 때 누르면 **리워드 광고 모달**이 열립니다. (지금은 3초 카운트다운 시뮬레이션)

## 4. 광고 붙이기 (`ads-config.js`)

```js
const CONFIG = {
  provider: 'demo',          // 'demo' | 'adsense' | 'adfit'
  adsense: { client: 'ca-pub-...', slot: '...', rewardedSlot: '...' },
  adfit:   { unit: 'DAN-...', rewardedUnit: 'DAN-...' },
  simulation: { rewardSeconds: 3 },
};
```

- **Google AdSense**: `index.html` 의 `</body>` 앞에
  `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-..."></script>` 한 줄 추가 → `provider: 'adsense'` + ID 입력
- **카카오 애드핏**: `index.html` 의 `</head>` 안에
  `<script src="//t1.kakaocdn.net/kas/static/ba.min.js" async></script>` 추가 → `provider: 'adfit'` + 광고단위 ID 입력
- 배너는 하단 고정 **320×50** 슬롯(`#adBanner`), 리워드 광고는 `NyangAds.showRewarded()` 한 곳에서 갈아끼우면 됩니다.
  (SDK 미연결 시 자동으로 시뮬레이션으로 폴백)

## 5. 배포

정적 파일만 있으므로 어디든 올릴 수 있습니다.

- **GitHub Pages**: 저장소에 이 폴더를 push → Settings → Pages → Branch `main` / root
- **Netlify / Vercel / Cloudflare Pages**: 폴더를 드래그&드롭
- 배포 후 새 버전을 올릴 때는 `sw.js` 의 `CACHE_VERSION` 숫자를 올려주세요. (구 캐시 자동 정리)

## 6. 검증 기록

Playwright(아이폰 18 프로 맥스 440×956, DPR2, 터치 에뮬레이션)로 실제 클릭·드래그를 수행해 확인했습니다.

```bash
python3 tests/verify.py
# (이 작업환경의 헤드리스 크로미움은 아래 라이브러리 경로가 필요합니다)
# LD_LIBRARY_PATH=/workspace/tmp/chroot-libs/usr/lib/x86_64-linux-gnu python3 tests/verify.py
```

- 콘솔 에러 **0건**
- 탭-탭 배치 / 드래그&드롭(고스트가 손가락 위로 뜨는지, 드롭 위치가 정확한지) 통과
- 줄 클리어 → 콤보·점수(+100 이상)·코인 지급·점수 팝업·보드에서 제거 확인
- 냥폭탄 3×3 제거 / 블록 새로고침 / 아이템 소진 시 리워드 광고 → 지급
- 게임오버 → 광고 이어하기 → 하단 3줄 비우고 재개
- 최고점수·코인·아이템 localStorage 유지, manifest/sw 200 응답
- 375×667(SE) ~ 1280×800(데스크톱)까지 스크롤 없이 한 화면

---

만든 날: 2026-12-03 · 🐾
