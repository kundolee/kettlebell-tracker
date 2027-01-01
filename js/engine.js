/**
 * 케틀벨 VER 3.0 — 순수 바닐라 JS 자동 평가 · 증진 · 방향성 분석 엔진
 * DOM 의존성 0% (브라우저 및 Node.js ESM 환경에서 동일하게 동작)
 */

import {
  COMPLETION_LEVELS,
  DAILY_HABITS,
  PROGRESSION_STATES,
  ROUTINES,
  ROUTINE_MAP,
} from './data.js';

const COMPLETION_MAP = Object.fromEntries(COMPLETION_LEVELS.map((item) => [item.id, item]));
const PROGRESSION_MAP = Object.fromEntries(PROGRESSION_STATES.map((item) => [item.id, item]));

const COMPLETION_RANK = {
  modified: 1,
  paced_30_30: 2,
  full_40_20: 3,
};

const PROGRESSION_RANK = {
  fatigue: 1,
  local_limit: 2,
  optimal: 3,
  ready_up: 4,
};

/**
 * 타임존 오차 없는 로컬 YYYY-MM-DD 날짜 문자열 생성 (KST 00:00~09:00 밀림 방지)
 * @param {Date} date
 * @returns {string}
 */
export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * YYYY-MM-DD 문자열을 정오 로컬 Date 객체로 변환해 DST/UTC 밀림 방지
 * @param {string} dateStr
 * @returns {Date|null}
 */
function parseLocalDateNoon(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0);
}

/**
 * 두 날짜(YYYY-MM-DD) 간 달력 일수 차이 계산 (B - A)
 * @param {string} dateStrA
 * @param {string} dateStrB
 * @returns {number}
 */
