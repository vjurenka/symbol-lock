import { K_OPTIONS, N_OPTIONS, makeSecret, score } from './logic.js';
import { SETS } from './sets.js';

// ------------------------------------------------------------------ storage
const LS = 'symbolLock.v1.';
const load = (key, fallback) => {
  try { const v = localStorage.getItem(LS + key); return v == null ? fallback : JSON.parse(v); }
  catch { return fallback; }
};
const save = (key, value) => { try { localStorage.setItem(LS + key, JSON.stringify(value)); } catch { /* private mode */ } };
const statsKey = (k, n) => `stats_${k}_${n}`;
const getStats = (k, n) => load(statsKey(k, n), { best: 0, solved: 0 });

// ------------------------------------------------------------------ state
// state = { k, n, secret, history: [{guess, exact, misplaced}], dials, sel, done }
let state = load('game', null);
if (!state || !Array.isArray(state.secret) || !Array.isArray(state.history)) state = null;

const $ = sel => document.querySelector(sel);
const el = (tag, cls, parent) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (parent) parent.appendChild(e);
  return e;
};
// Symbol set: purely visual. Puzzles store symbol positions (0..5), so a set can change mid-game.
let setId = load('set', 'boudoir');
if (!SETS.some(x => x.id === setId)) setId = 'boudoir';
const curSet = () => SETS.find(x => x.id === setId);
const symName = (s, set = curSet()) => set.symbols[s].name;
const iconUrl = (s, set = curSet()) => `icons/${set.id}/${set.symbols[s].id}.webp`;
const icon = (s, cls, parent, set = curSet()) => {
  const img = el('img', cls, parent);
  img.src = iconUrl(s, set);
  img.alt = symName(s, set);
  img.draggable = false;
  return img;
};

function newGame(k, n) {
  const prevDials = state?.dials ?? [];
  save('k', k); save('n', n);
  state = {
    k, n,
    secret: makeSecret(k, n),
    history: [],
    // Keep earlier dial positions where they still fit, so the lock doesn't jump.
    dials: Array.from({ length: n }, (_, i) => (prevDials[i] ?? 0) < k ? (prevDials[i] ?? 0) : 0),
    sel: 0,
    done: false,
  };
  persist();
  renderAll();
}

const persist = () => save('game', state);

// ------------------------------------------------------------------ rendering
const dialsBox = $('#dials');
const historyBox = $('#history');
const paletteBox = $('#palette');

function renderAll() {
  $('#size-pill').textContent = `${state.k} symbols · ${state.n} dials`;
  document.documentElement.style.setProperty('--n', state.n);
  document.documentElement.style.setProperty('--k', state.k);
  renderCounter();
  renderDials();
  renderPalette();
  historyBox.replaceChildren();
  state.history.forEach((h, i) => addRow(h, i + 1, false));
  renderEmptyHint();
  scrollHistory(false);
}

function renderCounter() {
  $('#guess-counter').textContent = `Guess ${state.history.length + 1}`;
}

function renderEmptyHint() {
  $('#empty-hint').hidden = state.history.length > 0;
}

function renderDials() {
  dialsBox.replaceChildren();
  for (let i = 0; i < state.n; i++) {
    const d = el('button', 'dial', dialsBox);
    d.type = 'button';
    d.dataset.i = i;
    d.setAttribute('aria-label', `Dial ${i + 1}`);
    const drum = el('div', 'drum', d);
    for (const off of [-1, 0, 1]) {
      const slot = el('div', 'slot ' + (off === 0 ? 'cur' : off < 0 ? 'prev' : 'next'), drum);
      icon(0, '', slot);
    }
    refreshDial(i);
    attachDialGestures(d, i);
  }
  refreshSelection();
}

function refreshDial(i, dir = 0) {
  const d = dialsBox.children[i];
  if (!d) return;
  const k = state.k, v = state.dials[i];
  const imgs = d.querySelectorAll('img');
  [(v - 1 + k) % k, v, (v + 1) % k].forEach((s, j) => { imgs[j].src = iconUrl(s); imgs[j].alt = symName(s); });
  if (dir) {
    const drum = d.querySelector('.drum');
    drum.classList.remove('spin-up', 'spin-down');
    void drum.offsetWidth; // restart the animation
    drum.classList.add(dir > 0 ? 'spin-up' : 'spin-down');
  }
}

function refreshSelection() {
  [...dialsBox.children].forEach((d, i) => d.classList.toggle('selected', i === state.sel));
}

function renderPalette() {
  paletteBox.replaceChildren();
  for (let s = 0; s < state.k; s++) {
    const b = el('button', 'pal', paletteBox);
    b.type = 'button';
    b.setAttribute('aria-label', symName(s));
    icon(s, '', b);
    b.addEventListener('click', () => setSelected(s));
  }
}

