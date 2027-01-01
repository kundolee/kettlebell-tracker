/**
 * 케틀벨 VER 3.0 — 오프라인 우선(localStorage) + GitHub 비공개 저장소/Secret Gist 동기화 어댑터
 */

import { getLocalDateString } from './engine.js';

export const STORAGE_KEYS = {
  payload: 'kb_v3_payload',
  syncConfig: 'kb_v3_sync_config',
  theme: 'kb_v3_theme',
};

const DEFAULT_GIST_FILENAME = 'kettlebell-v3-logs.json';

export function createEmptyPayload() {
  return {
    version: 3,
    updatedAt: new Date().toISOString(),
    logs: [],
    deletedIds: {},
    healthProfile: {
      checkupDate: '',
      updatedAt: '',
      values: {},
    },
  };
}

export function createDefaultSyncConfig() {
  return {
    mode: 'repo', // 'repo' | 'gist'
    token: '',
    owner: 'kundolee',
    repo: 'kettlebell-data',
    branch: 'main',
    path: 'data/kettlebell-logs.json',
    gistId: '',
    gistFilename: DEFAULT_GIST_FILENAME,
    autoSync: true,
    lastSyncedAt: '',
  };
}

/**
 * UTF-8 안전 Base64 인코딩 (한글/이모지 손상 방지)
 * @param {string} str
 * @returns {string}
 */
export function encodeBase64Utf8(str) {
  const bytes = new TextEncoder().encode(String(str ?? ''));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * UTF-8 안전 Base64 디코딩 (GitHub API 줄바꿈 포함 응답 대응)
 * @param {string} b64
 * @returns {string}
 */
export function decodeBase64Utf8(b64) {
  const cleaned = String(b64 ?? '').replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function toTimestamp(iso) {
  const t = Date.parse(iso || '');
  return Number.isFinite(t) ? t : 0;
}

/**
 * 로컬/원격 payload 스마트 병합 (id 기준 최신 updatedAt 선택 + 삭제 tombstone 동기화)
 * @param {Object} local
 * @param {Object} remote
 * @returns {Object}
 */
export function mergePayloads(local, remote) {
  const a = local && typeof local === 'object' ? local : createEmptyPayload();
  const b = remote && typeof remote === 'object' ? remote : createEmptyPayload();

  // Merge deletion tombstones (id -> deletedAt ISO)
  const deletedIds = { ...(a.deletedIds || {}) };
  for (const [id, ts] of Object.entries(b.deletedIds || {})) {
    if (!deletedIds[id] || toTimestamp(ts) > toTimestamp(deletedIds[id])) {
      deletedIds[id] = ts;
    }
  }

  // Merge logs by id
  const logMap = new Map();
  const candidates = [...(a.logs || []), ...(b.logs || [])];
  for (const item of candidates) {
    if (!item || !item.id) continue;
    const prev = logMap.get(item.id);
    if (!prev) {
      logMap.set(item.id, item);
      continue;
    }
    const prevTs = toTimestamp(prev.updatedAt || prev.createdAt);
    const curTs = toTimestamp(item.updatedAt || item.createdAt);
    if (curTs >= prevTs) {
      logMap.set(item.id, item);
    }
  }

  // Apply tombstones so deleted logs stay deleted across devices
  const mergedLogs = [];
  for (const [id, item] of logMap.entries()) {
    const delTs = toTimestamp(deletedIds[id]);
    const itemTs = toTimestamp(item.updatedAt || item.createdAt);
    if (item.deleted) {
      if (!deletedIds[id] || itemTs > delTs) {
        deletedIds[id] = item.updatedAt || new Date().toISOString();
      }
      continue;
    }
    if (delTs && delTs >= itemTs) {
      continue;
    }
    mergedLogs.push(item);
  }

  mergedLogs.sort((x, y) => {
    const d = String(x.date || '').localeCompare(String(y.date || ''));
    if (d !== 0) return d;
    return String(x.createdAt || '').localeCompare(String(y.createdAt || ''));
  });

  // Merge healthProfile by updatedAt
  const hpA = a.healthProfile || { checkupDate: '', updatedAt: '', values: {} };
  const hpB = b.healthProfile || { checkupDate: '', updatedAt: '', values: {} };
  const healthProfile =
    toTimestamp(hpB.updatedAt) > toTimestamp(hpA.updatedAt) ? { ...hpB } : { ...hpA };

  const latestTs = Math.max(toTimestamp(a.updatedAt), toTimestamp(b.updatedAt));
  return {
    version: 3,
    updatedAt: latestTs > 0 ? new Date(latestTs).toISOString() : new Date().toISOString(),
    logs: mergedLogs,
    deletedIds,
    healthProfile,
  };
}

export function loadLocalPayload() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.payload);
    if (!raw) return createEmptyPayload();
    const parsed = JSON.parse(raw);
    return mergePayloads(parsed, createEmptyPayload());
  } catch {
    return createEmptyPayload();
  }
}