export function diffCalendarDays(dateStrA, dateStrB) {
  const a = parseLocalDateNoon(dateStrA);
  const b = parseLocalDateNoon(dateStrB);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

/**
 * 기록을 오래된 순(date asc → createdAt asc)으로 정렬
 * @param {Array} logs
 * @returns {Array}
 */
export function sortLogsChronologically(logs = []) {
  return [...logs]
    .filter((log) => log && !log.deleted)
    .sort((a, b) => {
      const d = String(a.date || '').localeCompare(String(b.date || ''));
      if (d !== 0) return d;
      const cA = Number(a.cycle || 0);
      const cB = Number(b.cycle || 0);
      if (cA !== cB) return cA - cB;
      return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    });
}

/**
 * 오늘/기준일 기준 연속 수행 일수 계산 (중복 날짜는 1일로 취급)
 * @param {Array<string>} uniqueDescDates 내림차순 고유 날짜 배열
 * @param {string} anchorDateStr 기준 날짜 (보통 최근 운동일)
 * @returns {number}
 */
function countConsecutiveRun(uniqueDescDates, anchorDateStr) {
  if (!uniqueDescDates.length || !anchorDateStr) return 0;
  let streak = 0;
  let cursor = anchorDateStr;
  for (const d of uniqueDescDates) {
    if (d === cursor) {
      streak += 1;
      const prev = parseLocalDateNoon(cursor);
      prev.setDate(prev.getDate() - 1);
      cursor = getLocalDateString(prev);
    } else if (diffCalendarDays(d, cursor) > 0) {
      break;
    }
  }
  return streak;
}

/**
 * 다음 권장 세션(Cycle / Day) 및 휴식·페이스 코칭 계산
 * @param {Array} logs
 * @param {string} todayStr
 */
export function computeNextSession(logs = [], todayStr = getLocalDateString()) {
  const sorted = sortLogsChronologically(logs);

  if (sorted.length === 0) {
    return {
      nextCycle: 1,
      nextDay: 1,
      lastLog: null,
      consecutiveDays: 0,
      daysSinceLast: null,
      restRecommendation: 'go',
      tone: 'go',
      icon: 'START',
      title: '첫 순환을 시작할 준비가 되었습니다',
      description: 'Cycle #1 · Day 1(당기기)부터 가볍게 무소음 40/20 페이스로 출발해 보세요.',
    };
  }

  const lastLog = sorted[sorted.length - 1];
  const lastDay = Number(lastLog.day) || 1;
  const lastCycle = Number(lastLog.cycle) || 1;
  const nextDay = lastDay >= 4 ? 1 : lastDay + 1;
  const nextCycle = lastDay >= 4 ? lastCycle + 1 : lastCycle;

  const uniqueDescDates = [...new Set(sorted.map((l) => l.date).filter(Boolean))]
    .filter((d) => diffCalendarDays(d, todayStr) >= 0)
    .sort((a, b) => b.localeCompare(a));

  const latestPastOrToday = uniqueDescDates[0] || lastLog.date;
  const daysSinceLast = diffCalendarDays(latestPastOrToday, todayStr);
  const doneToday = daysSinceLast === 0;

  let consecutiveDays = 0;
  if (doneToday) {
    consecutiveDays = countConsecutiveRun(uniqueDescDates, todayStr);
  } else if (daysSinceLast === 1) {
    consecutiveDays = countConsecutiveRun(uniqueDescDates, latestPastOrToday);
  }

  const nextRoutine = ROUTINE_MAP[nextDay];

  if (doneToday) {
    let title = `오늘(${lastLog.date}) 기록 완료!`;
    let desc =
      consecutiveDays >= 3
        ? `현재 ${consecutiveDays}일 연속 수행했습니다. 내일은 반드시 휴식일을 갖고 수분·비타민 D3로 회복하세요.`
        : consecutiveDays === 2
          ? `2일 연속 수행했습니다. 운용 원칙상 내일은 휴식을 권장하며, 다음 차례는 ${nextRoutine.title}입니다.`
          : `잘 마쳤습니다. 다음 순환은 Cycle #${nextCycle} · ${nextRoutine.title}입니다.`;
    return {
      nextCycle,
      nextDay,
      lastLog,
      consecutiveDays,
      daysSinceLast: 0,
      restRecommendation: 'done_today',
      tone: 'done',
      icon: 'DONE',
      title,
      description: desc,
    };
  }

  if (consecutiveDays >= 3 && daysSinceLast === 1) {
    return {
      nextCycle,
      nextDay,
      lastLog,
      consecutiveDays,
      daysSinceLast,
      restRecommendation: 'rest_mandatory',
      tone: 'danger',
      icon: 'STOP',
      title: '필수 휴식 권장 (3일 연속 수행)',
      description:
        '최대 3일 연속 수행 원칙에 도달했습니다. 오늘은 스트레칭·수분 보충·비타민 D3 섭취로 회복하고 내일 진행하세요.',
    };
  }

  if (consecutiveDays === 2 && daysSinceLast === 1) {
    return {
      nextCycle,
      nextDay,
      lastLog,
      consecutiveDays,
      daysSinceLast,
      restRecommendation: 'rest_suggested',
      tone: 'warn',
      icon: 'REST',
      title: '휴식 권장 (2일 연속 수행)',
      description: `보통 2일 운동 후 휴식이 가장 효율적입니다. 컨디션이 가볍다면 ${nextRoutine.title} 진행 가능(최대 3일 연속).`,
    };
  }

  if (daysSinceLast >= 4) {
    return {
      nextCycle,
      nextDay,
      lastLog,
      consecutiveDays: 0,
      daysSinceLast,
      restRecommendation: 'comeback',
      tone: 'sky',
      icon: 'BACK',
      title: `복귀 세션 추천 (${daysSinceLast}일 공백)`,
      description: `부상 예방을 위해 ${nextRoutine.title}은 30/30 자체 페이스로 가볍게 감각을 끌어올려 보세요.`,
    };
  }

  return {
    nextCycle,
    nextDay,
    lastLog,
    consecutiveDays,
    daysSinceLast,
    restRecommendation: 'go',
    tone: 'go',
    icon: 'GO',
    title: `오늘 운동하기 좋은 타이밍`,
    description:
      daysSinceLast === 1
        ? `어제에 이어 Cycle #${nextCycle} · ${nextRoutine.title} 차례입니다. (오늘 완료 시 2일 연속)`
        : `${daysSinceLast - 1}일 충분히 회복했습니다. Cycle #${nextCycle} · ${nextRoutine.title}에 집중해 보세요.`,
  };
}

/**
 * 개별 운동 기록 즉시 평가 엔진
 * @param {Object} log 평가 대상 기록
 * @param {Array} allLogs 전체 기록(동일 Day 이전 기록 비교용)
 */
export function evaluateSession(log, allLogs = []) {
  const routine = ROUTINE_MAP[Number(log.day)] || ROUTINES[0];
  const completion = COMPLETION_MAP[log.completion] || COMPLETION_LEVELS[0];
  const progression = PROGRESSION_MAP[log.progression] || PROGRESSION_STATES[1];
  const habits = log.habits || {};

  const checkedHabits = DAILY_HABITS.filter((h) => Boolean(habits[h.id]));
  const habitScore = checkedHabits.length * 5; // max 20
  const coreBonus = log.core ? 10 : 0;
  const finisherBonus = log.finisher ? 5 : 0;

  const score = Math.min(100, completion.score + progression.score + habitScore + coreBonus + finisherBonus);
  let grade = '관리 필요';
  let gradeTone = 'rose';
  if (score >= 88) {
    grade = '최상';
    gradeTone = 'emerald';
  } else if (score >= 74) {
    grade = '우수';
    gradeTone = 'teal';
  } else if (score >= 58) {
    grade = '안정';
    gradeTone = 'sky';
  }

  const highlights = [];
  const cautions = [];

  // Completion insight
  if (log.completion === 'full_40_20') {
    highlights.push('40/20 기본 정속 페이스를 끝까지 유지해 목표 볼륨을 달성했습니다.');
  } else if (log.completion === 'paced_30_30') {
    highlights.push('자체 페이스(30/30·보조 휴식)로 자세 붕괴 없이 완주한 영리한 조절입니다.');
  } else {
    cautions.push('부분 수행 세션입니다. 다음 동일 Day 전에는 회복·수분 보충을 우선 챙기세요.');
  }

  // Core & optional finisher insight (consistent across all 4 Days)
  if (log.core) {
    highlights.push('본 운동과 연계 코어 루틴을 함께 수행해 몸통 안정성 훈련을 마쳤습니다.');
  } else {
    cautions.push('연계 코어 루틴을 생략했습니다. 컨디션이 좋으면 10분 코어를 가볍게 이어보세요.');
  }
  if (log.finisher) {
    highlights.push('여력을 활용해 추가 피니셔까지 완료했습니다. 해당 부위 회복과 수분 보충을 충분히 두세요.');
  }

  // Same-day comparison against most recent previous log
  const sorted = sortLogsChronologically(allLogs);
  const prevSameDay = [...sorted]
    .reverse()
    .find(
      (item) =>
        item.id !== log.id &&
        Number(item.day) === Number(log.day) &&
        (diffCalendarDays(item.date, log.date) > 0 ||
          (item.date === log.date && Number(item.cycle || 0) < Number(log.cycle || 0))),
    );

  if (prevSameDay) {
    const compDelta = (COMPLETION_RANK[log.completion] || 0) - (COMPLETION_RANK[prevSameDay.completion] || 0);
    const progDelta = (PROGRESSION_RANK[log.progression] || 0) - (PROGRESSION_RANK[prevSameDay.progression] || 0);
    if (compDelta > 0 || progDelta > 0) {
      highlights.push(`직전 동일 Day(Cycle #${prevSameDay.cycle}) 대비 수행 퀄리티가 향상되었습니다.`);
    } else if (compDelta < 0 || progDelta < 0) {
      cautions.push(`직전 동일 Day(Cycle #${prevSameDay.cycle})보다 피로도가 높게 기록되었습니다. 수면·음주·수분 변수를 점검하세요.`);
    }
  }

  // Day-specific & triceps protection coaching
  let nextAction = '';
  if (routine.day === 1) {
    if (log.core) {
      cautions.push('Day 1 코어 플랭크 탭으로 삼두가 피로할 수 있으니 다음 Day 2(밀기) 초반에는 어깨·삼두 풀이를 길게 하세요.');
    }
    nextAction = '다음 차례는 Day 2(밀기)입니다. 8~10번 삼두 집중 구간은 무리하지 말고 30/30 페이스로 조절하세요.';
  } else if (routine.day === 2) {
    if (log.progression === 'local_limit') {
      highlights.push('삼두 국소 한계를 인지하고 안전하게 조절했습니다. VER 3.0 원칙에 맞는 최적의 판단입니다.');
      cautions.push('다음 밀기 세션에서도 오프셋 푸쉬업 대체 및 크런치·데드버그 치환을 적극 활용하세요.');
    }
    nextAction = '다음 Day 3(하체)는 삼두 회복을 방해하지 않는 배치이므로 예정대로 이어갈 수 있습니다.';
  } else if (routine.day === 3) {
    if (log.progression === 'ready_up' && log.completion === 'full_40_20') {
      highlights.push('하체 자극에 여유가 생겼습니다. 다음 사이클부터 하강 시 3초 천천히 버티는 이완 템포를 시도해 보세요.');
    }
    nextAction = '다음 차례는 Day 4(전신 연소)입니다. 3라운드 후반 자세가 흔들리면 즉시 보조 휴식을 끼워 넣으세요.';
  } else {
    nextAction = `Cycle #${Number(log.cycle || 1)} 완주를 축하합니다! 다음은 Cycle #${Number(log.cycle || 1) + 1} · Day 1(당기기)로 순환합니다.`;
  }

  // Habit coaching
  if (!habits.hydration) {
    cautions.push('물 300~500ml 보충이 미체크되었습니다. 근지구력·요비중 관리를 위해 운동 전후 수분을 챙기세요.');
  }
  if (!habits.vitaminD) {
    cautions.push('비타민 D3 섭취가 미체크되었습니다. 근회복·근력 직결 항목이니 매일 일정한 시간에 복용하세요.');
  }
  if (!habits.cleanAlcohol) {
    cautions.push('절주/금주 미달성일에는 근단백질 합성이 저하됩니다. 다음 세션은 30/30 페이스와 충분한 수분을 권장합니다.');
  }
  if (!habits.cleanVape) {
    cautions.push('전자담배 감량/금연이 미체크되었습니다. 혈관 보호와 심폐 지구력을 위해 운동일 전후 사용량을 줄여보세요.');
  }

  let summary = '';
  if (score >= 88) {
    summary = `${routine.title} 세션을 완성도 높게 마쳤습니다. 운동 수행과 건강 습관이 모두 좋은 리듬입니다.`;
  } else if (score >= 74) {
    summary = `안정적으로 ${routine.title}을 완주했습니다. 아래 체크포인트 1~2개만 보완하면 완벽한 사이클이 됩니다.`;
  } else if (score >= 58) {
    summary = `페이스를 잘 지켜내며 루틴 흐름을 이어갔습니다. 회복과 기본 습관 체크를 병행해 보세요.`;
  } else {
    summary = `오늘은 컨디션 관리가 우선인 날이었습니다. 조급해하지 말고 휴식 후 다음 순환에서 페이스를 되찾으세요.`;
  }

  return {
    score,
    grade,
    gradeTone,
    completionLabel: completion.label,
    progressionLabel: progression.label,
    habitCount: checkedHabits.length,
    habitTotal: DAILY_HABITS.length,
    summary,
    highlights,
    cautions,
    nextAction,
  };
}

/**
 * Day 1 ~ Day 4별 자동 증진(Progressive Overload) 판정
 * @param {Array} logs
 */
export function analyzeProgressionByDay(logs = []) {
  const sorted = sortLogsChronologically(logs);

  return ROUTINES.map((routine) => {
    const dayLogs = sorted.filter((l) => Number(l.day) === routine.day);
    if (dayLogs.length === 0) {
      return {
        day: routine.day,
        title: routine.title,
        target: routine.target,
        count: 0,
        lastLog: null,
        readyStreak: 0,
        struggleStreak: 0,
        status: 'none',
        tone: 'muted',
        label: '기록 없음',
        advice: '첫 수행 후 자동으로 증진 여부를 계산합니다.',
        recentDots: [],
      };
    }

    const lastLog = dayLogs[dayLogs.length - 1];

    // Trailing ready streak: consecutive full_40_20 + ready_up
    let readyStreak = 0;
    for (let i = dayLogs.length - 1; i >= 0; i -= 1) {
      const item = dayLogs[i];
      if (item.completion === 'full_40_20' && item.progression === 'ready_up') {
        readyStreak += 1;
      } else {
        break;
      }
    }

    // Trailing struggle streak: consecutive local_limit / fatigue / modified
    let struggleStreak = 0;
    for (let i = dayLogs.length - 1; i >= 0; i -= 1) {
      const item = dayLogs[i];
      if (
        item.progression === 'local_limit' ||
        item.progression === 'fatigue' ||
        item.completion === 'modified'
      ) {
        struggleStreak += 1;
      } else {
        break;
      }
    }

    let status = 'steady';
    let tone = 'sky';
    let label = '적정 유지';
    let advice = '현재 페이스와 자세 안정성을 꾸준히 축적하세요.';

    if (readyStreak >= 3) {
      status = 'upgrade_strong';
      tone = 'emerald';
      label = '부하 상향 적극 검토';
      advice = `${readyStreak}사이클 연속 정속+여유 달성! 이완 3초 템포를 넘어 케틀벨 중량/난이도 상향을 검토하세요.`;
    } else if (readyStreak === 2) {
      status = 'upgrade_ready';
      tone = 'teal';
      label = '이완 3초 템포 적용 시점';
      advice = '2사이클 연속 정속+여유 달성! 다음 세션부터 하강 시 3초 천천히 버티는 템포 조절을 적용해 보세요.';
    } else if (readyStreak === 1) {
      status = 'building';
      tone = 'teal';
      label = '상승세 (1/2)';
      advice = '한 번 더 40/20 정속 완주 + 여유가 나오면 증진 단계에 진입합니다.';
    } else if (struggleStreak >= 2) {
      status = 'deload_adapt';
      tone = 'amber';
      label = '대체 동작·30/30 권장';
      advice = `${struggleStreak}사이클 연속 피로/국소 한계 신호입니다. 안전 대체 동작과 30/30 자체 페이스를 유지하세요.`;
    }

    const recentDots = dayLogs.slice(-4).map((item) => {
      if (item.completion === 'full_40_20' && item.progression === 'ready_up') return 'good';
      if (
        item.progression === 'local_limit' ||
        item.progression === 'fatigue' ||
        item.completion === 'modified'
      ) {
        return 'warn';
      }
      return 'steady';
    });

    return {
      day: routine.day,
      title: routine.title,
      target: routine.target,
      count: dayLogs.length,
      lastLog,
      readyStreak,
      struggleStreak,
      status,
      tone,
      label,
      advice,
      recentDots,
    };
  });
}

/**
 * 기간별 달성도 분석 (1일 · 최근 1주일 7D · 최근 1달 30D)
 * @param {Array} logs
 * @param {string} todayStr
 * @param {Object|null} nextSession
 */
export function analyzeAchievementPeriods(logs = [], todayStr = getLocalDateString(), nextSession = null) {
  const sorted = sortLogsChronologically(logs);
  const next = nextSession || computeNextSession(sorted, todayStr);

  // 1일 기준 (오늘)
  const todayLogs = sorted.filter((l) => l.date === todayStr);
  let daily;
  if (todayLogs.length > 0) {
    const scored = todayLogs.map((l) => ({ log: l, score: evaluateSession(l, sorted).score }));
    const best = scored.sort((a, b) => b.score - a.score)[0];
    daily = {
      done: true,
      isRestDay: false,
      rate: best.score,
      barPct: Math.min(100, best.score),
      sessions: todayLogs.length,
      label: '오늘 수행 완료',
      sub: `D${best.log.day} · ${best.score}점${todayLogs.length > 1 ? ` (총 ${todayLogs.length}회)` : ''}`,
    };
  } else if (next.restRecommendation === 'rest_mandatory' || next.restRecommendation === 'rest_suggested') {
    daily = {
      done: false,
      isRestDay: true,
      rate: 100,
      barPct: 100,
      sessions: 0,
      label: '권장 휴식일',
      sub: next.restRecommendation === 'rest_mandatory'
        ? '3일 연속 수행 후 필수 회복일'
        : '2일 연속 수행 후 회복 권장일',
    };
  } else {
    daily = {
      done: false,
      isRestDay: false,
      rate: 0,
      barPct: 0,
      sessions: 0,
      label: '오늘 미수행',
      sub: `Day ${next.nextDay} (${ROUTINE_MAP[next.nextDay].shortName}) 진행 가능`,
    };
  }

  // 최근 1주일 (7일 롤링, 목표 4회 = 1사이클)
  const weeklyTarget = 4;
  const weekLogs = sorted.filter((l) => {
    const age = diffCalendarDays(l.date, todayStr);
    return age >= 0 && age <= 6;
  });
  const weekAvgScore = weekLogs.length
    ? Math.round(weekLogs.reduce((acc, cur) => acc + evaluateSession(cur, sorted).score, 0) / weekLogs.length)
    : 0;
  const weekRate = Math.round((weekLogs.length / weeklyTarget) * 100);
  const weekDays = [];
  const todayDt = parseLocalDateNoon(todayStr);
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(todayDt.getTime());
    dt.setDate(dt.getDate() - offset);
    const dStr = getLocalDateString(dt);
    const match = sorted.filter((l) => l.date === dStr);
    const lastMatch = match[match.length - 1] || null;
    weekDays.push({
      date: dStr,
      shortLabel: dStr.slice(5).replace('-', '/'),
      done: match.length > 0,
      day: lastMatch ? Number(lastMatch.day) : null,
      isToday: offset === 0,
    });
  }
  const weekly = {
    count: weekLogs.length,
    target: weeklyTarget,
    rate: weekRate,
    barPct: Math.min(100, weekRate),
    avgScore: weekAvgScore,
    days: weekDays,
  };

  // 최근 1달 (30일 롤링, 목표 16회 = 4사이클)
  const monthlyTarget = 16;
  const monthLogs = sorted.filter((l) => {
    const age = diffCalendarDays(l.date, todayStr);
    return age >= 0 && age <= 29;
  });
  const monthDayCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let monthFull = 0;
  for (const l of monthLogs) {
    const d = Number(l.day);
    if (monthDayCounts[d] !== undefined) monthDayCounts[d] += 1;
    if (l.completion === 'full_40_20') monthFull += 1;
  }
  const monthCycles = Math.min(monthDayCounts[1], monthDayCounts[2], monthDayCounts[3], monthDayCounts[4]);
  const monthFullRate = monthLogs.length ? Math.round((monthFull / monthLogs.length) * 100) : 0;
  const monthAvgScore = monthLogs.length
    ? Math.round(monthLogs.reduce((acc, cur) => acc + evaluateSession(cur, sorted).score, 0) / monthLogs.length)
    : 0;
  const monthRate = Math.round((monthLogs.length / monthlyTarget) * 100);
  const monthly = {
    count: monthLogs.length,
    target: monthlyTarget,
    rate: monthRate,
    barPct: Math.min(100, monthRate),
    avgScore: monthAvgScore,
    fullRate: monthFullRate,
    cycles: monthCycles,
  };

  return { daily, weekly, monthly };
}

