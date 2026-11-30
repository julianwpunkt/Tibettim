(() => {
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const VW = 256, VH = 224, TILE = 16, ROWS = 14, COLS = 170;
const WORLD_W = COLS * TILE;
const G = 900;

// ============================== LEVEL ==============================
const grid = Array.from({ length: ROWS }, () => Array(COLS).fill('.'));
const coins = [], enemies = [], npcs = [], facilities = [];

function block(c, r, w, h, ch) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) grid[r + j][c + i] = ch; }

// Boden
for (let c = 0; c < COLS; c++) { grid[12][c] = '#'; grid[13][c] = '#'; }
block(14, 11, 5, 1, '#');
block(45, 9, 8, 3, 'B');
block(40, 11, 2, 1, '-'); block(42, 10, 2, 1, '-');
block(78, 8, 7, 4, 'B');
block(73, 11, 2, 1, '-'); block(75, 10, 2, 1, '-'); block(76, 9, 2, 1, '-');

// Öffentliche Einrichtungen
block(66, 9, 3, 3, 'K');
block(96, 9, 3, 3, 'L');
block(124, 9, 3, 3, 'T');
// Rathaus (Ziel)
block(150, 7, 10, 5, 'R');

// Plattformen
const platforms = [
  [24,9],[25,9],[26,9],[27,9],[30,7],[31,7],[32,7],
  [56,8],[57,8],[58,8],[88,8],[89,8],[90,8],
  [108,9],[109,9],[110,9],[118,9],[119,9],[138,8],[139,8]
];
for (const [c, r] of platforms) grid[r][c] = '-';

// Münzen
const coinSpots = [
  [10,11],[11,11],[18,11],[19,11],[36,11],[37,11],[54,11],[55,11],[72,11],[73,11],
  [86,11],[87,11],[93,11],[94,11],[115,11],[116,11],[132,11],[133,11],[146,11],
  [25,8],[26,8],[31,6],[57,7],[89,7],[109,8],[118,8],[138,7]
];
for (const [c, r] of coinSpots) coins.push({ x: c * TILE + 8, y: r * TILE + 8, taken: false, t: Math.random() * 6 });

// Gegner ("Spekulanten")
function makeEnemy(x, y) { return { x, y, w: 11, h: 14, vx: 22, vy: 0, dead: false, t: Math.random() * 4, onGround: false }; }
for (const [c, r] of [[34,11],[62,11],[49,8],[81,7],[92,11],[114,11],[135,11],[141,11]]) enemies.push(makeEnemy(c * TILE + 2, r * TILE + 2));

// NPCs
function makeNpc(c, name, coat, hat, lines) {
  return { x: c * TILE, y: 11 * TILE + 1, w: 11, h: 15, name, coat, hat, lines, t: Math.random() * 3 };
}
npcs.push(makeNpc(8, 'FRAU PIEPENBRINK', '#8a4f9e', '#dedede', [
  'Tim! Endlich. Neu-Lhasa kippt aus den Wolken!',
  'Die Spekulanten haben Klinik, Bibliothek und Tram-Depot stillgelegt.',
  'Sammle Solidaritaetsmuenzen und zahl an den Baustellen ein!',
  'Und: Auf Spekulanten springen wirkt Wunder. Bestimmt, aber fair.'
]));
npcs.push(makeNpc(85, 'BRUNO, GEWERKSCHAFT', '#3f6db3', '#3a3a3a', [
  'Genosse Tim! Die Tram steht, seit das Depot dicht ist.',
  'Ohne oeffentliche Daseinsvorsorge bleibt eben alles liegen.',
  'Jede Muenze, die du einzahlst, ist eine fuer alle.'
]));
npcs.push(makeNpc(144, 'LEYLA, SCHUELERIN', '#d68f2f', '#5c3320', [
  'Ich lerne fuer die Pruefung ... auf der Treppe. Die Bibliothek ist zu.',
  'Der Stadtwerke-Fonds verlangt Muenzen fuer die Reparatur.',
  'Wenn alles laeuft: Der Buergermeister wartet im Rathaus. Bring den Mietendeckel mit!'
]));

// Einrichtungen aus der Karte lesen
const facDefs = {
  K: { name: 'KLINIK', cost: 8, col: '#e05252', lines: ['KLINIK REPARIERT! Behandlung gratis, wie immer.', 'Praevention statt Profit.'] },
  L: { name: 'BIBLIOTHEK', cost: 7, col: '#c98b3f', lines: ['BIBLIOTHEK REPARIERT! Bildung ist keine Ware.', 'Ausleihe weiterhin 0,00 Fr.'] },
  T: { name: 'TRAM-DEPOT', cost: 8, col: '#4fa3d1', lines: ['TRAM-DEPOT REPARIERT! Die Linie 1 faehrt wieder.', 'Takt statt Stau.'] }
};
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const ch = grid[r][c];
  if (facDefs[ch]) facilities.push({ type: ch, c, r, cx: (c + 1.5) * TILE, cost: facDefs[ch].cost, repaired: false });
}
const rathausX = 155 * TILE;

