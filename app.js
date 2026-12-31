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
} from './storage.js?v=20261231d';

document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gestureend', (e) => e.preventDefault(), { passive: false });

function showFatalError(err) {
  console.error(err);
  const box = document.createElement('pre');
  box.style.cssText = 'padding:12px;margin:12px;border:1.5px solid #9e2a2b;background:#fff5f5;color:#9e2a2b;white-space:pre-wrap;font-size:12px;';
  box.textContent = `表示エラー:\n${err?.stack || err?.message || String(err)}`;
  document.body.prepend(box);
}

function getWeekdayFromDateKey(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
  if (!match) return getWeekdayIndex(0);
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(d.getTime()) ? getWeekdayIndex(0) : d.getDay();
}

let state = loadState();
let currentTab = 'home';
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let selectedDateKey = getDateKey(0);
let selectedExercise = state.exercises[0] || '';
let isPickerOpen = false;
let isPickerEditMode = false;

const el = {
  themeToggle: document.getElementById('themeToggle'),
  navTabs: [...document.querySelectorAll('.nav-tab')],
  panels: {
    home: document.getElementById('panel-home'),
    record: document.getElementById('panel-record'),
    calendar: document.getElementById('panel-calendar'),
    settings: document.getElementById('panel-settings')
  },
  streakCount: document.getElementById('streakCount'),
  todayDateBadge: document.getElementById('todayDateBadge'),
  checkinCard: document.getElementById('checkinCard'),
  checkinStatus: document.getElementById('checkinStatus'),
  checkinBtn: document.getElementById('checkinBtn'),
  checkinMemo: document.getElementById('checkinMemo'),
  todayWeekdayLabel: document.getElementById('todayWeekdayLabel'),
  weekdayProgress: document.getElementById('weekdayProgress'),
  todayWeekdaySummary: document.getElementById('todayWeekdaySummary'),
  recordDate: document.getElementById('recordDate'),
  exerciseTrigger: document.getElementById('exerciseTrigger'),
  selectedExerciseText: document.getElementById('selectedExerciseText'),
  exercisePickerPanel: document.getElementById('exercisePickerPanel'),
  closePickerBtn: document.getElementById('closePickerBtn'),
  toggleEditPickerBtn: document.getElementById('toggleEditPickerBtn'),
  pickerSelectView: document.getElementById('pickerSelectView'),
  pickerEditView: document.getElementById('pickerEditView'),
  exercisePickerList: document.getElementById('exercisePickerList'),
  exerciseManageList: document.getElementById('exerciseManageList'),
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

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function syncSelectedExercise() {
  if (!Array.isArray(state.exercises) || state.exercises.length === 0) {
    state.exercises = ['腕立て伏せ'];
  }
  if (!state.exercises.includes(selectedExercise)) {
    selectedExercise = state.exercises[0];
  }
  if (el.selectedExerciseText) {
    el.selectedExerciseText.textContent = selectedExercise || '内容';
  }
}

function formatMetricLabel(value, unit) {
  return value === null || value === undefined ? '-' : `${value}${unit}`;
}

function formatEntrySummary(entry) {
  const parts = [
    formatMetricLabel(entry.reps, '回'),
    formatMetricLabel(entry.sets, 'セット'),
    formatMetricLabel(entry.seconds, '秒')
  ];
  if (entry.note) parts.push(escapeHtml(entry.note));
  return parts.join(' / ');
}

function cloneEntry(rawEntry, done = false) {
  const item = normalizeLogEntry(rawEntry);
  return {
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    done
  };
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  if (el.themeToggle) {
    el.themeToggle.textContent = state.theme === 'dark' ? '明るくする' : '暗くする';
  }
  const meta = document.getElementById('themeColorMeta');
  if (meta) meta.content = state.theme === 'dark' ? '#141413' : '#f4f3ef';
}

function setPickerOpen(open) {
  isPickerOpen = open;
  if (!open) isPickerEditMode = false;
  if (el.exercisePickerPanel) el.exercisePickerPanel.hidden = !isPickerOpen;
  if (el.exerciseTrigger) el.exerciseTrigger.setAttribute('aria-expanded', String(isPickerOpen));
  if (isPickerOpen) renderExercisePicker();
}

function renderExercisePicker() {
  syncSelectedExercise();
  if (el.pickerSelectView) el.pickerSelectView.hidden = isPickerEditMode;
  if (el.pickerEditView) el.pickerEditView.hidden = !isPickerEditMode;
  if (el.toggleEditPickerBtn) {
    el.toggleEditPickerBtn.textContent = isPickerEditMode ? '選択に戻る' : '追加 / 編集';
  }

  if (el.exercisePickerList) {
    el.exercisePickerList.innerHTML = '';
    state.exercises.forEach((name) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `picker-option ${name === selectedExercise ? 'is-selected' : ''}`;
      btn.textContent = name;
      btn.addEventListener('click', () => {
        selectedExercise = name;
        syncSelectedExercise();
        setPickerOpen(false);
      });
      li.appendChild(btn);
      el.exercisePickerList.appendChild(li);
    });
  }

  if (el.exerciseManageList) {
    el.exerciseManageList.innerHTML = '';
    state.exercises.forEach((name, idx) => {
      const li = document.createElement('li');
      li.className = 'item-row';
      li.innerHTML = `
        <span class="item-title">${escapeHtml(name)}</span>
        <div class="row" style="gap:4px;">
          <button type="button" class="btn edit-name-btn">編集</button>
          <button type="button" class="btn btn-danger del-name-btn">削除</button>
        </div>
      `;
      li.querySelector('.edit-name-btn')?.addEventListener('click', () => {
        const next = prompt('種目名を変更', name);
        if (!next) return;
        const trimmed = next.trim();
        if (!trimmed) return;
        if (state.exercises.includes(trimmed) && trimmed !== name) {
          alert('同じ名前がすでにあります。');
          return;
        }
        state.exercises[idx] = trimmed;
        if (selectedExercise === name) selectedExercise = trimmed;
        saveState(state);
        renderExercisePicker();
      });
      li.querySelector('.del-name-btn')?.addEventListener('click', () => {
        if (state.exercises.length <= 1) {
          alert('最低1つは残してください。');
          return;
        }
        state.exercises.splice(idx, 1);
        syncSelectedExercise();
        saveState(state);
        renderExercisePicker();
      });
      el.exerciseManageList.appendChild(li);
    });
  }
}