/**
 * 건강검진 기준치 & 비타민 D3 90일 교정 계획 통합 분석 (개인 수치 하드코딩 없음)
 * @param {Array} logs
 * @param {Object|null} healthProfile
 * @param {string} todayStr
 */
export function analyzeHealthIntegration(logs = [], healthProfile = null, todayStr = getLocalDateString()) {
  const sorted = sortLogsChronologically(logs);
  const hp = healthProfile && typeof healthProfile === 'object' ? healthProfile : {};
  const records = Array.isArray(hp.checkupRecords) ? hp.checkupRecords : [];
  const latestRecord = records.length
    ? [...records].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0]
    : null;
  const metrics =
    (latestRecord?.baselineMetrics && typeof latestRecord.baselineMetrics === 'object'
      ? latestRecord.baselineMetrics
      : null) ||
    (hp.baselineMetrics && typeof hp.baselineMetrics === 'object' ? hp.baselineMetrics : null);
  const latestFindings = latestRecord?.summaryFindings || hp.summaryFindings || [];
  const checkupDate = latestRecord?.date || hp.checkupDate || '';
  const plan = hp.vitaminDPlan && typeof hp.vitaminDPlan === 'object' ? hp.vitaminDPlan : {};
  const startDate = typeof plan.startDate === 'string' ? plan.startDate.trim() : '';
  const doseIU = Number(plan.doseIU) > 0 ? Number(plan.doseIU) : 4000;
  const targetDays = Number(plan.targetDays) > 0 ? Number(plan.targetDays) : 90;
  const phase = plan.phase === 'maintenance' ? 'maintenance' : 'correction';

  let vitaminD;
  if (phase === 'maintenance') {
    const elapsedDays = startDate ? Math.max(0, diffCalendarDays(startDate, todayStr)) : 0;
    vitaminD = {
      status: 'maintenance',
      phase: 'maintenance',
      startDate,
      doseIU,
      targetDays,
      elapsedDays,
      remainingDays: 0,
      progressPct: 100,
      retestDate: '',
      d3CheckedSessions: sorted.filter((l) => Boolean(l.habits?.vitaminD)).length,
      shortTag: 'D3 유지기',
      label: '유지기 (1,000~2,000IU 꾸준 섭취)',
      advice: '교정 이후 1,000~2,000IU 유지 용량(또는 5,000IU 격일)으로 일조량 적은 계절과 연 1회 정기검진까지 이어가세요.',
    };
  } else if (!startDate) {
    vitaminD = {
      status: 'not_started',
      phase: 'correction',
      startDate: '',
      doseIU,
      targetDays,
      elapsedDays: 0,
      remainingDays: targetDays,
      progressPct: 0,
      retestDate: '',
      d3CheckedSessions: sorted.filter((l) => Boolean(l.habits?.vitaminD)).length,
      shortTag: 'D3 시작 전',
      label: '복용 시작 전',
      advice: '비타민 D3 구매 후 복용 시작을 누르면 90일 교정 카운트다운과 혈액 재검 예정일이 자동 계산됩니다.',
    };
  } else {
    const elapsedDays = Math.max(0, diffCalendarDays(startDate, todayStr));
    const remainingDays = Math.max(0, targetDays - elapsedDays);
    const progressPct = Math.min(100, Math.round((elapsedDays / targetDays) * 100));
    const startDt = parseLocalDateNoon(startDate);
    let retestDate = '';
    if (startDt) {
      startDt.setDate(startDt.getDate() + targetDays);
      retestDate = getLocalDateString(startDt);
    }
    const d3CheckedSessions = sorted.filter(
      (l) => diffCalendarDays(startDate, l.date) >= 0 && Boolean(l.habits?.vitaminD),
    ).length;

    if (elapsedDays >= targetDays) {
      vitaminD = {
        status: 'retest_due',
        phase: 'correction',
        startDate,
        doseIU,
        targetDays,
        elapsedDays,
        remainingDays: 0,
        progressPct: 100,
        retestDate,
        d3CheckedSessions,
        shortTag: 'D3 재검 시점',
        label: `교정 ${targetDays}일 완료 · 재검 권장`,
        advice: `교정 기간이 완료되었습니다. 내과 25-OH 혈액검사로 30.1 이상 회복 여부를 확인한 뒤 유지기로 전환하세요.`,
      };
    } else {
      vitaminD = {
        status: 'correcting',
        phase: 'correction',
        startDate,
        doseIU,
        targetDays,
        elapsedDays,
        remainingDays,
        progressPct,
        retestDate,
        d3CheckedSessions,
        shortTag: `D3 D+${elapsedDays}/${targetDays}`,
        label: `교정기 D+${elapsedDays} / ${targetDays}일`,
        advice: `아침·점심 식사 직후 ${doseIU.toLocaleString('en-US')}IU 복용 권장 · 재검 예정일 ${retestDate} (D-${remainingDays})`,
      };
    }
  }

  // Compute weekly pace (28-day window)
  const recent28Count = sorted.filter((l) => {
    const age = diffCalendarDays(l.date, todayStr);
    return age >= 0 && age <= 27;
  }).length;
  const weeklyPace = Number((recent28Count / 4).toFixed(1));

  const highlights = [];
  let activityTarget = null;

  if (metrics) {
    if (Number.isFinite(metrics.weightKg) && Number.isFinite(metrics.targetWeightKg)) {
      const gap = Number((metrics.weightKg - metrics.targetWeightKg).toFixed(1));
      highlights.push(
        gap > 0
          ? `체중 목표: 현재 ${metrics.weightKg}kg → ${metrics.targetWeightKg}kg 미만 (-${gap}kg)`
          : `체중 목표 달성 구간 (${metrics.weightKg}kg)`,
      );
    }
    if (Number.isFinite(metrics.ldl) && metrics.ldl >= 130) {
      highlights.push(`LDL 관리: ${metrics.ldl} mg/dL → 130 미만 목표 (포화지방 축소 + 유산소·전신 대사)`);
    }
    if (Number.isFinite(metrics.bpSys) && metrics.bpSys >= 120) {
      highlights.push(`혈압·수분: ${metrics.bpSys}/${metrics.bpDia ?? '-'} mmHg — 저염식 및 운동 전후 물 300~500ml 보충`);
    }
    if (Number.isFinite(metrics.weeklyActivityGoal) && metrics.weeklyActivityGoal > 0) {
      activityTarget = {
        goal: metrics.weeklyActivityGoal,
        actual: weeklyPace,
        gap: Number(Math.max(0, metrics.weeklyActivityGoal - weeklyPace).toFixed(1)),
      };
      highlights.push(
        weeklyPace >= metrics.weeklyActivityGoal
          ? `주간 활동 목표 달성 (${weeklyPace}회 / 목표 ${metrics.weeklyActivityGoal}회)`
          : `주간 활동 목표: 현재 ${weeklyPace}회 / 목표 ${metrics.weeklyActivityGoal}회 (휴식일 가벼운 걷기 병행)`,
      );
    }
    if (Number.isFinite(metrics.calcium) && Number.isFinite(metrics.egfr)) {
      highlights.push(`안전 기반 양호: 혈중 칼슘 ${metrics.calcium} · 신장 e-GFR ${metrics.egfr} 정상`);
    }
  }

  return {
    hasBaseline: Boolean(metrics),
    hasFindings: Array.isArray(latestFindings) && latestFindings.length > 0,
    recordCount: records.length || (metrics ? 1 : 0),
    checkupDate,
    vitaminD,
    activityTarget,
    highlights,
  };
}

