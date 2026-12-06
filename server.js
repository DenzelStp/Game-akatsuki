const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const G = require('./gameLogic');

const app = express();
const srv = http.createServer(app);
const io = new Server(srv, { cors: { origin: '*' } });

app.use(express.static(path.join(__dirname, 'public')));

const rooms = {};
const TICK = 1000 / 20;

function code4() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c = '';
  for (let i = 0; i < 4; i++) c += abc[Math.floor(Math.random() * abc.length)];
  return rooms[c] ? code4() : c;
}

const lobbyData = room => ({
  players: Object.values(room.players).map(q => ({ id: q.id, name: q.name, ch: q.ch })),
  host: room.host
});

const cleanName = n => String(n || 'Jugador').slice(0, 12);

function startLoop(code) {
  const room = rooms[code];
  if (room.loop) return;

  room.loop = setInterval(() => {
    if (!rooms[code]) return clearInterval(room.loop);
    if (room.state !== 'playing') return;

    G.step(room, TICK / 1000);

    io.to(code).emit('snap', {
      t: room.t,
      players: Object.values(room.players).map(p => ({
        id: p.id, name: p.name, ch: p.ch,
        x: p.x, y: p.y, z: p.z,
        yaw: p.yaw, pitch: p.pitch,
        hp: p.hp, chakra: p.chakra, ultCharge: p.ultCharge,
        cd: p.cd, stun: p.stun, alive: p.alive
      }))
    });

    const alive = Object.values(room.players).filter(p => p.alive);
    if (alive.length <= 1 && room.state === 'playing') {
      room.state = 'ended';
      io.to(code).emit('end', { winner: alive[0] ? { name: alive[0].name, ch: alive[0].ch } : null });
      clearInterval(room.loop); room.loop = null;
    }
  }, TICK);
}

io.on('connection', socket => {
  // Cualquier paquete malformado se captura aquí en vez de tumbar el servidor
  const on = (ev, fn) => socket.on(ev, (...args) => {
    try { fn(...args); } catch (e) { console.error('[' + ev + ']', e.message); }
  });

  on('create', ({ name, ch }, cb) => {
    const code = code4();
    const room = { code, host: socket.id, state: 'lobby', players: {}, t: 0, loop: null, seed: 0, boxes: [] };
    rooms[code] = room;
    socket.join(code);
    room.players[socket.id] = G.newPlayer(socket.id, cleanName(name), G.CH[ch] ? ch : 'itachi');
    socket.data.code = code;
    cb({ ok: true, code, ...lobbyData(room) });
    io.to(code).emit('lobby', lobbyData(room));
  });

  on('join', ({ code, name, ch }, cb) => {
    code = String(code || '').toUpperCase().trim();
    const room = rooms[code];
    if (!room) return cb({ ok: false, err: 'Sala no existe' });
    if (room.state !== 'lobby') return cb({ ok: false, err: 'Partida ya iniciada' });
    if (Object.keys(room.players).length >= 10) return cb({ ok: false, err: 'Sala llena (máx 10)' });

    socket.join(code);
    room.players[socket.id] = G.newPlayer(socket.id, cleanName(name), G.CH[ch] ? ch : 'pain');
    socket.data.code = code;
    cb({ ok: true, code, ...lobbyData(room) });
    io.to(code).emit('lobby', lobbyData(room));
  });

  on('changeChar', ({ ch }) => {
    const room = rooms[socket.data.code];
    if (!room || room.state !== 'lobby') return;
    const p = room.players[socket.id];
    if (!p || !G.CH[ch]) return;
    p.ch = ch;
    io.to(room.code).emit('lobby', lobbyData(room));
  });

  on('start', () => {
    const code = socket.data.code;
    const room = rooms[code];
    if (!room || room.host !== socket.id || room.state !== 'lobby') return;
    if (Object.keys(room.players).length < 2) return socket.emit('err', 'Faltan jugadores');

    G.startRound(room);
    room.state = 'playing';

    // Cada jugador recibe su propio punto de inicio y su velocidad
    for (const p of Object.values(room.players)) {
      io.to(p.id).emit('begin', { seed: room.seed, sp: G.CH[p.ch].sp, x: p.x, z: p.z, yaw: p.yaw });
    }
    startLoop(code);
  });

  on('move', d => {
    const room = rooms[socket.data.code];
    if (!room || room.state !== 'playing') return;
    G.setInput(room.players[socket.id], d.dx, d.dz, d.yaw, d.pitch, d.jump);
  });

  on('act', ({ n }) => {
    const room = rooms[socket.data.code];
    if (!room || room.state !== 'playing') return;
    G.act(room, room.players[socket.id], n);
  });

  on('disconnect', () => {
    const code = socket.data.code;
    const room = rooms[code];
    if (!room) return;
    delete room.players[socket.id];
    if (Object.keys(room.players).length === 0) { clearInterval(room.loop); delete rooms[code]; return; }
    if (room.host === socket.id) room.host = Object.keys(room.players)[0];
    io.to(code).emit('lobby', lobbyData(room));
  });
});

const PORT = process.env.PORT || 3000;
srv.listen(PORT, () => console.log('Akatsuki 3D Server en puerto ' + PORT));
