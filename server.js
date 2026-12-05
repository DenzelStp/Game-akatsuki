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
const TICK = 1000 / 20; // 20 ticks por segundo

function code4() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c = '';
  for (let i = 0; i < 4; i++) c += abc[Math.floor(Math.random() * abc.length)];
  return rooms[c] ? code4() : c;
}

// Bucle del servidor para la partida
function startLoop(code) {
  const room = rooms[code];
  if (room.loop) return;
  
  room.loop = setInterval(() => {
    if (!rooms[code]) return clearInterval(room.loop);
    if (room.state !== 'playing') return;

    G.step(room, TICK / 1000); // Ejecutar física 3D

    // Enviar estado actualizado (snapshot) a todos los clientes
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

    // Detectar ganador
    const alive = Object.values(room.players).filter(p => p.alive);
    if (alive.length <= 1 && room.state === 'playing') {
      room.state = 'ended';
      io.to(code).emit('end', { winner: alive[0] ? { name: alive[0].name, ch: alive[0].ch } : null });
      clearInterval(room.loop); room.loop = null;
    }
  }, TICK);
}

io.on('connection', socket => {
  // Lógica de creación y unión a sala
  socket.on('create', ({ name, ch }, cb) => {
    const code = code4();
    rooms[code] = { code, host: socket.id, state: 'lobby', players: {}, t: 0, loop: null };
    socket.join(code);
    rooms[code].players[socket.id] = G.newPlayer(socket.id, name || 'Jugador', ch || 'itachi');
    socket.data.code = code;
    cb({ ok: true, code, players: Object.values(rooms[code].players).map(q => ({ id: q.id, name: q.name, ch: q.ch })), host: true });
    io.to(code).emit('lobby', { players: Object.values(rooms[code].players).map(q => ({ id: q.id, name: q.name, ch: q.ch })), host: rooms[code].host });
  });

  socket.on('join', ({ code, name, ch }, cb) => {
    code = (code || '').toUpperCase().trim();
    const room = rooms[code];
    if (!room) return cb({ ok: false, err: 'Sala no existe' });
    if (room.state !== 'lobby') return cb({ ok: false, err: 'Partida ya iniciada' });
    if (Object.keys(room.players).length >= 10) return cb({ ok: false, err: 'Sala llena (máx 10)' }); 
    
    socket.join(code);
    room.players[socket.id] = G.newPlayer(socket.id, name || 'Jugador', ch || 'pain');
    socket.data.code = code;
    cb({ ok: true, code, players: Object.values(room.players).map(q => ({ id: q.id, name: q.name, ch: q.ch })), host: room.host === socket.id });
    io.to(room.code).emit('lobby', { players: Object.values(room.players).map(q => ({ id: q.id, name: q.name, ch: q.ch })), host: room.host });
  });

  // NUEVO: Evento para cambiar de personaje en el lobby
  socket.on('changeChar', ({ ch }) => {
    const room = rooms[socket.data.code]; 
    if (!room || room.state !== 'lobby') return;
    const p = room.players[socket.id]; 
    if (!p) return;
    
    p.ch = ch;
    // Avisar a todos los de la sala del cambio
    io.to(room.code).emit('lobby', { 
      players: Object.values(room.players).map(q => ({ id: q.id, name: q.name, ch: q.ch })), 
      host: room.host 
    });
  });

  socket.on('start', () => {
    const code = socket.data.code; 
    const room = rooms[code];
    if (!room || room.host !== socket.id) return;
    if (Object.keys(room.players).length < 2) return socket.emit('err', 'Faltan jugadores');
    
    G.spawn(room.players);
    room.t = 0; 
    room.state = 'playing';
    io.to(code).emit('begin', { map: 'konoha' }); 
    startLoop(code);
  });

  // Recibir movimiento 3D desde el cliente (Joystick)
  socket.on('move', ({ vx, vz, yaw, pitch, jump }) => {
    const room = rooms[socket.data.code]; 
    if (!room || room.state !== 'playing') return;
    const p = room.players[socket.id]; 
    if (!p || !p.alive) return;
    
    // Validar matemáticamente que la velocidad no sea un hack
    const sp = G.CH[p.ch].sp;
    p.vx = Math.max(-sp, Math.min(sp, vx || 0));
    p.vz = Math.max(-sp, Math.min(sp, vz || 0));
    p.yaw = yaw || 0;
    p.pitch = pitch || 0;

    // Salto
    if (jump && p.y <= 2.1) {
      p.vy = 10; // Fuerza de salto
    }
  });

  // Recibir acción (M1, H1, H2, Ulti)
  socket.on('act', ({ n }) => {
    const room = rooms[socket.data.code]; 
    if (!room || room.state !== 'playing') return;
    G.act(room, room.players[socket.id], n);
  });

  socket.on('disconnect', () => {
    const code = socket.data.code; 
    const room = rooms[code]; 
    if (!room) return;
    
    delete room.players[socket.id];
    if (Object.keys(room.players).length === 0) { 
      clearInterval(room.loop); 
      delete rooms[code]; 
      return; 
    }
    if (room.host === socket.id) room.host = Object.keys(room.players)[0];
    io.to(code).emit('lobby', { players: Object.values(room.players).map(q => ({ id: q.id, name: q.name, ch: q.ch })), host: room.host });
  });
});

const PORT = process.env.PORT || 3000;
srv.listen(PORT, () => console.log('Akatsuki 3D Server en puerto ' + PORT));