/**
 * 전체 누적 수행 데이터 기반 방향성 · 습관 상관관계 · 3단계 로드맵 분석
 * @param {Array} logs
 * @param {string} todayStr
 * @param {Object|null} healthProfile
 */
export function analyzeOverallDirection(logs = [], todayStr = getLocalDateString(), healthProfile = null) {
  const sorted = sortLogsChronologically(logs);
  const totalSessions = sorted.length;
  const nextSession = computeNextSession(sorted, todayStr);
  const progressionByDay = analyzeProgressionByDay(sorted);
  const healthIntegration = analyzeHealthIntegration(sorted, healthProfile, todayStr);
  const achievements = analyzeAchievementPeriods(sorted, todayStr, nextSession);

  if (totalSessions === 0) {
    return {
      totalSessions: 0,
      completedCycles: 0,
      recent14DaysCount: 0,
      weeklyPace: 0,
      fullRate: 0,
      coreRate: 0,
      avgScore: 0,
      habitRates: DAILY_HABITS.map((h) => ({ ...h, done: 0, total: 0, rate: 0 })),
      correlationInsight: '기록이 4회 이상 쌓이면 습관(수분·비타민 D·절주·감량)과 완주율의 상관관계를 자동으로 분석합니다.',
      strongestDay: null,
      weakestDay: null,
      nextSession,
      progressionByDay,
      healthIntegration,
      achievements,
      roadmap: [
        {
          category: '다음 세션·휴식',
          title: 'Cycle #1 · Day 1(당기기)로 출발',
          body: '무소음 매트 위에서 40/20 기본 페이스를 무리 없이 익히며 첫 기록을 남겨보세요.',
        },
        {
          category: '루틴 증진·보완',
          title: '첫 4일 순환 데이터 수집',
          body: 'Day 1~4를 한 바퀴 완주하면 어떤 Day가 여유롭고 어떤 부위가 한계인지 자동으로 보입니다.',
        },
        {
          category: '건강검진·생활습관',
          title: healthIntegration.hasBaseline
            ? `${healthIntegration.vitaminD.shortTag} · 검진 목표 연동됨`
            : '원탭 4대 습관 함께 체크',
          body: healthIntegration.hasBaseline
            ? healthIntegration.vitaminD.advice
            : '운동 직후 물 300~500ml·비타민 D3·절주·감량 여부를 같이 눌러 회복 패턴을 만들어 보세요.',
        },
      ],
    };
  }

  const dayCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let fullCount = 0;
  let coreApplicable = 0;
  let coreDone = 0;
  let totalScore = 0;
  let recent14DaysCount = 0;
  let recent28DaysCount = 0;

  for (const log of sorted) {
    const d = Number(log.day);
    if (dayCounts[d] !== undefined) dayCounts[d] += 1;
    if (log.completion === 'full_40_20') fullCount += 1;
    coreApplicable += 1;
    if (log.core) coreDone += 1;
    totalScore += evaluateSession(log, sorted).score;

    const age = diffCalendarDays(log.date, todayStr);
    if (age >= 0 && age <= 13) recent14DaysCount += 1;
    if (age >= 0 && age <= 27) recent28DaysCount += 1;
  }

  const completedCycles = Math.min(dayCounts[1], dayCounts[2], dayCounts[3], dayCounts[4]);
  const fullRate = Math.round((fullCount / totalSessions) * 100);
  const coreRate = coreApplicable > 0 ? Math.round((coreDone / coreApplicable) * 100) : 0;
  const avgScore = Math.round(totalScore / totalSessions);
  const weeklyPace = Number(((recent28DaysCount > 0 ? recent28DaysCount : recent14DaysCount * 2) / 4).toFixed(1));

  // Habit adherence rates
  const habitRates = DAILY_HABITS.map((habit) => {
    const done = sorted.filter((l) => Boolean(l.habits?.[habit.id])).length;
    return {
      ...habit,
      done,
      total: totalSessions,
      rate: Math.round((done / totalSessions) * 100),
    };
  });

  // Correlation insight: hydration + cleanAlcohol vs full 40/20 rate
  let correlationInsight =
    '기록이 4회 이상 쌓이면 습관(수분·비타민 D·절주·감량)과 완주율의 상관관계를 자동으로 분석합니다.';
  if (totalSessions >= 4) {
    const goodHabitLogs = sorted.filter((l) => l.habits?.hydration && l.habits?.cleanAlcohol);
    const otherLogs = sorted.filter((l) => !(l.habits?.hydration && l.habits?.cleanAlcohol));
    if (goodHabitLogs.length >= 2 && otherLogs.length >= 1) {
      const goodFull = Math.round(
        (goodHabitLogs.filter((l) => l.completion === 'full_40_20').length / goodHabitLogs.length) * 100,
      );
      const otherFull = Math.round(
        (otherLogs.filter((l) => l.completion === 'full_40_20').length / otherLogs.length) * 100,
      );
      const diff = goodFull - otherFull;
      if (diff >= 10) {
        correlationInsight = `수분 보충+절주를 지킨 날의 40/20 정속 완주율은 ${goodFull}%로, 그렇지 않은 날(${otherFull}%)보다 +${diff}%p 높습니다.`;
      } else if (diff <= -10) {
        correlationInsight = `최근 수분·절주를 지킨 날(${goodFull}%)에도 강도 조절이 있었습니다. 수면·삼두 누적 피로 여부를 함께 확인해 보세요.`;
      } else {
        correlationInsight = `수분 보충+절주 실천 날의 정속 완주율은 ${goodFull}%입니다. 꾸준한 회복 습관이 페이스 편차를 줄이고 있습니다.`;
      }
    } else {
      const lowestHabit = [...habitRates].sort((a, b) => a.rate - b.rate)[0];
      correlationInsight = `현재 가장 실천율이 낮은 습관은 '${lowestHabit.shortLabel}'(${lowestHabit.rate}%)입니다. 이 항목부터 올려보세요.`;
    }
  }

  // Strongest & weakest Day detection
  const scoredByDay = progressionByDay
    .filter((item) => item.count > 0)
    .map((item) => {
      const dayLogs = sorted.filter((l) => Number(l.day) === item.day);
      const dayAvg = Math.round(
        dayLogs.reduce((acc, cur) => acc + evaluateSession(cur, sorted).score, 0) / dayLogs.length,
      );
      return { ...item, avgScore: dayAvg };
    });

  const strongestDay =
    scoredByDay.length > 0 ? [...scoredByDay].sort((a, b) => b.avgScore - a.avgScore)[0] : null;
  const weakestDay =
    scoredByDay.length > 1 ? [...scoredByDay].sort((a, b) => a.avgScore - b.avgScore)[0] : null;

  // Build prioritized 3-item roadmap
  const upgradeReady = progressionByDay.filter(
    (p) => p.status === 'upgrade_strong' || p.status === 'upgrade_ready',
  );
  const adaptNeeded = progressionByDay.filter((p) => p.status === 'deload_adapt');
  const lowestHabit = [...habitRates].sort((a, b) => a.rate - b.rate)[0];

  const roadmap = [
    {
      category: '다음 세션·휴식',
      title: nextSession.title,
      body: nextSession.description,
    },
    upgradeReady.length > 0
      ? {
          category: '루틴 증진·보완',
          title: `${upgradeReady.map((p) => `Day ${p.day}`).join(', ')} 증진 신호 감지`,
          body: upgradeReady[0].advice,
        }
      : adaptNeeded.length > 0
        ? {
            category: '루틴 증진·보완',
            title: `${adaptNeeded.map((p) => `Day ${p.day}`).join(', ')} 안전 조절 구간`,
            body: adaptNeeded[0].advice,
          }
        : {
            category: '루틴 증진·보완',
            title: weakestDay ? `Day ${weakestDay.day}(${ROUTINE_MAP[weakestDay.day].shortName}) 완성도 보완` : '정속 40/20 안정화 진행',
            body: weakestDay
              ? `평균 점수 ${weakestDay.avgScore}점으로 가장 낮습니다. 자세·호흡 여유 확보와 연계 코어 수행을 우선 챙겨 보세요.`
              : '동일 Day에서 40/20 정속 완주 + 여유를 2사이클 연속 만들면 자동 증진 알림이 켜집니다.',
          },
    {
      category: '건강검진·생활습관',
      title:
        healthIntegration.vitaminD.status === 'retest_due'
          ? '비타민 D3 90일 완료 · 혈액 재검 권장'
          : lowestHabit.rate < 80
            ? `'${lowestHabit.label}' 집중 관리 (${lowestHabit.rate}%)`
            : healthIntegration.hasBaseline
              ? `${healthIntegration.vitaminD.shortTag} · 건강 리듬 우수`
              : '건강 습관 실행력 매우 우수',
      body:
        healthIntegration.vitaminD.status === 'retest_due'
          ? healthIntegration.vitaminD.advice
          : lowestHabit.rate < 80
            ? `${lowestHabit.desc} — ${healthIntegration.hasBaseline ? healthIntegration.vitaminD.advice : '다음 사이클에서 체크율을 80% 이상으로 올려보세요.'}`
            : healthIntegration.hasBaseline
              ? healthIntegration.vitaminD.advice
              : '4대 건강 체크포인트 실천율이 고르게 높습니다. 정기 검진 추적까지 현재 리듬을 유지하세요.',
    },
  ];

  return {
    totalSessions,
    completedCycles,
    recent14DaysCount,
    weeklyPace,
    fullRate,
    coreRate,
    avgScore,
    habitRates,
    correlationInsight,
    strongestDay,
    weakestDay,
    nextSession,
    progressionByDay,
    healthIntegration,
    achievements,
    roadmap,
  };
}
