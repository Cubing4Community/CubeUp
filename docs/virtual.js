// Virtual cube: the Timer's second tab. It has its own 3D cube, arrives already scrambled,
// and turns with the keyboard using csTimer's key layout. Moves go out as 'cube-move' events
// marked source 'virtual', so tracking, timing and splits work as they do for a smart cube.
// shortcut: face turns only; csTimer's rotation and wide-move keys are left out because
// split detection assumes the cube is never rotated.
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
let player;
let scramble = ''; // latest scramble, applied to the virtual cube as its starting state

// A different view from the smart cube: classic stickers with the hidden faces floating beside it.
import('https://cdn.cubing.net/v0/js/cubing/twisty').then(({ TwistyPlayer }) => {
  player = new TwistyPlayer({
    puzzle: '3x3x3',
    visualization: '3D',
    background: 'none',
    controlPanel: 'none',
    hintFacelets: 'floating',
    tempoScale: 5,
  });
  $('virtual-cube').append(player);
  applyScramble();
}).catch(console.error);

function applyScramble() {
  if (!player) return;
  player.experimentalSetupAlg = scramble;
  player.alg = '';
}

function set(virtual, focus, initial = false) {
  const changed = virtual !== on;
  on = virtual;
  document.body.dataset.cubeMode = on ? 'virtual' : 'smart';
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
  // A fresh scramble for the other cube, so neither inherits a half-finished attempt.
  if (changed && !initial) $('new-scramble').click();
}

let saved = false;
try { saved = localStorage.getItem(STORE) === '1'; } catch { /* storage blocked */ }
set(saved, false, true);

tabs.smart.addEventListener('click', () => set(false, false));
tabs.virtual.addEventListener('click', () => {
  set(true, false);
  tabs.virtual.blur(); // so the next key turns the cube instead of acting on the tab
});
// Arrow keys move between tabs, as tabs usually do.
for (const tab of Object.values(tabs)) {
  tab.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); set(!on, true); }
  });
}

// Every new scramble becomes the virtual cube's starting state.
document.addEventListener('scramble', (e) => {
  if (e.detail.target !== 'practice-scramble') return;
  scramble = e.detail.text;
  applyScramble();
});

addEventListener('keydown', (e) => {
  if (!on || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (location.hash !== '#/timer') return;
  if (document.querySelector('dialog[open]') || e.target.closest('input, select, textarea, button')) return;
  if (e.key === ' ') {
    e.preventDefault();
    document.dispatchEvent(new CustomEvent('virtual-inspect'));
    return;
  }
  const move = KEYS[e.key.toLowerCase()];
  if (!move) return;
  e.preventDefault();
  player?.experimentalAddMove(move);
  const event = new CustomEvent('cube-move', { detail: move });
  event.source = 'virtual';
  document.dispatchEvent(event);
});
