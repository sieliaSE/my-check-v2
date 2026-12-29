const STORAGE_KEY = 'pwa_workout_tracker_v1';

export function getDateKey(offsetDays = 0, baseDate = new Date()) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDefaultState() {
  return {
    theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    exercises: ['腕立て伏せ', 'ワイドプッシュアップ', 'プランク', '腹筋'],
    checkIns: {}, // { '2026-12-29': { checkedAt: '2026-12-29T21:00:00.000Z', memo: '' } }
    logs: {}      // { '2026-12-29': [ { id, name, reps, sets, note } ] }
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const base = createDefaultState();
    return {
      theme: parsed.theme === 'dark' || parsed.theme === 'light' ? parsed.theme : base.theme,
      exercises: Array.isArray(parsed.exercises) && parsed.exercises.length > 0
        ? parsed.exercises.map(String)
        : base.exercises,
      checkIns: parsed.checkIns && typeof parsed.checkIns === 'object' ? parsed.checkIns : {},
      logs: parsed.logs && typeof parsed.logs === 'object' ? parsed.logs : {}
    };
  } catch {
    return createDefaultState();
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function exportStateJson(state) {
  const payload = {
    version: 1,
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