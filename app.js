import {
  getDateKey,
  normalizeNullableInt,
  normalizeLogEntry,
  loadState,
  saveState,
  exportStateJson
} from './storage.js?v=20261230b';

let state = loadState();
let currentTab = 'home';
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let selectedDateKey = getDateKey(0);

const el = {
  themeToggle: document.getElementById('themeToggle'),
  navTabs: [...document.querySelectorAll('.nav-tab')],
  panels: {
    home: document.getElementById('panel-home'),
    record: document.getElementById('panel-record'),
    calendar: document.getElementById('panel-calendar')
  },
  todayLabel: document.getElementById('todayLabel'),
  checkinStatus: document.getElementById('checkinStatus'),
  checkinBtn: document.getElementById('checkinBtn'),
  checkinMemo: document.getElementById('checkinMemo'),
  yesterdayDate: document.getElementById('yesterdayDate'),
  yesterdaySummary: document.getElementById('yesterdaySummary'),
  recordDate: document.getElementById('recordDate'),
  exerciseSelect: document.getElementById('exerciseSelect'),
  newExerciseInput: document.getElementById('newExerciseInput'),
  addExerciseBtn: document.getElementById('addExerciseBtn'),
  repsInput: document.getElementById('repsInput'),
  setsInput: document.getElementById('setsInput'),
  secondsInput: document.getElementById('secondsInput'),
  noteInput: document.getElementById('noteInput'),
  logForm: document.getElementById('logForm'),
  recordLogs: document.getElementById('recordLogs'),
  calTitle: document.getElementById('calTitle'),
  prevMonthBtn: document.getElementById('prevMonthBtn'),
  nextMonthBtn: document.getElementById('nextMonthBtn'),
  calGrid: document.getElementById('calGrid'),
  selectedDayTitle: document.getElementById('selectedDayTitle'),
  selectedDayDetail: document.getElementById('selectedDayDetail'),
  exportBtn: document.getElementById('exportBtn'),
  importBtn: document.getElementById('importBtn'),
  importFile: document.getElementById('importFile')
};

function formatMetricLabel(value, unit) {
  return value === null || value === undefined ? `未入力(null)` : `${value}${unit}`;
}

function formatEntrySummary(entry) {
  const parts = [
    formatMetricLabel(entry.reps, '回'),
    formatMetricLabel(entry.sets, 'セット'),
    formatMetricLabel(entry.seconds, '秒')
  ];
  if (entry.note) parts.push(escapeHtml(entry.note));
  return parts.join(' ／ ');
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  el.themeToggle.textContent = state.theme === 'dark' ? '☀️ ライト' : '🌙 ダーク';
  const meta = document.getElementById('themeColorMeta');
  if (meta) meta.content = state.theme === 'dark' ? '#0f172a' : '#2563eb';
}

function switchTab(tab) {
  currentTab = tab;
  el.navTabs.forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
  Object.entries(el.panels).forEach(([key, panel]) => {
    panel.classList.toggle('active', key === tab);
  });
  renderAll();
}

function renderExerciseSelect() {
  const prev = el.exerciseSelect.value;
  el.exerciseSelect.innerHTML = '';
  state.exercises.forEach(name => {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    el.exerciseSelect.appendChild(opt);
  });
  if (state.exercises.includes(prev)) el.exerciseSelect.value = prev;
}

function renderLogsInto(targetEl, dateKey) {
  const list = state.logs[dateKey] || [];
  targetEl.innerHTML = '';
  if (list.length === 0) {
    targetEl.innerHTML = '<li class="muted">筋トレ記録はありません</li>';
    return;
  }
  list.forEach(rawEntry => {
    const entry = normalizeLogEntry(rawEntry);
    const li = document.createElement('li');
    li.className = 'log-item';
    li.innerHTML = `
      <div>
        <div class="log-main">${escapeHtml(entry.name)}</div>
        <div class="log-sub">${formatEntrySummary(entry)}</div>
      </div>
      <button type="button" class="btn btn-danger" data-id="${entry.id}">削除</button>
    `;
    li.querySelector('button').addEventListener('click', () => {
      state.logs[dateKey] = (state.logs[dateKey] || []).filter(x => x.id !== entry.id);
      if (state.logs[dateKey].length === 0) delete state.logs[dateKey];
      saveState(state);
      renderAll();
    });
    targetEl.appendChild(li);
  });
}

