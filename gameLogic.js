const MapData = require('./public/mapdata.js');
const { CH } = require('./public/abilities.js');

const GRAVITY = -25;
const KNOCK = 5.9;                         // convierte distancia de empuje en velocidad inicial
const r2 = v => Math.round(v * 100) / 100;
const dirOf = yaw => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });   // hacia donde mira la cámara
const emit = (g, ev) => { if (g.events.length < 150) g.events.push(ev); };

function resetPlayer(p, s) {
  const c = CH[p.ch] || CH.itachi;
  Object.assign(p, {
    x: s ? s.x : 0, y: 2, z: s ? s.z : 0,
    vx: 0, vy: 0, vz: 0, kvx: 0, kvz: 0, inq: [], lastSeq: 0, lastRecv: 0,
    yaw: s ? Math.atan2(s.x, s.z) : 0, pitch: 0,
    hp: c.hp, mhp: c.hp, chakra: 100, ultCharge: 0, cd: [0, 0, 0, 0],
    stun: 0, root: 0, slowT: 0, slowM: 1, spdT: 0, spdM: 1, invuln: 0, invis: 0,
    shield: null, burn: null, poison: null, alive: true, kills: 0, lastHit: null
  });
}

const newPlayer = (id, name, ch) => { const p = { id, name, ch }; resetPlayer(p); return p; };

function startRound(g) {
  g.seed = (Math.random() * 0x7fffffff) | 0;
  g.boxes = MapData.generate(g.seed).boxes;
  g.t = 0; g.events = []; g.proj = []; g.areas = []; g.pid = 0;
  const l = Object.values(g.players);
  l.forEach((p, i) => resetPlayer(p, MapData.spawnPoint(g.boxes, i, l.length)));
}

// El cliente manda UN PASO de movimiento (dirección) cada 50 ms con un número de secuencia.
// El servidor consume un paso por tick y avisa hasta qué número procesó (lastSeq) para que el cliente reconcilie.
function setInput(p, seq, dx, dz, yaw, pitch, jump) {
  if (!p || !p.alive) return;
  if (!Number.isInteger(seq) || seq <= p.lastRecv) return;      // repetido o atrasado
  p.lastRecv = seq;
  let fx = Number.isFinite(dx) ? dx : 0, fz = Number.isFinite(dz) ? dz : 0;
  const len = Math.hypot(fx, fz);
  if (len > 1) { fx /= len; fz /= len; }
  p.yaw = Number.isFinite(yaw) ? yaw : 0;                       // la puntería no se reconcilia: se usa al instante
  p.pitch = Number.isFinite(pitch) ? pitch : 0;
  if (jump && p.y <= 2.1) p.vy = 10;
  p.inq.push({ seq, dx: fx, dz: fz });
  if (p.inq.length > 10) p.inq.shift();
}

/* ---------- daño y efectos ---------- */
function kill(g, t, src) {
  t.hp = 0; t.alive = false;
  t.burn = t.poison = t.shield = null;
  t.stun = t.root = t.invis = t.invuln = 0;
  t.vx = t.vz = t.kvx = t.kvz = 0; t.inq = [];
  if (src && src !== t) { src.kills++; src.ultCharge = Math.min(100, src.ultCharge + 20); }
  emit(g, { e: 'die', id: t.id, by: src ? src.id : '' });
}

function damage(g, t, amount, src, o) {
  o = o || {};
  if (!t.alive || amount <= 0 || t.invuln > 0) return 0;
  if (t.shield && t.shield.t > 0) amount *= (1 - t.shield.red);
  amount = Math.max(1, Math.round(amount));
  t.hp -= amount;
  if (src && src !== t) src.ultCharge = Math.min(100, src.ultCharge + amount * 0.6);
  t.ultCharge = Math.min(100, t.ultCharge + amount * 0.3);
  t.lastHit = src ? src.id : null;
  emit(g, { e: 'hit', id: t.id, d: amount, x: r2(t.x), z: r2(t.z), k: o.k || '', by: src ? src.id : '', dot: o.dot ? 1 : 0 });
  if (t.hp <= 0) kill(g, t, src);
  return amount;
}

