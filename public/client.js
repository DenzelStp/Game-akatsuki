const socket = io();
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
let W = 1000, C = 500, trees = [], lastSnap = null, myId = null, zr = 480, running = false, lastTime = 0;
const $ = id => document.getElementById(id);

function resize() {
  const r = cv.getBoundingClientRect();
  cv.width = r.width * devicePixelRatio;
  cv.height = r.height * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}
window.addEventListener('resize', resize);

$('btnCreate').onclick = () => {
  socket.emit('create', { name: $('name').value || 'Jugador', ch: $('char').value }, res => {
    if (!res.ok) return $('menuErr').textContent = res.err || 'Error';
    enterLobby(res.code, res.players, true);
  });
};
$('btnJoin').onclick = () => {
  socket.emit('join', { code: $('joinCode').value.toUpperCase(), name: $('name').value || 'Jugador', ch: $('char').value }, res => {
    if (!res.ok) return $('menuErr').textContent = res.err || 'Error';
    enterLobby(res.code, res.players, res.host);
  });
};

function enterLobby(code, players, isHost) {
  $('menu').classList.add('hidden');
  $('lobby').classList.remove('hidden');
  $('code').textContent = code;
  renderLobby(players, isHost);
}
function renderLobby(players, isHost) {
  $('players').innerHTML = players.map(p => `<div style="padding:4px;font-size:14px">${p.name} — <b>${p.ch}</b></div>`).join('');
  $('btnStart').style.display = isHost ? 'inline-block' : 'none';
}
socket.on('lobby', d => renderLobby(d.players, d.host === socket.id));

socket.on('begin', d => {
  trees = d.trees; W = d.W; C = d.C; myId = socket.id;
  $('lobby').classList.add('hidden');
  $('end').classList.add('hidden');
  $('game').classList.remove('hidden');
  resize(); running = true; lastTime = performance.now();
  requestAnimationFrame(loop);
  startInputs();
});

socket.on('snap', d => {
  lastSnap = d; zr = d.zr;
  const me = d.players.find(p => p.id === myId);
  if (me) {
    const maxHp = me.ch === 'pain' ? 120 : 100;
    $('hp').firstElementChild.style.width = Math.max(0, me.hp / maxHp * 100) + '%';
    $('ck').firstElementChild.style.width = Math.max(0, me.chakra) + '%';
    $('info').textContent = `${me.name} — ${me.alive ? 'vivo' : 'eliminado'}`;
  }
});

socket.on('end', d => {
  running = false;
  $('game').classList.add('hidden');
  $('end').classList.remove('hidden');
  $('endTitle').textContent = d.winner ? '¡Ganador!' : 'Empate';
  $('endText').textContent = d.winner ? `${d.winner.name} (${d.winner.ch})` : 'Nadie sobrevivió';
});

socket.on('err', m => alert(m));
$('btnStart').onclick = () => socket.emit('start');
$('btnBack').onclick = () => location.reload();

let joyId = null;
function startInputs() {
  const joy = $('joy'), knob = $('joyKnob');
  const rect = () => joy.getBoundingClientRect();

  function moveKnob(t) {
    const r = rect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = t.clientX - cx, dy = t.clientY - cy;
    const max = r.width / 2 - 10, d = Math.hypot(dx, dy);
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    knob.style.left = (50 + dx / r.width * 100) + '%';
    knob.style.top = (50 + dy / r.height * 100) + '%';
    socket.emit('move', { mx: dx / max, my: dy / max });
  }

  joy.addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; joyId = t.identifier; moveKnob(t); }, { passive: false });
  joy.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === joyId) moveKnob(t); }, { passive: false });
  const end = e => { for (const t of e.changedTouches) if (t.identifier === joyId) { joyId = null; knob.style.left = '50%'; knob.style.top = '50%'; socket.emit('move', { mx: 0, my: 0 }); } };
  joy.addEventListener('touchend', end);
  joy.addEventListener('touchcancel', end);

  document.querySelectorAll('#btns button').forEach(b => {
    b.addEventListener('touchstart', e => { e.preventDefault(); socket.emit('act', { n: +b.dataset.k }); }, { passive: false });
  });
}

function loop(now) {
  if (!running) return;
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  draw();
  requestAnimationFrame(loop);
}

function draw() {
  const w = cv.width / devicePixelRatio, h = cv.height / devicePixelRatio;
  ctx.clearRect(0, 0, w, h);
  const scale = Math.min(w, h) / W;
  const ox = (w - W * scale) / 2, oy = (h - W * scale) / 2;
  ctx.save(); ctx.translate(ox, oy); ctx.scale(scale, scale);
  ctx.fillStyle = '#1a3a1a'; ctx.fillRect(0, 0, W, W);
  for (const t of trees) {
    ctx.fillStyle = '#2d5a1e'; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5c3a1e'; ctx.beginPath(); ctx.arc(t.x, t.y, t.r * 0.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, W); ctx.arc(C, C, zr, 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(200,0,0,0.25)'; ctx.fill('evenodd');
  ctx.restore();
  ctx.strokeStyle = '#e74c3c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(C, C, zr, 0, Math.PI * 2); ctx.stroke();
  if (!lastSnap) { ctx.restore(); return; }
  for (const b of lastSnap.proj || []) { ctx.fillStyle = '#f39c12'; ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, Math.PI * 2); ctx.fill(); }
  for (const p of lastSnap.players) {
    if (!p.alive) continue;
    ctx.fillStyle = p.ch === 'itachi' ? '#c0392b' : '#8e44ad';
    ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, Math.PI * 2); ctx.fill();
    if (p.stun > 0) { ctx.strokeStyle = '#f1c40f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, 20, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = p.id === myId ? '#2ecc71' : '#fff';
    ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(p.name, p.x, p.y - 24);
  }
  ctx.restore();
  }