// ============================== SPIELZUSTAND ==============================
let state = 'title', time = 0, shake = 0, blink = 0;
let cam = { x: 0 };
let bestTime = null;

const player = { x: 3 * TILE, y: 0, w: 10, h: 15, vx: 0, vy: 0, onGround: false, facing: 1, animT: 0, inv: 0, hearts: 3, coinCount: 0, coyote: 0, jumpBuf: 0 };

function reset() {
  player.x = 3 * TILE; player.y = 12 * TILE - player.h;
  player.vx = 0; player.vy = 0; player.hearts = 3; player.coinCount = 0;
  player.inv = 0; player.facing = 1; player.animT = 0; player.onGround = false;
  for (const c of coins) c.taken = false;
  for (const e of enemies) { e.dead = false; e.vx = 22; e.vy = 0; }
  for (const f of facilities) f.repaired = false;
  time = 0; shake = 0; cam.x = 0; dlg = null;
}

// ============================== INPUT ==============================
const keys = {}, pressed = {};
window.addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
  initAudio();
  if (!ev.repeat) pressed[k] = true;
  keys[k] = true;
  if (k === 'm') muted = !muted;
  if (k === 'enter') {
    if (state === 'title') { state = 'play'; sfx.start(); }
    else if (state === 'gameover') { reset(); state = 'play'; }
    else if (state === 'win') { state = 'title'; }
  }
});
window.addEventListener('keyup', ev => { keys[ev.key.toLowerCase()] = false; });
const axis = () => (keys['arrowright'] || keys['d'] ? 1 : 0) - (keys['arrowleft'] || keys['a'] ? 1 : 0);
const hitInteract = () => pressed['e'] || pressed['arrowup'] || pressed['w'] || pressed[' '];
const hitJump = () => pressed[' '] || pressed['arrowup'] || pressed['w'];

// ============================== AUDIO ==============================
let AC = null, muted = false;
function initAudio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } }
function tone(f0, f1, dur, type, vol, delay) {
  if (!AC || muted) return;
  const t0 = AC.currentTime + (delay || 0);
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'square';
  o.frequency.setValueAtTime(f0, t0);
  o.frequency.linearRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(vol || 0.1, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(AC.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
const sfx = {
  jump: () => tone(300, 540, 0.13, 'square', 0.08),
  coin: () => { tone(880, 880, 0.06, 'square', 0.07); tone(1320, 1320, 0.1, 'square', 0.07, 0.06); },
  hurt: () => tone(220, 80, 0.28, 'sawtooth', 0.1),
  stomp: () => tone(200, 60, 0.16, 'square', 0.1),
  repair: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.12, 'square', 0.08, i * 0.09)),
  deny: () => tone(180, 120, 0.2, 'square', 0.08),
  start: () => [392, 523, 659].forEach((f, i) => tone(f, f, 0.1, 'square', 0.08, i * 0.08)),
  win: () => [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.16, 'square', 0.09, i * 0.14)),
  talk: () => tone(660, 660, 0.04, 'square', 0.05)
};

// ============================== DIALOG ==============================
let dlg = null;
function openDialog(lines) { dlg = { lines, idx: 0, chars: 0, t: 0 }; sfx.talk(); }
function updateDialog(dt) {
  if (!dlg) return;
  dlg.t += dt;
  const full = dlg.lines[dlg.idx];
  if (dlg.chars < full.length) {
    dlg.chars += dt * 45;
    if (hitInteract()) dlg.chars = full.length;
  } else if (hitInteract()) {
    dlg.idx++; dlg.chars = 0;
    if (dlg.idx >= dlg.lines.length) dlg = null;
  }
}
const shownChars = () => (dlg ? Math.floor(dlg.chars) : 0);

// ============================== KOLLISION ==============================
function tileAt(px, py) {
  const c = Math.floor(px / TILE), r = Math.floor(py / TILE);
  if (c < 0 || c >= COLS) return '#';
  if (r < 0 || r >= ROWS) return '.';
  return grid[r][c];
}
const isSolid = ch => '#BLKTR'.includes(ch);

