// Datos del mapa COMPARTIDOS entre servidor (Node) y cliente (navegador).
// Misma semilla => mismo mapa y mismas colisiones en ambos lados.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MapData = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const BOUND = 50;        // límite de la arena (± en X y Z)
  const PLAYER_R = 0.6;    // radio del jugador para colisiones
  const TREE_HALF = 1.5;   // mitad del lado de la caja de colisión de un árbol
  const CRATE_HALF = 1.5;  // mitad del lado de una caja
  const TOWER = { x: 40, z: 40, half: 12.5 };

  // Generador pseudoaleatorio con semilla (mulberry32)
  function mulberry32(a) {
    return function () {
      let t = a += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const box = (x, z, half) => ({ x1: x - half, x2: x + half, z1: z - half, z2: z + half });

  function generate(seed) {
    const rnd = mulberry32(seed);
    const boxes = [box(TOWER.x, TOWER.z, TOWER.half)];
    const trees = [];
    const crates = [];

    const place = (list, count, half) => {
      let tries = 0;
      while (list.length < count && tries++ < 500) {
        const x = (rnd() - 0.5) * 90;
        const z = (rnd() - 0.5) * 90;
        // no colocar nada dentro/pegado a la torre
        if (Math.abs(x - TOWER.x) < TOWER.half + 4 && Math.abs(z - TOWER.z) < TOWER.half + 4) continue;
        list.push({ x, z });
        boxes.push(box(x, z, half));
      }
    };
    place(trees, 40, TREE_HALF);
    place(crates, 15, CRATE_HALF);

    return { seed, tower: TOWER, trees, crates, boxes };
  }

  function hits(boxes, x, z, r) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (x + r > b.x1 && x - r < b.x2 && z + r > b.z1 && z - r < b.z2) return true;
    }
    return false;
  }

  // Mueve (x,z) por (dx,dz) deslizando contra las cajas, eje por eje.
  function slide(boxes, x, z, dx, dz) {
    let nx = x + dx;
    if (hits(boxes, nx, z, PLAYER_R)) nx = x;
    let nz = z + dz;
    if (hits(boxes, nx, nz, PLAYER_R)) nz = z;
    nx = Math.max(-BOUND, Math.min(BOUND, nx));
    nz = Math.max(-BOUND, Math.min(BOUND, nz));
    return { x: nx, z: nz };
  }

  // Punto de aparición en anillo; si cae dentro de algo, se acerca al centro.
  function spawnPoint(boxes, i, n) {
    const a = (i / n) * Math.PI * 2;
    for (let r = 40; r > 0; r -= 4) {
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!hits(boxes, x, z, PLAYER_R + 0.5)) return { x, z };
    }
    return { x: 0, z: 0 };
  }

  return { BOUND, PLAYER_R, TREE_HALF, CRATE_HALF, TOWER, generate, hits, slide, spawnPoint };
});