function applyEffects(g, t, eff, src, ox, oz) {
  if (!eff || !t.alive || t.invuln > 0) return;
  if (eff.stun) t.stun = Math.max(t.stun, eff.stun);
  if (eff.root) t.root = Math.max(t.root, eff.root);
  if (eff.slow) { t.slowT = eff.slow.t; t.slowM = eff.slow.m; }
  if (eff.burn) t.burn = { t: eff.burn.t, dps: eff.burn.dps, src: src ? src.id : '', acc: 0 };
  if (eff.poison) t.poison = { t: eff.poison.t, dps: eff.poison.dps, src: src ? src.id : '', acc: 0 };
  if (eff.knock) {
    let dx = t.x - ox, dz = t.z - oz;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    let dist = eff.knock.dist;
    if (eff.knock.dir === 'toward') { dx = -dx; dz = -dz; dist = Math.min(dist, Math.max(0, d - 2)); }
    t.kvx = dx * dist * KNOCK; t.kvz = dz * dist * KNOCK;
  }
}

function heal(g, p, a) {
  p.hp = Math.min(p.mhp, p.hp + a);
  emit(g, { e: 'heal', id: p.id, a });
}

const others = (g, p) => Object.values(g.players).filter(q => q !== p && q.alive);

function moveBy(g, p, dx, dz, dist) {
  let moved = 0;
  while (moved < dist) {
    const s = Math.min(0.5, dist - moved);
    const r = MapData.slide(g.boxes, p.x, p.z, dx * s, dz * s);
    if (Math.abs(r.x - p.x) < 1e-6 && Math.abs(r.z - p.z) < 1e-6) break;
    p.x = r.x; p.z = r.z; moved += s;
  }
}

/* ---------- explosiones, proyectiles y áreas ---------- */
function explode(g, owner, x, z, b, k) {
  emit(g, { e: 'boom', x: r2(x), z: r2(z), r: b.r, k });
  for (const q of Object.values(g.players)) {
    if (!q.alive || q === owner) continue;
    if (Math.hypot(q.x - x, q.z - z) <= b.r + 0.5) {
      if (b.dmg) damage(g, q, b.dmg, owner, { k });
      applyEffects(g, q, b.eff, owner, x, z);
    }
  }
}

function spawnProj(g, p, a, ang) {
  const d = dirOf(ang);
  g.proj.push({
    id: ++g.pid, o: p, k: a.fx, ang, x: p.x + d.x * 0.9, z: p.z + d.z * 0.9,
    vx: d.x * a.speed, vz: d.z * a.speed, r: a.r, life: a.life, dmg: a.dmg || 0, eff: a.eff, boom: a.boom
  });
}

function segDist(px, pz, x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz;
  let u = l2 > 0 ? ((px - x0) * dx + (pz - z0) * dz) / l2 : 0;
  u = Math.max(0, Math.min(1, u));
  const cx = x0 + dx * u, cz = z0 + dz * u;
  return { d2: (px - cx) * (px - cx) + (pz - cz) * (pz - cz), u };
}

function projEnd(g, pr) {
  if (pr.boom) explode(g, pr.o, pr.x, pr.z, pr.boom, pr.k);
  else emit(g, { e: 'imp', x: r2(pr.x), z: r2(pr.z), k: pr.k });
}

function stepProj(g, dt) {
  for (let i = g.proj.length - 1; i >= 0; i--) {
    const pr = g.proj[i];
    const nx = pr.x + pr.vx * dt, nz = pr.z + pr.vz * dt;
    const len = Math.hypot(nx - pr.x, nz - pr.z) || 1e-6;
    const wallT = MapData.rayBox(g.boxes, pr.x, pr.z, (nx - pr.x) / len, (nz - pr.z) / len, len);
    let hitU = wallT < len ? wallT / len : Infinity, hitQ = null;
    for (const q of Object.values(g.players)) {
      if (!q.alive || q === pr.o || q.invuln > 0) continue;
      const s = segDist(q.x, q.z, pr.x, pr.z, nx, nz);
      if (s.d2 <= (pr.r + 0.6) * (pr.r + 0.6) && s.u < hitU) { hitU = s.u; hitQ = q; }
    }
    pr.life -= dt;
    if (hitU !== Infinity) {
      pr.x += (nx - pr.x) * hitU; pr.z += (nz - pr.z) * hitU;
      if (hitQ && !pr.boom) {
        if (pr.dmg) damage(g, hitQ, pr.dmg, pr.o, { k: pr.k });
        applyEffects(g, hitQ, pr.eff, pr.o, pr.x - pr.vx, pr.z - pr.vz);
        emit(g, { e: 'imp', x: r2(pr.x), z: r2(pr.z), k: pr.k });
      } else projEnd(g, pr);
      g.proj.splice(i, 1);
      continue;
    }
    pr.x = nx; pr.z = nz;
    if (pr.life <= 0) { projEnd(g, pr); g.proj.splice(i, 1); }
  }
}