function addRow(h, number, animate) {
  const row = el('button', 'row', historyBox);
  row.type = 'button';
  row.title = 'Tap to put this guess back on the dials';
  el('span', 'row-num', row).textContent = number;
  const icons = el('span', 'row-icons', row);
  h.guess.forEach(s => icon(s, 'row-icon', icons));
  const pegs = el('span', 'pegs', row);
  for (let i = 0; i < state.n; i++) {
    el('span', 'peg ' + (i < h.exact ? 'exact' : i < h.exact + h.misplaced ? 'misplaced' : 'none'), pegs);
  }
  if (animate) row.classList.add('fresh');
  row.addEventListener('click', () => {
    if (state.done) return;
    state.dials = h.guess.slice();
    for (let i = 0; i < state.n; i++) refreshDial(i, 1);
    persist();
    toast('Guess loaded onto the dials');
  });
  [...historyBox.children].forEach(r => r.classList.toggle('latest', r === row));
}

function scrollHistory(smooth) {
  const wrap = $('#history-wrap');
  wrap.scrollTo({ top: wrap.scrollHeight, behavior: smooth ? 'smooth' : 'instant' });
}

let toastTimer = 0;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1600);
}

// ------------------------------------------------------------------ input
function turn(i, dir) {
  if (state.done) return;
  state.dials[i] = (state.dials[i] + dir + state.k) % state.k;
  refreshDial(i, dir);
  persist();
}

function select(i) {
  state.sel = Math.max(0, Math.min(state.n - 1, i));
  refreshSelection();
  persist();
}

function setSelected(s) {
  if (state.done) return;
  const i = state.sel;
  const dir = s === state.dials[i] ? 0 : 1;
  state.dials[i] = s;
  refreshDial(i, dir);
  // Auto-advance so a whole combination is n taps on the palette.
  if (i < state.n - 1) state.sel = i + 1;
  refreshSelection();
  persist();
}

/** Tap = select the dial; vertical swipe = spin it (one step per ~34 px). */
function attachDialGestures(d, i) {
  let startY = 0, lastStep = 0, moved = false, active = false;
  d.addEventListener('pointerdown', e => {
    active = true; moved = false; startY = e.clientY; lastStep = 0;
    d.setPointerCapture(e.pointerId);
  });
  d.addEventListener('pointermove', e => {
    if (!active) return;
    const step = Math.trunc((e.clientY - startY) / 34);
    if (step !== lastStep) {
      // Swipe up -> next symbol (the drum rolls upward).
      turn(i, step < lastStep ? 1 : -1);
      lastStep = step;
      moved = true;
      if (state.sel !== i) select(i);
    }
  });
  const end = () => {
    if (!active) return;
    active = false;
    if (!moved) select(i);
  };
  d.addEventListener('pointerup', end);
  d.addEventListener('pointercancel', () => { active = false; });
  d.addEventListener('wheel', e => { e.preventDefault(); turn(i, e.deltaY > 0 ? 1 : -1); }, { passive: false });
}

function check() {
  if (state.done) return;
  const guess = state.dials.slice();
  if (state.history.some(h => h.guess.every((s, i) => s === guess[i]))) {
    toast('You already tried that one');
    shake($('#lock'));
    return;
  }
  const h = { guess, ...score(state.secret, guess, state.k) };
  state.history.push(h);
  addRow(h, state.history.length, true);
  renderCounter();
  renderEmptyHint();
  scrollHistory(true);
  if (h.exact === state.n) solved();
  else { state.sel = 0; refreshSelection(); }
  persist();
}

function shake(node) {
  node.classList.remove('shake');
  void node.offsetWidth;
  node.classList.add('shake');
}

// ------------------------------------------------------------------ end / menu sheet
let pendingK = 5, pendingN = 5;

function solved() {
  state.done = true;
  const st = getStats(state.k, state.n);
  const guesses = state.history.length;
  const prevBest = st.best;
  st.solved++;
  if (!st.best || guesses < st.best) st.best = guesses;
  save(statsKey(state.k, state.n), st);
  persist();

  let line = guesses === 1 ? 'First try!' : `Solved in ${guesses} guesses`;
  if (!prevBest) line += ' · first solve at this size';
  else if (guesses < prevBest) line += ` · new best (was ${prevBest})`;
  else line += ` · best ${prevBest}`;
  document.body.classList.add('unlocked');
  setTimeout(() => openSheet('end', 'Unlocked!', line), 700);
}

function reopenEnd() {
  const won = state.history.at(-1)?.exact === state.n;
  if (won) {
    document.body.classList.add('unlocked');
    const g = state.history.length;
    openSheet('end', 'Unlocked!', g === 1 ? 'First try!' : `Solved in ${g} guesses`);
  } else {
    openSheet('reveal', 'The combination was', `After ${state.history.length} ${state.history.length === 1 ? 'guess' : 'guesses'}`);
  }
}