function moveX(e, dt) {
  e.hitWall = false;
  e.x += e.vx * dt;
  const ys = [e.y + 2, e.y + e.h / 2, e.y + e.h - 2];
  if (e.vx > 0) {
    for (const yy of ys) if (isSolid(tileAt(e.x + e.w, yy))) { e.x = Math.floor((e.x + e.w) / TILE) * TILE - e.w - 0.01; e.hitWall = true; break; }
  } else if (e.vx < 0) {
    for (const yy of ys) if (isSolid(tileAt(e.x, yy))) { e.x = (Math.floor(e.x / TILE) + 1) * TILE + 0.01; e.hitWall = true; break; }
  }
}
function moveY(e, dt, oneway) {
  e.vy += G * dt; if (e.vy > 420) e.vy = 420;
  const prevBottom = e.y + e.h;
  e.y += e.vy * dt;
  e.onGround = false;
  const c1 = Math.floor((e.x + 1) / TILE), c2 = Math.floor((e.x + e.w - 1) / TILE);
  if (e.vy > 0) {
    const r = Math.floor((e.y + e.h) / TILE);
    const t1 = grid[r] ? grid[r][c1] : '.', t2 = grid[r] ? grid[r][c2] : '.';
    const s1 = isSolid(t1) || (oneway && t1 === '-' && prevBottom <= r * TILE + 0.5);
    const s2 = isSolid(t2) || (oneway && t2 === '-' && prevBottom <= r * TILE + 0.5);
    if (s1 || s2) { e.y = r * TILE - e.h; e.vy = 0; e.onGround = true; }
  } else if (e.vy < 0) {
    const r = Math.floor(e.y / TILE);
    if (isSolid(grid[r] ? grid[r][c1] : '.') || isSolid(grid[r] ? grid[r][c2] : '.')) { e.y = (r + 1) * TILE + 0.01; e.vy = 0; }
  }
}

// ============================== UPDATE ==============================
function update(dt) {
  blink += dt;
  updateSnow(dt);
  if (state === 'title' || state === 'gameover' || state === 'win') { for (const k in pressed) delete pressed[k]; return; }

  time += dt;
  if (dlg) { updateDialog(dt); for (const k in pressed) delete pressed[k]; return; }
  if (shake > 0) shake = Math.max(0, shake - dt * 30);

  // Spieler
  const dir = axis();
  player.vx = dir * 92;
  if (dir !== 0) player.facing = dir;
  if (dir !== 0 && player.onGround) player.animT += dt;
  if (player.onGround) player.coyote = 0.09; else player.coyote -= dt;
  if (hitJump()) player.jumpBuf = 0.12; else player.jumpBuf -= dt;
  if (player.jumpBuf > 0 && player.coyote > 0) { player.vy = -300; player.coyote = 0; player.jumpBuf = 0; sfx.jump(); }
  if (!(keys[' '] || keys['arrowup'] || keys['w']) && player.vy < -120) player.vy = -120;
  moveX(player, dt);
  player.x = Math.max(0, Math.min(WORLD_W - player.w, player.x));
  moveY(player, dt, true);
  if (player.inv > 0) player.inv -= dt;

  // Münzen
  for (const c of coins) {
    c.t += dt;
    if (!c.taken && Math.abs(player.x + player.w / 2 - c.x) < 10 && Math.abs(player.y + player.h / 2 - c.y) < 12) {
      c.taken = true; player.coinCount++; sfx.coin();
    }
  }

  // Gegner
  for (const e of enemies) {
    if (e.dead) continue;
    if (Math.abs(e.x - (cam.x + VW / 2)) > VW) continue;
    e.t += dt;
    moveX(e, dt);
    moveY(e, dt, true);
    if (e.hitWall) e.vx = -e.vx;
    if (e.onGround) {
      const aheadX = e.vx > 0 ? e.x + e.w + 2 : e.x - 2;
      if (!isSolid(tileAt(aheadX, e.y + e.h + 2)) && tileAt(aheadX, e.y + e.h + 2) !== '-') e.vx = -e.vx;
    }
    // Kontakt mit Spieler
    const overlap = player.x < e.x + e.w && player.x + player.w > e.x && player.y < e.y + e.h && player.y + player.h > e.y;
    if (overlap) {
      if (player.vy > 0 && (player.y + player.h) - e.y < 8) {
        e.dead = true; player.vy = -220; sfx.stomp();
      } else if (player.inv <= 0) {
        player.hearts--; player.inv = 1.2; shake = 5; sfx.hurt();
        player.vx = 0; player.vy = -140;
        player.x += (player.x < e.x ? -10 : 10);
        if (player.hearts <= 0) state = 'gameover';
      }
    }
  }

  // Interaktion
  let target = null;
  for (const f of facilities) {
    if (!f.repaired && Math.abs(player.x + player.w / 2 - f.cx) < 26) target = { kind: 'fac', f };
  }
  for (const n of npcs) {
    if (Math.abs(player.x + player.w / 2 - (n.x + n.w / 2)) < 22) target = { kind: 'npc', n };
  }
  if (Math.abs(player.x + player.w / 2 - rathausX) < 30) target = { kind: 'rathaus' };
  interactTarget = target;

  if (target && hitInteract()) {
    if (target.kind === 'npc') openDialog(target.n.lines);
    else if (target.kind === 'fac') {
      const f = target.f, def = facDefs[f.type];
      if (player.coinCount >= f.cost) {
        player.coinCount -= f.cost; f.repaired = true; sfx.repair();
        openDialog(def.lines);
      } else {
        sfx.deny();
        openDialog([def.name + ': Der Stadtwerke-Fonds braucht noch ' + (f.cost - player.coinCount) + ' Muenzen.', 'Umverteilen hilft!']);
      }
    } else if (target.kind === 'rathaus') {
      if (facilities.every(f => f.repaired)) {
        state = 'win'; sfx.win();
        if (bestTime === null || time < bestTime) bestTime = time;
      } else {
        const off = facilities.filter(f => !f.repaired).map(f => facDefs[f.type].name).join(', ');
        openDialog(['BUERGERMEISTER: Schoen, dass du da bist!', 'Es fehlen noch: ' + off + '.', 'Erst die Daseinsvorsorge, dann der Empfang.']);
      }
    }
  }

  // Kamera
  const targetCam = player.x + player.w / 2 - VW / 2;
  cam.x += (targetCam - cam.x) * Math.min(1, dt * 8);
  cam.x = Math.max(0, Math.min(WORLD_W - VW, cam.x));

  for (const k in pressed) delete pressed[k];
}
let interactTarget = null;