export function saveLocalPayload(payload) {
  const normalized = {
    version: 3,
    updatedAt: payload.updatedAt || new Date().toISOString(),
    logs: Array.isArray(payload.logs) ? payload.logs : [],
    deletedIds: payload.deletedIds && typeof payload.deletedIds === 'object' ? payload.deletedIds : {},
    healthProfile: payload.healthProfile || { checkupDate: '', updatedAt: '', values: {} },
  };
  localStorage.setItem(STORAGE_KEYS.payload, JSON.stringify(normalized));
  return normalized;
}

export function loadSyncConfig() {
  const defaults = createDefaultSyncConfig();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.syncConfig);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      owner: parsed.owner?.trim() ? parsed.owner : defaults.owner,
      repo: parsed.repo?.trim() ? parsed.repo : defaults.repo,
      branch: parsed.branch?.trim() ? parsed.branch : defaults.branch,
      path: parsed.path?.trim() ? parsed.path : defaults.path,
    };
  } catch {
    return defaults;
  }
}

export function saveSyncConfig(config) {
  const merged = { ...createDefaultSyncConfig(), ...config };
  localStorage.setItem(STORAGE_KEYS.syncConfig, JSON.stringify(merged));
  return merged;
}

export function isSyncConfigured(config) {
  if (!config || !config.token?.trim()) return false;
  if (config.mode === 'gist') return true;
  return Boolean(config.owner?.trim() && config.repo?.trim() && config.path?.trim());
}

function githubHeaders(token) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function parseGitHubError(res) {
  let msg = `GitHub API 오류 (${res.status})`;
  try {
    const data = await res.json();
    if (data?.message) msg = `${msg}: ${data.message}`;
  } catch {
    // ignore json parse failure
  }
  if (res.status === 401) msg = '토큰이 올바르지 않거나 만료되었습니다. (401)';
  if (res.status === 403) msg = '토큰 권한이 부족합니다. Fine-grained PAT의 Contents(Read & Write) 또는 Classic PAT의 gist 권한을 확인하세요. (403)';
  return new Error(msg);
}

/**
 * Private Repository Contents API 읽기/쓰기
 */
async function pullFromRepo(config) {
  const owner = encodeURIComponent(config.owner.trim());
  const repo = encodeURIComponent(config.repo.trim());
  const filePath = config.path.trim().replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
  const branch = encodeURIComponent((config.branch || 'main').trim());
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}?ref=${branch}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: githubHeaders(config.token),
    cache: 'no-store',
  });

  if (res.status === 404) {
    return { exists: false, sha: null, payload: null };
  }
  if (!res.ok) throw await parseGitHubError(res);

  const data = await res.json();
  const decoded = decodeBase64Utf8(data.content || '');
  return {
    exists: true,
    sha: data.sha || null,
    payload: decoded.trim() ? JSON.parse(decoded) : createEmptyPayload(),
  };
}