function triggerArea(g, ar) {
  ar.trig = true;
  explode(g, ar.o, ar.x, ar.z, { r: ar.r, dmg: ar.dmg, eff: ar.eff }, ar.k);
}

function spawnArea(g, p, a, x, z, over) {
  const ar = Object.assign({
    id: ++g.pid, o: p, k: a.fx, x, z, r: a.r, delay: a.delay || 0, dmg: a.dmg || 0, eff: a.eff,
    dur: a.dur || 0, tick: a.tick || 0, pull: a.pull || 0, slow: a.slow || 0, heal: a.healOwner || 0, acc: 0, trig: false
  }, over || {});
  g.areas.push(ar);
  if (ar.delay <= 0) triggerArea(g, ar);
}

function stepAreas(g, dt) {
  for (let i = g.areas.length - 1; i >= 0; i--) {
    const ar = g.areas[i];
    if (!ar.trig) {
      ar.delay -= dt;
      if (ar.delay <= 0) triggerArea(g, ar);
    }
    if (!ar.trig) continue;
    if (ar.dur <= 0) { g.areas.splice(i, 1); continue; }
    ar.dur -= dt; ar.acc += dt;
    const tickNow = ar.tick > 0 && ar.acc >= 0.5;
    if (tickNow) ar.acc -= 0.5;
    for (const q of Object.values(g.players)) {
      if (!q.alive || q === ar.o) continue;
      const d = Math.hypot(q.x - ar.x, q.z - ar.z);
      if (d > ar.r + 0.5) continue;
      if (ar.pull && d > 1.5) {
        const m = Math.min(ar.pull * dt, d - 1.5);
        const s = MapData.slide(g.boxes, q.x, q.z, (ar.x - q.x) / d * m, (ar.z - q.z) / d * m);
        q.x = s.x; q.z = s.z;
      }
      if (ar.slow) { q.slowT = Math.max(q.slowT, 0.4); q.slowM = ar.slow; }
      if (tickNow) damage(g, q, ar.tick, ar.o, { k: ar.k, dot: 1 });
    }
    if (tickNow && ar.heal && ar.o.alive) heal(g, ar.o, ar.heal);
    if (ar.dur <= 0) g.areas.splice(i, 1);
  }
}

/* ---------- lanzar habilidades ---------- */
function assistAngle(g, p, range) {
  let best = p.yaw, bestDiff = 0.22;
  for (const q of others(g, p)) {
    const vx = q.x - p.x, vz = q.z - p.z, d = Math.hypot(vx, vz);
    if (d > range || d < 0.5) continue;
    const ang = Math.atan2(-vx, -vz);
    let diff = Math.abs(ang - p.yaw) % (Math.PI * 2);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < bestDiff && MapData.rayBox(g.boxes, p.x, p.z, vx / d, vz / d, d) >= d) { best = ang; bestDiff = diff; }
  }
  return best;
}

