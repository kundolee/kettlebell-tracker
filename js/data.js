/**
 * 운동 플래닝 VER 3.0 — 도메인 데이터 모듈 (Zero-dependency ES Module)
 * 주의: 개인 건강검진 수치는 공개 저장소 보안을 위해 소스코드에 포함하지 않고
 * localStorage 및 GitHub 비공개 저장소/Secret Gist에만 저장합니다.
 */

export const PROGRAM_META = {
  title: '운동 플래닝 VER 3.0',
  principles:
    '단일 케틀벨(1KB) · 클린/점프 배제(무소음) · 요일 비고정 4일 순환제 (보통 2일 후 휴식, 최대 3일) · 기본 40초 수행 / 20초 휴식',
  progressionRule:
    '동일 Day에서 40/20 정속 완주 + 여유가 2~3사이클 연속 나오면 이완 3초 템포 적용 또는 부하 상향 검토',
};

export const ROUTINES = [
  {
    day: 1,
    blockColor: 'lime',
    shortName: '당기기',
    sessionLabel: 'Day 1 · 당기기',
    title: 'Day 1 · 당기기',
    target: '등·이두',
    mainVideo: {
      title: '20 Min Kettlebell PULL WORKOUT (Back & Biceps) ft. Samuel Jordan',
      meta: '20분 · 40/20 · 로우·스윙·데드하이풀·컬 3R + 원암로우 고립 + 피니셔',
      url: 'https://www.youtube.com/watch?v=CAFpZh_P1mA',
    },
    coreVideo: {
      title: 'KETTLEBELL SPARTAN SERIES 3/10 // 10min Core/Abs Workout',
      meta: '10분 · 10종목 노리피트',
      url: 'https://www.youtube.com/watch?v=0M2-cnk4iWo',
    },
    finisherVideo: {
      title: '10 MINS KETTLEBELL BICEPS | Build Muscle with ONE Kettlebell only',
      meta: '단일 케틀벨 1KB · 10분 · 이두·전완 고립 집중 (다음날 밀기 삼두 무부하)',
      url: 'https://www.youtube.com/watch?v=WWnujjtY62A',
    },
    points: [
      '무소음 매트 밀착(내려놓을 때 충격 제어), 로우는 팔꿈치를 등 뒤로 당겨 광배근 수축',
      '후반 하이풀/아메리칸 스윙 피로 시 일반 데드리프트·러시안 스윙으로 조절',
      '코어 플랭크 탭 시 몸통 회전 억제 집중(다음 날 밀기 대비 삼두 과부하 주의)',
    ],
  },
  {
    day: 2,
    blockColor: 'lilac',
    shortName: '밀기',
    sessionLabel: 'Day 2 · 밀기',
    title: 'Day 2 · 밀기',
    target: '가슴·어깨·삼두',
    mainVideo: {
      title: 'KETTLEBELL WORKOUT SERIES 1/3 // 20min chest, shoulders & triceps',
      meta: '단일 케틀벨 1KB · 20분 · 10종목 2R · 40/20',
      url: 'https://www.youtube.com/watch?v=5TeyWOfm43M',
    },
    coreVideo: {
      title: '10MIN ABS & CORE WORKOUT // Bodyweight, Follow Along',
      meta: '맨몸 10분 · 10종목 노리피트',
      url: 'https://www.youtube.com/watch?v=wDpfLKZE9iQ',
    },
    finisherVideo: {
      title: '10 Minutes. One Kettlebell. Stronger Arms.',
      meta: 'Samuel Jordan · 단일 케틀벨 1KB · 10분 · 좌식 상체·팔 펌핑 (여유 시)',
      url: 'https://www.youtube.com/watch?v=VqpbmStQfn4',
    },
    points: [
      '오프셋 푸쉬업 불안정 시 일반/다이아몬드 푸쉬업으로 대체',
      '8~10번(프레스 투 익스텐션→트라이셉 딥스→푸쉬업) 삼두 집중 구간은 30/30 자체 페이스 또는 5~10초 끊어 쉬며 자세 유지',
      '코어 영상 중 플랭크·마운틴 클라이머에서 삼두가 버거우면 누워서 하는 크런치·데드버그로 치환',
    ],
  },
  {
    day: 3,
    blockColor: 'mint',
    shortName: '하체',
    sessionLabel: 'Day 3 · 하체',
    title: 'Day 3 · 하체',
    target: '편측 중심',
    mainVideo: {
      title: 'Single Kettlebell. Strong Legs. 20 Minutes.',
      meta: '단일 케틀벨 1KB · 20분 · 10종목 2R · 40/20',
      url: 'https://www.youtube.com/watch?v=__42HAqTBnY',
    },
    coreVideo: {
      title: 'One Kettlebell. 15 Minutes. Abs & Core.',
      meta: '15분 · 15종목 노리피트',
      url: 'https://www.youtube.com/watch?v=mwzDGZ-meW4',
    },
    finisherVideo: {
      title: '5-Min Lower Body Kettlebell Workout | Quick & Intense Full Leg Burner',
      meta: '단일 케틀벨 1KB · 5분 · 데드리프트·고블릿 스쿼트·런지·스윙 하체 연소',
      url: 'https://www.youtube.com/watch?v=aOdCSxZdGqE',
    },
    points: [
      '맨발 또는 평평한 바닥에서 밸런스 유지 (싱글레그 RDL 흔들리면 양발 RDL 대체)',
      '하체 자극이 여유로워지면 하강 시 3초 천천히 버티는 템포 조절로 근비대 강도 확보',
      'Day 2(밀기) 직후 수행해도 삼두 회복을 방해하지 않는 배치',
    ],
  },
  {
    day: 4,
    blockColor: 'cream',
    shortName: '전신',
    sessionLabel: 'Day 4 · 전신',
    title: 'Day 4 · 전신 연소',
    target: '코어 + 선택 피니셔',
    mainVideo: {
      title: 'One Kettlebell. 30 Minutes. Full Body.',
      meta: '단일 케틀벨 1KB · 30분 · 10종목 3R · 40/20 · 5종목마다 30초 휴식',
      url: 'https://www.youtube.com/watch?v=LW0qc-na_uY',
    },
    coreVideo: {
      title: 'KETTLEBELL CORE WORKOUT // 10 minute abs',
      meta: 'Samuel Jordan · 단일 케틀벨 1KB · 10분 · 40/20 · 10종목 노리피트',
      url: 'https://www.youtube.com/watch?v=FBBf_wmUyz0',
    },
    finisherVideo: {
      title: 'Kettlebell Arm Workout | Strengthen Biceps, Triceps & Grip',
      meta: 'Forge Day 5 · 10분 · 노리피트',
      url: 'https://www.youtube.com/watch?v=DA5pvzQQNmo',
    },
    points: [
      '크러쉬 푸쉬업 버거우면 무릎 대고 수행 또는 일반 푸쉬업으로 전환',
      '3라운드 후반 자세 붕괴 시 타이머에 쫓기지 말고 즉시 보조 휴식',
      '피니셔는 본 운동 완주 후 여력이 충분할 때만 선택 적용',
    ],
  },
];