async function pushToRepo(config, payload, sha) {
  const owner = encodeURIComponent(config.owner.trim());
  const repo = encodeURIComponent(config.repo.trim());
  const filePath = config.path.trim().replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
  const branch = (config.branch || 'main').trim();
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`;

  const body = {
    message: `sync: kettlebell logs (${getLocalDateString()})`,
    content: encodeBase64Utf8(JSON.stringify(payload, null, 2)),
    branch,
  };
  if (sha) body.sha = sha;

  const res = await fetch(url, {
    method: 'PUT',
    headers: githubHeaders(config.token),
    body: JSON.stringify(body),
  });

  if (res.status === 409) {
    const conflictErr = new Error('CONFLICT_409');
    conflictErr.code = 409;
    throw conflictErr;
  }
  if (!res.ok) throw await parseGitHubError(res);
  return res.json();
}

/**
 * Secret Gist 자동 탐색/읽기/쓰기
 */
async function discoverGistId(config) {
  const filename = config.gistFilename || DEFAULT_GIST_FILENAME;
  const res = await fetch('https://api.github.com/gists?per_page=100', {
    method: 'GET',
    headers: githubHeaders(config.token),
    cache: 'no-store',
  });
  if (!res.ok) throw await parseGitHubError(res);
  const list = await res.json();
  const found = list.find((g) => g.files && Object.prototype.hasOwnProperty.call(g.files, filename));
  return found ? found.id : '';
}

async function pullFromGist(config) {
  const filename = config.gistFilename || DEFAULT_GIST_FILENAME;
  let gistId = config.gistId?.trim() || '';
  if (!gistId) {
    gistId = await discoverGistId(config);
  }
  if (!gistId) {
    return { exists: false, gistId: '', payload: null };
  }

  const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
    method: 'GET',
    headers: githubHeaders(config.token),
    cache: 'no-store',
  });

  if (res.status === 404) {
    return { exists: false, gistId: '', payload: null };
  }
  if (!res.ok) throw await parseGitHubError(res);

  const data = await res.json();
  const fileObj = data.files?.[filename] || Object.values(data.files || {})[0];
  let content = fileObj?.content || '';
  if (fileObj?.truncated && fileObj?.raw_url) {
    const rawRes = await fetch(fileObj.raw_url, { cache: 'no-store' });
    if (rawRes.ok) content = await rawRes.text();
  }

  return {
    exists: true,
    gistId: data.id,
    payload: content.trim() ? JSON.parse(content) : createEmptyPayload(),
  };
}

async function pushToGist(config, payload, existingGistId) {
  const filename = config.gistFilename || DEFAULT_GIST_FILENAME;
  const serialized = JSON.stringify(payload, null, 2);

  if (existingGistId) {
    const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(existingGistId)}`, {
      method: 'PATCH',
      headers: githubHeaders(config.token),
      body: JSON.stringify({
        files: {
          [filename]: { content: serialized },
        },
      }),
    });
    if (!res.ok) throw await parseGitHubError(res);
    const data = await res.json();
    return data.id;
  }

  const res = await fetch('https://api.github.com/gists', {
    method: 'POST',
    headers: githubHeaders(config.token),
    body: JSON.stringify({
      description: '케틀벨 VER 3.0 비공개 운동 기록 (Liquid Glass Web App)',
      public: false,
      files: {
        [filename]: { content: serialized },
      },
    }),
  });
  if (!res.ok) throw await parseGitHubError(res);
  const data = await res.json();
  return data.id;
}

/**
 * 양방향 스마트 동기화 (Pull → Merge → Push, Repo 409 충돌 시 1회 자동 재시도)
 * @param {Object} config
 * @param {Object} localPayload
 * @param {{ pushIfChanged?: boolean }} options
 */
export async function syncWithGitHub(config, localPayload, { pushIfChanged = true } = {}) {
  if (!isSyncConfigured(config)) {
    throw new Error('GitHub 동기화 설정(토큰 및 저장소 정보)을 먼저 입력해 주세요.');
  }

  if (config.mode === 'gist') {
    const remote = await pullFromGist(config);
    const merged = remote.payload ? mergePayloads(localPayload, remote.payload) : { ...localPayload };
    let gistId = remote.gistId || config.gistId || '';

    if (pushIfChanged || !remote.exists) {
      merged.updatedAt = new Date().toISOString();
      gistId = await pushToGist(config, merged, gistId);
    }

    const updatedConfig = saveSyncConfig({
      ...config,
      gistId,
      lastSyncedAt: new Date().toISOString(),
    });
    saveLocalPayload(merged);
    return {
      payload: merged,
      config: updatedConfig,
      created: !remote.exists,
      mode: 'gist',
    };
  }

  // Default: Private Repository Contents API
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const remote = await pullFromRepo(config);
    const merged = remote.payload ? mergePayloads(localPayload, remote.payload) : { ...localPayload };

    if (!pushIfChanged && remote.exists) {
      const updatedConfig = saveSyncConfig({
        ...config,
        lastSyncedAt: new Date().toISOString(),
      });
      saveLocalPayload(merged);
      return { payload: merged, config: updatedConfig, created: false, mode: 'repo' };
    }

    try {
      merged.updatedAt = new Date().toISOString();
      await pushToRepo(config, merged, remote.sha);
      const updatedConfig = saveSyncConfig({
        ...config,
        lastSyncedAt: new Date().toISOString(),
      });
      saveLocalPayload(merged);
      return {
        payload: merged,
        config: updatedConfig,
        created: !remote.exists,
        mode: 'repo',
      };
    } catch (err) {
      if (err?.code === 409 && attempt === 0) {
        continue;
      }
      throw err;
    }
  }
  throw new Error('원격 파일 충돌이 반복되었습니다. 잠시 후 다시 시도해 주세요.');
}