function act(g, p, n) {
  if (!p || !p.alive || p.stun > 0) return;
  if (!Number.isInteger(n) || n < 0 || n > 3) return;
  const a = CH[p.ch].k[n];
  if (p.cd[n] > 0) return;
  if (n === 3 && p.ultCharge < 100) return;
  if ((a.cost || 0) > p.chakra) return;

  p.chakra -= a.cost || 0;
  p.cd[n] = a.cd;
  if (n === 3) p.ultCharge = 0;
  if (a.t !== 'self') p.invis = 0;                  // atacar rompe el camuflaje
  emit(g, { e: 'cast', id: p.id, n, k: a.fx, t: a.t });

  const range = a.range || (a.speed ? a.speed * a.life : 20);
  const ang = (a.t === 'proj' || a.t === 'ray' || a.t === 'melee') ? assistAngle(g, p, range) : p.yaw;
  const d = dirOf(ang);

  if (a.t === 'melee') {
    const cosA = Math.cos(a.arc);
    for (const q of others(g, p)) {
      const vx = q.x - p.x, vz = q.z - p.z, dist = Math.hypot(vx, vz);
      if (dist > a.range + 0.6 || dist < 1e-3) continue;
      if ((vx * d.x + vz * d.z) / dist < cosA) continue;
      if (MapData.rayBox(g.boxes, p.x, p.z, vx / dist, vz / dist, dist) < dist - 0.3) continue;
      damage(g, q, a.dmg, p, { k: a.fx });
      applyEffects(g, q, a.eff, p, p.x, p.z);
    }
  } else if (a.t === 'proj') {
    const cnt = a.cnt || 1;
    for (let i = 0; i < cnt; i++) {
      const off = cnt > 1 ? (i / (cnt - 1) - 0.5) * a.spread : 0;
      spawnProj(g, p, a, ang + off);
    }
  } else if (a.t === 'ray') {
    const wall = MapData.rayBox(g.boxes, p.x, p.z, d.x, d.z, a.range);
    const hits = [];
    for (const q of others(g, p)) {
      if (q.invuln > 0) continue;
      const vx = q.x - p.x, vz = q.z - p.z, along = vx * d.x + vz * d.z;
      if (along < 0 || along > wall + 0.6) continue;
      if (Math.abs(vx * d.z - vz * d.x) <= a.w + 0.6) hits.push({ q, along });
    }
    hits.sort((u, v) => u.along - v.along);
    const used = a.pierce ? hits : hits.slice(0, 1);
    const endD = a.pierce || !used[0] ? wall : used[0].along;
    emit(g, { e: 'beam', x1: r2(p.x), z1: r2(p.z), x2: r2(p.x + d.x * endD), z2: r2(p.z + d.z * endD), k: a.fx });
    for (const h of used) {
      if (a.dmg) damage(g, h.q, a.dmg, p, { k: a.fx });
      applyEffects(g, h.q, a.eff, p, p.x, p.z);
    }
  } else if (a.t === 'aoe') {
    spawnArea(g, p, a, p.x, p.z, { delay: 0 });
  } else if (a.t === 'area') {
    let x = p.x, z = p.z;
    if (a.at === 'aim') {
      const wall = MapData.rayBox(g.boxes, p.x, p.z, d.x, d.z, a.dist);
      const dd = Math.max(0, Math.min(a.dist, wall - 0.8));
      x += d.x * dd; z += d.z * dd;
    }
    spawnArea(g, p, a, x, z);
  } else if (a.t === 'self') {
    if (a.shield) p.shield = { t: a.shield.t, red: a.shield.red };
    if (a.invuln) p.invuln = a.invuln;
    if (a.invis) p.invis = a.invis;
    if (a.speed) { p.spdT = a.speed.t; p.spdM = a.speed.m; }
    if (a.heal) heal(g, p, a.heal);
    if (a.dash) { p.kvx = d.x * a.dash * KNOCK; p.kvz = d.z * a.dash * KNOCK; }
    if (a.blink) {
      const x1 = p.x, z1 = p.z;
      moveBy(g, p, d.x, d.z, a.blink);
      emit(g, { e: 'blink', id: p.id, x1: r2(x1), z1: r2(z1), x2: r2(p.x), z2: r2(p.z) });
    }
    if (a.aoe) spawnArea(g, p, Object.assign({ fx: a.fx }, a.aoe), p.x, p.z, { delay: 0 });
  }
}

/* ---------- simulación ---------- */
function tickDot(g, p, key, dt) {
  const s = p[key];
  if (!s) return;
  s.t -= dt; s.acc += dt;
  if (s.acc >= 0.5) { s.acc -= 0.5; damage(g, p, s.dps * 0.5, g.players[s.src] || null, { k: key, dot: 1 }); }
  if (s.t <= 0 && p[key] === s) p[key] = null;
}

