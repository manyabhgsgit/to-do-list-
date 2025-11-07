const API = {
  list: () => fetch('/api/todos').then(r => r.json()),
  add: (text) => fetch('/api/todos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text })
  }).then(r => r.json()),
  toggle: (id) => fetch(`/api/todo/${id}/toggle`, { method: 'PUT' }).then(r => r.json()),
  remove: (id) => fetch(`/api/todo/${id}`, { method: 'DELETE' })
};

const inputEl = document.getElementById('todo-input');
const addBtn = document.getElementById('add-btn');
const listEl = document.getElementById('todo-list');
const reminderEl = document.getElementById('reminder');
const filterBtns = Array.from(document.querySelectorAll('.filter-btn'));
const searchEl = document.getElementById('search');
const countRemainingEl = document.getElementById('count-remaining');
const countDoneEl = document.getElementById('count-done');
const progressEl = document.getElementById('progress');
const historyListEl = document.getElementById('history-list');
const historyClearBtn = document.getElementById('history-clear');
const themeBtn = document.getElementById('btn-theme');
const settingsBtn = document.getElementById('btn-settings');
const modalEl = document.getElementById('modal');
const setFocusEl = document.getElementById('set-focus');
const setShortEl = document.getElementById('set-short');
const setLongEl = document.getElementById('set-long');
const setIntervalEl = document.getElementById('set-interval');
const setSoundEl = document.getElementById('set-sound');
const modalSave = document.getElementById('modal-save');
const modalCancel = document.getElementById('modal-cancel');
const exportBtn = document.getElementById('btn-export');
const importFile = document.getElementById('import-file');
const emptyEl = document.getElementById('empty');
const toastRoot = document.getElementById('toast-root');

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v);
  });
  children.forEach(c => e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
  return e;
}

function renderItem(t) {
  const checkbox = el('input', { type: 'checkbox', class: 'mt-1', 'aria-label': 'Mark done' });
  checkbox.checked = !!t.done;
  checkbox.addEventListener('change', async () => {
    const becomingDone = !t.done;
    await API.toggle(t.id);
    if (becomingDone) addHistoryEntry({ id: t.id, text: t.text, when: Date.now() });
    await refresh();
  });

  const text = el('span', { class: `flex-1 ${t.done ? 'line-through text-gray-400' : ''}` });
  text.textContent = t.text;

  const delBtn = el('button', { class: 'text-red-500 hover:text-red-600 px-2 py-1 rounded-md', 'aria-label': 'Delete task' }, 'Delete');
  delBtn.addEventListener('click', async () => {
    await API.remove(t.id);
    await refresh();
    toast('Task deleted','warn');
  });

  const drag = el('span', { class: 'drag-handle select-none' }, '≡');

  return el('li', { class: 'task-item flex items-start gap-3 bg-white rounded-xl border border-gray-200 px-4 py-3 shadow-sm', 'data-id': String(t.id) },
    drag,
    checkbox,
    text,
    delBtn
  );
}

let currentItems = [];
let currentFilter = 'all';
let searchQuery = '';

async function refresh() {
  currentItems = await API.list();
  currentItems = applyOrder(currentItems);
  draw();
}

function filtered() {
  return currentItems.filter(t => {
    if (currentFilter === 'active' && t.done) return false;
    if (currentFilter === 'done' && !t.done) return false;
    if (searchQuery && !t.text.toLowerCase().includes(searchQuery)) return false;
    return true;
  });
}

function draw(){
  const items = filtered();
  listEl.innerHTML = '';
  items.forEach(t => listEl.appendChild(renderItem(t)));
  updateReminder(currentItems);
  updateStats(currentItems);
  enableDrag();
  saveTasksLocal();
  if (emptyEl) emptyEl.classList.toggle('hidden', currentItems.length !== 0);
  drawHistory();
}

async function addTodo() {
  const text = inputEl.value.trim();
  if (!text) return;
  await API.add(text);
  inputEl.value = '';
  await refresh();
  toast('Task added','success');
}

// ---------- History ----------
function loadHistory(){
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY)||'[]'); } catch { return []; }
}
function saveHistory(items){ localStorage.setItem(HISTORY_KEY, JSON.stringify(items)); }
function addHistoryEntry(entry){ const items = loadHistory(); items.unshift(entry); saveHistory(items.slice(0,200)); }
function drawHistory(){
  if (!historyListEl) return;
  const items = loadHistory();
  historyListEl.innerHTML = '';
  items.forEach(h=>{
    const date = new Date(h.when);
    const li = document.createElement('li');
    li.textContent = `${h.text} — ${date.toLocaleString()}`;
    historyListEl.appendChild(li);
  });
}
historyClearBtn && historyClearBtn.addEventListener('click', ()=>{ saveHistory([]); drawHistory(); });