export const ROUTINE_MAP = Object.fromEntries(ROUTINES.map((r) => [r.day, r]));

export const COMPLETION_LEVELS = [
  {
    id: 'full_40_20',
    label: '40/20 정속 완주',
    shortLabel: '40/20 정속',
    hint: '기본 타이머 끝까지 유지',
    score: 45,
  },
  {
    id: 'paced_30_30',
    label: '30/30·부분 휴식 완주',
    shortLabel: '30/30 조절',
    hint: '자체 페이스/보조 휴식 포함',
    score: 34,
  },
  {
    id: 'modified',
    label: '강도 조절·부분 수행',
    shortLabel: '부분 수행',
    hint: '대체 동작/라운드 축소',
    score: 22,
  },
];

export const PROGRESSION_STATES = [
  {
    id: 'ready_up',
    label: '여유 → 강도 상향 검토',
    shortLabel: '여유',
    hint: '자세 안정 & 호흡 여유',
    score: 25,
    tone: 'emerald',
  },
  {
    id: 'optimal',
    label: '적정(유지)',
    shortLabel: '적정',
    hint: '현재 템포·부하가 딱 좋음',
    score: 22,
    tone: 'sky',
  },
  {
    id: 'local_limit',
    label: '국소 한계(삼두 등)',
    shortLabel: '국소 한계',
    hint: '특정 부위가 먼저 지침',
    score: 14,
    tone: 'amber',
  },
  {
    id: 'fatigue',
    label: '전신 피로·버거움',
    shortLabel: '전신 피로',
    hint: '수면·회복 보완 필요',
    score: 9,
    tone: 'rose',
  },
];

export const DAILY_HABITS = [
  {
    id: 'hydration',
    label: '물 300~500ml 보충',
    shortLabel: '수분 보충',
    desc: '운동 전후 수분 섭취(근지구력 유지)',
    icon: 'H2O',
  },
  {
    id: 'vitaminD',
    label: '비타민 D3 섭취',
    shortLabel: '비타민 D3',
    desc: '근회복·근력 보조 루틴',
    icon: 'D3',
  },
  {
    id: 'cleanAlcohol',
    label: '절주/금주 달성',
    shortLabel: '절주/금주',
    desc: '전날·당일 음주 관리',
    icon: 'ALC',
  },
  {
    id: 'cleanVape',
    label: '전자담배 감량/금연',
    shortLabel: '감량/금연',
    desc: '혈관 보호 및 심폐 회복',
    icon: 'VAP',
  },
];

export const HEALTH_CHECKPOINT_TEMPLATES = [
  {
    id: 'vitaminD',
    name: '비타민 D (25-OH)',
    placeholder: '예: 검진 수치 직접 입력 (비공개 저장)',
    target: '30.1 이상 회복',
    action: '비타민 D3 보충제 꾸준 섭취(근회복·근력 직결), 3개월 뒤 추적',
  },
  {
    id: 'lipids',
    name: 'LDL / 총콜레스테롤',
    placeholder: '예: LDL / 총콜레스테롤 수치 입력',
    target: 'LDL 130 미만',
    action: '평일 귀리·양배추·올리브유 유지, 주말·음주 시 포화지방 비중 축소',
  },
  {
    id: 'vitals',
    name: '혈압 / 혈당 / 수분',
    placeholder: '예: 수축기/이완기 · 공복혈당 · 요비중',
    target: '120/80 미만 · 수분 유지',
    action: '운동 전후 물 300~500ml 보충 (근지구력 유지)',
  },
  {
    id: 'lifestyle',
    name: '생활습관 리스크',
    placeholder: '예: 현재 관리 중인 습관 메모',
    target: '금연 · 절주',
    action: '근단백질 합성 및 혈관 보호를 위해 주간 음주 빈도·전자담배 감량',
  },
];
