# 케틀벨 VER 3.0 · Liquid Glass 웹앱 (Vanilla JS)

빌드 도구(npm/React/Vue) 없이 **순수 HTML · CSS · Vanilla JS(ES Modules)**로 만든 모바일 우선 **리퀴드 글래스(Liquid Glass) PWA 트래커**입니다.

- **운용 원칙 반영**: 단일 케틀벨(1KB) · 무소음 · 요일 비고정 4일 순환제(보통 2일 후 휴식, 최대 3일) · 기본 40/20
- **JS 자동 평가·분석 엔진 (`js/engine.js`)**:
  - 기록 즉시 점수·등급·잘한 점·보완/삼두 보호 포인트·다음 방향성 산출
  - 동일 Day **2사이클 연속** 정속+여유 → *이완 3초 템포 적용 시점*, **3사이클 연속** → *부하 상향 적극 검토*
  - 날짜 간격 기반 휴식/복귀 코칭(2일 연속 휴식 권장, 3일 연속 필수 휴식, 4일 이상 공백 복귀 페이스)
  - 원탭 4대 건강 체크(물 300~500ml · 비타민 D3 · 절주/금주 · 전자담배 감량/금연) 실천율 및 완주율 상관관계 분석
- **무료 온라인 동기화 (`js/storage.js`)**:
  - **GitHub Pages**(앱 호스팅) + **Private 저장소** 또는 **Secret Gist**(개인 기록 JSON 저장)

---

## 🔒 개인정보 보호 설계

개인 건강검진 수치(비타민 D, LDL, 혈압 등)는 **공개 소스코드에 하드코딩하지 않았습니다.**  
앱 안의 `분석 → 건강검진 연동 체크포인트`에서 직접 입력하면 브라우저 `localStorage`와 본인의 **GitHub 비공개 저장소 / Secret Gist**에만 저장됩니다.

---

## 1. 로컬 미리보기 실행

ES Modules(`type="module"`)를 사용하므로 `file://` 직접 열기 대신 간단한 로컬 서버로 실행하세요.

```bash
# Python 3 사용 시
python -m http.server 8080

# 또는 Node.js 사용 시
npx serve .
```

브라우저에서 `http://localhost:8080` 접속.

---

## 2. GitHub Pages 2분 무료 배포

1. GitHub에 앱 코드용 저장소(예: `kettlebell-tracker`)를 생성합니다.
2. 이 폴더(`index.html`, `manifest.json`, `assets/`, `css/`, `js/`)를 업로드합니다.
3. 저장소 **Settings → Pages** → Source를 `Deploy from a branch`, Branch를 `main` / `/ (root)`로 선택 후 저장합니다.
4. 발급된 `https://<아이디>.github.io/kettlebell-tracker/` 주소를 스마트폰 브라우저로 열어 **홈 화면에 추가**하면 앱처럼 실행됩니다.

---

## 3. GitHub 비공개 데이터 동기화 설정

### 방법 A. 비공개 저장소 (권장)
1. 별도의 **Private** 저장소(예: `kettlebell-data`)를 생성합니다.
2. GitHub **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
   - **Repository access**: `Only select repositories` → `kettlebell-data` 선택
   - **Repository permissions**: `Contents` → **Read and write**
3. 앱의 **동기화** 탭에서 `비공개 저장소` 선택 → 토큰, 아이디, 저장소명 입력 → **설정 저장 & 연결 테스트/동기화**.

### 방법 B. Secret Gist
1. GitHub **Settings → Developer settings → Personal access tokens → Tokens (classic)**에서 `gist` 권한만 체크해 발급합니다.
2. 앱의 **동기화** 탭에서 `Secret Gist` 선택 → 토큰만 입력(Gist ID 비워두면 자동 탐색/신규 생성) → 동기화.

---

## 파일 구조

```text
kettlebell-tracker/
├── index.html          # PWA 진입점 & 4탭 리퀴드 글래스 레이아웃
├── manifest.json       # 홈 화면 설치 매니페스트
├── assets/icon.svg     # 리퀴드 글래스 케틀벨 아이콘
├── css/glass.css       # 다크/라이트 프로스트 리퀴드 글래스 디자인 시스템
├── js/
│   ├── data.js         # VER 3.0 루틴 · 유튜브 링크 · 습관 · 검진 템플릿
│   ├── engine.js       # 순수 JS 자동 평가 · 증진 · 휴식 · 방향성 엔진 (DOM 무의존)
│   ├── storage.js      # localStorage + GitHub Repo/Gist 스마트 병합 어댑터
│   └── app.js          # 화면 렌더링 · 입력 · 동기화 컨트롤러
└── README.md
```