// ============================== SCHNEE / HINTERGRUND ==============================
const snow = Array.from({ length: 44 }, () => ({ x: Math.random() * VW, y: Math.random() * VH, s: 12 + Math.random() * 22, w: Math.random() * 6 }));
function updateSnow(dt) {
  for (const f of snow) {
    f.y += f.s * dt; f.x += Math.sin(f.y * 0.05 + f.w) * 8 * dt - 4 * dt;
    if (f.y > VH) { f.y = -2; f.x = Math.random() * VW; }
    if (f.x < 0) f.x += VW;
  }
}
function noise(i) { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); }

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, '#2a3a6e'); g.addColorStop(0.55, '#6a6aae'); g.addColorStop(1, '#c98f9e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  // Sonne
  ctx.fillStyle = '#f2d5a0'; ctx.fillRect(206, 26, 26, 26);
  ctx.fillStyle = '#e8b97a'; ctx.fillRect(210, 30, 18, 18);
  // ferne Berge
  for (let i = 0; i < 14; i++) {
    const bx = i * 60 - (cam.x * 0.15) % 60 - 40;
    const h = 60 + noise(i) * 50;
    ctx.fillStyle = '#4a5488';
    tri(bx, 168, 70, h);
    ctx.fillStyle = '#e8ecf4';
    tri(bx + 24, 168 - h + 12, 22, 12);
  }
  // Stadt-Silhouette
  for (let i = 0; i < 30; i++) {
    const bx = i * 26 - (cam.x * 0.4) % 26 - 20;
    const bw = 16 + Math.floor(noise(i + 40) * 8);
    const bh = 26 + Math.floor(noise(i + 80) * 46);
    ctx.fillStyle = '#37356b';
    ctx.fillRect(bx, 168 - bh, bw, bh);
    ctx.fillStyle = '#565492';
    for (let wy = 0; wy < bh - 8; wy += 7) for (let wx = 3; wx < bw - 4; wx += 6) {
      if (noise(i * 37 + wy * 7 + wx) > 0.55) ctx.fillRect(bx + wx, 168 - bh + 4 + wy, 2, 3);
    }
  }
  // Wolken
  ctx.fillStyle = 'rgba(240,240,248,0.5)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 77 + blink * 4 - cam.x * 0.25) % (VW + 60)) - 30;
    const cy = 22 + noise(i + 5) * 40;
    ctx.fillRect(cx, cy, 26, 7); ctx.fillRect(cx + 5, cy - 4, 16, 5);
  }
  // Schneeboden-Horizont
  ctx.fillStyle = '#8a7f9e'; ctx.fillRect(0, 168, VW, 56);
}
function tri(x, baseY, w, h) {
  ctx.beginPath();
  ctx.moveTo(x, baseY); ctx.lineTo(x + w / 2, baseY - h); ctx.lineTo(x + w, baseY);
  ctx.closePath(); ctx.fill();
}

// ============================== TILES ==============================
function drawTile(ch, c, r) {
  const x = Math.round(c * TILE - cam.x), y = r * TILE;
  if (x < -TILE || x > VW) return;
  switch (ch) {
    case '#': {
      ctx.fillStyle = '#6e6478'; ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#5a5164'; ctx.fillRect(x + 1, y + 6, 6, 3); ctx.fillRect(x + 9, y + 11, 5, 3);
      if (grid[r - 1] && grid[r - 1][c] !== '#' && grid[r - 1][c] !== 'B') {
        ctx.fillStyle = '#eef2fa'; ctx.fillRect(x, y, TILE, 4);
        ctx.fillStyle = '#cfd8ea'; ctx.fillRect(x, y + 4, TILE, 2);
      }
      break;
    }
    case 'B': {
      ctx.fillStyle = '#7a4a3e'; ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#663c32'; ctx.fillRect(x, y, TILE, 1); ctx.fillRect(x, y, 1, TILE);
      if (c % 2 === 0 && r % 2 === 1) {
        ctx.fillStyle = '#ffd98a'; ctx.fillRect(x + 4, y + 5, 8, 7);
        ctx.fillStyle = '#7a4a3e'; ctx.fillRect(x + 7, y + 5, 1, 7); ctx.fillRect(x + 4, y + 8, 8, 1);
      }
      break;
    }
    case '-': {
      ctx.fillStyle = '#8a6a4a'; ctx.fillRect(x, y, TILE, 5);
      ctx.fillStyle = '#a8845e'; ctx.fillRect(x, y, TILE, 2);
      ctx.fillStyle = '#6a4e34'; ctx.fillRect(x + 3, y + 4, 2, 1); ctx.fillRect(x + 11, y + 4, 2, 1);
      break;
    }
    case 'R': drawRathausTile(c, r, x, y); break;
  }
}