function giveUp() {
  state.done = true;
  persist();
  openSheet('reveal', 'The combination was', `After ${state.history.length} ${state.history.length === 1 ? 'guess' : 'guesses'}`);
}

/** mode: 'end' (solved), 'reveal' (gave up), 'menu' (mid-game settings). */
function openSheet(mode, title, line) {
  pendingK = state.k; pendingN = state.n;
  const sheet = $('#sheet');
  sheet.dataset.mode = mode;
  $('#sheet-title').textContent = title;
  $('#sheet-line').textContent = line ?? '';
  renderCombo();
  renderSetPicker();
  $('#btn-giveup').hidden = mode !== 'menu' || state.done;
  $('#btn-close').hidden = mode !== 'menu';
  $('#btn-play').textContent = mode === 'menu' ? 'New puzzle' : 'Play';
  renderOptions();
  $('#scrim').classList.add('open');
  sheet.classList.add('open');
}

function renderCombo() {
  const combo = $('#sheet-combo');
  combo.replaceChildren();
  if ($('#sheet').dataset.mode !== 'menu') state.secret.forEach(s => { const f = el('span', 'combo-frame', combo); icon(s, '', f); });
}

function renderSetPicker() {
  const box = $('#sets');
  box.replaceChildren();
  for (const set of SETS) {
    const b = el('button', 'set-card' + (set.id === setId ? ' on' : ''), box);
    b.type = 'button';
    const pics = el('span', 'set-pics', b);
    [0, 1, 2].forEach(s => icon(s, '', pics, set));
    el('span', 'set-name', b).textContent = set.title;
    b.addEventListener('click', () => chooseSet(set.id));
  }
  const on = box.querySelector('.on');
  if (on) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
}

function chooseSet(id) {
  if (id === setId) return;
  setId = id;
  save('set', id);
  const scroll = $('#sets').scrollLeft;
  renderAll();          // dials, palette and history switch to the new pictures
  renderCombo();
  renderSetPicker();
  $('#sets').scrollLeft = scroll;
}

function closeSheet() {
  $('#scrim').classList.remove('open');
  $('#sheet').classList.remove('open');
}

function renderOptions() {
  const mk = (box, opts, cur, onPick) => {
    box.replaceChildren();
    for (const v of opts) {
      const b = el('button', 'seg' + (v === cur ? ' on' : ''), box);
      b.type = 'button';
      b.textContent = v;
      b.addEventListener('click', () => { onPick(v); renderOptions(); });
    }
  };
  mk($('#opt-k'), K_OPTIONS, pendingK, v => { pendingK = v; });
  mk($('#opt-n'), N_OPTIONS, pendingN, v => { pendingN = v; });
  const st = getStats(pendingK, pendingN);
  $('#opt-stats').textContent = st.solved
    ? `Best ${st.best} · solved ${st.solved}×`
    : 'Not solved yet at this size';
}

function play() {
  document.body.classList.remove('unlocked');
  closeSheet();
  newGame(pendingK, pendingN);
}

// ------------------------------------------------------------------ help
function openHelp() { $('#help').classList.add('open'); $('#scrim').classList.add('open'); }
function closeHelp() { $('#help').classList.remove('open'); if (!$('#sheet').classList.contains('open')) $('#scrim').classList.remove('open'); }

// ------------------------------------------------------------------ boot
$('#btn-check').addEventListener('click', check);
$('#btn-menu').addEventListener('click', () => openSheet('menu', 'Menu', ''));
$('#btn-play').addEventListener('click', play);
$('#btn-close').addEventListener('click', closeSheet);
$('#btn-giveup').addEventListener('click', () => { closeSheet(); setTimeout(giveUp, 250); });
$('#btn-help').addEventListener('click', openHelp);
$('#btn-help-close').addEventListener('click', closeHelp);
$('#scrim').addEventListener('click', () => {
  if ($('#help').classList.contains('open')) closeHelp();
  else if ($('#sheet').dataset.mode === 'menu') closeSheet();
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if ($('#sheet').classList.contains('open')) { if ($('#sheet').dataset.mode !== 'menu') play(); }
  else check();
});

if (state) {
  renderAll();
  if (state.done) reopenEnd(); // reloaded on the end screen: show it again
} else newGame(Math.min(6, Math.max(5, load('k', 5))), Math.min(7, Math.max(4, load('n', 5))));
if (!load('seenHelp', false)) { save('seenHelp', true); openHelp(); }

// Test hook for the automated check (harmless in normal play).
window.__symbolLock = { get state() { return state; }, get set() { return setId; }, chooseSet, check, newGame, setDials(v) { state.dials = v.slice(); for (let i = 0; i < state.n; i++) refreshDial(i); persist(); } };

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