function renderDoneButton(done) {
  return `<button type="button" class="btn-x ${done ? 'is-done' : ''}" title="完了切替">${done ? '✓' : '×'}</button>`;
}

function toggleDateLogDone(dateKey, entryId) {
  const list = state.logs[dateKey] || [];
  state.logs[dateKey] = list.map((raw) => {
    const item = normalizeLogEntry(raw);
    return item.id === entryId ? { ...item, done: !item.done } : item;
  });
  saveState(state);
  renderAll();
}

function toggleWeekdayDone(weekday, entryId) {
  const list = state.weekdayPlans?.[weekday] || [];
  state.weekdayPlans[weekday] = list.map((raw) => {
    const item = normalizeLogEntry(raw);
    return item.id === entryId ? { ...item, done: !item.done } : item;
  });
  saveState(state);
  renderAll();
}

function renderLogsInto(targetEl, dateKey, { allowDelete = true } = {}) {
  if (!targetEl) return;
  const list = (state.logs[dateKey] || []).map(normalizeLogEntry);
  targetEl.innerHTML = '';
  if (list.length === 0) {
    targetEl.innerHTML = '<li class="item-row"><span class="meta">記録なし</span></li>';
    return;
  }
  list.forEach((entry) => {
    const li = document.createElement('li');
    li.className = `item-row ${entry.done ? 'done' : ''}`;
    li.innerHTML = `
      <div class="item-left">
        ${renderDoneButton(entry.done)}
        <div>
          <div class="item-title">${escapeHtml(entry.name)}</div>
          <div class="item-sub">${formatEntrySummary(entry)}</div>
        </div>
      </div>
      ${allowDelete ? '<button type="button" class="btn btn-danger">削除</button>' : ''}
    `;
    li.querySelector('.btn-x')?.addEventListener('click', () => toggleDateLogDone(dateKey, entry.id));
    if (allowDelete) {
      li.querySelector('.btn-danger')?.addEventListener('click', () => {
        state.logs[dateKey] = (state.logs[dateKey] || []).filter((x) => x.id !== entry.id);
        if (state.logs[dateKey].length === 0) delete state.logs[dateKey];
        saveState(state);
        renderAll();
      });
    }
    targetEl.appendChild(li);
  });
}

function renderWeekdayLogs() {
  if (!el.weekdayLogs || !el.weekdaySelect) return;
  const weekday = Number(el.weekdaySelect.value);
  const list = (state.weekdayPlans?.[weekday] || []).map(normalizeLogEntry);
  el.weekdayLogs.innerHTML = '';
  if (list.length === 0) {
    el.weekdayLogs.innerHTML = '<li class="item-row"><span class="meta">この曜日の記録なし</span></li>';
    return;
  }
  list.forEach((entry) => {
    const li = document.createElement('li');
    li.className = `item-row ${entry.done ? 'done' : ''}`;
    li.innerHTML = `
      <div class="item-left">
        ${renderDoneButton(entry.done)}
        <div>
          <div class="item-title">${escapeHtml(entry.name)}</div>
          <div class="item-sub">${formatEntrySummary(entry)}</div>
        </div>
      </div>
      <button type="button" class="btn btn-danger">削除</button>
    `;
    li.querySelector('.btn-x')?.addEventListener('click', () => toggleWeekdayDone(weekday, entry.id));
    li.querySelector('.btn-danger')?.addEventListener('click', () => {
      state.weekdayPlans[weekday] = (state.weekdayPlans[weekday] || []).filter((x) => x.id !== entry.id);
      saveState(state);
      renderAll();
    });
    el.weekdayLogs.appendChild(li);
  });
}