// Einrichtungen als Ganzes zeichnen (nach den Tiles)
function drawFacilities() {
  for (const f of facilities) {
    const def = facDefs[f.type];
    const x = Math.round(f.c * TILE - cam.x), y = f.r * TILE, w = 3 * TILE, h = 3 * TILE;
    if (x < -w || x > VW) continue;
    const body = f.repaired ? lighten(def.col) : '#6a6a72';
    ctx.fillStyle = body; ctx.fillRect(x, y + 2, w, h - 2);
    ctx.fillStyle = shade(body, -30); ctx.fillRect(x, y + 2, w, 1);
    // Dach
    ctx.fillStyle = shade(def.col, f.repaired ? 0 : -60); ctx.fillRect(x - 2, y, w + 4, 5);
    ctx.fillStyle = shade(def.col, 20); ctx.fillRect(x - 2, y, w + 4, 2);
    // Fenster
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = f.repaired ? '#ffe9a8' : '#3a3a42';
      ctx.fillRect(x + 4 + i * 14, y + 10, 6, 7);
      if (f.repaired) { ctx.fillStyle = shade('#ffe9a8', -40); ctx.fillRect(x + 6 + i * 14, y + 10, 1, 7); }
    }
    // Tuer
    ctx.fillStyle = '#3a2a3a'; ctx.fillRect(x + w / 2 - 4, y + h - 12, 8, 12);
    // Symbol
    const sx = x + w / 2 - 5, sy = y + h - 26;
    if (f.type === 'K') {
      ctx.fillStyle = '#fff'; ctx.fillRect(sx, sy, 10, 10);
      ctx.fillStyle = '#e05252'; ctx.fillRect(sx + 4, sy + 1, 2, 8); ctx.fillRect(sx + 1, sy + 4, 8, 2);
    } else if (f.type === 'L') {
      ctx.fillStyle = '#fff'; ctx.fillRect(sx, sy, 10, 10);
      ctx.fillStyle = '#c98b3f'; ctx.fillRect(sx + 1, sy + 1, 3, 8); ctx.fillRect(sx + 5, sy + 1, 4, 8);
      ctx.fillStyle = '#fff'; ctx.fillRect(sx + 6, sy + 2, 2, 6);
    } else {
      ctx.fillStyle = '#fff'; ctx.fillRect(sx, sy, 10, 10);
      ctx.fillStyle = '#4fa3d1'; ctx.fillRect(sx + 1, sy + 2, 8, 6);
      ctx.fillStyle = '#d8ecf8'; ctx.fillRect(sx + 2, sy + 3, 2, 2); ctx.fillRect(sx + 6, sy + 3, 2, 2);
      ctx.fillStyle = '#333'; ctx.fillRect(sx + 1, sy + 8, 2, 2); ctx.fillRect(sx + 7, sy + 8, 2, 2);
    }
    // Schild wenn zu
    if (!f.repaired) {
      ctx.fillStyle = '#d8b93a'; ctx.fillRect(x + 2, y + h - 16, w - 4, 7);
      ctx.fillStyle = '#3a3020'; ctx.font = '6px monospace'; ctx.textBaseline = 'top';
      ctx.fillText('GESCHLOSSEN', x + 4, y + h - 15);
    }
  }
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
const lighten = hex => shade(hex, 40);

