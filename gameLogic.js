const W = 1000, C = 500, R = 16;

const CH = {
  itachi: { hp: 100, sp: 190, k: [{ cd: .5, cost: 0 }, { cd: 6, cost: 30 }, { cd: 10, cost: 25 }] },
  pain:   { hp: 120, sp: 165, k: [{ cd: .6, cost: 0 }, { cd: 7, cost: 30 }, { cd: 9, cost: 30 }] }
};

function makeTrees() {
  let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, t = [];
  while (t.length < 28) {
    const a = rnd() * 6.283, d = rnd() * 400, x = C + Math.cos(a) * d, y = C + Math.sin(a) * d, r = 20 + rnd() * 12;
    if (d > 70) t.push({ x, y, r });
  }
  return t;
}

const newPlayer = (id, name, ch) => ({ id, name, ch, x: 0, y: 0, hp: 1, chakra: 100, cd: [0, 0, 0], stun: 0, kx: 0, ky: 0, mx: 0, my: 0, alive: true });

function spawn(players) {
  const l = Object.values(players);
  l.forEach((p, i) => {
    const a = i / l.length * 6.283;
    Object.assign(p, { x: C + Math.cos(a) * 350, y: C + Math.sin(a) * 350, hp: CH[p.ch].hp, chakra: 100, cd: [0, 0, 0], stun: 0, kx: 0, ky: 0, mx: 0, my: 0, alive: true });
  });
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const hit = (q, dmg) => { q.hp -= dmg; if (q.hp <= 0) q.alive = false; };

function nearest(g, p) {
  let b = null, bd = 1e9;
  for (const q of Object.values(g.players)) {
    if (q === p || !q.alive) continue;
    const d = dist(p, q); if (d < bd) { bd = d; b = q; }
  }
  return b;
}

function area(g, p, r, fn) {
  for (const q of Object.values(g.players)) {
    if (q === p || !q.alive) continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (d <= r) fn(q, d, dx, dy);
  }
}

function act(g, p, n) {
  if (!p || !p.alive || p.stun > 0 || p.cd[n] > 0) return;
  const k = CH[p.ch].k[n];
  if (p.chakra < k.cost) return;
  p.chakra -= k.cost; p.cd[n] = k.cd;
  const t = nearest(g, p);
  if (p.ch === 'itachi') {
    if (n === 0 && t) { const a = Math.atan2(t.y - p.y, t.x - p.x); g.proj.push({ x: p.x, y: p.y, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, o: p.id, life: 1, dmg: 9 }); }
    if (n === 1) area(g, p, 90, q => hit(q, 25));
    if (n === 2) area(g, p, 140, q => { q.stun = 1.5; });
  } else {
    if (n === 0 && t && dist(p, t) < 60) hit(t, 12);
    if (n === 1) area(g, p, 160, (q, d, dx, dy) => { hit(q, 10); q.kx = dx / d * 650; q.ky = dy / d * 650; });
    if (n === 2) area(g, p, 230, (q, d, dx, dy) => { q.kx = -dx / d * 520; q.ky = -dy / d * 520; });
  }
}

function step(g, dt) {
  g.t += dt;
  g.zr = Math.max(40, 480 - 8 * Math.max(0, g.t - 15));
  for (const p of Object.values(g.players)) {
    if (!p.alive) continue;
    p.cd = p.cd.map(v => Math.max(0, v - dt));
    p.chakra = Math.min(100, p.chakra + 8 * dt);
    p.stun = Math.max(0, p.stun - dt);
    const sp = p.stun > 0 ? 0 : CH[p.ch].sp;
    p.x += (p.mx * sp + p.kx) * dt; p.y += (p.my * sp + p.ky) * dt;
    const f = Math.pow(.02, dt); p.kx *= f; p.ky *= f;
    p.x = Math.min(W - R, Math.max(R, p.x)); p.y = Math.min(W - R, Math.max(R, p.y));
    for (const t of g.trees) {
      const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy), m = R + t.r;
      if (d < m && d > 0) { p.x = t.x + dx / d * m; p.y = t.y + dy / d * m; }
    }
    if (Math.hypot(p.x - C, p.y - C) > g.zr) hit(p, 8 * dt);
  }
  g.proj = g.proj.filter(b => {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0) return false;
    for (const q of Object.values(g.players)) {
      if (q.alive && q.id !== b.o && Math.hypot(q.x - b.x, q.y - b.y) < R + 4) { hit(q, b.dmg); return false; }
    }
    return !g.trees.some(t => Math.hypot(t.x - b.x, t.y - b.y) < t.r);
  });
}

module.exports = { CH, makeTrees, newPlayer, spawn, act, step };
