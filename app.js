/* =====================
   DATA LAYER (localStorage)
   ===================== */

const DB = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  set(key, val) { localStorage.setItem(key, JSON.stringify(val)); },

  getWorkouts()     { return this.get('ft_workouts', []); },
  saveWorkouts(d)   { this.set('ft_workouts', d); },
  getRoutines()     { return this.get('ft_routines', []); },
  saveRoutines(d)   { this.set('ft_routines', d); },
  getBodyWeights()  { return this.get('ft_bodyweights', []); },
  saveBodyWeights(d){ this.set('ft_bodyweights', d); },
  getSettings()     { return this.get('ft_settings', { weightUnit: 'lbs' }); },

  addWorkout(w) {
    const list = this.getWorkouts();
    list.unshift(w);
    this.saveWorkouts(list);
  },
  deleteWorkout(id) {
    this.saveWorkouts(this.getWorkouts().filter(w => w.id !== id));
  },

  addRoutine(r) {
    const list = this.getRoutines();
    list.push(r);
    this.saveRoutines(list);
    refreshRoutinePicker();
  },
  updateRoutine(id, updated) {
    this.saveRoutines(this.getRoutines().map(r => r.id === id ? { ...r, ...updated } : r));
    refreshRoutinePicker();
  },
  deleteRoutine(id) {
    this.saveRoutines(this.getRoutines().filter(r => r.id !== id));
    refreshRoutinePicker();
  },

  addBodyWeight(entry) {
    const list = this.getBodyWeights();
    const idx = list.findIndex(e => e.date === entry.date);
    if (idx >= 0) list[idx] = entry; else list.push(entry);
    list.sort((a, b) => a.date.localeCompare(b.date));
    this.saveBodyWeights(list);
  },
  deleteBodyWeight(date) {
    this.saveBodyWeights(this.getBodyWeights().filter(e => e.date !== date));
  }
};

/* =====================
   GLOBAL STATE
   ===================== */

const CIRCUMFERENCE = 2 * Math.PI * 54; // r = 54

const state = {
  currentWorkout: { date: todayStr(), name: '', exercises: [] },
  calendarYM: { year: new Date().getFullYear(), month: new Date().getMonth() },
  timer: { interval: null, remaining: 90, duration: 90, running: false },
  charts: { progress: null, bodyWeight: null },
  routineModal: { editingId: null, data: { name: '', exercises: [] } },
};

/* =====================
   HELPERS
   ===================== */

function todayStr() {
  return new Date().toISOString().split('T')[0];
}

function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
  });
}

function el(id) { return document.getElementById(id); }

function showToast(msg, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = msg;
  el('toast-container').appendChild(toast);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => toast.classList.add('show'));
  });
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 2600);
}

/* =====================
   TAB NAVIGATION
   ===================== */