function drawRathausTile(c, r, x, y) {
  ctx.fillStyle = '#c8b48a'; ctx.fillRect(x, y, TILE, TILE);
  ctx.fillStyle = '#b5a077';
  if (c % 3 === 0) ctx.fillRect(x + 2, y + 1, 4, TILE - 2);
  ctx.fillStyle = '#8f7d5a'; ctx.fillRect(x, y, TILE, 1);
  if (r === 11) { ctx.fillStyle = '#4a3828'; ctx.fillRect(x + 4, y - 4, 8, 20); }
  if (r === 7) { ctx.fillStyle = '#6a5a3e'; ctx.fillRect(x, y + 12, TILE, 3); }
}
function drawRathausExtras() {
  const x = Math.round(150 * TILE - cam.x), y = 7 * TILE;
  if (x < -160 || x > VW) return;
  // Giebel
  ctx.fillStyle = '#7a4a3e';
  tri(x - 4, y, 10 * TILE + 8, 14);
  ctx.fillStyle = '#5e382e';
  ctx.fillRect(x - 4, y - 3, 10 * TILE + 8, 3);
  // Flagge
  const fx = x + 5 * TILE;
  ctx.fillStyle = '#4a3828'; ctx.fillRect(fx, y - 22, 2, 10);
  ctx.fillStyle = '#e05252'; ctx.fillRect(fx + 2, y - 22, 10 + Math.round(Math.sin(blink * 3) * 1), 6);
  ctx.fillStyle = '#f2d5a0'; ctx.fillRect(fx + 5, y - 20, 3, 2);
  // Uhr
  ctx.fillStyle = '#fff'; ctx.fillRect(x + 5 * TILE - 5, y + 6, 12, 12);
  ctx.fillStyle = '#333';
  ctx.fillRect(x + 5 * TILE + 0, y + 9, 1, 4); ctx.fillRect(x + 5 * TILE + 1, y + 12, 3, 1);
  ctx.font = '6px monospace'; ctx.fillStyle = '#3a3020'; ctx.textBaseline = 'top';
  ctx.fillText('RATHAUS', x + 5 * TILE - 16, y + 3 * TILE + 4);
}

// ============================== FIGUREN ==============================
function drawPlayer() {
  if (player.inv > 0 && Math.floor(player.inv * 12) % 2 === 0) return;
  const x = Math.round(player.x - cam.x), y = Math.round(player.y);
  ctx.save();
  if (player.facing < 0) { ctx.translate(x + player.w, 0); ctx.scale(-1, 1); } else ctx.translate(x, 0);
  const walk = player.onGround && Math.abs(player.vx) > 1 ? Math.floor(player.animT * 8) % 4 : (player.onGround ? 0 : 2);
  const legA = [0, 2, 0, -2][walk], legB = [0, -2, 0, 2][walk];
  // Beine
  ctx.fillStyle = '#3a4a6e';
  ctx.fillRect(1, 11, 3, 4 + legA); ctx.fillRect(6, 11, 3, 4 + legB);
  // Rucksack
  ctx.fillStyle = '#7a4a2e'; ctx.fillRect(0, 5, 3, 6);
  // Jacke
  ctx.fillStyle = '#4a7ab5'; ctx.fillRect(1, 5, 8, 6);
  ctx.fillStyle = '#3a6299'; ctx.fillRect(1, 9, 8, 2);
  // Kopf
  ctx.fillStyle = '#f0c8a0'; ctx.fillRect(2, 1, 6, 4);
  ctx.fillStyle = '#2a2a2a'; ctx.fillRect(6, 2, 1, 1);
  // Muetze
  ctx.fillStyle = '#d84a3a'; ctx.fillRect(1, 0, 8, 2);
  ctx.fillStyle = '#b5382a'; ctx.fillRect(6, 2, 4, 1);
  ctx.restore();
}
function drawEnemy(e) {
  if (e.dead) return;
  const x = Math.round(e.x - cam.x), y = Math.round(e.y);
  if (x < -20 || x > VW + 20) return;
  const wob = Math.floor(e.t * 6) % 2;
  ctx.fillStyle = '#4a4a52';
  ctx.fillRect(x + 1, y + 9, 3, 5 - wob); ctx.fillRect(x + 7, y + 9, 3, 4 + wob);
  ctx.fillStyle = '#6a6a74'; ctx.fillRect(x, y + 4, 11, 5);
  ctx.fillStyle = '#e8e8ee'; ctx.fillRect(x + 3, y + 4, 5, 5);
  ctx.fillStyle = '#5a3a3a'; ctx.fillRect(x + 2, y + 5, 1, 3); ctx.fillRect(x + 8, y + 5, 1, 3);
  ctx.fillStyle = '#f0c8a0'; ctx.fillRect(x + 3, y + 1, 5, 3);
  ctx.fillStyle = '#2a2a2a'; ctx.fillRect(x + 2, y, 7, 2); ctx.fillRect(x + 3, y - 2, 5, 2);
  ctx.fillStyle = '#7a4a2e'; ctx.fillRect(e.vx > 0 ? x + 11 : x - 3, y + 7, 3, 4);
}
function drawNpc(n) {
  const x = Math.round(n.x - cam.x), y = Math.round(n.y);
  if (x < -20 || x > VW + 20) return;
  const bob = Math.floor(n.t * 2) % 2;
  ctx.fillStyle = '#3a3a44'; ctx.fillRect(x + 1, y + 11, 3, 4); ctx.fillRect(x + 7, y + 11, 3, 4);
  ctx.fillStyle = n.coat; ctx.fillRect(x, y + 4 + bob * 0, 11, 7);
  ctx.fillStyle = shade(n.coat, -35); ctx.fillRect(x, y + 9, 11, 2);
  ctx.fillStyle = '#f0c8a0'; ctx.fillRect(x + 3, y + 1, 6, 4);
  ctx.fillStyle = '#2a2a2a'; ctx.fillRect(x + 5, y + 2, 1, 1); ctx.fillRect(x + 8, y + 2, 1, 1);
  ctx.fillStyle = n.hat; ctx.fillRect(x + 2, y, 8, 2);
}
function drawCoin(c) {
  if (c.taken) return;
  const x = Math.round(c.x - cam.x), y = Math.round(c.y + Math.sin(c.t * 3) * 2);
  if (x < -8 || x > VW + 8) return;
  const ph = Math.floor(c.t * 6) % 4;
  const w = [8, 5, 2, 5][ph];
  ctx.fillStyle = '#f2c53a'; ctx.fillRect(x - w / 2, y - 4, w, 8);
  ctx.fillStyle = '#ffe98a'; ctx.fillRect(x - w / 2, y - 4, w, 2);
  ctx.fillStyle = '#c79a1e'; ctx.fillRect(x - w / 2, y + 2, w, 2);
}

