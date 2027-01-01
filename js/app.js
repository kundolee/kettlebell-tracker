/**
 * 케틀벨 VER 3.0 — Figma × 0px Brutalism × Liquid Glass UI 컨트롤러
 * Chart/Matrix-first Vanilla JS (Zero-build ES Modules)
 */

import {
  COMPLETION_LEVELS,
  DAILY_HABITS,
  HEALTH_CHECKPOINT_TEMPLATES,
  PROGRAM_META,
  PROGRESSION_STATES,
  ROUTINES,
  ROUTINE_MAP,
} from './data.js';
import {
  analyzeOverallDirection,
  computeNextSession,
  evaluateSession,
  getLocalDateString,
  sortLogsChronologically,
} from './engine.js';
import {
  STORAGE_KEYS,
  createDefaultSyncConfig,
  createEmptyPayload,
  exportPayloadAsJson,
  generateSampleLogs,
  isSyncConfigured,
  loadLocalPayload,
  loadSyncConfig,
  mergePayloads,
  saveLocalPayload,
  saveSyncConfig,
  syncWithGitHub,
} from './storage.js';

// ============================================================================
// Application State
// ============================================================================
const state = {
  tab: 'today',
  payload: loadLocalPayload(),
  syncConfig: loadSyncConfig(),
  syncStatus: 'idle', // 'idle' | 'syncing' | 'connected' | 'error'
  syncError: '',
  historyFilter: 'all',
  expandedLogIds: new Set(),
  editingLogId: null,
  lastEvaluation: null,
  form: null,
};

function createDefaultForm() {
  const next = computeNextSession(state.payload.logs);
  return {
    date: getLocalDateString(),
    cycle: next.nextCycle,
    day: next.nextDay,
    completion: 'full_40_20',
    core: true,
    finisher: false,
    progression: 'optimal',
    habits: {
      hydration: true,
      vitaminD: true,
      cleanAlcohol: true,
      cleanVape: true,
    },
    memo: '',
  };
}

state.form = createDefaultForm();

// ============================================================================
// Helpers
// ============================================================================
function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `kb-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function formatKoreanDateTime(iso) {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('ko-KR', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function blockTagClass(blockColor) {
  if (blockColor === 'lime') return 'tag-lime';
  if (blockColor === 'lilac') return 'tag-lilac';
  if (blockColor === 'mint') return 'tag-mint';
  if (blockColor === 'cream') return 'tag-cream';
  return '';
}

function gradeTagClass(gradeTone) {
  if (gradeTone === 'emerald') return 'tag-success';
  if (gradeTone === 'teal') return 'tag-mint';
  if (gradeTone === 'sky') return 'tag-lilac';
  return 'tag-coral';
}

function progTagClass(status) {
  if (status === 'upgrade_strong') return 'tag-success';
  if (status === 'upgrade_ready') return 'tag-mint';
  if (status === 'building') return 'tag-lime';
  if (status === 'deload_adapt') return 'tag-coral';
  if (status === 'steady') return 'tag-lilac';
  return '';
}

function progStateTagClass(progId) {
  if (progId === 'ready_up') return 'tag-mint';
  if (progId === 'optimal') return 'tag-lilac';
  if (progId === 'local_limit') return 'tag-coral';
  return 'tag-pink';
}

function habitBarClass(id) {
  if (id === 'hydration') return 'mint';
  if (id === 'vitaminD') return 'lime';
  if (id === 'cleanAlcohol') return 'lilac';
  return 'cream';
}

function shortDateMMdd(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  return parts.length === 3 ? `${parts[1]}/${parts[2]}` : dateStr;
}

function showToast(message, type = 'info') {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.18s ease';
    setTimeout(() => el.remove(), 200);
  }, 2600);
}

let confirmCallback = null;
function openConfirmModal(title, description, okLabel, onConfirm) {
  const modal = document.getElementById('confirm-modal');
  document.getElementById('confirm-modal-title').textContent = title;
  document.getElementById('confirm-modal-desc').textContent = description;
  document.getElementById('confirm-ok-btn').textContent = okLabel || '확인';
  confirmCallback = onConfirm;
  modal.hidden = false;
}

function closeConfirmModal() {
  const modal = document.getElementById('confirm-modal');
  modal.hidden = true;
  confirmCallback = null;
}

// ============================================================================
// Theme (Default: Light Editorial Paper Canvas)
// ============================================================================
function applyTheme(theme) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', resolved);
  localStorage.setItem(STORAGE_KEYS.theme, resolved);
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0d0e14' : '#ffffff');
  const toggleLabel = document.getElementById('theme-toggle-label');
  if (toggleLabel) toggleLabel.textContent = resolved === 'dark' ? 'LIGHT' : 'DARK';
}

function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.theme);
  applyTheme(saved || 'light');
}

// ============================================================================
// Sync Controller
// ============================================================================
function updateSyncBadge() {
  const dot = document.getElementById('sync-status-dot');
  const label = document.getElementById('sync-status-label');
  if (!dot || !label) return;

  dot.className = 'status-square';
  if (state.syncStatus === 'syncing') {
    dot.classList.add('syncing');
    label.textContent = 'SYNCING';
  } else if (state.syncStatus === 'error') {
    dot.classList.add('error');
    label.textContent = 'ERROR';
  } else if (isSyncConfigured(state.syncConfig)) {
    dot.classList.add('connected');
    label.textContent = 'REPO';
  } else {
    label.textContent = 'LOCAL';
  }
}

async function runSync({ pushIfChanged = true, silent = false } = {}) {
  if (!isSyncConfigured(state.syncConfig)) {
    if (!silent) showToast('동기화 탭에서 토큰과 저장소 정보를 먼저 설정해 주세요.', 'info');
    return false;
  }
  state.syncStatus = 'syncing';
  state.syncError = '';
  updateSyncBadge();
  if (state.tab === 'sync') renderSyncTab();

  try {
    const result = await syncWithGitHub(state.syncConfig, state.payload, { pushIfChanged });
    state.payload = result.payload;
    state.syncConfig = result.config;
    state.syncStatus = 'connected';
    updateSyncBadge();
    if (!state.editingLogId) {
      const next = computeNextSession(state.payload.logs);
      state.form.cycle = next.nextCycle;
      state.form.day = next.nextDay;
    }
    renderAll();
    if (!silent) {
      showToast(
        result.created ? 'REMOTE FILE CREATED & SYNCED' : 'GITHUB SYNC COMPLETE',
        'success',
      );
    }
    return true;
  } catch (err) {
    state.syncStatus = 'error';
    state.syncError = err?.message || '동기화 중 오류가 발생했습니다.';
    updateSyncBadge();
    if (state.tab === 'sync') renderSyncTab();
    if (!silent) showToast(state.syncError, 'error');
    return false;
  }
}

function persistPayloadAndMaybeSync(toastMessage) {
  state.payload.updatedAt = new Date().toISOString();
  saveLocalPayload(state.payload);
  if (toastMessage) showToast(toastMessage, 'success');
  if (isSyncConfigured(state.syncConfig) && state.syncConfig.autoSync) {
    runSync({ pushIfChanged: true, silent: true }).then((ok) => {
      if (ok) showToast('AUTO-SYNCED TO GITHUB', 'info');
    });
  }
}

// ============================================================================
// Header & Navigation
// ============================================================================
function updateHeaderSubtitle() {
  const el = document.getElementById('header-subtitle');
  if (!el) return;
  const next = computeNextSession(state.payload.logs);
  const routine = ROUTINE_MAP[next.nextDay];
  el.textContent = `CYCLE #${next.nextCycle} · D${routine.day} ${routine.shortName}`;
}

function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.dataset.panel === tab);
  });
  renderCurrentTab();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderCurrentTab() {
  updateHeaderSubtitle();
  updateSyncBadge();
  if (state.tab === 'today') renderTodayTab();
  if (state.tab === 'analysis') renderAnalysisTab();
  if (state.tab === 'history') renderHistoryTab();
  if (state.tab === 'sync') renderSyncTab();
}

function renderAll() {
  updateHeaderSubtitle();
  updateSyncBadge();
  renderTodayTab();
  renderAnalysisTab();
  renderHistoryTab();
  renderSyncTab();
}

// ============================================================================
// Shared Diagnostic Sheet Helper
// ============================================================================
function renderEvaluationSheet(evalResult, log) {
  if (!evalResult) return '';
  const routine = ROUTINE_MAP[Number(log.day)] || ROUTINES[0];

  return `
    <section class="glass-slab slab-primary" id="instant-eval-card">
      <div class="slab-bar glass-tint-${escapeHtml(routine.blockColor)}">
        <div class="slab-bar-title">
          <span class="mono-tag tag-solid">ENGINE REPORT</span>
          <h2>Cycle #${escapeHtml(log.cycle)} · ${escapeHtml(routine.title)} 진단 결과</h2>
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
          <span class="mono-tag ${gradeTagClass(evalResult.gradeTone)}">${escapeHtml(evalResult.grade)} 등급</span>
          <button type="button" class="btn btn-secondary btn-sm" id="dismiss-eval-btn" aria-label="진단 결과 닫기">닫기 ×</button>
        </div>
      </div>

      <div class="diag-score-bar">
        <div class="diag-score-num">
          <strong>${escapeHtml(evalResult.score)}</strong>
          <span>/ 100 PTS</span>
        </div>
        <div class="diag-summary-box">
          <div style="font-size:13.5px; font-weight:700;">${escapeHtml(evalResult.summary)}</div>
          <div class="diag-gauge-track">
            <div class="diag-gauge-fill" style="width:${escapeHtml(evalResult.score)}%;"></div>
          </div>
          <div class="mono-label" style="opacity:0.76;">
            ${escapeHtml(evalResult.completionLabel)} · ${escapeHtml(evalResult.progressionLabel)} · HABITS ${escapeHtml(evalResult.habitCount)}/${escapeHtml(evalResult.habitTotal)}
          </div>
        </div>
      </div>

      <div class="diag-two-col">
        <div class="diag-col">
          <span class="mono-tag tag-mint">PASS · 잘한 점 (${evalResult.highlights.length})</span>
          <ul class="diag-list">
            ${evalResult.highlights.length
              ? evalResult.highlights.map((item) => `<li>${escapeHtml(item)}</li>`).join('')
              : '<li>기록된 강점 항목 없음</li>'}
          </ul>
        </div>
        <div class="diag-col">
          <span class="mono-tag tag-coral">CAUTION · 보완/안전 (${evalResult.cautions.length})</span>
          <ul class="diag-list">
            ${evalResult.cautions.length
              ? evalResult.cautions.map((item) => `<li>${escapeHtml(item)}</li>`).join('')
              : '<li>특이 보완 항목 없음</li>'}
          </ul>
        </div>
      </div>

      <div class="pace-strip tone-sky">
        <span class="mono-tag tag-solid">NEXT</span>
        <div><strong>다음 방향성:</strong> ${escapeHtml(evalResult.nextAction)}</div>
      </div>
    </section>
  `;
}

