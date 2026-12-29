import {
  getDateKey,
  normalizeNullableInt,
  normalizeLogEntry,
  loadState,
  saveState,
  calculateStreak,
  exportStateJson
} from './storage.js?v=20261230c';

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
  streakCount: document.getElementById('streakCount'),
  todayDateBadge: document.getElementById('todayDateBadge'),
  checkinCard: document.getElementById('checkinCard'),
  checkinStatus: document.getElementById('checkinStatus'),
  checkinBtn: document.getElementById('checkinBtn'),
  checkinMemo: document.getElementById('checkinMemo'),
  todoProgressBadge: document.getElementById('todoProgressBadge'),
  todoSummary: document.getElementById('todoSummary'),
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
  return value === null || value === undefined ? '未入力(null)' : `${value}${unit}`;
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

function toggleDone(dateKey, entryId) {
  const list = state.logs[dateKey] || [];
  state.logs[dateKey] = list.map(raw => {
    const item = normalizeLogEntry(raw);
    return item.id === entryId ? { ...item, done: !item.done } : item;
  });
  saveState(state);
  renderAll();
}

function renderLogsInto(targetEl, dateKey, { allowDelete = true } = {}) {
  const list = (state.logs[dateKey] || []).map(normalizeLogEntry);
  targetEl.innerHTML = '';
  if (list.length === 0) {
    targetEl.innerHTML = '<li class="muted">項目はありません</li>';
    return;
  }

  list.forEach(entry => {
    const li = document.createElement('li');
    li.className = `log-item ${entry.done ? 'done' : ''}`;
    li.innerHTML = `
      <div class="log-left">
        <button type="button" class="btn-x ${entry.done ? 'is-done' : ''}" title="完了切替">✕</button>
        <div>
          <div class="log-main">${escapeHtml(entry.name)} ${entry.done ? '<span class="badge badge-ok">完了</span>' : ''}</div>
          <div class="log-sub">${formatEntrySummary(entry)}</div>
        </div>
      </div>
      ${allowDelete ? '<button type="button" class="btn btn-danger">削除</button>' : ''}
    `;

    li.querySelector('.btn-x').addEventListener('click', () => toggleDone(dateKey, entry.id));

    if (allowDelete) {
      li.querySelector('.btn-danger').addEventListener('click', () => {
        state.logs[dateKey] = (state.logs[dateKey] || []).filter(x => x.id !== entry.id);
        if (state.logs[dateKey].length === 0) delete state.logs[dateKey];
        saveState(state);
        renderAll();
      });
    }
    targetEl.appendChild(li);
  });
}

function getHomeTodoItems(todayKey, yesterdayKey) {
  const todayLogs = (state.logs[todayKey] || []).map(normalizeLogEntry);
  if (todayLogs.length > 0) {
    return { sourceKey: todayKey, items: todayLogs };
  }
  const yesterdayLogs = (state.logs[yesterdayKey] || []).map(normalizeLogEntry);
  return { sourceKey: yesterdayKey, items: yesterdayLogs };
}

function renderHome() {
  const todayKey = getDateKey(0);
  const yesterdayKey = getDateKey(-1);

  el.todayDateBadge.textContent = todayKey;
  el.streakCount.textContent = String(calculateStreak(state.checkIns));

  // チェックインはその日1回だけ表示（押したら次の日まで非表示）
  const todayCheck = state.checkIns[todayKey];
  if (todayCheck) {
    el.checkinCard.style.display = 'none';
  } else {
    el.checkinCard.style.display = '';
    el.checkinStatus.textContent = '未チェックイン';
    el.checkinStatus.className = 'badge';
  }

  // やること一覧（今日の記録があれば今日、なければ前日のメニューを表示し、✕で完了切替）
  const { sourceKey, items } = getHomeTodoItems(todayKey, yesterdayKey);
  const doneCount = items.filter(x => x.done).length;
  el.todoProgressBadge.textContent = `${doneCount} / ${items.length} 完了`;

  if (items.length === 0) {
    el.todoSummary.innerHTML = '<p class="muted">やること一覧はまだありません。「記録」タブから追加してください。</p>';
    return;
  }

  el.todoSummary.innerHTML = '<ul class="log-list" id="homeTodoList"></ul>';
  const ul = document.getElementById('homeTodoList');
  items.forEach(entry => {
    const li = document.createElement('li');
    li.className = `log-item ${entry.done ? 'done' : ''}`;
    li.innerHTML = `
      <div class="log-left">
        <button type="button" class="btn-x ${entry.done ? 'is-done' : ''}" title="完了切替">✕</button>
        <div>
          <div class="log-main">${escapeHtml(entry.name)} ${entry.done ? '<span class="badge badge-ok">完了</span>' : ''}</div>
          <div class="log-sub">${formatEntrySummary(entry)}</div>
        </div>
      </div>
    `;
    li.querySelector('.btn-x').addEventListener('click', () => {
      // 前日リストから完了を付けた場合は、今日のリストへコピーして完了状態を保持
      if (sourceKey !== todayKey) {
        const copied = items.map(item => (
          item.id === entry.id
            ? { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, done: true }
            : { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, done: false }
        ));
        state.logs[todayKey] = copied;
        saveState(state);
        renderAll();
        return;
      }
      toggleDone(todayKey, entry.id);
    });
    ul.appendChild(li);
  });
}

function renderRecord() {
  if (!el.recordDate.value) el.recordDate.value = getDateKey(0);
  renderExerciseSelect();
  renderLogsInto(el.recordLogs, el.recordDate.value, { allowDelete: true });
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
  el.selectedDayDetail.innerHTML = `
    <p class="muted">
      チェックイン: ${check ? '済み' : 'なし'}
      ${check?.memo ? `（メモ: ${escapeHtml(check.memo)}）` : ''}
    </p>
    <ul class="log-list" id="calDayLogs"></ul>
  `;
  renderLogsInto(document.getElementById('calDayLogs'), selectedDateKey, { allowDelete: false });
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
  state.checkIns[todayKey] = {
    checkedAt: new Date().toISOString(),
    memo: el.checkinMemo.value.trim()
  };
  saveState(state);
  renderAll();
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
  renderLogsInto(el.recordLogs, el.recordDate.value, { allowDelete: true });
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
    note,
    done: false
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