// ============================== HUD & UI ==============================
function heart(x, y, full) {
  ctx.fillStyle = full ? '#e04a4a' : '#5a4048';
  ctx.fillRect(x + 1, y, 3, 2); ctx.fillRect(x + 5, y, 3, 2);
  ctx.fillRect(x, y + 1, 9, 3); ctx.fillRect(x + 1, y + 4, 7, 2);
  ctx.fillRect(x + 3, y + 6, 3, 2);
  if (full) { ctx.fillStyle = '#f28a8a'; ctx.fillRect(x + 1, y + 1, 2, 2); }
}
function drawHUD() {
  for (let i = 0; i < 3; i++) heart(6 + i * 12, 6, i < player.hearts);
  ctx.fillStyle = '#f2c53a'; ctx.fillRect(8, 22, 7, 8); ctx.fillStyle = '#ffe98a'; ctx.fillRect(8, 22, 7, 2);
  ctx.font = '8px monospace'; ctx.fillStyle = '#fff'; ctx.textBaseline = 'top';
  ctx.fillText('x ' + player.coinCount, 19, 23);
  for (let i = 0; i < facilities.length; i++) {
    const f = facilities[i];
    ctx.fillStyle = f.repaired ? facDefs[f.type].col : '#4a4a52';
    ctx.fillRect(VW - 46 + i * 14, 6, 10, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(VW - 46 + i * 14, 6, 10, 2);
  }
  const min = Math.floor(time / 60), sec = Math.floor(time % 60);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(min + ':' + String(sec).padStart(2, '0'), VW - 48, 22);
}
function drawDialog() {
  if (!dlg) return;
  const bx = 8, by = VH - 60, bw = VW - 16, bh = 52;
  ctx.fillStyle = '#101830'; ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = '#e8ecf4';
  ctx.fillRect(bx, by, bw, 2); ctx.fillRect(bx, by + bh - 2, bw, 2);
  ctx.fillRect(bx, by, 2, bh); ctx.fillRect(bx + bw - 2, by, 2, bh);
  ctx.fillRect(bx + 2, by + 2, 2, 2); ctx.fillRect(bx + bw - 4, by + 2, 2, 2);
  ctx.fillRect(bx + 2, by + bh - 4, 2, 2); ctx.fillRect(bx + bw - 4, by + bh - 4, 2, 2);
  ctx.font = '8px monospace'; ctx.fillStyle = '#fff'; ctx.textBaseline = 'top';
  const text = dlg.lines[dlg.idx].slice(0, shownChars());
  wrapText(text, bx + 8, by + 8, bw - 16);
  if (shownChars() >= dlg.lines[dlg.idx].length && Math.floor(blink * 2) % 2 === 0) {
    ctx.fillStyle = '#f2c53a';
    ctx.fillText('\u25BC', bx + bw - 14, by + bh - 12);
  }
}
function wrapText(text, x, y, maxW) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW) { ctx.fillText(line, x, yy); line = w; yy += 10; }
    else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}
function drawPrompt() {
  if (!interactTarget || dlg) return;
  let px, py;
  if (interactTarget.kind === 'npc') { px = interactTarget.n.x + 5; py = interactTarget.n.y - 10; }
  else if (interactTarget.kind === 'fac') { px = interactTarget.f.cx; py = interactTarget.f.r * TILE - 12; }
  else { px = rathausX; py = 7 * TILE - 24; }
  const x = Math.round(px - cam.x), y = Math.round(py + Math.sin(blink * 4) * 1.5);
  ctx.fillStyle = '#fff'; ctx.fillRect(x - 5, y - 5, 10, 10);
  ctx.fillStyle = '#101830'; ctx.font = '8px monospace'; ctx.textBaseline = 'top';
  ctx.fillText('E', x - 2, y - 4);
}
function drawSnow() {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const f of snow) ctx.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
}

