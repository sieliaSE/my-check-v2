import {
  getDateKey,
  getWeekdayIndex,
  getWeekdayLabel,
  normalizeNullableInt,
  normalizeLogEntry,
  createEmptyWeekdayPlans,
  loadState,
  saveState,
  calculateStreak,
  exportStateJson
} from './storage.js?v=20261230d';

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
  todayWeekdayLabel: document.getElementById('todayWeekdayLabel'),
  applyWeekdayToTodayBtn: document.getElementById('applyWeekdayToTodayBtn'),
  todayWeekdaySummary: document.getElementById('todayWeekdaySummary'),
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
  weekdaySelect: document.getElementById('weekdaySelect'),
  saveWeekdayFromDateBtn: document.getElementById('saveWeekdayFromDateBtn'),
  addWeekdayItemBtn: document.getElementById('addWeekdayItemBtn'),
  weekdayLogs: document.getElementById('weekdayLogs'),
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

function cloneEntryForToday(rawEntry) {
  const item = normalizeLogEntry(rawEntry);
  return {
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    done: false
  };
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

function renderWeekdayLogs() {
  const weekday = Number(el.weekdaySelect.value);
  const list = (state.weekdayPlans?.[weekday] || []).map(normalizeLogEntry);
  el.weekdayLogs.innerHTML = '';

  if (list.length === 0) {
    el.weekdayLogs.innerHTML = '<li class="muted">この曜日の保存内容はありません</li>';
    return;
  }

  list.forEach(entry => {
    const li = document.createElement('li');
    li.className = 'log-item';
    li.innerHTML = `
      <div>
        <div class="log-main">${escapeHtml(entry.name)}</div>
        <div class="log-sub">${formatEntrySummary(entry)}</div>
      </div>
      <button type="button" class="btn btn-danger">削除</button>
    `;
    li.querySelector('.btn-danger').addEventListener('click', () => {
      state.weekdayPlans[weekday] = (state.weekdayPlans[weekday] || []).filter(x => x.id !== entry.id);
      saveState(state);
      renderWeekdayLogs();
      renderHome();
    });
    el.weekdayLogs.appendChild(li);
  });
}

function getHomeTodoItems(todayKey, yesterdayKey, todayWeekday) {
  const todayLogs = (state.logs[todayKey] || []).map(normalizeLogEntry);
  if (todayLogs.length > 0) {
    return { sourceKey: todayKey, items: todayLogs };
  }
  const weekdayPlan = (state.weekdayPlans?.[todayWeekday] || []).map(normalizeLogEntry);
  if (weekdayPlan.length > 0) {
    return { sourceKey: `weekday-${todayWeekday}`, items: weekdayPlan };
  }
  const yesterdayLogs = (state.logs[yesterdayKey] || []).map(normalizeLogEntry);
  return { sourceKey: yesterdayKey, items: yesterdayLogs };
}

function renderHome() {
  const todayKey = getDateKey(0);
  const yesterdayKey = getDateKey(-1);
  const todayWeekday = getWeekdayIndex(0);

  el.todayDateBadge.textContent = `${todayKey}（${getWeekdayLabel(todayWeekday)}）`;
  el.streakCount.textContent = String(calculateStreak(state.checkIns));

  const todayCheck = state.checkIns[todayKey];
  if (todayCheck) {
    el.checkinCard.style.display = 'none';
  } else {
    el.checkinCard.style.display = '';
    el.checkinStatus.textContent = '未チェックイン';
    el.checkinStatus.className = 'badge';
  }

  // 今日の曜日に保存されている過去の記録を自動表示
  el.todayWeekdayLabel.textContent = getWeekdayLabel(todayWeekday);
  const weekdayPlan = (state.weekdayPlans?.[todayWeekday] || []).map(normalizeLogEntry);
  if (weekdayPlan.length === 0) {
    el.todayWeekdaySummary.innerHTML = '<p class="muted">この曜日の保存記録はまだありません。「記録」タブから曜日ごとに保存できます。</p>';
    el.applyWeekdayToTodayBtn.disabled = true;
  } else {
    el.applyWeekdayToTodayBtn.disabled = false;
    el.todayWeekdaySummary.innerHTML = `
      <ul class="log-list">
        ${weekdayPlan.map(x => `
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

  // やること一覧
  const { sourceKey, items } = getHomeTodoItems(todayKey, yesterdayKey, todayWeekday);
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
      if (sourceKey !== todayKey) {
        state.logs[todayKey] = items.map(item => ({
          ...cloneEntryForToday(item),
          done: item.id === entry.id
        }));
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
  renderWeekdayLogs();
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

el.applyWeekdayToTodayBtn.addEventListener('click', () => {
  const todayKey = getDateKey(0);
  const weekday = getWeekdayIndex(0);
  const plan = state.weekdayPlans?.[weekday] || [];
  if (plan.length === 0) return;

  const existing = state.logs[todayKey] || [];
  state.logs[todayKey] = [...existing, ...plan.map(cloneEntryForToday)];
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

el.weekdaySelect.addEventListener('change', () => {
  renderWeekdayLogs();
});

el.addWeekdayItemBtn.addEventListener('click', () => {
  const weekday = Number(el.weekdaySelect.value);
  const entry = normalizeLogEntry({
    name: el.exerciseSelect.value,
    reps: normalizeNullableInt(el.repsInput.value),
    sets: normalizeNullableInt(el.setsInput.value),
    seconds: normalizeNullableInt(el.secondsInput.value),
    note: el.noteInput.value.trim(),
    done: false
  });
  if (!state.weekdayPlans) state.weekdayPlans = createEmptyWeekdayPlans();
  state.weekdayPlans[weekday] = [...(state.weekdayPlans[weekday] || []), entry];
  el.repsInput.value = '';
  el.setsInput.value = '';
  el.secondsInput.value = '';
  el.noteInput.value = '';
  saveState(state);
  renderAll();
});

el.saveWeekdayFromDateBtn.addEventListener('click', () => {
  const dateKey = el.recordDate.value || getDateKey(0);
  const weekday = Number(el.weekdaySelect.value);
  const source = state.logs[dateKey] || [];
  if (source.length === 0) {
    alert('選択日の記録がありません。');
    return;
  }
  if (!state.weekdayPlans) state.weekdayPlans = createEmptyWeekdayPlans();
  state.weekdayPlans[weekday] = source.map(cloneEntryForToday);
  saveState(state);
  renderAll();
  alert(`${getWeekdayLabel(weekday)}曜日に保存しました。`);
});

el.logForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const dateKey = el.recordDate.value || getDateKey(0);
  const entry = normalizeLogEntry({
    name: el.exerciseSelect.value,
    reps: normalizeNullableInt(el.repsInput.value),
    sets: normalizeNullableInt(el.setsInput.value),
    seconds: normalizeNullableInt(el.secondsInput.value),
    note: el.noteInput.value.trim(),
    done: false
  });

  if (!state.logs[dateKey]) state.logs[dateKey] = [];
  state.logs[dateKey].push(entry);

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

    const normalizedWeekdayPlans = createEmptyWeekdayPlans();
    if (incoming.weekdayPlans && typeof incoming.weekdayPlans === 'object') {
      for (let i = 0; i < 7; i++) {
        const src = incoming.weekdayPlans[i] ?? incoming.weekdayPlans[String(i)];
        if (Array.isArray(src)) normalizedWeekdayPlans[i] = src.map(normalizeLogEntry);
      }
    }

    state = {
      theme: incoming.theme === 'dark' ? 'dark' : 'light',
      exercises: Array.isArray(incoming.exercises) && incoming.exercises.length ? incoming.exercises : state.exercises,
      checkIns: incoming.checkIns,
      logs: normalizedLogs,
      weekdayPlans: normalizedWeekdayPlans
    };
    saveState(state);
    renderAll();
    alert('読み込みました。');
  } catch {
    alert('JSONの読み込みに失敗しました。');
  }
});

el.recordDate.value = getDateKey(0);
el.weekdaySelect.value = String(getWeekdayIndex(0));
renderAll();