addBtn.addEventListener('click', addTodo);
inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addTodo();
});

filterBtns.forEach(btn=>{
  btn.addEventListener('click', ()=>{
    filterBtns.forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.getAttribute('data-filter');
    draw();
  });
});

searchEl.addEventListener('input', ()=>{
  searchQuery = searchEl.value.trim().toLowerCase();
  draw();
});

refresh();

// ---------- Reminder Banner ----------
function updateReminder(items) {
  const remaining = items.filter(t => !t.done).length;
  if (remaining > 0) {
    reminderEl.classList.remove('hidden');
    reminderEl.textContent = `You have ${remaining} task${remaining>1?'s':''} pending. Keep going!`;
  } else {
    reminderEl.classList.add('hidden');
  }
}

function updateStats(items){
  const done = items.filter(t=>t.done).length;
  const total = items.length;
  const remaining = total - done;
  countRemainingEl.textContent = remaining;
  countDoneEl.textContent = done;
  const pct = total===0 ? 0 : Math.round((done/total)*100);
  progressEl.style.width = pct + '%';
}

// ---------- Pomodoro Timer ----------
const pomoTimeEl = document.getElementById('pomo-time');
const pomoLabelEl = document.getElementById('pomo-label');
const pomoRingEl = document.getElementById('pomo-ring');
const startBtn = document.getElementById('pomo-start');
const pauseBtn = document.getElementById('pomo-pause');
const resetBtn = document.getElementById('pomo-reset');
const addBreakBtn = document.getElementById('pomo-add-break');

let timerId = null;
let isBreak = false;
let cycleCount = 0;
// Settings with persistence
const SETTINGS_KEY = 'ff:settings';
const TASKS_KEY = 'ff:tasks';
const ORDER_KEY = 'ff:order';
const HISTORY_KEY = 'ff:history';

let settings = loadSettings();

let remainingSeconds = settings.focus*60; // default focus
let phaseTotal = settings.focus*60;

function fmt(sec){
  const m = Math.floor(sec/60).toString().padStart(2,'0');
  const s = Math.floor(sec%60).toString().padStart(2,'0');
  return `${m}:${s}`;
}

function updatePomoUI(){
  pomoTimeEl.textContent = fmt(remainingSeconds);
  pomoLabelEl.textContent = isBreak ? (cycleCount%4===0? 'Long Break' : 'Break') : 'Focus';
  pomoLabelEl.className = `px-2 py-1 rounded-md text-xs ${isBreak? 'bg-emerald-50 text-emerald-700':'bg-indigo-50 text-indigo-700'}`;
  const pct = Math.max(0, Math.min(100, Math.round(((phaseTotal-remainingSeconds)/phaseTotal)*100)));
  if (pomoRingEl){
    pomoRingEl.style.setProperty('--pct', pct);
    pomoRingEl.style.setProperty('--ring-color', isBreak ? 'var(--emerald)' : 'var(--indigo)');
  }
}

function nextPhase(){
  isBreak = !isBreak;
  if (isBreak){
    cycleCount += 1;
    const isLong = (cycleCount % settings.interval) === 0;
    remainingSeconds = (isLong ? settings.long : settings.short) * 60;
    phaseTotal = remainingSeconds;
  } else {
    remainingSeconds = settings.focus*60;
    phaseTotal = remainingSeconds;
  }
  notify(`${isBreak? 'Break time':'Focus time'}`);
  if (settings.sound) beep();
  updatePomoUI();
}

function tick(){
  if (remainingSeconds<=0){
    nextPhase();
    return;
  }
  remainingSeconds -= 1;
  updatePomoUI();
}

startBtn.addEventListener('click', ()=>{
  if (timerId) return;
  timerId = setInterval(tick, 1000);
});
pauseBtn.addEventListener('click', ()=>{
  if (!timerId) return;
  clearInterval(timerId); timerId=null;
});
resetBtn.addEventListener('click', ()=>{
  clearInterval(timerId); timerId=null;
  isBreak=false; cycleCount=0; remainingSeconds=settings.focus*60; phaseTotal=settings.focus*60; updatePomoUI();
});

addBreakBtn && addBreakBtn.addEventListener('click', ()=>{
  // If already on break, extend by 5 minutes; otherwise switch to a 5-minute break.
  const extra = 5*60;
  if (isBreak) {
    remainingSeconds += extra; phaseTotal += extra;
  } else {
    isBreak = true; remainingSeconds = extra; phaseTotal = extra;
  }
  if (settings.sound) beep();
  updatePomoUI();
  toast('Break extended by 5 minutes','info');
});

updatePomoUI();