function renderHome() {
  const todayKey = getDateKey(0);
  const todayWeekday = getWeekdayIndex(0);

  if (el.todayDateBadge) el.todayDateBadge.textContent = `${todayKey} (${getWeekdayLabel(todayWeekday)})`;
  if (el.streakCount) el.streakCount.textContent = String(calculateStreak(state.checkIns));
  if (el.checkinCard) el.checkinCard.style.display = state.checkIns[todayKey] ? 'none' : '';

  const weekdayPlan = (state.weekdayPlans?.[todayWeekday] || []).map(normalizeLogEntry);
  if (el.todayWeekdayLabel) el.todayWeekdayLabel.textContent = getWeekdayLabel(todayWeekday);
  const doneCount = weekdayPlan.filter((x) => x.done).length;
  if (el.weekdayProgress) el.weekdayProgress.textContent = `${doneCount} / ${weekdayPlan.length}`;

  if (!el.todayWeekdaySummary) return;
  if (weekdayPlan.length === 0) {
    el.todayWeekdaySummary.innerHTML = '<p class="meta" style="margin:0;">この曜日の記録はまだない。記録タブから追加できる。</p>';
    return;
  }
  el.todayWeekdaySummary.innerHTML = '<ul class="item-list" id="homeWeekdayList"></ul>';
  const ul = document.getElementById('homeWeekdayList');
  weekdayPlan.forEach((entry) => {
    const li = document.createElement('li');
    li.className = `item-row ${entry.done ? 'done' : ''}`;
    li.innerHTML = `
      <div class="item-left">
        ${renderDoneButton(entry.done)}
        <div>
          <div class="item-title">${escapeHtml(entry.name)}</div>
          <div class="item-sub">${formatEntrySummary(entry)}</div>
        </div>
      </div>
    `;
    li.querySelector('.btn-x')?.addEventListener('click', () => toggleWeekdayDone(todayWeekday, entry.id));
    ul.appendChild(li);
  });
}

function renderRecord() {
  if (el.recordDate && !el.recordDate.value) el.recordDate.value = getDateKey(0);
  syncSelectedExercise();
  if (isPickerOpen) renderExercisePicker();
  renderWeekdayLogs();
}

function renderCalendar() {
  if (!el.calGrid || !el.calTitle) return;
  el.calTitle.textContent = `${calYear}年${calMonth + 1}月`;
  el.calGrid.innerHTML = '';

  ['日', '月', '火', '水', '木', '金', '土'].forEach((d) => {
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
    btn.innerHTML = `<span>${day}</span><span class="cal-mark">${logs.length > 0 ? `${logs.length}件` : ''}</span>`;
    btn.addEventListener('click', () => {
      selectedDateKey = key;
      renderCalendar();
    });
    el.calGrid.appendChild(btn);
  }

  if (el.selectedDayTitle) el.selectedDayTitle.textContent = `${selectedDateKey}`;
  const check = state.checkIns[selectedDateKey];
  if (el.selectedDayDetail) {
    el.selectedDayDetail.innerHTML = `
      <p class="meta" style="margin:0 0 6px;">
        チェックイン: ${check ? '済' : 'なし'}${check?.memo ? ` / ${escapeHtml(check.memo)}` : ''}
      </p>
      <ul class="item-list" id="calDayLogs"></ul>
    `;
    renderLogsInto(document.getElementById('calDayLogs'), selectedDateKey, { allowDelete: false });
  }
}

function renderAll() {
  applyTheme();
  renderHome();
  renderRecord();
  renderCalendar();
}

function switchTab(tab) {
  setPickerOpen(false);
  currentTab = tab;
  el.navTabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tab));
  Object.entries(el.panels).forEach(([key, panel]) => {
    if (panel) panel.classList.toggle('active', key === tab);
  });
  renderAll();
}

el.themeToggle?.addEventListener('click', () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  saveState(state);
  applyTheme();
});

el.navTabs.forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

el.checkinBtn?.addEventListener('click', () => {
  const todayKey = getDateKey(0);
  state.checkIns[todayKey] = { checkedAt: new Date().toISOString(), memo: el.checkinMemo?.value.trim() || '' };
  saveState(state);
  renderAll();
});

el.exerciseTrigger?.addEventListener('click', () => setPickerOpen(!isPickerOpen));
el.closePickerBtn?.addEventListener('click', () => setPickerOpen(false));
el.toggleEditPickerBtn?.addEventListener('click', () => {
  isPickerEditMode = !isPickerEditMode;
  renderExercisePicker();
});