function renderHome() {
  const todayKey = getDateKey(0);
  const yesterdayKey = getDateKey(-1);

  el.todayLabel.textContent = todayKey;
  const todayCheck = state.checkIns[todayKey];
  if (todayCheck) {
    el.checkinStatus.textContent = 'チェックイン済み';
    el.checkinStatus.className = 'badge badge-ok';
    el.checkinBtn.textContent = 'チェックイン解除';
  } else {
    el.checkinStatus.textContent = '未チェックイン';
    el.checkinStatus.className = 'badge';
    el.checkinBtn.textContent = '今日チェックインする';
  }
  el.checkinMemo.value = todayCheck?.memo || '';

  el.yesterdayDate.textContent = yesterdayKey;
  const yLogs = (state.logs[yesterdayKey] || []).map(normalizeLogEntry);
  const yCheck = state.checkIns[yesterdayKey];

  if (yLogs.length === 0) {
    el.yesterdaySummary.innerHTML = `
      <p class="muted">${yCheck ? 'チェックインあり・' : ''}昨日の筋トレ記録はありません。</p>
    `;
  } else {
    const totalSets = yLogs.reduce((sum, x) => sum + (x.sets ?? 0), 0);
    const totalReps = yLogs.reduce((sum, x) => sum + ((x.reps ?? 0) * (x.sets ?? 0)), 0);
    const totalSeconds = yLogs.reduce((sum, x) => sum + (x.seconds ?? 0), 0);
    el.yesterdaySummary.innerHTML = `
      <div class="row" style="margin-bottom:8px;">
        <span class="badge">${yLogs.length}種目</span>
        <span class="badge">合計 ${totalSets}セット</span>
        <span class="badge">延べ ${totalReps}回</span>
        <span class="badge">合計 ${totalSeconds}秒</span>
        ${yCheck ? '<span class="badge badge-ok">チェックイン済</span>' : ''}
      </div>
      <ul class="log-list">
        ${yLogs.map(x => `
          <li class="log-item">
            <div>
              <div class="log-main">${escapeHtml(x.name)}</div>
              <div class="log-sub">${formatEntrySummary(x)}</div>
            </div>
          </li>
        `).join('')}
      </ul>
    `;
  }
}

function renderRecord() {
  if (!el.recordDate.value) el.recordDate.value = getDateKey(0);
  renderExerciseSelect();
  renderLogsInto(el.recordLogs, el.recordDate.value);
}

function renderCalendar() {
  el.calTitle.textContent = `${calYear}年 ${calMonth + 1}月`;
  el.calGrid.innerHTML = '';

  const dows = ['日', '月', '火', '水', '木', '金', '土'];
  dows.forEach(d => {
    const div = document.createElement('div');
    div.className = 'cal-dow';
    div.textContent = d;
    el.calGrid.appendChild(div);
  });

  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const lastDate = new Date(calYear, calMonth + 1, 0).getDate();

  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement('div');
    empty.className = 'cal-day empty';
    el.calGrid.appendChild(empty);
  }

  for (let day = 1; day <= lastDate; day++) {
    const key = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const hasCheck = !!state.checkIns[key];
    const logs = state.logs[key] || [];

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = [
      'cal-day',
      hasCheck ? 'has-checkin' : '',
      key === selectedDateKey ? 'selected' : ''
    ].filter(Boolean).join(' ');

    btn.innerHTML = `
      <span>${day}</span>
      <span class="cal-dots">${logs.length > 0 ? '<span class="dot"></span>' : ''}</span>
    `;
    btn.addEventListener('click', () => {
      selectedDateKey = key;
      renderCalendar();
    });
    el.calGrid.appendChild(btn);
  }

  el.selectedDayTitle.textContent = `${selectedDateKey} の記録`;
  const check = state.checkIns[selectedDateKey];
  const logs = (state.logs[selectedDateKey] || []).map(normalizeLogEntry);
  el.selectedDayDetail.innerHTML = `
    <p class="muted">
      チェックイン: ${check ? '済み' : 'なし'}
      ${check?.memo ? `（メモ: ${escapeHtml(check.memo)}）` : ''}
    </p>
    <ul class="log-list" id="calDayLogs"></ul>
  `;
  const calLogsEl = document.getElementById('calDayLogs');
  if (logs.length === 0) {
    calLogsEl.innerHTML = '<li class="muted">この日の筋トレ記録はありません</li>';
  } else {
    logs.forEach(x => {
      const li = document.createElement('li');
      li.className = 'log-item';
      li.innerHTML = `
        <div>
          <div class="log-main">${escapeHtml(x.name)}</div>
          <div class="log-sub">${formatEntrySummary(x)}</div>
        </div>
      `;
      calLogsEl.appendChild(li);
    });
  }
}