function centerText(text, y, font, col) {
  ctx.font = font; ctx.fillStyle = col; ctx.textBaseline = 'top';
  ctx.fillText(text, Math.round((VW - ctx.measureText(text).width) / 2), y);
}

// ============================== SCREENS ==============================
function drawTitle() {
  drawBackground();
  ctx.fillStyle = 'rgba(10,14,40,0.55)'; ctx.fillRect(0, 0, VW, VH);
  drawSnow();
  // Logo-Block
  ctx.fillStyle = '#e8ecf4'; ctx.fillRect(28, 34, 200, 60);
  ctx.fillStyle = '#101830'; ctx.fillRect(32, 38, 192, 52);
  centerText('TIM IN TIBET', 46, 'bold 18px monospace', '#f2c53a');
  centerText('URBANE SOLIDARITAET', 70, 'bold 11px monospace', '#e05252');
  ctx.fillStyle = '#c8d4e6'; ctx.fillRect(28, 94, 200, 2);
  centerText('Die Bergstadt Neu-Lhasa am Oberrhein', 104, '7px monospace', '#c8d4e6');
  centerText('steht still. Zeit fuer oeffentliche', 114, '7px monospace', '#c8d4e6');
  centerText('Investitionen!', 124, '7px monospace', '#c8d4e6');
  if (Math.floor(blink * 2) % 2 === 0) centerText('- DRUECKE ENTER -', 150, 'bold 10px monospace', '#fff');
  centerText('Pfeile/WASD: Laufen   Leertaste: Springen', 176, '7px monospace', '#a8b4d0');
  centerText('E: Reden & Reparieren   M: Ton', 188, '7px monospace', '#a8b4d0');
  centerText('Stadtwerke-Fonds: Klinik, Bibliothek, Tram', 204, '7px monospace', '#8a96b8');
}
function drawGameOver() {
  ctx.fillStyle = 'rgba(20,8,14,0.8)'; ctx.fillRect(0, 0, VW, VH);
  centerText('GAME OVER', 80, 'bold 20px monospace', '#e05252');
  centerText('Die Spekulanten behalten vorerst', 112, '8px monospace', '#c8d4e6');
  centerText('die Hoeherbewertung.', 124, '8px monospace', '#c8d4e6');
  if (Math.floor(blink * 2) % 2 === 0) centerText('- ENTER: NOCHMAL, SOLIDARISCH -', 156, 'bold 9px monospace', '#fff');
}
function drawWin() {
  ctx.fillStyle = 'rgba(10,20,30,0.82)'; ctx.fillRect(0, 0, VW, VH);
  drawSnow();
  centerText('NEU-LHASA BLUEHT!', 52, 'bold 16px monospace', '#f2c53a');
  const lines = [
    'Klinik, Bibliothek und Tram-Depot',
    'sind in oeffentlicher Hand repariert.',
    '',
    'Der Buergermeister ruehrt sich eine Tasse',
    'Bergtee und beschliesst den Mietendeckel.',
    '',
    'Muenzen uebrig: ' + player.coinCount + '   (fluessige Mittel des Fonds)',
    'Zeit: ' + Math.floor(time / 60) + ':' + String(Math.floor(time % 60)).padStart(2, '0')
  ];
  lines.forEach((l, i) => centerText(l, 82 + i * 11, '8px monospace', l.startsWith('Muenzen') || l.startsWith('Zeit') ? '#fff' : '#c8d4e6'));
  if (bestTime !== null && Math.abs(time - bestTime) < 0.001) centerText('NEUE BESTZEIT!', 182, 'bold 9px monospace', '#4fa3d1');
  if (Math.floor(blink * 2) % 2 === 0) centerText('- ENTER: ZUM TITEL -', 200, 'bold 9px monospace', '#fff');
}

// ============================== RENDER ==============================
function render() {
  ctx.save();
  if (shake > 0) ctx.translate(Math.round((Math.random() - 0.5) * shake), Math.round((Math.random() - 0.5) * shake));
  if (state === 'title') { drawTitle(); ctx.restore(); return; }

  drawBackground();
  for (let r = 0; r < ROWS; r++) for (let c = Math.floor(cam.x / TILE); c <= Math.floor((cam.x + VW) / TILE) + 1 && c < COLS; c++) {
    const ch = grid[r][c];
    if (ch !== '.' && ch !== 'K' && ch !== 'L' && ch !== 'T') drawTile(ch, c, r);
  }
  drawFacilities();
  drawRathausExtras();
  for (const c of coins) drawCoin(c);
  for (const n of npcs) drawNpc(n);
  for (const e of enemies) drawEnemy(e);
  drawPlayer();
  drawSnow();
  drawHUD();
  drawPrompt();
  drawDialog();
  ctx.restore();

  if (state === 'gameover') drawGameOver();
  if (state === 'win') drawWin();
}

// ============================== LOOP ==============================
let last = performance.now();
function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

})();
