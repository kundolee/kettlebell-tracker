# 케틀벨 VER 3.0 · Figma × Brutalism × Liquid Glass 트래커

빌드 도구(npm/React/Vue) 없이 **순수 HTML · CSS · Vanilla JS(ES Modules)**로 만든 모바일 우선 **4일 순환 케틀벨 PWA 트래커**입니다.

- **전 Day 3종 영상 완비**: Day 1~4 모두 **본 운동 + 연계 코어 + 추가 피니셔(선택)** 링크 포함
- **JS 자동 평가·분석 엔진 (`js/engine.js`)**:
  - 기록 즉시 점수·등급·잘한 점·보완/삼두 보호 포인트·다음 방향성 산출
  - 동일 Day **2사이클 연속** 정속+여유 → *이완 3초 템포 적용 시점*, **3사이클 연속** → *부하 상향 적극 검토*
  - 날짜 간격 기반 휴식/복귀 코칭(2일 연속 휴식 권장, 3일 연속 필수 휴식, 4일 이상 공백 복귀 페이스)
  - 원탭 4대 건강 체크(물 300~500ml · 비타민 D3 · 절주/금주 · 전자담배 감량/금연) 실천율 및 완주율 상관관계 분석
- **무료 온라인 동기화 (`js/storage.js`)**:
  - **GitHub Pages**(앱 호스팅) + **Private 저장소**(개인 기록 JSON 저장)

---

## 🔒 개인정보 보호 설계

개인 건강검진 수치(비타민 D, LDL, 혈압 등)와 GitHub 토큰은 **공개 소스코드에 하드코딩하지 않았습니다.**  
검진 수치는 앱 안의 `분석 → 05 비공개 건강검진 체크포인트`에서, 토큰은 `04 동기화` 탭에서 입력하면 브라우저 `localStorage`와 본인의 **GitHub 비공개 저장소(`kettlebell-data`)**에만 저장됩니다.

---

## 1. 로컬 미리보기 실행

ES Modules(`type="module"`)를 사용하므로 `file://` 직접 열기 대신 간단한 로컬 서버로 실행하세요.

```bash
# Python 3 사용 시
python -m http.server 8080

# 또는 Node.js 사용 시
npx serve .
```

---

## 2. GitHub Pages 배포

1. GitHub에 앱 코드용 저장소(예: `kettlebell-tracker`)를 생성합니다.
2. 이 폴더(`index.html`, `manifest.json`, `assets/`, `css/`, `js/`)를 업로드합니다.
3. 저장소 **Settings → Pages** → Branch를 `main` / `/ (root)`로 선택 후 저장합니다.

---

## 3. GitHub 비공개 저장소(Private Repo) 동기화 설정

1. 별도의 **Private** 저장소(`kettlebell-data`)를 생성합니다. (`Add a README file` 체크)
2. GitHub **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
   - **Repository access**: `Only select repositories` → `kettlebell-data` 선택
   - **Permissions → + Add permissions → Contents** → **Read and write**
3. 앱의 **04 동기화** 탭에서 기본 입력값(`kundolee` / `kettlebell-data` / `main` / `data/kettlebell-logs.json`)을 확인하고 토큰만 입력 → **SAVE & TEST SYNC →**.

---

## 파일 구조

```text
kettlebell-tracker/
├── index.html          # PWA 진입점 & 4탭 구조
├── manifest.json       # 홈 화면 설치 매니페스트
├── assets/icon.svg     # 0px 브루탈리즘 글래스 아이콘
├── css/glass.css       # Figma × 0px Brutalism × Liquid Glass + 3-Way Affordance
├── js/
│   ├── data.js         # VER 3.0 Day 1~4 루틴 (본 운동·코어·피니셔 12개 영상)
│   ├── engine.js       # 순수 JS 자동 평가 · 증진 · 휴식 · 방향성 엔진 (DOM 무의존)
│   ├── storage.js      # localStorage + GitHub Private Repo 스마트 병합 어댑터
│   └── app.js          # 순차형 화면 렌더링 · 입력 · 동기화 컨트롤러
└── README.md
```