function renderAll() {
  applyTheme();
  renderHome();
  renderRecord();
  renderCalendar();
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

el.themeToggle.addEventListener('click', () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  saveState(state);
  applyTheme();
});

el.navTabs.forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

el.checkinBtn.addEventListener('click', () => {
  const todayKey = getDateKey(0);
  if (state.checkIns[todayKey]) {
    delete state.checkIns[todayKey];
  } else {
    state.checkIns[todayKey] = {
      checkedAt: new Date().toISOString(),
      memo: el.checkinMemo.value.trim()
    };
  }
  saveState(state);
  renderAll();
});

el.checkinMemo.addEventListener('change', () => {
  const todayKey = getDateKey(0);
  if (state.checkIns[todayKey]) {
    state.checkIns[todayKey].memo = el.checkinMemo.value.trim();
    saveState(state);
  }
});

el.addExerciseBtn.addEventListener('click', () => {
  const name = el.newExerciseInput.value.trim();
  if (!name) return;
  if (!state.exercises.includes(name)) {
    state.exercises.push(name);
    saveState(state);
  }
  el.newExerciseInput.value = '';
  renderExerciseSelect();
  el.exerciseSelect.value = name;
});

el.recordDate.addEventListener('change', () => {
  renderLogsInto(el.recordLogs, el.recordDate.value);
});

el.logForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const dateKey = el.recordDate.value || getDateKey(0);
  const name = el.exerciseSelect.value;
  const reps = normalizeNullableInt(el.repsInput.value);
  const sets = normalizeNullableInt(el.setsInput.value);
  const seconds = normalizeNullableInt(el.secondsInput.value);
  const note = el.noteInput.value.trim();

  if (!state.logs[dateKey]) state.logs[dateKey] = [];
  state.logs[dateKey].push(normalizeLogEntry({
    name,
    reps,
    sets,
    seconds,
    note
  }));

  el.repsInput.value = '';
  el.setsInput.value = '';
  el.secondsInput.value = '';
  el.noteInput.value = '';
  saveState(state);
  renderAll();
});

el.prevMonthBtn.addEventListener('click', () => {
  calMonth -= 1;
  if (calMonth < 0) { calMonth = 11; calYear -= 1; }
  renderCalendar();
});

el.nextMonthBtn.addEventListener('click', () => {
  calMonth += 1;
  if (calMonth > 11) { calMonth = 0; calYear += 1; }
  renderCalendar();
});

el.exportBtn.addEventListener('click', () => exportStateJson(state));

el.importBtn.addEventListener('click', () => {
  el.importFile.value = '';
  el.importFile.click();
});

el.importFile.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const incoming = parsed.data || parsed;
    if (!incoming.logs || !incoming.checkIns) throw new Error('invalid');
    if (!confirm('現在の筋トレ記録・チェックインをJSONで上書きしますか？')) return;

    const normalizedLogs = {};
    for (const [dateKey, list] of Object.entries(incoming.logs)) {
      if (Array.isArray(list)) normalizedLogs[dateKey] = list.map(normalizeLogEntry);
    }

    state = {
      theme: incoming.theme === 'dark' ? 'dark' : 'light',
      exercises: Array.isArray(incoming.exercises) && incoming.exercises.length ? incoming.exercises : state.exercises,
      checkIns: incoming.checkIns,
      logs: normalizedLogs
    };
    saveState(state);
    renderAll();
    alert('読み込みました。');
  } catch {
    alert('JSONの読み込みに失敗しました。');
  }
});

el.recordDate.value = getDateKey(0);
renderAll();