/**
 * JSON 파일 다운로드 백업
 */
export function exportPayloadAsJson(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kettlebell-v3-backup-${getLocalDateString()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * 엔진 체험용 샘플 다중 사이클 기록 생성 (실제 데이터와 구분되도록 isSample 표시)
 */
export function generateSampleLogs(todayStr = getLocalDateString()) {
  const shiftDate = (daysAgo) => {
    const [y, m, d] = todayStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
    dt.setDate(dt.getDate() - daysAgo);
    return getLocalDateString(dt);
  };
  const nowIso = new Date().toISOString();

  return [
    {
      id: 'sample-c1-d1',
      date: shiftDate(12),
      cycle: 1,
      day: 1,
      completion: 'full_40_20',
      core: true,
      finisher: false,
      progression: 'optimal',
      habits: { hydration: true, vitaminD: true, cleanAlcohol: true, cleanVape: true },
      memo: '[샘플] 로우 자극 안정적, 매트 충격 제어 양호',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'sample-c1-d2',
      date: shiftDate(11),
      cycle: 1,
      day: 2,
      completion: 'paced_30_30',
      core: true,
      finisher: false,
      progression: 'local_limit',
      habits: { hydration: true, vitaminD: true, cleanAlcohol: true, cleanVape: false },
      memo: '[샘플] 8~10번 삼두 구간 30/30으로 끊어서 완주',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'sample-c1-d3',
      date: shiftDate(9),
      cycle: 1,
      day: 3,
      completion: 'full_40_20',
      core: true,
      finisher: false,
      progression: 'ready_up',
      habits: { hydration: true, vitaminD: true, cleanAlcohol: true, cleanVape: true },
      memo: '[샘플] 싱글레그 RDL 밸런스 개선',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'sample-c1-d4',
      date: shiftDate(8),
      cycle: 1,
      day: 4,
      completion: 'full_40_20',
      core: false,
      finisher: true,
      progression: 'optimal',
      habits: { hydration: true, vitaminD: false, cleanAlcohol: false, cleanVape: true },
      memo: '[샘플] 전신 후 팔 피니셔까지 완료',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'sample-c2-d1',
      date: shiftDate(5),
      cycle: 2,
      day: 1,
      completion: 'full_40_20',
      core: true,
      finisher: false,
      progression: 'ready_up',
      habits: { hydration: true, vitaminD: true, cleanAlcohol: true, cleanVape: true },
      memo: '[샘플] 호흡 여유 있음',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'sample-c2-d2',
      date: shiftDate(4),
      cycle: 2,
      day: 2,
      completion: 'paced_30_30',
      core: true,
      finisher: false,
      progression: 'local_limit',
      habits: { hydration: false, vitaminD: true, cleanAlcohol: false, cleanVape: false },
      memo: '[샘플] 삼두 피로 누적, 플랭크 데드버그로 치환',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'sample-c2-d3',
      date: shiftDate(2),
      cycle: 2,
      day: 3,
      completion: 'full_40_20',
      core: true,
      finisher: false,
      progression: 'ready_up',
      habits: { hydration: true, vitaminD: true, cleanAlcohol: true, cleanVape: true },
      memo: '[샘플] 하체 2사이클 연속 여유!',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'sample-c2-d4',
      date: shiftDate(1),
      cycle: 2,
      day: 4,
      completion: 'full_40_20',
      core: false,
      finisher: false,
      progression: 'ready_up',
      habits: { hydration: true, vitaminD: true, cleanAlcohol: true, cleanVape: true },
      memo: '[샘플] 3라운드 자세 유지 안정적',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}