// ---------- Motivation & Techniques ----------
const quotes = [
  'Small progress is still progress.',
  'Focus on the next action, not the entire mountain.',
  'Consistency beats intensity.',
  'Start where you are. Use what you have. Do what you can.',
  'Done is better than perfect.'
];
const techniques = [
  '2‑Minute Rule: if it takes < 2 minutes, do it now.',
  'Eat the Frog: do the hardest task first.',
  'Time Blocking: schedule deep work blocks on your calendar.',
  'Batching: group similar tasks to reduce context switching.',
  'Checklists: break tasks into smaller verifiable steps.'
];

const quoteEl = document.getElementById('quote');
const techniqueEl = document.getElementById('technique');
const nextQuoteBtn = document.getElementById('next-quote');
const nextTechBtn = document.getElementById('next-tech');
const fquoteEl = document.getElementById('fquote');
const ftechEl = document.getElementById('ftech');
const fnextQuoteBtn = document.getElementById('fnext-quote');
const fnextTechBtn = document.getElementById('fnext-tech');
const floatNote = document.getElementById('float-note');
const floatMin = document.getElementById('float-min');

function pick(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
function showQuote(){
  const q = '“' + pick(quotes) + '”';
  if (quoteEl) quoteEl.textContent = q;
  if (fquoteEl) fquoteEl.textContent = q;
}
function showTechnique(){
  const t = pick(techniques);
  if (techniqueEl) techniqueEl.textContent = t;
  if (ftechEl) ftechEl.textContent = t;
}

nextQuoteBtn && nextQuoteBtn.addEventListener('click', showQuote);
nextTechBtn && nextTechBtn.addEventListener('click', showTechnique);
fnextQuoteBtn && fnextQuoteBtn.addEventListener('click', showQuote);
fnextTechBtn && fnextTechBtn.addEventListener('click', showTechnique);
showQuote();
showTechnique();

// ---------- Notifications helper ----------
function notify(message){
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    new Notification(message);
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission().then(p=>{ if(p==='granted') new Notification(message); });
  }
}

function toast(msg, type='info'){
  if (!toastRoot) return;
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.textContent = msg;
  toastRoot.appendChild(t);
  setTimeout(()=>{ t.style.opacity='0'; t.style.transform='translateY(6px)'; }, 2200);
  setTimeout(()=>{ t.remove(); }, 2800);
}