function switchTab(name) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${name}`));
  if (name === 'history')    renderHistory();
  if (name === 'progress')   renderProgress();
  if (name === 'routines')   renderRoutines();
  if (name === 'bodyweight') renderBodyWeight();
}

/* =====================
   LOG TAB
   ===================== */

function renderLog() {
  el('log-date').textContent = formatDate(state.currentWorkout.date);
  renderExerciseList();
}

function renderExerciseList() {
  const container = el('exercises-container');
  container.innerHTML = '';

  state.currentWorkout.exercises.forEach((ex, ei) => {
    const card = document.createElement('div');
    card.className = 'exercise-card';
    card.innerHTML = `
      <div class="exercise-card-header">
        <input class="exercise-name-input" type="text" value="${escHtml(ex.name)}"
          placeholder="Exercise name" aria-label="Exercise name"
          onchange="updateExerciseName(${ei}, this.value)">
        <button class="btn-icon btn-danger" onclick="removeExercise(${ei})" title="Remove exercise">&#10005;</button>
      </div>
      <div class="sets-header">
        <span>Set</span><span>Reps</span><span>Weight</span><span></span>
      </div>
      <div class="sets-container" id="sets-${ei}">
        ${ex.sets.map((s, si) => renderSetRow(ei, si, s)).join('')}
      </div>
      <button class="btn-secondary btn-sm" style="margin-top:6px" onclick="addSet(${ei})">+ Add Set</button>
    `;
    container.appendChild(card);
  });

  el('save-workout-btn').disabled = state.currentWorkout.exercises.length === 0;
}

function renderSetRow(ei, si, set) {
  return `
    <div class="set-row">
      <span class="set-num">${si + 1}</span>
      <input type="number" class="set-input" value="${set.reps || ''}" min="0" placeholder="0"
        aria-label="Reps" onchange="updateSet(${ei},${si},'reps',+this.value)">
      <input type="number" class="set-input" value="${set.weight || ''}" min="0" step="0.5" placeholder="0"
        aria-label="Weight" onchange="updateSet(${ei},${si},'weight',+this.value)">
      <button class="btn-del" onclick="removeSet(${ei},${si})" title="Remove set">&#10005;</button>
    </div>`;
}

function addExercise(name = '') {
  state.currentWorkout.exercises.push({ name, sets: [{ reps: 0, weight: 0 }] });
  renderExerciseList();
  // Auto-focus the new name input
  setTimeout(() => {
    const inputs = document.querySelectorAll('.exercise-name-input');
    if (inputs.length) inputs[inputs.length - 1].focus();
  }, 40);
}

function removeExercise(ei) {
  state.currentWorkout.exercises.splice(ei, 1);
  renderExerciseList();
}

function updateExerciseName(ei, name) {
  state.currentWorkout.exercises[ei].name = name;
}

function addSet(ei) {
  const prev = state.currentWorkout.exercises[ei].sets.slice(-1)[0] || {};
  state.currentWorkout.exercises[ei].sets.push({ reps: prev.reps || 0, weight: prev.weight || 0 });
  renderExerciseList();
}

function removeSet(ei, si) {
  state.currentWorkout.exercises[ei].sets.splice(si, 1);
  if (state.currentWorkout.exercises[ei].sets.length === 0) {
    state.currentWorkout.exercises[ei].sets.push({ reps: 0, weight: 0 });
  }
  renderExerciseList();
}

function updateSet(ei, si, field, value) {
  state.currentWorkout.exercises[ei].sets[si][field] = value;
}

function saveWorkout() {
  const named = state.currentWorkout.exercises.filter(e => e.name.trim());
  if (named.length === 0) { showToast('Add at least one named exercise', 'error'); return; }

  DB.addWorkout({
    id: Date.now(),
    date: state.currentWorkout.date,
    name: state.currentWorkout.name.trim(),
    exercises: named
  });

  state.currentWorkout = { date: todayStr(), name: '', exercises: [] };
  el('workout-name-input').value = '';
  renderLog();
  showToast('Workout saved!', 'success');
}

function startFromRoutine(routineId) {
  const r = DB.getRoutines().find(r => r.id === routineId);
  if (!r) return;

  state.currentWorkout = {
    date: todayStr(),
    name: r.name,
    exercises: r.exercises.map(e => ({
      name: e.name,
      sets: Array.from({ length: Math.max(1, e.sets || 3) },
        () => ({ reps: e.reps || 0, weight: e.weight || 0 }))
    }))
  };
  el('workout-name-input').value = r.name;
  renderExerciseList();
  switchTab('log');
  showToast(`Loaded: ${r.name}`, 'success');
}

/* =====================
   HISTORY TAB
   ===================== */

function renderHistory() {
  renderCalendar();
  renderWorkoutList();
}

function renderCalendar() {
  const { year, month } = state.calendarYM;
  const workoutDates = new Set(DB.getWorkouts().map(w => w.date));
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  el('cal-month').textContent = new Date(year, month, 1)
    .toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const grid = el('cal-grid');
  grid.innerHTML = '';

  // Day-of-week headers
  ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].forEach(d => {
    const h = document.createElement('div');
    h.className = 'cal-day-header';
    h.textContent = d;
    grid.appendChild(h);
  });

  // Blank cells before the 1st
  for (let i = 0; i < firstDay; i++) {
    const e = document.createElement('div');
    e.className = 'cal-day empty';
    grid.appendChild(e);
  }

  const today = todayStr();
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const div = document.createElement('div');
    div.className = 'cal-day';
    if (workoutDates.has(dateStr)) div.classList.add('has-workout');
    if (dateStr === today) div.classList.add('today');
    div.textContent = d;
    div.title = workoutDates.has(dateStr) ? 'Workout logged' : '';
    div.onclick = () => scrollToWorkout(dateStr);
    grid.appendChild(div);
  }
}

function prevMonth() {
  const { year, month } = state.calendarYM;
  state.calendarYM = month === 0
    ? { year: year - 1, month: 11 }
    : { year, month: month - 1 };
  renderCalendar();
}

function nextMonth() {
  const { year, month } = state.calendarYM;
  state.calendarYM = month === 11
    ? { year: year + 1, month: 0 }
    : { year, month: month + 1 };
  renderCalendar();
}

function renderWorkoutList() {
  const workouts = DB.getWorkouts();
  const container = el('workout-list');

  if (workouts.length === 0) {
    container.innerHTML = '<p class="empty-state">No workouts logged yet.<br>Start logging in the Log tab!</p>';
    return;
  }

  container.innerHTML = workouts.map(w => `
    <div class="workout-card" id="wc-${w.date}" data-id="${w.id}">
      <div class="workout-card-header">
        <div>
          <div class="workout-card-date">${formatDate(w.date)}</div>
          ${w.name ? `<div class="workout-card-name">${escHtml(w.name)}</div>` : ''}
        </div>
        <button class="btn-icon btn-danger" onclick="deleteWorkout(${w.id})" title="Delete workout">&#128465;</button>
      </div>
      ${w.exercises.map(e => `
        <div class="exercise-summary">
          <strong>${escHtml(e.name)}</strong>
          <span>${e.sets.length} set${e.sets.length !== 1 ? 's' : ''}&nbsp;&mdash;
            ${e.sets.map(s => `${s.reps}&times;${s.weight}`).join(', ')}</span>
        </div>
      `).join('')}
    </div>
  `).join('');
}

function deleteWorkout(id) {
  if (!confirm('Delete this workout?')) return;
  DB.deleteWorkout(id);
  renderWorkoutList();
  renderCalendar();
  showToast('Workout deleted', 'info');
}

function scrollToWorkout(dateStr) {
  const card = el(`wc-${dateStr}`);
  if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/* =====================
   PROGRESS TAB
   ===================== */

function renderProgress() {
  const workouts = DB.getWorkouts();
  const names = [...new Set(workouts.flatMap(w => w.exercises.map(e => e.name)))].sort();

  const sel = el('progress-exercise-select');
  const prev = sel.value;
  sel.innerHTML = names.length
    ? names.map(n => `<option value="${escHtml(n)}">${escHtml(n)}</option>`).join('')
    : '<option value="">No exercises logged yet</option>';

  if (prev && names.includes(prev)) sel.value = prev;

  if (names.length) {
    el('progress-chart-container').classList.remove('hidden');
    el('progress-empty').classList.add('hidden');
    updateProgressChart();
  } else {
    el('progress-chart-container').classList.add('hidden');
    el('progress-empty').classList.remove('hidden');
  }
}

function updateProgressChart() {
  const exerciseName = el('progress-exercise-select').value;
  const metric = el('progress-metric-select').value;
  if (!exerciseName) return;

  const metricLabels = { maxweight: 'Max Weight', volume: 'Total Volume', maxreps: 'Max Reps' };

  const points = DB.getWorkouts()
    .filter(w => w.exercises.some(e => e.name === exerciseName))
    .map(w => {
      const ex = w.exercises.find(e => e.name === exerciseName);
      let value = 0;
      if (metric === 'maxweight') value = Math.max(...ex.sets.map(s => s.weight || 0));
      else if (metric === 'volume') value = ex.sets.reduce((sum, s) => sum + (s.reps || 0) * (s.weight || 0), 0);
      else value = Math.max(...ex.sets.map(s => s.reps || 0));
      return { date: w.date, value };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  if (state.charts.progress) state.charts.progress.destroy();

  state.charts.progress = new Chart(el('progress-chart').getContext('2d'), {
    type: 'line',
    data: {
      labels: points.map(p => p.date),
      datasets: [{
        label: `${exerciseName} — ${metricLabels[metric]}`,
        data: points.map(p => p.value),
        borderColor: '#7c4dff',
        backgroundColor: 'rgba(124,77,255,0.12)',
        fill: true,
        tension: 0.35,
        pointBackgroundColor: '#7c4dff',
        pointRadius: 5,
        pointHoverRadius: 7,
      }]
    },
    options: chartOptions()
  });
}

/* =====================
   ROUTINES TAB
   ===================== */

function renderRoutines() {
  const routines = DB.getRoutines();
  const container = el('routines-list');

  if (routines.length === 0) {
    container.innerHTML = '<p class="empty-state">No routines yet.<br>Create one to speed up your logging!</p>';
    return;
  }

  container.innerHTML = routines.map(r => `
    <div class="routine-card">
      <div class="routine-card-header">
        <span class="routine-name">${escHtml(r.name)}</span>
        <div class="routine-actions">
          <button class="btn-secondary btn-sm" onclick="startFromRoutine(${r.id})">&#9654; Start</button>
          <button class="btn-secondary btn-sm" onclick="openRoutineModal(${r.id})">&#9998; Edit</button>
          <button class="btn-icon btn-danger" onclick="deleteRoutine(${r.id})" title="Delete routine">&#128465;</button>
        </div>
      </div>
      <div class="routine-tags">
        ${r.exercises.map(e => `<span class="routine-tag">${escHtml(e.name)} ${e.sets}&times;${e.reps}</span>`).join('')}
      </div>
    </div>
  `).join('');
}

function openRoutineModal(routineId = null) {
  if (routineId != null) {
    const r = DB.getRoutines().find(r => r.id === routineId);
    if (!r) return;
    state.routineModal.editingId = routineId;
    state.routineModal.data = JSON.parse(JSON.stringify(r));
    el('routine-modal-title').textContent = 'Edit Routine';
  } else {
    state.routineModal.editingId = null;
    state.routineModal.data = { name: '', exercises: [] };
    el('routine-modal-title').textContent = 'New Routine';
  }
  renderRoutineModalBody();
  el('routine-modal').classList.remove('hidden');
}

function renderRoutineModalBody() {
  el('routine-modal-name').value = state.routineModal.data.name;
  el('routine-modal-exercises').innerHTML = state.routineModal.data.exercises.map((e, i) => `
    <div class="routine-exercise-row">
      <input type="text" value="${escHtml(e.name)}" placeholder="Exercise"
        onchange="state.routineModal.data.exercises[${i}].name = this.value">
      <input type="number" value="${e.sets}" placeholder="Sets" min="1"
        onchange="state.routineModal.data.exercises[${i}].sets = +this.value">
      <input type="number" value="${e.reps}" placeholder="Reps" min="1"
        onchange="state.routineModal.data.exercises[${i}].reps = +this.value">
      <input type="number" value="${e.weight}" placeholder="0" min="0" step="0.5"
        onchange="state.routineModal.data.exercises[${i}].weight = +this.value">
      <button class="btn-del" onclick="removeRoutineExercise(${i})" title="Remove">&#10005;</button>
    </div>
  `).join('');
}

function addRoutineExercise() {
  state.routineModal.data.exercises.push({ name: '', sets: 3, reps: 10, weight: 0 });
  renderRoutineModalBody();
  setTimeout(() => {
    const rows = el('routine-modal-exercises').querySelectorAll('.routine-exercise-row input');
    if (rows.length) rows[rows.length - 4].focus();
  }, 40);
}

function removeRoutineExercise(i) {
  state.routineModal.data.exercises.splice(i, 1);
  renderRoutineModalBody();
}

function saveRoutineModal() {
  const name = el('routine-modal-name').value.trim();
  if (!name) { showToast('Enter a routine name', 'error'); return; }
  if (state.routineModal.data.exercises.length === 0) {
    showToast('Add at least one exercise', 'error'); return;
  }

  state.routineModal.data.name = name;
  const { editingId, data } = state.routineModal;

  if (editingId != null) {
    DB.updateRoutine(editingId, data);
  } else {
    DB.addRoutine({ ...data, id: Date.now() });
  }

  closeRoutineModal();
  renderRoutines();
  showToast('Routine saved!', 'success');
}

function closeRoutineModal() {
  el('routine-modal').classList.add('hidden');
}

function deleteRoutine(id) {
  if (!confirm('Delete this routine?')) return;
  DB.deleteRoutine(id);
  renderRoutines();
  showToast('Routine deleted', 'info');
}

/* =====================
   BODY WEIGHT TAB
   ===================== */

function renderBodyWeight() {
  const entries = DB.getBodyWeights();
  const settings = DB.getSettings();

  if (!el('bw-date').value) el('bw-date').value = todayStr();
  el('bw-unit').textContent = settings.weightUnit;

  if (entries.length >= 2) {
    el('bw-chart-container').classList.remove('hidden');
    el('bw-no-data').classList.add('hidden');
    renderBodyWeightChart(entries, settings.weightUnit);
  } else {
    el('bw-chart-container').classList.add('hidden');
    el('bw-no-data').classList.remove('hidden');
  }

  const hist = el('bw-history');
  if (entries.length === 0) {
    hist.innerHTML = '<p class="empty-state" style="padding:24px 0">No weigh-ins recorded yet.</p>';
    return;
  }

  hist.innerHTML = [...entries].reverse().map(e => `
    <div class="bw-row">
      <span>${formatDate(e.date)}</span>
      <strong>${e.weight} ${settings.weightUnit}</strong>
      <button class="btn-del" onclick="deleteBodyWeight('${e.date}')" title="Remove">&#10005;</button>
    </div>
  `).join('');
}

function renderBodyWeightChart(entries, unit) {
  if (state.charts.bodyWeight) state.charts.bodyWeight.destroy();

  state.charts.bodyWeight = new Chart(el('bw-chart').getContext('2d'), {
    type: 'line',
    data: {
      labels: entries.map(e => e.date),
      datasets: [{
        label: `Body Weight (${unit})`,
        data: entries.map(e => e.weight),
        borderColor: '#00e5ff',
        backgroundColor: 'rgba(0,229,255,0.1)',
        fill: true,
        tension: 0.35,
        pointBackgroundColor: '#00e5ff',
        pointRadius: 4,
        pointHoverRadius: 6,
      }]
    },
    options: { ...chartOptions(), plugins: { ...chartOptions().plugins,
      legend: { labels: { color: '#e8e8f0' } },
    }},
  });
  // Override dataset color in tooltip
  state.charts.bodyWeight.options.plugins.tooltip.borderColor = '#00e5ff';
  state.charts.bodyWeight.update();
}

function logBodyWeight() {
  const weight = parseFloat(el('bw-weight').value);
  const date = el('bw-date').value;

  if (!weight || weight <= 0 || weight > 1500) { showToast('Enter a valid weight', 'error'); return; }
  if (!date) { showToast('Select a date', 'error'); return; }

  DB.addBodyWeight({ date, weight });
  el('bw-weight').value = '';
  renderBodyWeight();
  showToast('Weight logged!', 'success');
}

function deleteBodyWeight(date) {
  DB.deleteBodyWeight(date);
  renderBodyWeight();
}

/* =====================
   SHARED CHART OPTIONS
   ===================== */

function chartOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: '#e8e8f0', font: { size: 12 } } },
      tooltip: {
        backgroundColor: '#1a1a24',
        titleColor: '#e8e8f0',
        bodyColor: '#8888aa',
        borderColor: '#7c4dff',
        borderWidth: 1,
        padding: 10,
      }
    },
    scales: {
      x: {
        ticks: { color: '#8888aa', maxTicksLimit: 8 },
        grid: { color: '#22223a' }
      },
      y: {
        ticks: { color: '#8888aa' },
        grid: { color: '#22223a' },
        beginAtZero: false
      }
    }
  };
}

/* =====================
   REST TIMER
   ===================== */

function toggleTimer() {
  el('timer-overlay').classList.toggle('hidden');
  if (!el('timer-overlay').classList.contains('hidden')) updateTimerDisplay();
}

function setTimerDuration(secs) {
  if (state.timer.running) return;
  state.timer.duration = secs;
  state.timer.remaining = secs;
  el('timer-custom').value = '';
  document.querySelectorAll('.timer-preset').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.secs) === secs);
  });
  updateTimerDisplay();
}

function setCustomDuration() {
  const val = parseInt(el('timer-custom').value);
  if (val > 0 && val <= 3600) setTimerDuration(val);
}

function startTimer() {
  if (state.timer.remaining <= 0) state.timer.remaining = state.timer.duration;
  state.timer.running = true;
  el('timer-start-btn').disabled = true;
  el('timer-pause-btn').disabled = false;

  state.timer.interval = setInterval(() => {
    state.timer.remaining = Math.max(0, state.timer.remaining - 1);
    updateTimerDisplay();
    if (state.timer.remaining === 0) {
      clearInterval(state.timer.interval);
      state.timer.running = false;
      el('timer-start-btn').disabled = false;
      el('timer-pause-btn').disabled = true;
      onTimerFinished();
    }
  }, 1000);
}

function pauseTimer() {
  clearInterval(state.timer.interval);
  state.timer.running = false;
  el('timer-start-btn').disabled = false;
  el('timer-pause-btn').disabled = true;
}

function resetTimer() {
  clearInterval(state.timer.interval);
  state.timer.running = false;
  state.timer.remaining = state.timer.duration;
  el('timer-start-btn').disabled = false;
  el('timer-pause-btn').disabled = true;
  el('timer-display').classList.remove('timer-done');
  updateTimerDisplay();
}

function updateTimerDisplay() {
  const { remaining, duration } = state.timer;
  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  el('timer-display').textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

  // Ring: full at start, drains as time elapses
  const fraction = duration > 0 ? remaining / duration : 0;
  el('timer-progress-ring').style.strokeDashoffset = CIRCUMFERENCE * (1 - fraction);
}

function onTimerFinished() {
  playBeep();
  el('timer-display').classList.add('timer-done');
  showToast('Rest timer done! 💪', 'success');
  setTimeout(() => el('timer-display').classList.remove('timer-done'), 2000);
}

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1100, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = 'sine';
      const t = ctx.currentTime + i * 0.22;
      gain.gain.setValueAtTime(0.4, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  } catch { /* Audio not supported — silent fail */ }
}

/* =====================
   ROUTINE PICKER (Log tab)
   ===================== */

function refreshRoutinePicker() {
  const sel = el('load-routine-select');
  if (!sel) return;
  const routines = DB.getRoutines();
  sel.innerHTML = '<option value="">Load routine\u2026</option>' +
    routines.map(r => `<option value="${r.id}">${escHtml(r.name)}</option>`).join('');
}

/* =====================
   SECURITY HELPER
   ===================== */

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/* =====================
   INIT
   ===================== */

document.addEventListener('DOMContentLoaded', () => {
  // Tab navigation
  document.querySelectorAll('.tab-btn').forEach(btn =>
    btn.addEventListener('click', () => switchTab(btn.dataset.tab))
  );

  // Log tab
  el('add-exercise-btn').addEventListener('click', () => addExercise());
  el('save-workout-btn').addEventListener('click', saveWorkout);
  el('workout-name-input').addEventListener('input', e => {
    state.currentWorkout.name = e.target.value;
  });
  el('load-routine-select').addEventListener('change', e => {
    if (e.target.value) {
      startFromRoutine(+e.target.value);
      e.target.value = '';
    }
  });

  // History calendar
  el('cal-prev').addEventListener('click', prevMonth);
  el('cal-next').addEventListener('click', nextMonth);

  // Progress
  el('progress-exercise-select').addEventListener('change', updateProgressChart);
  el('progress-metric-select').addEventListener('change', updateProgressChart);

  // Routines modal
  el('new-routine-btn').addEventListener('click', () => openRoutineModal());
  el('routine-modal-add-exercise').addEventListener('click', addRoutineExercise);
  el('routine-modal-save').addEventListener('click', saveRoutineModal);
  el('routine-modal-cancel').addEventListener('click', closeRoutineModal);
  el('routine-modal').addEventListener('click', e => {
    if (e.target === el('routine-modal')) closeRoutineModal();
  });

  // Body weight
  el('log-bw-btn').addEventListener('click', logBodyWeight);
  el('bw-date').value = todayStr();
  el('bw-weight').addEventListener('keydown', e => {
    if (e.key === 'Enter') logBodyWeight();
  });

  // Timer
  el('timer-toggle-btn').addEventListener('click', toggleTimer);
  el('timer-close-btn').addEventListener('click', toggleTimer);
  el('timer-start-btn').addEventListener('click', startTimer);
  el('timer-pause-btn').addEventListener('click', pauseTimer);
  el('timer-reset-btn').addEventListener('click', resetTimer);
  el('timer-custom').addEventListener('change', setCustomDuration);
  document.querySelectorAll('.timer-preset').forEach(btn =>
    btn.addEventListener('click', () => setTimerDuration(parseInt(btn.dataset.secs)))
  );

  // Close timer overlay on backdrop click
  el('timer-overlay').addEventListener('click', e => {
    if (e.target === el('timer-overlay')) toggleTimer();
  });

  // Keyboard: Escape closes overlays
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!el('timer-overlay').classList.contains('hidden')) toggleTimer();
      if (!el('routine-modal').classList.contains('hidden')) closeRoutineModal();
    }
  });

  // Initial render
  refreshRoutinePicker();
  renderLog();
  updateTimerDisplay();
});