// ============================================================================
// Tab 01: 오늘 — Strict 3-Step Sequential Journey (STEP 01 → STEP 02 → STEP 03)
// ============================================================================
function renderTodayTab() {
  const panel = document.getElementById('panel-today');
  if (!panel) return;

  const analysis = analyzeOverallDirection(state.payload.logs, undefined, state.payload.healthProfile);
  const next = analysis.nextSession;
  const selectedDay = Number(state.form.day) || 1;
  const routine = ROUTINE_MAP[selectedDay] || ROUTINES[0];
  const paceTagClass =
    next.tone === 'danger'
      ? 'tag-pink'
      : next.tone === 'warn'
        ? 'tag-coral'
        : next.tone === 'done'
          ? 'tag-lime'
          : next.tone === 'sky'
            ? 'tag-lilac'
            : 'tag-mint';

  panel.innerHTML = `
    ${state.lastEvaluation ? renderEvaluationSheet(state.lastEvaluation.result, state.lastEvaluation.log) : ''}

    <!-- STEP 01: 지금 할 운동 (Primary Hero Focus) -->
    <section class="glass-slab slab-primary">
      <div class="hero-step-head">
        <div class="slab-bar-title">
          <span class="mono-tag tag-solid">STEP 01</span>
          <h2>지금 할 운동</h2>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="mono-label">C#${escapeHtml(state.form.cycle)}</span>
          <div class="hero-day-switcher" role="group" aria-label="운동 Day 선택">
            ${ROUTINES.map(
              (r) => `<button type="button" class="day-switch-btn ${selectedDay === r.day ? 'active' : ''}" data-select-day="${r.day}">D${r.day}</button>`,
            ).join('')}
          </div>
        </div>
      </div>

      <div class="hero-main-band glass-tint-${escapeHtml(routine.blockColor)}">
        <div class="hero-headline-row">
          <div>
            <div class="hero-cycle-eyebrow">
              ${state.editingLogId ? 'EDITING LOG' : `NEXT UP · CYCLE #${escapeHtml(state.form.cycle)}`} · ${escapeHtml(routine.target)}
            </div>
            <h2 class="hero-title-lg">${escapeHtml(routine.title)}</h2>
            <p class="hero-protocol-sub">단일 케틀벨(1KB) · 무소음 · 기본 40초 수행 / 20초 휴식</p>
          </div>
          <span class="mono-tag ${paceTagClass}">${escapeHtml(next.icon)} · ${escapeHtml(next.title)}</span>
        </div>
        <div class="hero-pace-inline">
          <span class="mono-tag tag-solid">PACE</span>
          <div>${escapeHtml(next.description)}</div>
        </div>
      </div>

      <div class="video-trio">
        <a class="video-card-btn" href="${escapeHtml(routine.mainVideo.url)}" target="_blank" rel="noopener noreferrer">
          <div>
            <div class="video-cell-top" style="margin-bottom:6px;">
              <span class="mono-tag tag-solid">01 본 운동 · ${routine.day === 4 ? '30분' : '20분'}</span>
            </div>
            <div class="video-cell-title">${escapeHtml(routine.mainVideo.title)}</div>
            <div class="video-cell-meta" style="margin-top:4px;">${escapeHtml(routine.mainVideo.meta)}</div>
          </div>
          <div class="video-card-foot">
            <span class="action-cue">영상 열기 ↗</span>
          </div>
        </a>

        <a class="video-card-btn" href="${escapeHtml(routine.coreVideo.url)}" target="_blank" rel="noopener noreferrer">
          <div>
            <div class="video-cell-top" style="margin-bottom:6px;">
              <span class="mono-tag tag-mint">02 연계 코어</span>
            </div>
            <div class="video-cell-title">${escapeHtml(routine.coreVideo.title)}</div>
            <div class="video-cell-meta" style="margin-top:4px;">${escapeHtml(routine.coreVideo.meta)}</div>
          </div>
          <div class="video-card-foot">
            <span class="action-cue">영상 열기 ↗</span>
          </div>
        </a>

        <a class="video-card-btn" href="${escapeHtml(routine.finisherVideo.url)}" target="_blank" rel="noopener noreferrer">
          <div>
            <div class="video-cell-top" style="margin-bottom:6px;">
              <span class="mono-tag tag-cream">03 추가 피니셔 (선택)</span>
            </div>
            <div class="video-cell-title">${escapeHtml(routine.finisherVideo.title)}</div>
            <div class="video-cell-meta" style="margin-top:4px;">${escapeHtml(routine.finisherVideo.meta)}</div>
          </div>
          <div class="video-card-foot">
            <span class="action-cue">영상 열기 ↗</span>
          </div>
        </a>
      </div>

      <details class="brutal-details" style="border-top:1.5px solid var(--border-strong);">
        <summary>안전 &amp; 삼두 보호 체크리스트 (0${routine.points.length})</summary>
        <div class="rules-list" style="border-top:0;">
          ${routine.points
            .map(
              (pt, idx) => `
            <div class="rule-row">
              <div class="rule-idx">0${idx + 1}</div>
              <div class="rule-txt">${escapeHtml(pt)}</div>
            </div>
          `,
            )
            .join('')}
        </div>
      </details>
    </section>

    <!-- STEP 02: 운동 후 5초 기록 (Action Focus) -->
    <section class="glass-slab">
      <div class="slab-bar">
        <div class="slab-bar-title">
          <span class="mono-tag ${state.editingLogId ? 'tag-magenta' : 'tag-solid'}">${state.editingLogId ? 'EDIT' : 'STEP 02'}</span>
          <h2>${state.editingLogId ? '수행 기록 수정' : '운동 후 5초 기록'}</h2>
        </div>
        <span class="mono-label">AUTO EVAL</span>
      </div>

      ${state.editingLogId ? `
        <div class="editing-strip">
          <span>기존 기록 수정 중 · 저장 시 분석 재계산</span>
          <button type="button" class="btn btn-secondary btn-sm" id="cancel-edit-btn">취소</button>
        </div>
      ` : ''}

      <form id="workout-log-form">
        <div class="log-meta-strip">
          <label class="form-cell form-cell-date">
            <span class="cell-label">DATE</span>
            <input type="date" class="brutal-input mono-num" name="date" value="${escapeHtml(state.form.date)}" required />
          </label>
          <label class="form-cell">
            <span class="cell-label">CYCLE #</span>
            <input type="number" class="brutal-input mono-num" name="cycle" min="1" max="999" value="${escapeHtml(state.form.cycle)}" required />
          </label>
          <label class="form-cell">
            <span class="cell-label">DAY</span>
            <select class="brutal-select" name="day" id="form-day-select">
              ${ROUTINES.map(
                (r) => `<option value="${r.day}" ${selectedDay === r.day ? 'selected' : ''}>D${r.day} · ${escapeHtml(r.shortName)}</option>`,
              ).join('')}
            </select>
          </label>
        </div>

        <div class="form-section">
          <div class="form-section-head">
            <span class="mono-label">01 · 완주 수준 (단일 선택)</span>
          </div>
          <div class="choice-strip-3">
            ${COMPLETION_LEVELS.map((c) => {
              const active = state.form.completion === c.id;
              return `
              <button type="button" class="tile-btn ${active ? 'active' : ''}" data-set-completion="${c.id}">
                <span class="tile-btn-text">
                  <strong>${escapeHtml(c.shortLabel)}</strong>
                  <small>${escapeHtml(c.id === 'full_40_20' ? '정속 완주' : c.id === 'paced_30_30' ? '부분 휴식' : '축소 수행')}</small>
                </span>
                <span class="radio-box">${active ? '■' : ''}</span>
              </button>
            `;
            }).join('')}
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-head">
            <span class="mono-label">02 · 연계 루틴 (토글)</span>
          </div>
          <div class="choice-strip-2">
            <button type="button" class="toggle-cell ${state.form.core ? 'active' : ''}" data-toggle-field="core">
              <span>연계 코어 완료</span>
              <span class="check-box">${state.form.core ? 'O' : 'X'}</span>
            </button>
            <button type="button" class="toggle-cell ${state.form.finisher ? 'active' : ''}" data-toggle-field="finisher">
              <span>추가 피니셔 (선택)</span>
              <span class="check-box">${state.form.finisher ? 'O' : 'X'}</span>
            </button>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-head">
            <span class="mono-label">03 · 체감 / 증진 상태 (단일 선택)</span>
          </div>
          <div class="btn-tray btn-tray-4">
            ${PROGRESSION_STATES.map((p) => {
              const active = state.form.progression === p.id;
              return `
              <button type="button" class="tile-btn ${active ? 'active' : ''}" data-set-progression="${p.id}">
                <span class="tile-btn-text">
                  <strong>${escapeHtml(p.shortLabel)}</strong>
                  <small>${escapeHtml(p.hint)}</small>
                </span>
                <span class="radio-box">${active ? '■' : ''}</span>
              </button>
            `;
            }).join('')}
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-head">
            <span class="mono-label">04 · 건강 습관 원탭 (토글)</span>
            <span class="mono-tag ${analysis.healthIntegration.vitaminD.status === 'retest_due' ? 'tag-coral' : analysis.healthIntegration.vitaminD.status === 'maintenance' ? 'tag-success' : analysis.healthIntegration.vitaminD.status === 'correcting' ? 'tag-lime' : ''}">${escapeHtml(analysis.healthIntegration.vitaminD.shortTag)}</span>
          </div>
          <div class="btn-tray btn-tray-4">
            ${DAILY_HABITS.map((h) => {
              const active = Boolean(state.form.habits?.[h.id]);
              return `
                <button type="button" class="toggle-cell ${active ? 'active' : ''}" data-toggle-habit="${h.id}">
                  <span class="toggle-cell-left">
                    <span class="mono-tag">${escapeHtml(h.icon)}</span>
                    <span>${escapeHtml(h.shortLabel)}</span>
                  </span>
                  <span class="check-box">${active ? '✓' : ' '}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-head">
            <span class="mono-label">05 · 한 줄 메모 (선택)</span>
          </div>
          <div style="padding:9px 11px;">
            <input type="text" class="brutal-input-slim" name="memo" placeholder="예: 8~10번 삼두 구간 30/30 조절, 다음 사이클 3초 템포 시도" value="${escapeHtml(state.form.memo)}" />
          </div>
        </div>

        <button type="submit" class="btn-submit-bar">
          ${state.editingLogId ? '수정 저장 & 엔진 재평가 받기 →' : '기록 저장 & 엔진 평가 받기 →'}
        </button>
      </form>
    </section>

    <!-- STEP 03: 4일 순환 현황 요약 (Calmer Secondary Context) -->
    <section class="glass-slab slab-secondary">
      <div class="slab-bar">
        <div class="slab-bar-title">
          <span class="mono-tag">STEP 03</span>
          <h2>4일 순환 현황 (행 클릭 시 위로 이동)</h2>
        </div>
        <span class="mono-label">누적 ${analysis.totalSessions}회 · 40/20 ${analysis.fullRate}% · 평균 ${analysis.avgScore > 0 ? `${analysis.avgScore}점` : '—'}</span>
      </div>
      <div class="table-scroll">
        <table class="matrix-table">
          <thead>
            <tr>
              <th>DAY</th>
              <th>구성</th>
              <th class="cell-center">누적</th>
              <th>최근 추이</th>
              <th>증진 상태</th>
              <th class="cell-right">이동</th>
            </tr>
          </thead>
          <tbody>
            ${ROUTINES.map((r) => {
              const prog = analysis.progressionByDay.find((p) => p.day === r.day);
              const isActive = selectedDay === r.day;
              const durationText = r.day === 4 ? '30분' : '20분';
              return `
                <tr class="day-row ${isActive ? `active-${r.blockColor}` : ''}" data-select-day-jump="${r.day}">
                  <td class="cell-nowrap">
                    <span class="mono-tag ${blockTagClass(r.blockColor)}">D${r.day}</span>
                    <strong style="margin-left:4px;">${escapeHtml(r.shortName)}</strong>
                  </td>
                  <td class="cell-nowrap mono-num">${durationText} · 코어 · 피니셔</td>
                  <td class="cell-center mono-num">${prog ? prog.count : 0}회</td>
                  <td class="cell-nowrap">
                    <div class="streak-bars" title="초록: 정속+여유 / 라일락: 적정·조절 / 코랄: 한계·피로">
                      ${[0, 1, 2, 3]
                        .map((i) => `<span class="streak-seg ${prog?.recentDots?.[i] || ''}"></span>`)
                        .join('')}
                    </div>
                  </td>
                  <td class="cell-nowrap">
                    <span class="mono-tag ${progTagClass(prog?.status)}">${escapeHtml(prog ? prog.label : '기록 없음')}</span>
                  </td>
                  <td class="cell-right cell-nowrap"><span class="row-cue">${isActive ? '선택됨' : '선택 →'}</span></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

// ============================================================================
// Tab 02: 분석 — Conclusion-First Sequential Flow (01 → 02 → 03 → 04 → 05)
// ============================================================================
function renderAnalysisTab() {
  const panel = document.getElementById('panel-analysis');
  if (!panel) return;

  const analysis = analyzeOverallDirection(state.payload.logs, undefined, state.payload.healthProfile);
  const hp = state.payload.healthProfile || { checkupDate: '', values: {} };
  const recentLogs = sortLogsChronologically(state.payload.logs).slice(-12);
  const filledCheckupCount = HEALTH_CHECKPOINT_TEMPLATES.filter((t) => hp.values?.[t.id]?.trim()).length;

  panel.innerHTML = `
    <!-- 01: 결론 & 핵심 요약 (KPI Strip + 3-Step Roadmap Joined) -->
    <section class="glass-slab slab-primary">
      <div class="slab-bar">
        <div class="slab-bar-title">
          <span class="mono-tag tag-solid">01 · SUMMARY</span>
          <h2>결론 &amp; 앞으로의 방향성</h2>
        </div>
        ${analysis.totalSessions === 0
          ? `<button type="button" class="btn btn-secondary btn-sm" id="load-sample-inline-btn">샘플 2사이클 체험</button>`
          : `<span class="mono-label">${analysis.totalSessions} SESSIONS · AVG ${analysis.avgScore}</span>`}
      </div>

      <div class="kpi-strip" style="border-bottom:1.5px solid var(--border-strong);">
        <div class="kpi-cell">
          <span class="kpi-key">총 수행</span>
          <span class="kpi-val">${analysis.totalSessions}회</span>
          <span class="kpi-sub">최근 14일 ${analysis.recent14DaysCount}회</span>
        </div>
        <div class="kpi-cell">
          <span class="kpi-key">완주 사이클</span>
          <span class="kpi-val">${analysis.completedCycles}바퀴</span>
          <span class="kpi-sub">주간 평균 ${analysis.weeklyPace}회</span>
        </div>
        <div class="kpi-cell">
          <span class="kpi-key">40/20 정속률</span>
          <span class="kpi-val">${analysis.fullRate}%</span>
          <span class="kpi-sub">코어 동반 ${analysis.coreRate}%</span>
        </div>
        <div class="kpi-cell">
          <span class="kpi-key">평균 점수</span>
          <span class="kpi-val">${analysis.avgScore > 0 ? `${analysis.avgScore}점` : '—'}</span>
          <span class="kpi-sub">100점 만점 기준</span>
        </div>
      </div>

      <div class="roadmap-strip">
        ${analysis.roadmap
          .map(
            (item, idx) => `
          <div class="roadmap-cell ${idx === 0 ? 'glass-tint-lime' : idx === 1 ? 'glass-tint-lilac' : 'glass-tint-cream'}">
            <span class="mono-label">0${idx + 1} · ${escapeHtml(item.category)}</span>
            <div class="roadmap-title">${escapeHtml(item.title)}</div>
            <div class="roadmap-body">${escapeHtml(item.body)}</div>
          </div>
        `,
          )
          .join('')}
      </div>
    </section>

    <!-- 02: 최근 수행 점수 추이 차트 -->
    <section class="glass-slab">
      <div class="slab-bar">
        <div class="slab-bar-title">
          <span class="mono-tag tag-solid">02 · CHART</span>
          <h2>최근 수행 점수 추이 (최대 12회)</h2>
        </div>
        <span class="mono-label">0–100 SCALE</span>
      </div>

      ${recentLogs.length === 0 ? `
        <div class="empty-cell">
          <strong>표시할 수행 데이터가 없습니다.</strong><br>
          <span style="opacity:0.75;">'01 오늘' 탭에서 첫 기록을 남기거나 위 <strong>샘플 2사이클 체험</strong> 버튼으로 차트와 증진 판정을 확인해 보세요.</span>
        </div>
      ` : `
        <div class="chart-wrap">
          <div class="vbar-frame" role="img" aria-label="최근 운동 점수 막대 차트">
            <div class="vbar-y-axis">
              <span class="vbar-y-label" style="top:0%;">100</span>
              <span class="vbar-y-label" style="top:25%;">75</span>
              <span class="vbar-y-label" style="top:50%;">50</span>
              <span class="vbar-y-label" style="top:75%;">25</span>
              <span class="vbar-y-label" style="top:100%;">0</span>
            </div>
            <div class="vbar-scroll">
              <div class="vbar-inner" style="min-width:${recentLogs.length * 44}px;">
                <div class="vbar-plot">
                  <div class="vbar-gridline" style="bottom:100%;"></div>
                  <div class="vbar-gridline" style="bottom:75%;"></div>
                  <div class="vbar-gridline" style="bottom:50%;"></div>
                  <div class="vbar-gridline" style="bottom:25%;"></div>
                  ${recentLogs
                    .map((log) => {
                      const ev = evaluateSession(log, state.payload.logs);
                      const r = ROUTINE_MAP[Number(log.day)] || ROUTINES[0];
                      return `
                        <div class="vbar-col" title="C#${log.cycle} D${log.day} (${log.date}) · ${ev.score}점">
                          <span class="vbar-val" style="bottom:calc(${ev.score}% + 4px);">${ev.score}</span>
                          <div class="vbar-rect c-${escapeHtml(r.blockColor)}" style="height:${ev.score}%;"></div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
                <div class="vbar-x-row">
                  ${recentLogs
                    .map(
                      (log) => `
                    <div class="vbar-x-cell">
                      <strong>D${log.day}</strong><br>${escapeHtml(shortDateMMdd(log.date))}
                    </div>
                  `,
                    )
                    .join('')}
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="chart-legend">
          ${ROUTINES.map(
            (r) => `<span class="legend-item"><span class="legend-swatch" style="background:var(--block-${r.blockColor});"></span>D${r.day} ${escapeHtml(r.shortName)}</span>`,
          ).join('')}
        </div>
      `}
    </section>

    <!-- 03: Day별 증진 판정 매트릭스 -->
    <section class="glass-slab">
      <div class="slab-bar">
        <div class="slab-bar-title">
          <span class="mono-tag tag-solid">03 · PROGRESSION</span>
          <h2>Day별 자동 증진 판정 매트릭스</h2>
        </div>
        <span class="mono-label">2~3 CYCLE RULE</span>
      </div>
      <div class="table-scroll">
        <table class="matrix-table">
          <thead>
            <tr>
              <th>DAY / 타깃</th>
              <th class="cell-center">누적</th>
              <th>최근 4회 추이</th>
              <th>판정 상태</th>
              <th>코칭 가이드</th>
            </tr>
          </thead>
          <tbody>
            ${analysis.progressionByDay
              .map((item) => {
                const r = ROUTINE_MAP[item.day];
                return `
                  <tr>
                    <td class="cell-nowrap">
                      <span class="mono-tag ${blockTagClass(r.blockColor)}">D${item.day}</span>
                      <strong style="margin-left:4px;">${escapeHtml(r.shortName)}</strong>
                      <span style="opacity:0.7; font-size:11.5px;"> (${escapeHtml(item.target)})</span>
                    </td>
                    <td class="cell-center mono-num">${item.count}회</td>
                    <td class="cell-nowrap">
                      <div class="streak-bars" title="초록: 정속+여유 / 라일락: 적정·조절 / 코랄: 한계·피로">
                        ${[0, 1, 2, 3]
                          .map((i) => `<span class="streak-seg ${item.recentDots[i] || ''}"></span>`)
                          .join('')}
                      </div>
                    </td>
                    <td class="cell-nowrap">
                      <span class="mono-tag ${progTagClass(item.status)}">${escapeHtml(item.label)}</span>
                    </td>
                    <td>${escapeHtml(item.advice)}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-swatch" style="background:var(--semantic-success);"></span>40/20 정속 + 여유</span>
        <span class="legend-item"><span class="legend-swatch" style="background:var(--block-lilac);"></span>적정 / 조절</span>
        <span class="legend-item"><span class="legend-swatch" style="background:var(--block-coral);"></span>국소 한계 / 피로</span>
      </div>
    </section>

    <!-- 04: 4대 건강 습관 실천율 & 상관관계 -->
    <section class="glass-slab">
      <div class="slab-bar">
        <div class="slab-bar-title">
          <span class="mono-tag tag-solid">04 · HABITS</span>
          <h2>4대 건강 습관 실천율 &amp; 상관관계</h2>
        </div>
        <span class="mono-label">ADHERENCE</span>
      </div>
      <div>
        ${analysis.habitRates
          .map(
            (h) => `
          <div class="habit-chart-row">
            <div style="display:flex; align-items:center; gap:6px; min-width:0;">
              <span class="mono-tag">${escapeHtml(h.icon)}</span>
              <strong style="font-size:12px; white-space:nowrap;">${escapeHtml(h.shortLabel)}</strong>
            </div>
            <div class="habit-meter-track">
              <div class="habit-meter-fill ${habitBarClass(h.id)}" style="width:${h.rate}%;"></div>
            </div>
            <div class="mono-num cell-right" style="font-size:12px; font-weight:700;">
              ${h.done}/${h.total} (${h.rate}%)
            </div>
          </div>
        `,
          )
          .join('')}
      </div>
      <div class="pace-strip tone-sky">
        <span class="mono-tag tag-solid">CORR</span>
        <div>${escapeHtml(analysis.correlationInsight)}</div>
      </div>
      ${analysis.healthIntegration.hasBaseline || analysis.healthIntegration.vitaminD.startDate ? `
        <div class="d3-tracker-box">
          <div class="d3-tracker-head">
            <div style="display:flex; align-items:center; gap:6px;">
              <span class="mono-tag tag-solid">D3 PLAN</span>
              <strong style="font-size:12.5px;">${escapeHtml(analysis.healthIntegration.vitaminD.label)}</strong>
            </div>
            <span class="mono-label">${analysis.healthIntegration.vitaminD.retestDate ? `재검 ${escapeHtml(analysis.healthIntegration.vitaminD.retestDate)}` : `${analysis.healthIntegration.vitaminD.progressPct}%`}</span>
          </div>
          <div class="d3-tracker-bar">
            <div class="d3-tracker-fill ${analysis.healthIntegration.vitaminD.status === 'maintenance' ? 'is-maintenance' : analysis.healthIntegration.vitaminD.status === 'retest_due' ? 'is-retest' : ''}" style="width:${analysis.healthIntegration.vitaminD.progressPct}%;"></div>
          </div>
          <div class="small" style="font-size:12px;">${escapeHtml(analysis.healthIntegration.vitaminD.advice)}</div>
        </div>
      ` : ''}
      ${analysis.healthIntegration.highlights.length ? `
        <ul class="checkup-highlights">
          ${analysis.healthIntegration.highlights.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
        </ul>
      ` : ''}
    </section>

    <!-- 05: 비공개 건강검진 체크포인트 (접이식) -->
    <section class="glass-slab slab-secondary">
      <details class="brutal-details">
        <summary>
          05 · 비공개 건강검진 체크포인트
          <span class="mono-label" style="margin-left:auto; margin-right:8px; opacity:0.75;">
            ${filledCheckupCount > 0 ? `${filledCheckupCount}/4 입력됨${hp.checkupDate ? ` · ${escapeHtml(hp.checkupDate)}` : ''}` : '미입력 · 눌러서 입력'}
          </span>
        </summary>
        <form id="health-profile-form">
          <div style="padding:10px 14px; border-bottom:1px solid var(--border-strong); display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; background:var(--glass-surface-subtle);">
            <div style="font-size:12px;">
              개인 의료 수치는 공개 코드에 저장되지 않고 브라우저와 내 GitHub 비공개 저장소에만 기록됩니다.
            </div>
            <label style="display:inline-flex; align-items:center; gap:8px;">
              <span class="mono-label">CHECKUP DATE</span>
              <input type="date" class="brutal-input mono-num" style="width:154px;" name="checkupDate" value="${escapeHtml(hp.checkupDate || '')}" />
            </label>
          </div>

          <div class="table-scroll">
            <table class="matrix-table">
              <thead>
                <tr>
                  <th>관리 항목</th>
                  <th>내 수치 (비공개 입력)</th>
                  <th>목표 방향</th>
                  <th>실천 액션</th>
                </tr>
              </thead>
              <tbody>
                ${HEALTH_CHECKPOINT_TEMPLATES.map(
                  (tpl) => `
                  <tr>
                    <td class="cell-nowrap"><strong>${escapeHtml(tpl.name)}</strong></td>
                    <td style="min-width:190px;">
                      <input
                        type="text"
                        class="brutal-input"
                        name="hp_${escapeHtml(tpl.id)}"
                        placeholder="${escapeHtml(tpl.placeholder)}"
                        value="${escapeHtml(hp.values?.[tpl.id] || '')}"
                      />
                    </td>
                    <td class="cell-nowrap"><span class="mono-tag tag-mint">${escapeHtml(tpl.target)}</span></td>
                    <td>${escapeHtml(tpl.action)}</td>
                  </tr>
                `,
                ).join('')}
              </tbody>
            </table>
          </div>

          <div style="padding:10px 14px; border-top:1px solid var(--border-strong); display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-primary btn-sm">검진 수치 비공개 저장 →</button>
          </div>
        </form>
      </details>
    </section>
  `;
}

// ============================================================================
// Tab 03: 기록 (Filterable Spreadsheet Log Matrix + Mobile Stacked Rows + Master Chart)
// ============================================================================
function renderDrawerContent(log, ev) {
  return `
    <div style="display:flex; flex-direction:column; gap:10px;">
      <div style="font-size:12.5px;"><strong>엔진 요약:</strong> ${escapeHtml(ev.summary)}</div>
      ${log.memo ? `<div style="padding:8px 10px; border:1px solid var(--border-strong); background:var(--glass-surface-subtle); font-size:12px;"><span class="mono-tag" style="margin-right:6px;">MEMO</span>${escapeHtml(log.memo)}</div>` : ''}
      <div class="diag-two-col" style="border:1px solid var(--border-strong);">
        <div class="diag-col">
          <span class="mono-tag tag-mint">PASS</span>
          <ul class="diag-list">${ev.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('') || '<li>—</li>'}</ul>
        </div>
        <div class="diag-col">
          <span class="mono-tag tag-coral">CAUTION</span>
          <ul class="diag-list">${ev.cautions.map((c) => `<li>${escapeHtml(c)}</li>`).join('') || '<li>—</li>'}</ul>
        </div>
      </div>
      <div class="action-strip">
        <button type="button" class="btn btn-secondary btn-sm" data-edit-log="${escapeHtml(log.id)}">수정하기</button>
        <button type="button" class="btn btn-danger btn-sm" data-delete-log="${escapeHtml(log.id)}">삭제</button>
      </div>
    </div>
  `;
}

function renderCheckupReportSection() {
  const hp = state.payload.healthProfile || {};
  const metrics = hp.baselineMetrics && typeof hp.baselineMetrics === 'object' ? hp.baselineMetrics : null;
  const findings = Array.isArray(hp.summaryFindings) ? hp.summaryFindings : [];
  const attentionFindings = findings.filter((f) => f.status !== 'normal');
  const normalFindings = findings.filter((f) => f.status === 'normal');
  const analysis = analyzeOverallDirection(state.payload.logs, undefined, hp);
  const d3 = analysis.healthIntegration.vitaminD;

  const hasReport = Boolean(metrics || findings.length > 0);
  const statusTag = (st) => {
    if (st === 'alert') return '<span class="mono-tag tag-pink">집중 관리</span>';
    if (st === 'warn') return '<span class="mono-tag tag-coral">주의</span>';
    return '<span class="mono-tag tag-mint">정상</span>';
  };

  if (!hasReport) {
    return `
      <section class="glass-slab slab-secondary">
        <div class="slab-bar">
          <div class="slab-bar-title">
            <span class="mono-tag">02 · CHECKUP</span>
            <h2>건강검진 진단 리포트</h2>
          </div>
          <span class="mono-label">PRIVATE</span>
        </div>
        <div class="empty-cell">
          <strong>저장된 건강검진 진단 리포트가 없습니다.</strong><br>
          <span style="opacity:0.78;">'04 동기화'에서 비공개 저장소(<span class="inline-code">kettlebell-data</span>)와 동기화하거나 '02 분석 → 05 비공개 건강검진 체크포인트'에서 직접 입력할 수 있습니다.</span>
        </div>
      </section>
    `;
  }

  return `
    <section class="glass-slab">
      <div class="slab-bar">
        <div class="slab-bar-title">
          <span class="mono-tag tag-solid">02 · CHECKUP</span>
          <h2>건강검진 진단 리포트${hp.checkupDate ? ` (${escapeHtml(hp.checkupDate)})` : ''}</h2>
        </div>
        <span class="mono-label">PRIVATE REPO</span>
      </div>

      ${metrics ? `
        <div class="kpi-strip" style="border-bottom:1px solid var(--hairline);">
          <div class="kpi-cell">
            <span class="kpi-key">체중 → 목표</span>
            <span class="kpi-val kpi-val-sm mono-num">${escapeHtml(metrics.weightKg ?? '—')} → &lt;${escapeHtml(metrics.targetWeightKg ?? '—')}kg</span>
            <span class="kpi-sub">BMI ${escapeHtml(metrics.bmi ?? '—')} · 허리 ${escapeHtml(metrics.waistCm ?? '—')}cm</span>
          </div>
          <div class="kpi-cell">
            <span class="kpi-key">LDL / HDL / TG</span>
            <span class="kpi-val kpi-val-sm mono-num">${escapeHtml(metrics.ldl ?? '—')} / ${escapeHtml(metrics.hdl ?? '—')} / ${escapeHtml(metrics.tg ?? '—')}</span>
            <span class="kpi-sub">총콜레스테롤 ${escapeHtml(metrics.totalChol ?? '—')} mg/dL</span>
          </div>
          <div class="kpi-cell">
            <span class="kpi-key">비타민 D → 목표</span>
            <span class="kpi-val kpi-val-sm mono-num">${escapeHtml(metrics.vitaminD ?? '—')} → ${escapeHtml(metrics.targetVitaminD ?? '30.1')}+</span>
            <span class="kpi-sub">칼슘 ${escapeHtml(metrics.calcium ?? '—')} · e-GFR ${escapeHtml(metrics.egfr ?? '—')} 정상</span>
          </div>
          <div class="kpi-cell">
            <span class="kpi-key">혈압 / 혈당 / 나이</span>
            <span class="kpi-val kpi-val-sm mono-num">${escapeHtml(metrics.bpSys ?? '—')}/${escapeHtml(metrics.bpDia ?? '—')} · ${escapeHtml(metrics.glucose ?? '—')}</span>
            <span class="kpi-sub">HbA1c ${escapeHtml(metrics.hba1c ?? '—')}% · 심뇌혈관 ${escapeHtml(metrics.cardioAge ?? '—')}세</span>
          </div>
        </div>
      ` : ''}

      <!-- Vitamin D3 90-day correction & maintenance tracker -->
      <div class="d3-tracker-box">
        <div class="d3-tracker-head">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <span class="mono-tag tag-solid">VITAMIN D3</span>
            <strong style="font-size:13px;">${escapeHtml(d3.label)}</strong>
          </div>
          <span class="mono-label">
            ${d3.startDate ? `시작 ${escapeHtml(d3.startDate)}${d3.retestDate ? ` · 재검 ${escapeHtml(d3.retestDate)}` : ''}` : '시작일 미지정'}
          </span>
        </div>

        <div class="d3-tracker-bar">
          <div class="d3-tracker-fill ${d3.status === 'maintenance' ? 'is-maintenance' : d3.status === 'retest_due' ? 'is-retest' : ''}" style="width:${d3.progressPct}%;"></div>
        </div>

        <div class="d3-phase-note">
          <strong>복용 기간 가이드:</strong> 1단계 교정기(<strong>4,000~5,000IU × 90일</strong>, 아침·점심 식사 직후) → 내과 25-OH 혈액 재검(<strong>30.1 이상</strong> 확인) → 2단계 유지기(<strong>1,000~2,000IU 꾸준히 유지</strong> · 겨울철 필수, 연 1회 정기검진 추적).
          <br><span style="opacity:0.86;">${escapeHtml(d3.advice)}</span>
        </div>

        <div class="d3-controls">
          <label style="display:inline-flex; align-items:center; gap:6px;">
            <span class="mono-label">시작일</span>
            <input type="date" class="brutal-input mono-num" style="width:152px;" name="d3StartDate" value="${escapeHtml(d3.startDate)}" />
          </label>
          <button type="button" class="btn btn-primary btn-sm" id="start-d3-today-btn">오늘부터 D3 복용 시작</button>
          <button type="button" class="btn btn-secondary btn-sm" id="toggle-d3-phase-btn">
            ${d3.phase === 'maintenance' ? '교정기로 되돌리기' : '재검 완료 → 유지기 전환'}
          </button>
        </div>
      </div>

      ${attentionFindings.length ? `
        <div class="slab-bar" style="border-top:0;">
          <div class="slab-bar-title">
            <span class="mono-tag tag-pink">PRIORITY</span>
            <h2>집중 관리 항목 (${attentionFindings.length})</h2>
          </div>
        </div>
        <div class="table-scroll">
          <table class="matrix-table">
            <thead>
              <tr>
                <th>항목</th>
                <th>검진 수치</th>
                <th>참고/목표</th>
                <th class="cell-center">상태</th>
                <th>실천 액션</th>
              </tr>
            </thead>
            <tbody>
              ${attentionFindings.map((f) => `
                <tr>
                  <td class="cell-nowrap"><strong>${escapeHtml(f.item)}</strong></td>
                  <td class="mono-num cell-nowrap">${escapeHtml(f.value)}</td>
                  <td class="mono-num cell-nowrap">${escapeHtml(f.reference)}</td>
                  <td class="cell-center cell-nowrap">${statusTag(f.status)}</td>
                  <td>${escapeHtml(f.note)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}

      ${normalFindings.length ? `
        <details class="brutal-details" style="border-top:1px solid var(--border-strong);">
          <summary>정상 확인 항목 전체 (${normalFindings.length}개 묶음)</summary>
          <div class="table-scroll">
            <table class="matrix-table">
              <thead>
                <tr>
                  <th>항목</th>
                  <th>결과 요약</th>
                  <th class="cell-center">상태</th>
                  <th>비고</th>
                </tr>
              </thead>
              <tbody>
                ${normalFindings.map((f) => `
                  <tr>
                    <td class="cell-nowrap"><strong>${escapeHtml(f.item)}</strong></td>
                    <td class="mono-num">${escapeHtml(f.value)}</td>
                    <td class="cell-center cell-nowrap">${statusTag(f.status)}</td>
                    <td>${escapeHtml(f.note)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </details>
      ` : ''}
    </section>
  `;
}

function renderHistoryTab() {
  const panel = document.getElementById('panel-history');
  if (!panel) return;

  const sortedDesc = [...sortLogsChronologically(state.payload.logs)].reverse();
  const filtered =
    state.historyFilter === 'all'
      ? sortedDesc
      : sortedDesc.filter((l) => String(l.day) === state.historyFilter);

  const compMap = Object.fromEntries(COMPLETION_LEVELS.map((c) => [c.id, c]));
  const progMap = Object.fromEntries(PROGRESSION_STATES.map((p) => [p.id, p]));

  panel.innerHTML = `
    <section class="glass-slab">
      <div class="slab-bar">
        <div class="slab-bar-title">
          <span class="mono-tag tag-solid">LOGS</span>
          <h2>수행 기록 매트릭스 (${filtered.length}건)</h2>
        </div>
        ${state.payload.logs.some((l) => l.isSample)
          ? `<button type="button" class="btn btn-danger btn-sm" id="clear-samples-btn">샘플 삭제</button>`
          : `<span class="mono-label">CLICK ROW</span>`}
      </div>

      <div class="filter-strip">
        <button type="button" class="filter-cell ${state.historyFilter === 'all' ? 'active' : ''}" data-filter-day="all">ALL</button>
        ${ROUTINES.map(
          (r) => `<button type="button" class="filter-cell ${state.historyFilter === String(r.day) ? 'active' : ''}" data-filter-day="${r.day}">D${r.day} ${escapeHtml(r.shortName)}</button>`,
        ).join('')}
      </div>

      ${filtered.length === 0 ? `
        <div class="empty-cell">
          <strong>표시할 운동 기록이 없습니다.</strong><br>
          <span style="opacity:0.75;">'01 오늘' 탭에서 첫 기록을 남기거나 '04 동기화' 탭에서 샘플 데이터를 불러와 보세요.</span>
        </div>
      ` : `
        <!-- Desktop Spreadsheet Table -->
        <div class="desktop-only table-scroll">
          <table class="matrix-table">
            <thead>
              <tr>
                <th class="cell-center">CYCLE</th>
                <th>DATE</th>
                <th>SESSION</th>
                <th>PACE</th>
                <th class="cell-center">CORE / FIN</th>
                <th>STATE</th>
                <th class="cell-center">HABITS</th>
                <th class="cell-right">SCORE</th>
              </tr>
            </thead>
            <tbody>
              ${filtered
                .map((log) => {
                  const r = ROUTINE_MAP[Number(log.day)] || ROUTINES[0];
                  const comp = compMap[log.completion] || COMPLETION_LEVELS[0];
                  const prog = progMap[log.progression] || PROGRESSION_STATES[1];
                  const ev = evaluateSession(log, state.payload.logs);
                  const expanded = state.expandedLogIds.has(log.id);
                  const habitsDone = DAILY_HABITS.filter((h) => log.habits?.[h.id]).length;

                  return `
                    <tr class="day-row ${expanded ? `active-${r.blockColor}` : ''}" data-toggle-expand="${escapeHtml(log.id)}">
                      <td class="cell-center mono-num"><strong>#${escapeHtml(log.cycle)}</strong></td>
                      <td class="mono-num cell-nowrap">${escapeHtml(log.date)}</td>
                      <td class="cell-nowrap">
                        <span class="mono-tag ${blockTagClass(r.blockColor)}">D${r.day}</span>
                        <strong style="margin-left:4px;">${escapeHtml(r.shortName)}</strong>
                        ${log.isSample ? `<span class="mono-tag tag-cream" style="margin-left:4px;">SAMPLE</span>` : ''}
                      </td>
                      <td class="cell-nowrap">${escapeHtml(comp.shortLabel)}</td>
                      <td class="cell-center mono-num">${log.core ? 'O' : 'X'} / ${log.finisher ? 'O' : 'X'}</td>
                      <td class="cell-nowrap"><span class="mono-tag ${progStateTagClass(log.progression)}">${escapeHtml(prog.shortLabel)}</span></td>
                      <td class="cell-center mono-num">${habitsDone}/4</td>
                      <td class="cell-right cell-nowrap">
                        <span class="mono-tag ${gradeTagClass(ev.gradeTone)}">${ev.score} · ${escapeHtml(ev.grade)}</span>
                        <span class="row-cue" style="margin-left:6px;">${expanded ? '접기 ▴' : '상세 ▾'}</span>
                      </td>
                    </tr>
                    ${expanded ? `<tr class="log-drawer-row"><td colspan="8">${renderDrawerContent(log, ev)}</td></tr>` : ''}
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>

        <!-- Mobile Stacked Structured Rows (Zero Horizontal Overflow) -->
        <div class="mobile-only log-mobile-list">
          ${filtered
            .map((log) => {
              const r = ROUTINE_MAP[Number(log.day)] || ROUTINES[0];
              const comp = compMap[log.completion] || COMPLETION_LEVELS[0];
              const prog = progMap[log.progression] || PROGRESSION_STATES[1];
              const ev = evaluateSession(log, state.payload.logs);
              const expanded = state.expandedLogIds.has(log.id);
              const habitsDone = DAILY_HABITS.filter((h) => log.habits?.[h.id]).length;

              return `
                <div class="log-mobile-card">
                  <div class="log-mobile-head ${expanded ? `glass-tint-${r.blockColor}` : ''}" data-toggle-expand="${escapeHtml(log.id)}">
                    <div style="min-width:0;">
                      <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                        <span class="mono-tag ${blockTagClass(r.blockColor)}">D${r.day}</span>
                        <strong>C#${escapeHtml(log.cycle)} · ${escapeHtml(r.shortName)}</strong>
                        ${log.isSample ? `<span class="mono-tag tag-cream">SAMPLE</span>` : ''}
                      </div>
                      <div class="mono-label" style="margin-top:4px; opacity:0.78;">
                        ${escapeHtml(log.date)} · ${escapeHtml(comp.shortLabel)} · ${escapeHtml(prog.shortLabel)} · H:${habitsDone}/4
                      </div>
                    </div>
                    <span class="mono-tag ${gradeTagClass(ev.gradeTone)}">${ev.score}점</span>
                  </div>
                  ${expanded ? `<div class="log-mobile-body">${renderDrawerContent(log, ev)}</div>` : ''}
                </div>
              `;
            })
            .join('')}
        </div>
      `}
    </section>

    ${renderCheckupReportSection()}

    <!-- Collapsible VER 3.0 Master Routine Chart -->
    <section class="glass-slab slab-secondary">
      <details class="brutal-details">
        <summary>03 · VER 3.0 전체 루틴 기준표 (본 운동 · 코어 · 피니셔)</summary>
        <div>
          <div style="padding:10px 14px; border-bottom:1px solid var(--border-strong); background:var(--tint-cream); font-size:12px;">
            <strong>운용 원칙:</strong> ${escapeHtml(PROGRAM_META.principles)}
          </div>
          <div class="table-scroll">
            <table class="matrix-table">
              <thead>
                <tr>
                  <th>DAY / 타깃</th>
                  <th>본 운동</th>
                  <th>연계 코어</th>
                  <th>추가 피니셔 (선택)</th>
                  <th>핵심 수행 &amp; 안전/삼두 보호 포인트</th>
                </tr>
              </thead>
              <tbody>
                ${ROUTINES.map(
                  (r) => `
                  <tr>
                    <td class="cell-nowrap">
                      <span class="mono-tag ${blockTagClass(r.blockColor)}">D${r.day}</span><br>
                      <strong>${escapeHtml(r.shortName)}</strong><br>
                      <span style="font-size:11px; opacity:0.75;">(${escapeHtml(r.target)})</span>
                    </td>
                    <td>
                      <a class="link-underline" href="${escapeHtml(r.mainVideo.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.mainVideo.title)} ↗</a><br>
                      <span style="font-size:11px; opacity:0.78;">${escapeHtml(r.mainVideo.meta)}</span>
                    </td>
                    <td>
                      <a class="link-underline" href="${escapeHtml(r.coreVideo.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.coreVideo.title)} ↗</a><br>
                      <span style="font-size:11px; opacity:0.78;">${escapeHtml(r.coreVideo.meta)}</span>
                    </td>
                    <td>
                      <a class="link-underline" href="${escapeHtml(r.finisherVideo.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.finisherVideo.title)} ↗</a><br>
                      <span style="font-size:11px; opacity:0.78;">${escapeHtml(r.finisherVideo.meta)}</span>
                    </td>
                    <td>${r.points.map((p, i) => `<strong>0${i + 1}</strong> ${escapeHtml(p)}`).join('<br>')}</td>
                  </tr>
                `,
                ).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </section>
  `;
}

// ============================================================================
// Tab 04: 동기화 (Single-Column Private Repo Only: 01 상태 → 02 설정 → 03 백업/가이드)
// ============================================================================
function renderSyncTab() {
  const panel = document.getElementById('panel-sync');
  if (!panel) return;

  const cfg = state.syncConfig;
  const configured = isSyncConfigured(cfg);
  const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';

  panel.innerHTML = `
    <!-- 01: 동기화 상태 요약 (Read-only info) -->
    <section class="glass-slab slab-primary">
      <div class="slab-bar">
        <div class="slab-bar-title">
          <span class="mono-tag tag-solid">01 · STATUS</span>
          <h2>동기화 상태 요약</h2>
        </div>
        <span class="mono-tag ${configured ? 'tag-success' : ''}">${configured ? 'CONNECTED' : 'LOCAL ONLY'}</span>
      </div>
      <div class="kpi-strip">
        <div class="kpi-cell">
          <span class="kpi-key">STORAGE</span>
          <span class="kpi-val kpi-val-sm">${configured ? 'PRIVATE REPO' : 'LOCAL ONLY'}</span>
          <span class="kpi-sub">토큰은 브라우저에만 보관</span>
        </div>
        <div class="kpi-cell">
          <span class="kpi-key">LAST SYNC</span>
          <span class="kpi-val kpi-val-sm mono-num">${escapeHtml(formatKoreanDateTime(cfg.lastSyncedAt))}</span>
          <span class="kpi-sub">자동 동기화 ${cfg.autoSync ? 'ON' : 'OFF'}</span>
        </div>
        <div class="kpi-cell">
          <span class="kpi-key">TOTAL LOGS</span>
          <span class="kpi-val">${state.payload.logs.length}건</span>
          <span class="kpi-sub">비공개 JSON 저장</span>
        </div>
        <div class="kpi-cell">
          <span class="kpi-key">TARGET</span>
          <span class="kpi-val kpi-val-sm mono-num">${configured ? escapeHtml(`${cfg.owner}/${cfg.repo}`) : '미연결'}</span>
          <span class="kpi-sub">${escapeHtml(cfg.branch || 'main')}</span>
        </div>
      </div>
      ${state.syncError ? `
        <div class="pace-strip tone-danger">
          <span class="mono-tag tag-pink">ERROR</span>
          <div>${escapeHtml(state.syncError)}</div>
        </div>
      ` : ''}
    </section>

    <!-- 02: GitHub 비공개 저장소 설정 -->
    <section class="glass-slab">
      <div class="slab-bar">
        <div class="slab-bar-title">
          <span class="mono-tag tag-solid">02 · CONFIG</span>
          <h2>GitHub 비공개 저장소 설정</h2>
        </div>
        <span class="mono-label">FINE-GRAINED PAT</span>
      </div>

      <form id="sync-config-form">
        <div style="padding:12px 14px; border-bottom:1px solid var(--hairline); background:var(--tray-bg);">
          <label class="field">
            <span class="cell-label">PERSONAL ACCESS TOKEN (PAT) — 입력란</span>
            <input type="password" class="brutal-input mono-num" name="token" placeholder="github_pat_... (Contents: Read & Write)" value="${escapeHtml(cfg.token)}" autocomplete="current-password" />
          </label>
        </div>

        <div class="choice-grid-2x2" style="padding:0; gap:0; border-bottom:1px solid var(--hairline); background:var(--tray-bg);">
          <label class="form-cell">
            <span class="cell-label">OWNER (아이디)</span>
            <input type="text" class="brutal-input mono-num" name="owner" placeholder="kundolee" value="${escapeHtml(cfg.owner || 'kundolee')}" autocomplete="username" />
          </label>
          <label class="form-cell">
            <span class="cell-label">PRIVATE REPO</span>
            <input type="text" class="brutal-input mono-num" name="repo" placeholder="kettlebell-data" value="${escapeHtml(cfg.repo || 'kettlebell-data')}" />
          </label>
          <label class="form-cell" style="border-top:1px solid var(--hairline);">
            <span class="cell-label">BRANCH</span>
            <input type="text" class="brutal-input mono-num" name="branch" value="${escapeHtml(cfg.branch || 'main')}" />
          </label>
          <label class="form-cell" style="border-top:1px solid var(--hairline);">
            <span class="cell-label">FILE PATH</span>
            <input type="text" class="brutal-input mono-num" name="path" value="${escapeHtml(cfg.path || 'data/kettlebell-logs.json')}" />
          </label>
        </div>

        <div style="padding:10px 14px; border-bottom:1px solid var(--hairline); background:var(--tray-bg);">
          <button type="button" class="toggle-cell ${cfg.autoSync ? 'active' : ''}" id="toggle-auto-sync-btn" style="width:100%;">
            <span>기록 저장·수정·삭제 시 자동 동기화</span>
            <span class="check-box">${cfg.autoSync ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <button type="submit" class="btn-submit-bar" ${state.syncStatus === 'syncing' ? 'disabled' : ''}>
          ${state.syncStatus === 'syncing' ? 'SYNCING...' : '설정 저장 & 동기화 테스트 →'}
        </button>
      </form>

      ${configured ? `
        <div style="padding:10px 14px; border-top:1px solid var(--hairline); display:flex; justify-content:flex-end;">
          <button type="button" class="btn btn-secondary btn-sm" id="disconnect-sync-btn">연결 해제</button>
        </div>
      ` : ''}
    </section>

    <!-- 03: 백업 · 샘플 체험 · 테마 · 2분 가이드 -->
    <section class="glass-slab slab-secondary">
      <div class="slab-bar">
        <div class="slab-bar-title">
          <span class="mono-tag">03 · TOOLS</span>
          <h2>백업 · 샘플 체험 · 테마</h2>
        </div>
      </div>
      <div class="slab-body">
        <div class="action-strip">
          <button type="button" class="btn btn-secondary btn-sm" id="export-json-btn">JSON 백업</button>
          <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
            JSON 복원
            <input type="file" id="import-json-input" accept="application/json,.json" hidden />
          </label>
          <button type="button" class="btn btn-secondary btn-sm" id="load-sample-btn">샘플 2사이클 체험</button>
          <button type="button" class="btn btn-secondary btn-sm" id="switch-theme-sync-btn">테마: ${currentTheme === 'dark' ? 'DARK' : 'LIGHT'}</button>
          <button type="button" class="btn btn-danger btn-sm" id="reset-all-btn">로컬 데이터 초기화</button>
        </div>
      </div>
      <details class="brutal-details" style="border-top:1px solid var(--border-strong);">
        <summary>GitHub Pages + Private Repo 설정 가이드</summary>
        <div class="details-content">
          <strong>1. 앱 배포 (GitHub Pages)</strong>
          <ol class="guide-steps">
            <li>앱 코드용 저장소(<span class="inline-code">kettlebell-tracker</span>)에 이 폴더 파일들을 업로드합니다.</li>
            <li><span class="inline-code">Settings → Pages</span>에서 Branch를 <span class="inline-code">main / (root)</span>로 저장하면 HTTPS 주소가 생성됩니다.</li>
            <li>스마트폰 브라우저에서 <strong>홈 화면에 추가</strong>하면 앱처럼 실행됩니다.</li>
          </ol>
          <div class="divider-line"></div>
          <strong>2. 비공개 저장소 토큰 발급</strong>
          <ol class="guide-steps">
            <li>별도 <strong>Private</strong> 저장소(<span class="inline-code">kettlebell-data</span>)를 생성합니다.</li>
            <li><span class="inline-code">Settings → Developer settings → Fine-grained tokens</span>에서 <strong>Only select repositories</strong>로 <span class="inline-code">kettlebell-data</span>만 지정합니다.</li>
            <li><strong>Permissions → + Add permissions → Contents: Read and write</strong>만 허용 후 위 토큰 입력란에 붙여넣습니다.</li>
          </ol>
        </div>
      </details>
    </section>
  `;
}

// ============================================================================
// Event Wiring (Delegated)
// ============================================================================
function bindEvents() {
  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      e.preventDefault();
      switchTab(tabBtn.dataset.tab);
      return;
    }

    if (e.target.closest('#theme-toggle-btn') || e.target.closest('#switch-theme-sync-btn')) {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      if (state.tab === 'sync') renderSyncTab();
      return;
    }

    if (e.target.closest('#dismiss-eval-btn')) {
      state.lastEvaluation = null;
      renderTodayTab();
      return;
    }

    const dayJumpRow = e.target.closest('[data-select-day-jump]');
    if (dayJumpRow) {
      const d = Number(dayJumpRow.dataset.selectDayJump);
      state.form.day = d;
      if (!state.editingLogId) {
        state.form.core = true;
        state.form.finisher = false;
      }
      renderTodayTab();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const dayRow = e.target.closest('[data-select-day]');
    if (dayRow) {
      const d = Number(dayRow.dataset.selectDay);
      state.form.day = d;
      if (!state.editingLogId) {
        state.form.core = true;
        state.form.finisher = false;
      }
      renderTodayTab();
      return;
    }

    const compBtn = e.target.closest('[data-set-completion]');
    if (compBtn) {
      state.form.completion = compBtn.dataset.setCompletion;
      renderTodayTab();
      return;
    }

    const progBtn = e.target.closest('[data-set-progression]');
    if (progBtn) {
      state.form.progression = progBtn.dataset.setProgression;
      renderTodayTab();
      return;
    }

    const toggleFieldBtn = e.target.closest('[data-toggle-field]');
    if (toggleFieldBtn) {
      const field = toggleFieldBtn.dataset.toggleField;
      state.form[field] = !state.form[field];
      renderTodayTab();
      return;
    }

    const habitBtn = e.target.closest('[data-toggle-habit]');
    if (habitBtn) {
      const id = habitBtn.dataset.toggleHabit;
      state.form.habits = { ...state.form.habits, [id]: !state.form.habits?.[id] };
      renderTodayTab();
      return;
    }

    if (e.target.closest('#cancel-edit-btn')) {
      state.editingLogId = null;
      state.form = createDefaultForm();
      renderTodayTab();
      return;
    }

    const filterBtn = e.target.closest('[data-filter-day]');
    if (filterBtn) {
      state.historyFilter = filterBtn.dataset.filterDay;
      renderHistoryTab();
      return;
    }

    const expandTrigger = e.target.closest('[data-toggle-expand]');
    if (expandTrigger) {
      const id = expandTrigger.dataset.toggleExpand;
      if (state.expandedLogIds.has(id)) state.expandedLogIds.delete(id);
      else state.expandedLogIds.add(id);
      renderHistoryTab();
      return;
    }

    const editBtn = e.target.closest('[data-edit-log]');
    if (editBtn) {
      const id = editBtn.dataset.editLog;
      const target = state.payload.logs.find((l) => l.id === id);
      if (!target) return;
      state.editingLogId = target.id;
      state.form = {
        date: target.date,
        cycle: Number(target.cycle || 1),
        day: Number(target.day || 1),
        completion: target.completion || 'full_40_20',
        core: Boolean(target.core),
        finisher: Boolean(target.finisher),
        progression: target.progression || 'optimal',
        habits: {
          hydration: Boolean(target.habits?.hydration),
          vitaminD: Boolean(target.habits?.vitaminD),
          cleanAlcohol: Boolean(target.habits?.cleanAlcohol),
          cleanVape: Boolean(target.habits?.cleanVape),
        },
        memo: target.memo || '',
      };
      switchTab('today');
      return;
    }

    const delBtn = e.target.closest('[data-delete-log]');
    if (delBtn) {
      const id = delBtn.dataset.deleteLog;
      openConfirmModal(
        '기록 삭제',
        '이 운동 기록을 삭제할까요? 동기화가 켜져 있으면 원격 데이터에도 반영됩니다.',
        '삭제',
        () => {
          state.payload.logs = state.payload.logs.filter((l) => l.id !== id);
          state.payload.deletedIds = { ...(state.payload.deletedIds || {}), [id]: new Date().toISOString() };
          state.expandedLogIds.delete(id);
          if (state.lastEvaluation?.log?.id === id) state.lastEvaluation = null;
          persistPayloadAndMaybeSync('LOG DELETED');
          renderAll();
        },
      );
      return;
    }

    if (e.target.closest('#toggle-auto-sync-btn')) {
      state.syncConfig = saveSyncConfig({ ...state.syncConfig, autoSync: !state.syncConfig.autoSync });
      renderSyncTab();
      return;
    }

    if (e.target.closest('#disconnect-sync-btn')) {
      openConfirmModal(
        'GitHub 연결 해제',
        '이 브라우저에 저장된 토큰과 동기화 설정을 지웁니다. 로컬 기록은 유지됩니다.',
        '연결 해제',
        () => {
          state.syncConfig = saveSyncConfig(createDefaultSyncConfig());
          state.syncStatus = 'idle';
          state.syncError = '';
          renderAll();
          showToast('SYNC DISCONNECTED', 'info');
        },
      );
      return;
    }

    if (e.target.closest('#load-sample-btn') || e.target.closest('#load-sample-inline-btn')) {
      const samples = generateSampleLogs();
      const nonSample = state.payload.logs.filter((l) => !l.isSample);
      state.payload.logs = [...nonSample, ...samples];
      persistPayloadAndMaybeSync('SAMPLE 2 CYCLES LOADED');
      state.form = createDefaultForm();
      renderAll();
      if (state.tab !== 'analysis') switchTab('analysis');
      return;
    }

    if (e.target.closest('#clear-samples-btn')) {
      const sampleIds = state.payload.logs.filter((l) => l.isSample).map((l) => l.id);
      const nowIso = new Date().toISOString();
      const deletedIds = { ...(state.payload.deletedIds || {}) };
      sampleIds.forEach((id) => {
        deletedIds[id] = nowIso;
      });
      state.payload.logs = state.payload.logs.filter((l) => !l.isSample);
      state.payload.deletedIds = deletedIds;
      persistPayloadAndMaybeSync('SAMPLES CLEARED');
      state.form = createDefaultForm();
      renderAll();
      return;
    }

    if (e.target.closest('#export-json-btn')) {
      exportPayloadAsJson(state.payload);
      showToast('JSON BACKUP EXPORTED', 'success');
      return;
    }

    if (e.target.closest('#start-d3-today-btn')) {
      const hp = state.payload.healthProfile || {};
      state.payload.healthProfile = {
        ...hp,
        updatedAt: new Date().toISOString(),
        vitaminDPlan: {
          startDate: getLocalDateString(),
          doseIU: Number(hp.vitaminDPlan?.doseIU) > 0 ? Number(hp.vitaminDPlan.doseIU) : 4000,
          targetDays: Number(hp.vitaminDPlan?.targetDays) > 0 ? Number(hp.vitaminDPlan.targetDays) : 90,
          phase: 'correction',
        },
      };
      persistPayloadAndMaybeSync('D3 90-DAY TRACKER STARTED');
      renderAll();
      return;
    }

    if (e.target.closest('#toggle-d3-phase-btn')) {
      const hp = state.payload.healthProfile || {};
      const nextPhase = hp.vitaminDPlan?.phase === 'maintenance' ? 'correction' : 'maintenance';
      state.payload.healthProfile = {
        ...hp,
        updatedAt: new Date().toISOString(),
        vitaminDPlan: {
          startDate: hp.vitaminDPlan?.startDate || '',
          doseIU: Number(hp.vitaminDPlan?.doseIU) > 0 ? Number(hp.vitaminDPlan.doseIU) : 4000,
          targetDays: Number(hp.vitaminDPlan?.targetDays) > 0 ? Number(hp.vitaminDPlan.targetDays) : 90,
          phase: nextPhase,
        },
      };
      persistPayloadAndMaybeSync(nextPhase === 'maintenance' ? 'D3 MAINTENANCE MODE' : 'D3 CORRECTION MODE');
      renderAll();
      return;
    }

    if (e.target.closest('#reset-all-btn')) {
      openConfirmModal(
        '로컬 데이터 전체 초기화',
        '이 브라우저의 운동 기록과 검진 입력값이 모두 삭제됩니다.',
        '초기화',
        () => {
          state.payload = createEmptyPayload();
          state.editingLogId = null;
          state.lastEvaluation = null;
          state.expandedLogIds.clear();
          saveLocalPayload(state.payload);
          state.form = createDefaultForm();
          renderAll();
          showToast('LOCAL DATA RESET', 'info');
        },
      );
      return;
    }

    if (e.target.closest('#confirm-cancel-btn')) {
      closeConfirmModal();
      return;
    }
    if (e.target.closest('#confirm-ok-btn')) {
      const cb = confirmCallback;
      closeConfirmModal();
      if (cb) cb();
      return;
    }
    if (e.target.id === 'confirm-modal') {
      closeConfirmModal();
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.matches('[name="d3StartDate"]')) {
      const hp = state.payload.healthProfile || {};
      state.payload.healthProfile = {
        ...hp,
        updatedAt: new Date().toISOString(),
        vitaminDPlan: {
          startDate: e.target.value || '',
          doseIU: Number(hp.vitaminDPlan?.doseIU) > 0 ? Number(hp.vitaminDPlan.doseIU) : 4000,
          targetDays: Number(hp.vitaminDPlan?.targetDays) > 0 ? Number(hp.vitaminDPlan.targetDays) : 90,
          phase: hp.vitaminDPlan?.phase === 'maintenance' ? 'maintenance' : 'correction',
        },
      };
      persistPayloadAndMaybeSync('D3 START DATE SAVED');
      renderAll();
      return;
    }

    if (e.target.id === 'form-day-select') {
      const d = Number(e.target.value);
      state.form.day = d;
      if (!state.editingLogId) {
        state.form.core = true;
        state.form.finisher = false;
      }
      renderTodayTab();
      return;
    }

    if (e.target.matches('#workout-log-form [name="date"]')) {
      state.form.date = e.target.value;
    } else if (e.target.matches('#workout-log-form [name="cycle"]')) {
      state.form.cycle = Number(e.target.value) || 1;
    }

    if (e.target.id === 'import-json-input') {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          state.payload = mergePayloads(state.payload, parsed);
          persistPayloadAndMaybeSync('JSON BACKUP MERGED');
          state.form = createDefaultForm();
          renderAll();
        } catch {
          showToast('INVALID JSON FILE', 'error');
        }
      };
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.matches('#workout-log-form [name="memo"]')) {
      state.form.memo = e.target.value;
    }
  });

  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'workout-log-form') {
      e.preventDefault();
      const formData = new FormData(e.target);
      const nowIso = new Date().toISOString();
      const existing = state.editingLogId
        ? state.payload.logs.find((l) => l.id === state.editingLogId)
        : null;

      const record = {
        id: existing ? existing.id : makeId(),
        date: String(formData.get('date') || getLocalDateString()),
        cycle: Math.max(1, Number(formData.get('cycle') || state.form.cycle || 1)),
        day: Math.min(4, Math.max(1, Number(formData.get('day') || state.form.day || 1))),
        completion: state.form.completion,
        core: Boolean(state.form.core),
        finisher: Boolean(state.form.finisher),
        progression: state.form.progression,
        habits: { ...state.form.habits },
        memo: String(formData.get('memo') || '').trim(),
        isSample: false,
        createdAt: existing ? existing.createdAt : nowIso,
        updatedAt: nowIso,
      };

      if (existing) {
        state.payload.logs = state.payload.logs.map((l) => (l.id === existing.id ? record : l));
        state.editingLogId = null;
      } else {
        state.payload.logs = [...state.payload.logs, record];
      }

      const evalResult = evaluateSession(record, state.payload.logs);
      state.lastEvaluation = { log: record, result: evalResult };

      persistPayloadAndMaybeSync(existing ? 'LOG UPDATED & RE-EVALUATED' : 'SAVED & EVALUATED');
      state.form = createDefaultForm();
      renderAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (e.target.id === 'health-profile-form') {
      e.preventDefault();
      const fd = new FormData(e.target);
      const values = {};
      HEALTH_CHECKPOINT_TEMPLATES.forEach((tpl) => {
        values[tpl.id] = String(fd.get(`hp_${tpl.id}`) || '').trim();
      });
      const existingHp = state.payload.healthProfile || {};
      state.payload.healthProfile = {
        ...existingHp,
        checkupDate: String(fd.get('checkupDate') || ''),
        updatedAt: new Date().toISOString(),
        values,
      };
      persistPayloadAndMaybeSync('CHECKUP PROFILE SAVED');
      renderAll();
      return;
    }

    if (e.target.id === 'sync-config-form') {
      e.preventDefault();
      const fd = new FormData(e.target);
      const nextCfg = {
        ...state.syncConfig,
        token: String(fd.get('token') || '').trim(),
        owner: String(fd.get('owner') || '').trim(),
        repo: String(fd.get('repo') || '').trim(),
        branch: String(fd.get('branch') || 'main').trim() || 'main',
        path: String(fd.get('path') || 'data/kettlebell-logs.json').trim() || 'data/kettlebell-logs.json',
      };
      state.syncConfig = saveSyncConfig(nextCfg);
      await runSync({ pushIfChanged: true, silent: false });
    }
  });
}

// ============================================================================
// Bootstrap
// ============================================================================
function init() {
  initTheme();
  bindEvents();
  renderAll();

  if (isSyncConfigured(state.syncConfig)) {
    state.syncStatus = 'connected';
    updateSyncBadge();
    runSync({ pushIfChanged: false, silent: true });
  }
}

init();
