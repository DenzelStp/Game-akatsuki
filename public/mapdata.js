// Mapa de Konoha: datos y colisiones COMPARTIDOS entre servidor (Node) y cliente.
// Misma semilla => mismo mapa. Las casas y edificios son fijos; árboles, cajas y barriles salen de la semilla.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MapData = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const BOUND = 70;
  const PLAYER_R = 0.6;
  const STEP = 0.05;          // paso fijo de movimiento (= tick del servidor, 20 Hz)
  const HOUSE_HALF = 4.5;
  const HOUSE_X = [-52, -36, 36, 52];
  const HOUSE_Z = [-28, -12, 4, 20, 36];
  const TOWER = { x: 0, z: -52, hw: 8, hd: 8 };
  const STAND = { x: 14, z: 22, hw: 2.8, hd: 2.2 };
  const POSTS = [{ x: -20, z: 44 }, { x: -14, z: 44 }, { x: -8, z: 44 }];
  const GATE = { z: 66, px: 10 };
  const LAKE = { x: -45, z: -52, r: 11 };

  // 10 puntos de aparición repartidos por el pueblo, ordenados por ángulo
  const SPAWNS = [
    { x: 0, z: -34 }, { x: 22, z: -30 }, { x: 44, z: -4 }, { x: 44, z: 28 }, { x: 22, z: 8 },
    { x: 0, z: 48 }, { x: -22, z: 8 }, { x: -44, z: 28 }, { x: -44, z: -4 }, { x: -22, z: -30 }
  ].sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));

  function mulberry32(a) {
    return function () {
      let t = a += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rbox = (x, z, hw, hd) => ({ x1: x - hw, x2: x + hw, z1: z - hd, z2: z + hd });

  function hits(boxes, x, z, r) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (x + r > b.x1 && x - r < b.x2 && z + r > b.z1 && z - r < b.z2) return true;
    }
    return false;
  }

  function generate(seed) {
    const rnd = mulberry32(seed);
    const boxes = [rbox(TOWER.x, TOWER.z, TOWER.hw, TOWER.hd)];
    boxes.push(rbox(-GATE.px, GATE.z, 1.6, 1.6), rbox(GATE.px, GATE.z, 1.6, 1.6));
    boxes.push(rbox(STAND.x, STAND.z, STAND.hw, STAND.hd));
    POSTS.forEach(p => boxes.push(rbox(p.x, p.z, 0.6, 0.6)));

    const houses = [];
    for (const x of HOUSE_X) for (const z of HOUSE_Z) {
      houses.push({ x, z, h: 4.5 + rnd() * 2, roof: Math.floor(rnd() * 3) });
      boxes.push(rbox(x, z, HOUSE_HALF, HOUSE_HALF));
    }

    const free = (x, z, r) => !hits(boxes, x, z, r) && SPAWNS.every(s => Math.hypot(s.x - x, s.z - z) > r + 3);
    const crates = [], barrels = [], trees = [];
    let tries = 0;
    while (crates.length < 14 && tries++ < 800) {
      const x = (rnd() - 0.5) * 56, z = -40 + rnd() * 96;
      if (!free(x, z, 2.4)) continue;
      crates.push({ x, z }); boxes.push(rbox(x, z, 1.5, 1.5));
    }
    tries = 0;
    while (barrels.length < 8 && tries++ < 800) {
      const x = (rnd() - 0.5) * 56, z = -40 + rnd() * 96;
      if (!free(x, z, 2)) continue;
      barrels.push({ x, z }); boxes.push(rbox(x, z, 1, 1));
    }
    tries = 0;
    while (trees.length < 34 && tries++ < 3000) {
      const x = (rnd() - 0.5) * 136, z = (rnd() - 0.5) * 136;
      if (Math.max(Math.abs(x), Math.abs(z)) < 58) continue;      // solo en el bosque exterior
      if (Math.abs(x) < 16 && z > 54) continue;                    // deja libre la puerta
      if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 2) continue;
      if (!free(x, z, 2.5)) continue;
      trees.push({ x, z, s: 0.85 + rnd() * 0.5 }); boxes.push(rbox(x, z, 1.3, 1.3));
    }

    return { seed, boxes, houses, crates, barrels, trees, tower: TOWER, stand: STAND, posts: POSTS, gate: GATE, lake: LAKE, spawns: SPAWNS };
  }

  // Mueve (x,z) deslizando contra cajas, eje por eje, dentro de la arena.
  function slide(boxes, x, z, dx, dz) {
    let nx = x + dx;
    if (hits(boxes, nx, z, PLAYER_R)) nx = x;
    let nz = z + dz;
    if (hits(boxes, nx, nz, PLAYER_R)) nz = z;
    return { x: Math.max(-BOUND, Math.min(BOUND, nx)), z: Math.max(-BOUND, Math.min(BOUND, nz)) };
  }

  // Distancia a la primera caja a lo largo del rayo (dx,dz unitario); maxT si no choca.
  function rayBox(boxes, ox, oz, dx, dz, maxT) {
    let best = maxT;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      let t1 = -Infinity, t2 = Infinity;
      if (Math.abs(dx) < 1e-9) { if (ox < b.x1 || ox > b.x2) continue; }
      else { let a = (b.x1 - ox) / dx, c = (b.x2 - ox) / dx; if (a > c) { const s = a; a = c; c = s; } t1 = Math.max(t1, a); t2 = Math.min(t2, c); }
      if (Math.abs(dz) < 1e-9) { if (oz < b.z1 || oz > b.z2) continue; }
      else { let a = (b.z1 - oz) / dz, c = (b.z2 - oz) / dz; if (a > c) { const s = a; a = c; c = s; } t1 = Math.max(t1, a); t2 = Math.min(t2, c); }
      if (t1 > t2 || t2 < 0) continue;
      const t = Math.max(t1, 0);
      if (t < best) best = t;
    }
    return best;
  }

  function spawnPoint(boxes, i, n) {
    return SPAWNS[Math.floor(i * SPAWNS.length / n) % SPAWNS.length];
  }

  return { BOUND, STEP, PLAYER_R, HOUSE_HALF, TOWER, STAND, POSTS, GATE, LAKE, SPAWNS, generate, hits, slide, rayBox, spawnPoint };
});