el.addExerciseBtn?.addEventListener('click', () => {
  const name = el.newExerciseInput?.value.trim();
  if (!name) return;
  if (!state.exercises.includes(name)) {
    state.exercises.push(name);
    selectedExercise = name;
    saveState(state);
  }
  if (el.newExerciseInput) el.newExerciseInput.value = '';
  syncSelectedExercise();
  renderExercisePicker();
});

el.recordDate?.addEventListener('change', () => {
  if (el.weekdaySelect) {
    el.weekdaySelect.value = String(getWeekdayFromDateKey(el.recordDate.value));
  }
  renderWeekdayLogs();
});

el.weekdaySelect?.addEventListener('change', renderWeekdayLogs);

el.addWeekdayItemBtn?.addEventListener('click', () => {
  const weekday = Number(el.weekdaySelect?.value ?? getWeekdayIndex(0));
  const entry = normalizeLogEntry({
    name: selectedExercise || '未設定種目',
    reps: normalizeNullableInt(el.repsInput?.value),
    sets: normalizeNullableInt(el.setsInput?.value),
    seconds: normalizeNullableInt(el.secondsInput?.value),
    note: el.noteInput?.value.trim() || '',
    done: false
  });
  if (!state.weekdayPlans) state.weekdayPlans = createEmptyWeekdayPlans();
  state.weekdayPlans[weekday] = [...(state.weekdayPlans[weekday] || []), entry];
  if (el.repsInput) el.repsInput.value = '';
  if (el.setsInput) el.setsInput.value = '';
  if (el.secondsInput) el.secondsInput.value = '';
  if (el.noteInput) el.noteInput.value = '';
  saveState(state);
  renderAll();
});

el.saveWeekdayFromDateBtn?.addEventListener('click', () => {
  const dateKey = el.recordDate?.value || getDateKey(0);
  const weekday = Number(el.weekdaySelect?.value ?? getWeekdayIndex(0));
  const source = state.logs[dateKey] || [];
  if (source.length === 0) {
    alert('選択日の記録がない。');
    return;
  }
  if (!state.weekdayPlans) state.weekdayPlans = createEmptyWeekdayPlans();
  state.weekdayPlans[weekday] = source.map((x) => cloneEntry(x, false));
  saveState(state);
  renderAll();
});

el.logForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const dateKey = el.recordDate?.value || getDateKey(0);
  const weekday = getWeekdayFromDateKey(dateKey);
  const baseEntry = {
    name: selectedExercise || '未設定種目',
    reps: normalizeNullableInt(el.repsInput?.value),
    sets: normalizeNullableInt(el.setsInput?.value),
    seconds: normalizeNullableInt(el.secondsInput?.value),
    note: el.noteInput?.value.trim() || '',
    done: false
  };

  if (!state.logs[dateKey]) state.logs[dateKey] = [];
  state.logs[dateKey].push(normalizeLogEntry(baseEntry));

  if (!state.weekdayPlans) state.weekdayPlans = createEmptyWeekdayPlans();
  state.weekdayPlans[weekday] = [...(state.weekdayPlans[weekday] || []), cloneEntry(baseEntry, false)];

  if (el.weekdaySelect) el.weekdaySelect.value = String(weekday);
  if (el.repsInput) el.repsInput.value = '';
  if (el.setsInput) el.setsInput.value = '';
  if (el.secondsInput) el.secondsInput.value = '';
  if (el.noteInput) el.noteInput.value = '';
  saveState(state);
  renderAll();
});

el.prevMonthBtn?.addEventListener('click', () => {
  calMonth -= 1;
  if (calMonth < 0) { calMonth = 11; calYear -= 1; }
  renderCalendar();
});

el.nextMonthBtn?.addEventListener('click', () => {
  calMonth += 1;
  if (calMonth > 11) { calMonth = 0; calYear += 1; }
  renderCalendar();
});

el.exportBtn?.addEventListener('click', () => exportStateJson(state));
el.importBtn?.addEventListener('click', () => {
  if (!el.importFile) return;
  el.importFile.value = '';
  el.importFile.click();
});

el.importFile?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const incoming = parsed.data || parsed;
    if (!incoming.logs || !incoming.checkIns) throw new Error('invalid');
    if (!confirm('現在のデータをJSONで上書きする？')) return;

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
    syncSelectedExercise();
    saveState(state);
    renderAll();
  } catch {
    alert('JSONの読み込みに失敗した。');
  }
});

try {
  if (el.recordDate) el.recordDate.value = getDateKey(0);
  if (el.weekdaySelect) el.weekdaySelect.value = String(getWeekdayIndex(0));
  renderAll();
} catch (err) {
  showFatalError(err);
}