const STORAGE_KEY = 'pwa_workout_tracker_v1';

export function getDateKey(offsetDays = 0, baseDate = new Date()) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeNullableInt(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.trunc(n));
}

export function normalizeLogEntry(entry = {}) {
  return {
    id: entry.id ? String(entry.id) : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: String(entry.name || '未設定種目'),
    reps: normalizeNullableInt(entry.reps),
    sets: normalizeNullableInt(entry.sets),
    seconds: normalizeNullableInt(entry.seconds),
    note: String(entry.note || ''),
    done: Boolean(entry.done)
  };
}

export function createDefaultState() {
  return {
    theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    exercises: ['腕立て伏せ', 'ワイドプッシュアップ', 'プランク', '腹筋'],
    checkIns: {},
    logs: {}
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const base = createDefaultState();

    const normalizedLogs = {};
    if (parsed.logs && typeof parsed.logs === 'object') {
      for (const [dateKey, list] of Object.entries(parsed.logs)) {
        if (Array.isArray(list)) {
          normalizedLogs[dateKey] = list.map(normalizeLogEntry);
        }
      }
    }

    return {
      theme: parsed.theme === 'dark' || parsed.theme === 'light' ? parsed.theme : base.theme,
      exercises: Array.isArray(parsed.exercises) && parsed.exercises.length > 0
        ? parsed.exercises.map(String)
        : base.exercises,
      checkIns: parsed.checkIns && typeof parsed.checkIns === 'object' ? parsed.checkIns : {},
      logs: normalizedLogs
    };
  } catch {
    return createDefaultState();
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function calculateStreak(checkIns = {}, baseDate = new Date()) {
  let streak = 0;
  let offset = 0;

  // 今日未チェックインでも、昨日まで連続していれば維持して表示
  if (!checkIns[getDateKey(0, baseDate)]) {
    if (!checkIns[getDateKey(-1, baseDate)]) return 0;
    offset = -1;
  }

  while (checkIns[getDateKey(offset, baseDate)]) {
    streak += 1;
    offset -= 1;
  }
  return streak;
}

export function exportStateJson(state) {
  const payload = {
    version: 3,
    exportedAt: new Date().toISOString(),
    data: state
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `workout-backup-${getDateKey(0)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}