// ---------- Export / Import ----------
exportBtn && exportBtn.addEventListener('click', ()=>{
  const blob = new Blob([JSON.stringify({ tasks: currentItems, settings }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'focusflow-export.json'; a.click();
  URL.revokeObjectURL(url);
});
importFile && importFile.addEventListener('change', async (e)=>{
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const text = await file.text();
  try{
    const data = JSON.parse(text);
    if (data.settings) { localStorage.setItem(SETTINGS_KEY, JSON.stringify(data.settings)); settings = loadSettings(); }
    if (Array.isArray(data.tasks)) {
      // replace server tasks with imported
      const server = await API.list();
      for (const t of server) { await fetch(`/api/todo/${t.id}`, { method: 'DELETE' }); }
      for (const t of data.tasks) { const created = await API.add(t.text); if (t.done) await API.toggle(created.id); }
    }
    await refresh();
  }catch(err){ alert('Import failed: ' + err.message); }
  e.target.value = '';
});

// ---------- Keyboard shortcuts ----------
document.addEventListener('keydown', (e)=>{
  if (e.target.matches('input, textarea')) return;
  if (e.key === 'n' || e.key === 'N') { inputEl.focus(); }
  if (e.key === '/') { e.preventDefault(); searchEl.focus(); }
  if (e.key === '1') document.querySelector("a[href='#section-tasks']").click();
  if (e.key === '2') document.querySelector("a[href='#section-pomodoro']").click();
  if (e.key === '3') document.querySelector("a[href='#section-motivation']").click();
});

// ---------- Theme toggle ----------
function applyTheme(){
  const dark = localStorage.getItem('ff:theme') === 'dark';
  document.documentElement.classList.toggle('dark', dark);
  themeBtn && (themeBtn.textContent = dark ? 'Light' : 'Dark');
}
applyTheme();
themeBtn && themeBtn.addEventListener('click', ()=>{
  const dark = !(localStorage.getItem('ff:theme') === 'dark');
  localStorage.setItem('ff:theme', dark ? 'dark' : 'light');
  applyTheme();
});

// ---------- Settings Modal ----------
function loadSettings(){
  try{ const s = JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}');
    return {
      focus: s.focus||25,
      short: s.short||5,
      long: s.long||15,
      interval: s.interval||4,
      sound: !!s.sound
    };
  }catch{ return { focus:25, short:5, long:15, interval:4, sound:false }; }
}
function openSettings(){
  setFocusEl.value = settings.focus;
  setShortEl.value = settings.short;
  setLongEl.value = settings.long;
  setIntervalEl.value = settings.interval;
  setSoundEl.checked = settings.sound;
  modalEl.classList.remove('hidden');
}
function closeSettings(){ modalEl.classList.add('hidden'); }
settingsBtn && settingsBtn.addEventListener('click', openSettings);
modalCancel && modalCancel.addEventListener('click', closeSettings);
modalSave && modalSave.addEventListener('click', ()=>{
  settings = {
    focus: Math.max(1, parseInt(setFocusEl.value||'25',10)),
    short: Math.max(1, parseInt(setShortEl.value||'5',10)),
    long: Math.max(1, parseInt(setLongEl.value||'15',10)),
    interval: Math.max(1, parseInt(setIntervalEl.value||'4',10)),
    sound: !!setSoundEl.checked
  };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  // reset current phase to new settings
  isBreak=false; cycleCount=0; remainingSeconds=settings.focus*60; phaseTotal=settings.focus*60; updatePomoUI();
  closeSettings();
});

// ---------- Sounds (WebAudio) ----------
let audioCtx;
function beep(){
  try{
    audioCtx = audioCtx || new (window.AudioContext||window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type='sine'; o.frequency.value=880; // A5
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.2, audioCtx.currentTime+0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime+0.4);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime+0.45);
  }catch{}
}

// ---------- Persistence, order, DnD ----------
function saveTasksLocal(){
  localStorage.setItem(TASKS_KEY, JSON.stringify(currentItems));
  const order = Array.from(listEl.children).map(li=>parseInt(li.getAttribute('data-id'),10));
  localStorage.setItem(ORDER_KEY, JSON.stringify(order));
}
function loadTasksLocal(){
  try { return JSON.parse(localStorage.getItem(TASKS_KEY)||'[]'); } catch { return []; }
}
function loadOrder(){
  try { return JSON.parse(localStorage.getItem(ORDER_KEY)||'[]'); } catch { return []; }
}

function applyOrder(items){
  const order = loadOrder();
  if (!order.length) return items;
  const map = new Map(items.map(t=>[t.id, t]));
  const ordered = [];
  order.forEach(id=>{ if(map.has(id)) ordered.push(map.get(id)); });
  items.forEach(t=>{ if(!order.includes(t.id)) ordered.push(t); });
  return ordered;
}

// On first load, if backend is empty but local has tasks, restore to backend
async function reconcileWithBackend(){
  const local = loadTasksLocal();
  if (!local.length) return;
  const server = await API.list();
  if (server.length===0){
    for (const t of local){ await API.add(t.text); if (t.done) await API.toggle(t.id||1); }
  }
}

// DnD handlers
function enableDrag(){
  Array.from(listEl.children).forEach(li=>{
    li.setAttribute('draggable','true');
    li.addEventListener('dragstart', e=>{ e.dataTransfer.setData('text/plain', li.getAttribute('data-id')); });
    li.addEventListener('dragover', e=>{ e.preventDefault(); });
    li.addEventListener('drop', e=>{
      e.preventDefault();
      const draggedId = e.dataTransfer.getData('text/plain');
      const target = li;
      const dragged = Array.from(listEl.children).find(x=>x.getAttribute('data-id')===draggedId);
      if (dragged && target && dragged!==target){ listEl.insertBefore(dragged, target); saveTasksLocal(); }
    });
  });
}

// ---------- Subnav active state via IntersectionObserver ----------
const sections = [
  { id: 'section-tasks', el: document.getElementById('section-tasks') },
  { id: 'section-pomodoro', el: document.getElementById('section-pomodoro') },
  { id: 'sticky-note', el: document.getElementById('sticky-note') },
];
const subTabs = Array.from(document.querySelectorAll('.subtab'));
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries)=>{
    entries.forEach(entry=>{
      if (entry.isIntersecting) {
        const id = entry.target.id;
        subTabs.forEach(t=>{
          t.classList.toggle('active', t.getAttribute('href') === '#' + id);
        });
      }
    });
  }, { threshold: 0.5 });
  sections.forEach(s=> s.el && observer.observe(s.el));
}

// Floating note minimize state
if (floatNote && floatMin){
  const key = 'ff:float:min';
  const apply = ()=>{
    const m = localStorage.getItem(key) === '1';
    floatNote.classList.toggle('minimized', m);
    floatMin.textContent = m ? '+' : '−';
  };
  apply();
  floatMin.addEventListener('click', ()=>{
    const m = !(localStorage.getItem(key) === '1');
    localStorage.setItem(key, m ? '1' : '0');
    apply();
  });
}



