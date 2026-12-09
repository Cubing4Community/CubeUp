// Smart cubes (GAN, QiYi, MoYu, GoCube, Giiker) over Web Bluetooth.
// Brand detection and decryption: smartcube-web-bluetooth (MIT), built into vendor/ at a pinned commit.
const LIB = './vendor/smartcube-web-bluetooth.js';
const MAC = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/;
const KEY = 'cubeup.mac'; // kept in this browser only, never in the repo

const $ = (id) => document.getElementById(id);
const form = $('cube-form');
const input = $('cube-mac');
const button = $('cube-connect');
let lib, conn, moves = [];

// One 3D cube per spot. Never move a player: it builds a new 3D view each time it is re-added.
let players = [];
import('https://cdn.cubing.net/v0/js/cubing/twisty').then(({ TwistyPlayer }) => {
  players = ['cube-view', 'practice-cube'].map((spot) => {
    const p = new TwistyPlayer({
      puzzle: '3x3x3',
      background: 'none',
      controlPanel: 'none',
      hintFacelets: 'none',
      tempoScale: 7.5, // quick turns so the display keeps up with fast solving
      visualization: 'PG3D', // crisper black-plastic look
      backView: 'top-right', // small mirrored view of the hidden faces
    });
    $(spot).append(p);
    return p;
  });
}).catch(console.error);
  
// Reset only the on-screen cube and the scramble; the real cube keeps its own state.
$('reset-cube').addEventListener('click', () => {
  players.forEach((p) => { p.alg = ''; });
  $('new-scramble').click();
});

try { input.value = localStorage.getItem(KEY) ?? ''; } catch { /* storage blocked */ }

// Load early: the Bluetooth picker must open soon after the click.
const load = () => (lib ??= import(LIB).catch((err) => { lib = undefined; throw err; }));
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-open="pair"]')) load().catch(console.error);
});

const say = (text) => { $('cube-message').textContent = text; };
function status(text) {
  document.querySelectorAll('[data-cube-status]').forEach((el) => { el.textContent = text; });
}

function disconnected() {
  conn = undefined;
  button.textContent = 'Connect';
  status('Not connected');
  $('cube-battery').textContent = '—';
}

// Smart cube moves turn these 3D cubes; the virtual cube has its own view in virtual.js.
document.addEventListener('cube-move', (e) => {
  if (e.source === 'virtual') return;
  players.forEach((p) => p.experimentalAddMove(e.detail));
  moves = [...moves, e.detail].slice(-12);
  $('cube-moves').textContent = moves.join(' ');
});

function onEvent(event) {
  if (event.type === 'MOVE') {
    const move = new CustomEvent('cube-move', { detail: event.move });
    move.source = 'smart';
    document.dispatchEvent(move);
  } else if (event.type === 'BATTERY') {
    $('cube-battery').textContent = `${event.batteryLevel}%`;
  } else if (event.type === 'DISCONNECT') {
    disconnected();
    say('Cube disconnected.');
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  button.disabled = true;
  try {
    if (conn) {
      await conn.disconnect();
      disconnected();
      say('Cube disconnected.');
      return;
    }
    if (!navigator.bluetooth) {
      say('This browser has no Web Bluetooth. Use Chrome or Edge. On Linux, also enable experimental web platform features.');
      return;
    }
    const mac = input.value.trim().toUpperCase();
    if (mac && !MAC.test(mac)) {
      say('The MAC address should look like AB:12:34:56:78:9A.');
      return;
    }
    say('Wake your cube, then choose it in the Bluetooth list.');
    const { connectSmartCube } = await load();
    // The brand is detected from the cube's Bluetooth name. QiYi usually finds its address on its own.
    conn = await connectSmartCube(async () => mac || null);
    moves = [];
    // shortcut: assumes the cube starts solved; read FACELETS events to sync a scrambled cube.
    players.forEach((p) => { p.alg = ''; });
    $('cube-moves').textContent = '—';
    conn.events$.subscribe(onEvent);
    status(`Connected: ${conn.protocol.name} (${conn.deviceName})`);
    button.textContent = 'Disconnect';
    say('Connected. Turn a face to check. No moves means the MAC address is wrong.');
    try { if (mac) localStorage.setItem(KEY, mac); } catch { /* storage blocked */ }
    // GAN drops all moves until it has received the cube state once. Not every brand has both.
    if (conn.capabilities.facelets) await conn.sendCommand({ type: 'REQUEST_FACELETS' });
    if (conn.capabilities.battery) await conn.sendCommand({ type: 'REQUEST_BATTERY' });
  } catch (err) {
    console.error(err);
    if (err.name === 'NotFoundError') say('No cube chosen.');
    else say(`Could not connect: ${err.message}`);
  } finally {
    button.disabled = false;
  }
});
