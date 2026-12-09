// Virtual cube: turn the on-screen cube with the keyboard, using csTimer's key layout.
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

const button = document.getElementById('virtual-toggle');
const keys = document.getElementById('virtual-keys');
let on = false;

function set(value) {
  on = value;
  button.setAttribute('aria-pressed', String(on));
  button.textContent = on ? 'Virtual cube: on' : 'Virtual cube: off';
  keys.hidden = !on;
  try { localStorage.setItem(STORE, on ? '1' : '0'); } catch { /* storage blocked */ }
}

let saved = false;
try { saved = localStorage.getItem(STORE) === '1'; } catch { /* storage blocked */ }
set(saved);

button.addEventListener('click', () => {
  set(!on);
  button.blur(); // so the next key turns the cube instead of pressing this button again
});

addEventListener('keydown', (e) => {
  if (!on || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (location.hash !== '#/timer') return;
  if (document.querySelector('dialog[open]') || e.target.closest('input, select, textarea')) return;
  const move = KEYS[e.key.toLowerCase()];
  if (!move) return;
  e.preventDefault();
  document.dispatchEvent(new CustomEvent('cube-move', { detail: move }));
});
