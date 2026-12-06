const MapData = require('./public/mapdata.js');

const GRAVITY = -25;

const CH = {
  itachi: { hp: 100, sp: 7.5, k: [{ cd: 0.5 }, { cd: 6 }, { cd: 10 }, { cd: 60 }] },
  kisame: { hp: 130, sp: 6.5, k: [{ cd: 1.0 }, { cd: 7 }, { cd: 12 }, { cd: 60 }] },
  pain:   { hp: 120, sp: 7.0, k: [{ cd: 0.8 }, { cd: 8 }, { cd: 9 }, { cd: 60 }] },
  konan:  { hp: 95,  sp: 8.0, k: [{ cd: 0.6 }, { cd: 6 }, { cd: 8 }, { cd: 60 }] },
  deidara:{ hp: 100, sp: 7.2, k: [{ cd: 1.2 }, { cd: 5 }, { cd: 8 }, { cd: 60 }] },
  sasori: { hp: 110, sp: 6.8, k: [{ cd: 0.7 }, { cd: 7 }, { cd: 9 }, { cd: 60 }] },
  hidan:  { hp: 115, sp: 7.0, k: [{ cd: 1.5 }, { cd: 8 }, { cd: 10 }, { cd: 60 }] },
  kakuzu: { hp: 125, sp: 6.5, k: [{ cd: 0.9 }, { cd: 6 }, { cd: 7 }, { cd: 60 }] },
  zetsu:  { hp: 90,  sp: 8.5, k: [{ cd: 0.5 }, { cd: 9 }, { cd: 10 }, { cd: 60 }] },
  tobi:   { hp: 105, sp: 7.8, k: [{ cd: 0.8 }, { cd: 6 }, { cd: 8 }, { cd: 60 }] }
};

const newPlayer = (id, name, ch) => ({
  id, name, ch,
  x: 0, y: 2, z: 0,
  vx: 0, vy: 0, vz: 0,
  yaw: 0, pitch: 0,
  hp: CH[ch] ? CH[ch].hp : 100,
  chakra: 100,
  ultCharge: 0,
  cd: [0, 0, 0, 0],
  stun: 0,
  alive: true
});

// Prepara una ronda: semilla + mapa + posiciones de aparición.
function startRound(g) {
  g.seed = (Math.random() * 0x7fffffff) | 0;
  g.boxes = MapData.generate(g.seed).boxes;
  g.t = 0;
  const l = Object.values(g.players);
  l.forEach((p, i) => {
    const s = MapData.spawnPoint(g.boxes, i, l.length);
    Object.assign(p, {
      x: s.x, y: 2, z: s.z,
      vx: 0, vy: 0, vz: 0,
      yaw: Math.atan2(s.x, s.z), pitch: 0,   // mirando al centro
      hp: CH[p.ch] ? CH[p.ch].hp : 100,
      chakra: 100, ultCharge: 0, cd: [0, 0, 0, 0], stun: 0, alive: true
    });
  });
}

// El cliente manda una DIRECCIÓN (no una velocidad). El servidor pone la rapidez.
function setInput(p, dx, dz, yaw, pitch, jump) {
  if (!p || !p.alive) return;
  let fx = Number.isFinite(dx) ? dx : 0;
  let fz = Number.isFinite(dz) ? dz : 0;
  const len = Math.hypot(fx, fz);
  if (len > 1) { fx /= len; fz /= len; }
  const sp = CH[p.ch].sp;
  p.vx = fx * sp;
  p.vz = fz * sp;
  p.yaw = Number.isFinite(yaw) ? yaw : 0;
  p.pitch = Number.isFinite(pitch) ? pitch : 0;
  if (jump && p.y <= 2.1) p.vy = 10;
}

function applyDamage(target, damage, attacker) {
  if (!target.alive) return;
  target.hp -= damage;
  if (attacker) {
    attacker.ultCharge = Math.min(100, attacker.ultCharge + (damage * 0.5));
  }
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    if (attacker) attacker.ultCharge = Math.min(100, attacker.ultCharge + 20);
  }
}

function act(g, p, actionIndex) {
  if (!p || !p.alive || p.stun > 0) return;
  if (!Number.isInteger(actionIndex) || actionIndex < 0 || actionIndex > 3) return;
  const char = CH[p.ch];
  if (!char || p.cd[actionIndex] > 0) return;
  if (actionIndex === 3 && p.ultCharge < 100) return;

  p.cd[actionIndex] = char.k[actionIndex].cd;
  if (actionIndex === 3) p.ultCharge = 0;

  // Three.js mira hacia (-sin yaw, -cos yaw). Antes estaba con el signo invertido.
  const dirX = -Math.sin(p.yaw);
  const dirZ = -Math.cos(p.yaw);
  const hitX = p.x + dirX * 10;
  const hitZ = p.z + dirZ * 10;

  for (const q of Object.values(g.players)) {
    if (q === p || !q.alive) continue;
    const dist = Math.sqrt((q.x - hitX) ** 2 + (q.z - hitZ) ** 2);

    if (dist < 3) {
      let dmg = 10;
      if (actionIndex === 1) dmg = 25;
      if (actionIndex === 2) dmg = 30;
      if (actionIndex === 3) dmg = 60;

      applyDamage(q, dmg, p);
      if (actionIndex === 2) q.stun = 1.0;
    }
  }
}

function step(g, dt) {
  g.t += dt;
  for (const p of Object.values(g.players)) {
    if (!p.alive) continue;
    p.cd = p.cd.map(v => Math.max(0, v - dt));
    p.chakra = Math.min(100, p.chakra + 15 * dt);
    p.stun = Math.max(0, p.stun - dt);

    // Movimiento con las mismas colisiones que usa el cliente
    const m = MapData.slide(g.boxes, p.x, p.z, p.vx * dt, p.vz * dt);
    p.x = m.x;
    p.z = m.z;

    p.vy += GRAVITY * dt;
    p.y += p.vy * dt;
    if (p.y < 2) { p.y = 2; p.vy = 0; }
  }
}

module.exports = { CH, newPlayer, startRound, setInput, act, step, applyDamage };