function stepPlayer(g, p, dt) {
  p.cd = p.cd.map(v => Math.max(0, v - dt));
  p.chakra = Math.min(100, p.chakra + 8 * dt);
  p.ultCharge = Math.min(100, p.ultCharge + 1.2 * dt);
  p.stun = Math.max(0, p.stun - dt);
  p.root = Math.max(0, p.root - dt);
  p.slowT = Math.max(0, p.slowT - dt);
  p.spdT = Math.max(0, p.spdT - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.invis = Math.max(0, p.invis - dt);
  if (p.shield) { p.shield.t -= dt; if (p.shield.t <= 0) p.shield = null; }
  tickDot(g, p, 'burn', dt);
  if (p.alive) tickDot(g, p, 'poison', dt);
  if (!p.alive) return;

  let mv = 1;
  if (p.slowT > 0) mv *= p.slowM;
  if (p.spdT > 0) mv *= p.spdM;
  const can = p.stun <= 0 && p.root <= 0;
  const sp = CH[p.ch].sp, STEP = MapData.STEP;
  const steps = p.inq.length > 4 ? 2 : 1;                       // si se acumulan pasos, procesa 2 para ponerse al día
  for (let i = 0; i < steps; i++) {
    const inp = p.inq.shift();
    if (!inp) break;
    p.lastSeq = inp.seq;
    if (can) {
      const m = MapData.slide(g.boxes, p.x, p.z, inp.dx * sp * mv * STEP, inp.dz * sp * mv * STEP);
      p.x = m.x; p.z = m.z;
    }
  }
  if (p.kvx || p.kvz) {                                          // empujones / dash
    const m = MapData.slide(g.boxes, p.x, p.z, p.kvx * dt, p.kvz * dt);
    p.x = m.x; p.z = m.z;
  }
  const decay = Math.exp(-7 * dt);
  p.kvx *= decay; p.kvz *= decay;
  if (Math.abs(p.kvx) < 0.05) p.kvx = 0;
  if (Math.abs(p.kvz) < 0.05) p.kvz = 0;

  p.vy += GRAVITY * dt;
  p.y += p.vy * dt;
  if (p.y < 2) { p.y = 2; p.vy = 0; }
}

function step(g, dt) {
  g.t += dt;
  for (const p of Object.values(g.players)) stepPlayer(g, p, dt);
  stepProj(g, dt);
  stepAreas(g, dt);
}

const bits = p =>
  (p.shield ? 1 : 0) | (p.burn ? 2 : 0) | (p.poison ? 4 : 0) | (p.root > 0 ? 8 : 0) | (p.slowT > 0 ? 16 : 0) |
  (p.invis > 0 ? 32 : 0) | (p.invuln > 0 ? 64 : 0) | (p.stun > 0 ? 128 : 0) | (p.spdT > 0 ? 256 : 0);

function snapshot(g) {
  const snap = {
    t: r2(g.t),
    players: Object.values(g.players).map(p => ({
      id: p.id, name: p.name, ch: p.ch,
      x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(p.yaw), pitch: r2(p.pitch),
      hp: Math.ceil(p.hp), mhp: p.mhp, chakra: Math.round(p.chakra), ultCharge: Math.round(p.ultCharge),
      cd: p.cd.map(v => Math.round(v * 10) / 10), alive: p.alive, kills: p.kills, s: bits(p), sq: p.lastSeq,
      mv: (p.slowT > 0 ? p.slowM : 1) * (p.spdT > 0 ? p.spdM : 1),
      rt: p.stun > 0 || p.root > 0 ? 1 : 0,
      kb: Math.hypot(p.kvx, p.kvz) > 1 ? 1 : 0
    })),
    pr: g.proj.map(q => [q.id, q.k, r2(q.x), r2(q.z), r2(q.ang)]),
    ar: g.areas.map(a => [a.id, a.k, r2(a.x), r2(a.z), a.r, r2(Math.max(0, a.delay)), r2(a.trig ? Math.max(0, a.dur) : a.dur)]),
    ev: g.events
  };
  g.events = [];
  return snap;
}

module.exports = { CH, newPlayer, startRound, setInput, act, step, snapshot, damage };
