// Virtual cube: the Timer's second tab. Turn the on-screen cube with the keyboard, using csTimer's key layout.
// Moves go out as 'cube-move' events, exactly like a smart cube, so tracking, timing and splits all work.
// shortcut: face turns only; csTimer's rotation and wide-move keys are left out because the
// scramble tracker and split detection assume the cube is never rotated.
const KEYS = {
  j: 'U', f: "U'",
  i: 'R', k: "R'",
  d: 'L', e: "L'",
  h: 'F', g: "F'",
  s: 'D', l: "D'",
  w: 'B', o: "B'",
};
const STORE = 'cubeup.virtual';

const $ = (id) => document.getElementById(id);
const tabs = { smart: $('tab-smart'), virtual: $('tab-virtual') };
let on = false;

function set(virtual, focus) {
  on = virtual;
  for (const [name, tab] of Object.entries(tabs)) {
    const selected = (name === 'virtual') === on;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focus) tab.focus();
  }
  $('timer-panel').setAttribute('aria-labelledby', on ? 'tab-virtual' : 'tab-smart');
  $('virtual-keys').hidden = !on;
  $('smart-info').hidden = on;
  try { localStorage.setItem(STORE, on ? '1' : '0'); } catch { /* storage blocked */ }
}

let saved = false;
try { saved = localStorage.getItem(STORE) === '1'; } catch { /* storage blocked */ }
set(saved, false);

tabs.smart.addEventListener('click', () => set(false, false));
tabs.virtual.addEventListener('click', () => {
  set(true, false);
  tabs.virtual.blur(); // so the next letter turns the cube instead of acting on the tab
});
// Arrow keys move between tabs, as tabs usually do.
for (const tab of Object.values(tabs)) {
  tab.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); set(!on, true); }
  });
}

addEventListener('keydown', (e) => {
  if (!on || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (location.hash !== '#/timer') return;
  if (document.querySelector('dialog[open]') || e.target.closest('input, select, textarea')) return;
  const move = KEYS[e.key.toLowerCase()];
  if (!move) return;
  e.preventDefault();
  document.dispatchEvent(new CustomEvent('cube-move', { detail: move }));
});
