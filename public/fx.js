// Efectos visuales: partículas (1 draw call), proyectiles, áreas con telegrafiado, explosiones, rayos y auras.
const FX = (function () {
  let scene = null, shake = 0, pxScale = 470, ambT = 0;
  const timed = [];
  const UP = new THREE.Vector3(0, 1, 0);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const rs = () => Math.random() * 2 - 1;

  /* ---------------- Partículas ---------------- */
  const VS = 'attribute float size; attribute float alpha; attribute vec3 pcolor; uniform float uScale;' +
    'varying vec3 vC; varying float vA; void main(){ vC = pcolor; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0);' +
    'gl_PointSize = size * uScale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }';
  const FS = 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;' +
    'float a = 1.0 - d * 2.0; gl_FragColor = vec4(vC, vA * a); }';

  function Particles(max, additive) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), siz = new Float32Array(max), alp = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('pcolor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(siz, 1));
    geo.setAttribute('alpha', new THREE.BufferAttribute(alp, 1));
    const mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, uniforms: { uScale: { value: pxScale } },
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    const vel = new Float32Array(max * 3), life = new Float32Array(max), maxl = new Float32Array(max);
    const s0 = new Float32Array(max), grow = new Float32Array(max), grav = new Float32Array(max);
    const cc = new THREE.Color();
    let head = 0;
    return {
      points, mat,
      add(x, y, z, vx, vy, vz, l, size, color, g, gr) {
        const i = head; head = (head + 1) % max;
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
        life[i] = maxl[i] = l; s0[i] = size; grow[i] = gr || 0; grav[i] = g || 0;
        cc.setHex(color); col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
        siz[i] = size; alp[i] = 1;
      },
      update(dt) {
        for (let i = 0; i < max; i++) {
          if (life[i] <= 0) continue;
          life[i] -= dt;
          if (life[i] <= 0) { siz[i] = 0; alp[i] = 0; continue; }
          vel[i * 3 + 1] += grav[i] * dt;
          pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
          const f = life[i] / maxl[i];
          alp[i] = f; siz[i] = s0[i] * (1 + grow[i] * (1 - f));
        }
        const A = geo.attributes;
        A.position.needsUpdate = A.pcolor.needsUpdate = A.size.needsUpdate = A.alpha.needsUpdate = true;
      }
    };
  }
  let PA = null, PN = null;       // aditivas / normales
  const add = (...a) => PA.add(...a);
  const addN = (...a) => PN.add(...a);

  /* ---------------- Geometrías y mallas temporales ---------------- */
  const sphereGeo = new THREE.SphereGeometry(1, 10, 8);
  const ringGeo = new THREE.RingGeometry(0.86, 1, 32);
  const discGeo = new THREE.CircleGeometry(1, 32);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
  const cylClosed = new THREE.CylinderGeometry(1, 1, 1, 8);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const coneGeo = new THREE.ConeGeometry(1, 1, 8).rotateX(-Math.PI / 2);   // punta hacia -Z
  const coneUp = new THREE.ConeGeometry(1, 1, 6);
  const arcGeo = new THREE.RingGeometry(0.55, 1, 20, 1, Math.PI / 2 - 1.0, 2.0);
  const triGeo = new THREE.RingGeometry(0.86, 1, 3);

  const basic = (color, op, additive) => new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: op === undefined ? 1 : op, depthWrite: false, side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });

  function addTimed(mesh, dur, fn) { scene.add(mesh); timed.push({ mesh, t: 0, dur, fn }); }

  function ring(x, y, z, r0, r1, color, dur, op, geo) {
    const m = new THREE.Mesh(geo || ringGeo, basic(color, op === undefined ? 0.9 : op, true));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
    const o = op === undefined ? 0.9 : op;
    addTimed(m, dur, f => { const r = r0 + (r1 - r0) * Math.sqrt(f); m.scale.set(r, r, 1); m.material.opacity = o * (1 - f); });
  }
  function dome(x, y, z, r, color, dur, op, additive) {
    const m = new THREE.Mesh(sphereGeo, basic(color, op, additive));
    m.position.set(x, y, z);
    const o = op === undefined ? 0.6 : op;
    addTimed(m, dur, f => { const s = r * (0.15 + 0.85 * Math.sqrt(f)); m.scale.set(s, s * 0.8, s); m.material.opacity = o * (1 - f); });
  }
  function pillar(x, z, r, h, color, dur, op) {
    const m = new THREE.Mesh(cylGeo, basic(color, op === undefined ? 0.6 : op, true));
    m.position.set(x, 0, z);
    addTimed(m, dur, f => { const g = Math.min(1, f * 3); m.scale.set(r * (1 - f * 0.5), h * g, r * (1 - f * 0.5)); m.position.y = h * g / 2; m.material.opacity = (op === undefined ? 0.6 : op) * (1 - f); });
  }
  function spikes(x, z, r, n, color, dur) {                       // conos que brotan del suelo
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + rnd(0, 0.5), d = r * rnd(0.3, 1);
      const m = new THREE.Mesh(coneUp, basic(color, 0.9));
      const h = rnd(2, 4.5), w = rnd(0.4, 0.8);
      m.position.set(x + Math.cos(a) * d, 0, z + Math.sin(a) * d);
      addTimed(m, dur, f => { const g = f < 0.25 ? f / 0.25 : 1 - (f - 0.25) / 0.75 * 0.4; m.scale.set(w, h * g, w); m.position.y = h * g / 2; m.material.opacity = 1 - f * f; });
    }
  }
  function beamLine(x1, y1, z1, x2, y2, z2, w, color, dur, op) {
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1, len = Math.hypot(dx, dy, dz) || 0.01;
    const m = new THREE.Mesh(cylClosed, basic(color, op === undefined ? 0.9 : op, true));
    m.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    m.quaternion.setFromUnitVectors(UP, new THREE.Vector3(dx / len, dy / len, dz / len));
    addTimed(m, dur, f => { const k = w * (1 - f * f); m.scale.set(k, len, k); m.material.opacity = (op === undefined ? 0.9 : op) * (1 - f); });
  }
  function slash(x, y, z, yaw, reach, color) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw;
    const m = new THREE.Mesh(arcGeo, basic(color, 0.9, true)); m.rotation.x = -Math.PI / 2; g.add(m);
    addTimed(g, 0.22, f => { const s = reach * (0.6 + 0.5 * f); m.scale.set(s, s, 1); g.rotation.y = yaw + (0.6 - f * 1.2); m.material.opacity = 0.9 * (1 - f); });
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    for (let i = 0; i < 6; i++) add(x + dx * reach * 0.8, y, z + dz * reach * 0.8, rs() * 3, rnd(0, 2), rs() * 3, 0.3, 0.25, color);
  }
  function burst(x, y, z, n, color, speed, life, size, up, grav) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, e = rnd(-0.3, 1), sp = rnd(0.3, 1) * speed;
      add(x, y, z, Math.cos(a) * sp * (1 - Math.abs(e) * 0.4), e * sp * 0.8 + (up || 0), Math.sin(a) * sp * (1 - Math.abs(e) * 0.4), rnd(0.6, 1) * life, size * rnd(0.7, 1.3), color, grav || 0, 1.2);
    }
  }
  function smokeBurst(x, y, z, n, color, speed, life, size) {
    for (let i = 0; i < n; i++) addN(x + rs() * 0.5, y, z + rs() * 0.5, rs() * speed, rnd(0.5, 1.5) * speed * 0.5, rs() * speed, rnd(0.7, 1) * life, size * rnd(0.7, 1.3), color, 0.5, 1.5);
  }

  /* ---------------- Tablas de estilo por habilidad ---------------- */
  const KC = {
    kunai: 0xccccdd, fireball: 0xff8a1a, fireball2: 0xff3a10, blackflame: 0x7a3ab0, susanoo: 0x9a6aff, shark: 0x2d86e0, bigshark: 0x2d86e0,
    wave: 0x66bbff, slashBlue: 0x66aaff, slashGrey: 0xcccccc, stab: 0xaaaaff, shinra: 0xffffff, pull: 0xcfa0ff, chibaku: 0x8a5acc,
    paper: 0xffffff, wings: 0xffffff, paperbomb: 0xff6633, clay: 0xffeeaa, dragon: 0xffe8b0, mine: 0xffcc44, c0: 0xffaa22, poison: 0xaa44dd,
    threads: 0xddddee, puppet: 0xc9a066, scythe: 0xcc2222, scytheThrow: 0xcc2222, jashin: 0xcc1144, ritual: 0xcc1133, punch: 0xff5533,
    lightning: 0xffff88, spores: 0x99dd55, burrow: 0x8a6a3a, flytrap: 0x44bb44, gunbai: 0xff8844, phase: 0xb090ff, blink: 0xb090ff,
    vortex: 0x8a22cc, claw: 0xaaffaa, burn: 0xff7722, poisonDot: 0x88dd44
  };
  const col = k => KC[k] || 0xffffff;

  const PK = {   // proyectiles
    kunai: { shape: 'long', c: 0xd8d8e8, s: [0.1, 0.1, 0.8], tc: 0xaab0ff, tn: 40, ts: 0.18 },
    fireball: { shape: 'sphere', c: 0xffb040, s: [0.9, 0.9, 0.9], tc: 0xff5500, tn: 90, ts: 0.9, smoke: 1 },
    fireball2: { shape: 'sphere', c: 0xff5030, s: [0.9, 0.9, 0.9], tc: 0xff2200, tn: 90, ts: 0.9, smoke: 1 },
    shark: { shape: 'cone', c: 0x2d86e0, s: [0.8, 0.8, 2.4], tc: 0x99ddff, tn: 70, ts: 0.5 },
    bigshark: { shape: 'cone', c: 0x1f6ad0, s: [2.2, 2.2, 5.5], tc: 0x88ccff, tn: 120, ts: 1.1 },
    paper: { shape: 'long', c: 0xffffff, s: [0.5, 0.04, 0.5], tc: 0xffffff, tn: 30, ts: 0.18, spin: 1 },
    clay: { shape: 'sphere', c: 0xfff0b8, s: [0.5, 0.5, 0.5], tc: 0xffee99, tn: 40, ts: 0.25 },
    dragon: { shape: 'long', c: 0xfff0c0, s: [0.7, 0.7, 2.4], tc: 0xffe090, tn: 80, ts: 0.55 },
    poison: { shape: 'cone', c: 0xaa44dd, s: [0.4, 0.4, 1.2], tc: 0xcc66ff, tn: 50, ts: 0.3 },
    puppet: { shape: 'long', c: 0xc9a066, s: [0.15, 0.15, 0.9], tc: 0xffe0a0, tn: 25, ts: 0.15 },
    scytheThrow: { shape: 'disc', c: 0xcc2222, s: [1.8, 0.1, 1.8], tc: 0xff3030, tn: 60, ts: 0.4, spin: 1 }
  };
  PK.def = { shape: 'sphere', c: 0xffffff, s: [0.6, 0.6, 0.6], tc: 0xffffff, tn: 40, ts: 0.3 };

  const EX = {   // explosiones: estilo 'p'
    fireball: 'fire', fireball2: 'fire', dragon: 'fire', clay: 'fire', mine: 'fire', paperbomb: 'fire', c0: 'mega',
    shark: 'water', bigshark: 'water', wave: 'water', shinra: 'force', susanoo: 'force',
    chibaku: 'dark', vortex: 'dark', flytrap: 'plant', spores: 'poison', ritual: 'ritual', poison: 'poison'
  };

  /* ---------------- Explosiones e impactos ---------------- */
  function explosion(k, x, z, r) {
    const c = col(k), p = EX[k] || 'fire';
    shake = Math.max(shake, Math.min(0.8, r * 0.06));
    if (p === 'fire' || p === 'mega') {
      dome(x, 1, z, r, c, 0.5, 0.55, true); dome(x, 1, z, r * 0.6, 0xfff2b0, 0.35, 0.7, true);
      ring(x, 0.1, z, r * 0.3, r * 1.1, 0xffcc66, 0.5);
      burst(x, 1.2, z, Math.min(70, 16 + r * 6), c, r * 3, 0.7, 0.9, 2);
      smokeBurst(x, 0.8, z, Math.min(18, 4 + r * 2), 0x2a2a2a, 2.5, 1.2, 1.6);
      if (p === 'mega') {
        pillar(x, z, r * 0.25, r * 1.6, 0xffcc66, 1.0, 0.7);
        const m = new THREE.Mesh(sphereGeo, basic(0xffaa33, 0.8, true)); m.position.set(x, r * 1.6, z);
        addTimed(m, 0.9, f => { const s = r * (0.3 + f * 0.6); m.scale.set(s, s * 0.6, s); m.material.opacity = 0.8 * (1 - f); });
        ring(x, 0.1, z, r * 0.2, r * 1.5, 0xffffff, 0.8); shake = 1.2;
      }
    } else if (p === 'water') {
      dome(x, 0.8, z, r, c, 0.55, 0.45, false); ring(x, 0.1, z, r * 0.3, r * 1.1, 0xdff4ff, 0.55);
      burst(x, 0.8, z, Math.min(60, 14 + r * 5), 0xcfeeff, r * 2.6, 0.8, 0.7, 4, -9);
    } else if (p === 'force') {
      ring(x, 0.15, z, 0.5, r, 0xffffff, 0.5, 0.95); ring(x, 0.15, z, 0.3, r * 0.7, c, 0.4, 0.7);
      dome(x, 1, z, r, 0xbfdcff, 0.45, 0.3, true);
      for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283; add(x, 1.2, z, Math.cos(a) * r * 2.2, rs(), Math.sin(a) * r * 2.2, 0.5, 0.5, 0xffffff); }
      shake = Math.max(shake, 0.6);
    } else if (p === 'dark') {
      dome(x, 1.5, z, r * 0.8, c, 0.7, 0.55, false); ring(x, 0.1, z, r * 0.2, r, 0xc9a0ff, 0.6);
      for (let i = 0; i < 34; i++) { const a = Math.random() * 6.283, d = r * rnd(0.5, 1); addN(x + Math.cos(a) * d, rnd(0.2, 3), z + Math.sin(a) * d, -Math.cos(a) * 6, rnd(1, 4), -Math.sin(a) * 6, 0.8, 0.9, 0x2a1a3a, 0, 0.5); }
      burst(x, 1.5, z, 20, 0xaa66ff, r * 1.5, 0.7, 0.6, 1);
    } else if (p === 'plant') {
      spikes(x, z, r, 12, 0x2e9a3a, 1.1); ring(x, 0.1, z, r * 0.3, r, 0x88e060, 0.6);
      burst(x, 0.5, z, 22, 0xb8f070, r * 1.5, 0.8, 0.5, 3);
    } else if (p === 'poison') {
      ring(x, 0.1, z, r * 0.3, r, c, 0.5); smokeBurst(x, 0.6, z, 16, 0x7a9a3a, 2, 1.2, 1.4); burst(x, 1, z, 14, c, r * 1.5, 0.7, 0.5, 2);
    } else if (p === 'ritual') {
      ring(x, 0.1, z, r * 0.2, r, 0xcc1133, 0.7); burst(x, 0.5, z, 24, 0xff2244, r, 0.9, 0.5, 3);
    }
  }

  function impact(k, x, y, z) {
    const c = col(k);
    burst(x, y, z, 10, c, 4, 0.35, 0.35, 1);
    ring(x, 0.15, z, 0.2, 1.4, c, 0.3, 0.7);
  }

  /* ---------------- Casteos, rayos, eventos ---------------- */
  function castFx(ev, p) {
    if (!p) return;
    const c = col(ev.k), dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw);
    const hx = p.x + dx * 1.0, hz = p.z + dz * 1.0;
    if (ev.t === 'melee') { slash(p.x, 1.3, p.z, p.yaw, 3.6, c); return; }
    if (ev.t === 'proj' || ev.t === 'ray') { burst(hx, 1.5, hz, 8, c, 3, 0.25, 0.4); }
    switch (ev.k) {
      case 'susanoo':
        dome(p.x, 1.2, p.z, 7, 0x9a6aff, 0.7, 0.4, true); ring(p.x, 0.1, p.z, 1, 7, 0xd0b0ff, 0.7); pillar(p.x, p.z, 1.6, 9, 0x9a6aff, 0.9, 0.5);
        burst(p.x, 1.5, p.z, 40, 0xc0a0ff, 7, 0.9, 0.7, 4); shake = 0.6; break;
      case 'wings': burst(p.x, 1.4, p.z, 30, 0xffffff, 5, 0.8, 0.45, 1); ring(p.x, 0.1, p.z, 0.5, 3, 0xffffff, 0.4); break;
      case 'phase': ring(p.x, 0.1, p.z, 0.5, 3.5, 0xb090ff, 0.6); burst(p.x, 1.2, p.z, 24, 0xb090ff, 3, 0.8, 0.5, 1); break;
      case 'burrow': burst(p.x, 0.4, p.z, 30, 0x8a6a3a, 4, 0.7, 0.6, 3, -8); ring(p.x, 0.1, p.z, 0.4, 3, 0x6a4a2a, 0.5); break;
      case 'jashin': ring(p.x, 0.1, p.z, 0.5, 4, 0xcc1144, 0.7); burst(p.x, 0.5, p.z, 30, 0xff2255, 3, 1.0, 0.5, 4); break;
      case 'ritual': ring(p.x, 0.1, p.z, 0.5, 5, 0xcc1133, 0.8); break;
      case 'chibaku': case 'vortex': case 'c0': case 'paperbomb': ring(p.x, 0.1, p.z, 0.4, 2.5, c, 0.4); break;
    }
  }

  function beamFx(ev) {
    const c = col(ev.k), y = 1.5;
    const dx = ev.x2 - ev.x1, dz = ev.z2 - ev.z1, len = Math.hypot(dx, dz) || 1;
    if (ev.k === 'lightning') {
      let px = ev.x1, py = y, pz = ev.z1; const n = 9;
      for (let i = 1; i <= n; i++) {
        const t = i / n, nx = ev.x1 + dx * t + (i < n ? rs() * 0.9 : 0), nz = ev.z1 + dz * t + (i < n ? rs() * 0.9 : 0), ny = y + (i < n ? rs() * 0.7 : 0);
        beamLine(px, py, pz, nx, ny, nz, 0.16, 0xffffaa, 0.3); beamLine(px, py, pz, nx, ny, nz, 0.4, 0x66aaff, 0.3, 0.35);
        px = nx; py = ny; pz = nz;
      }
      shake = Math.max(shake, 0.35);
    } else if (ev.k === 'blackflame') {
      beamLine(ev.x1, y, ev.z1, ev.x2, y, ev.z2, 0.5, 0x2a0a40, 0.6, 0.8);
      for (let i = 0; i < 30; i++) { const t = Math.random(); addN(ev.x1 + dx * t, y + rs() * 0.5, ev.z1 + dz * t, rs(), rnd(0.5, 2), rs(), 0.9, 0.8, 0x15001f, 0, 0.4); add(ev.x1 + dx * t, y, ev.z1 + dz * t, rs(), rnd(0.5, 2), rs(), 0.7, 0.5, 0x8a3ad0); }
      burst(ev.x2, 1.2, ev.z2, 20, 0x7a3ab0, 3, 0.9, 0.8, 2);
    } else if (ev.k === 'pull') {
      beamLine(ev.x1, y, ev.z1, ev.x2, y, ev.z2, 0.2, 0xdfc8ff, 0.4);
      for (let i = 0; i < 24; i++) { const t = Math.random(); add(ev.x1 + dx * t, y, ev.z1 + dz * t, -dx / len * 18, rs(), -dz / len * 18, 0.35, 0.35, 0xcfa0ff); }
    } else if (ev.k === 'threads') {
      for (let i = 0; i < 5; i++) beamLine(ev.x1 + rs() * 0.3, y + rs() * 0.4, ev.z1 + rs() * 0.3, ev.x2, y + rs() * 0.2, ev.z2, 0.04, 0xeeeeff, 0.5, 0.9);
    } else beamLine(ev.x1, y, ev.z1, ev.x2, y, ev.z2, 0.3, c, 0.3);
  }

  function event(ev, ctx) {
    switch (ev.e) {
      case 'cast': castFx(ev, ctx.pos(ev.id)); break;
      case 'boom': explosion(ev.k, ev.x, ev.z, ev.r); break;
      case 'imp': impact(ev.k, ev.x, 1.5, ev.z); break;
      case 'beam': beamFx(ev); break;
      case 'blink': {
        burst(ev.x1, 1.2, ev.z1, 24, 0xb090ff, 4, 0.7, 0.6, 1); ring(ev.x1, 0.1, ev.z1, 0.3, 2.5, 0xb090ff, 0.4);
        burst(ev.x2, 1.2, ev.z2, 24, 0xb090ff, 4, 0.7, 0.6, 1); ring(ev.x2, 0.1, ev.z2, 0.3, 2.5, 0xd0c0ff, 0.5);
        const n = 14; for (let i = 0; i < n; i++) { const t = i / n; add(ev.x1 + (ev.x2 - ev.x1) * t, 1.3, ev.z1 + (ev.z2 - ev.z1) * t, rs(), rs(), rs(), 0.5, 0.5, 0x8a60ff); }
        break;
      }
      case 'heal': { const p = ctx.pos(ev.id); if (p) { for (let i = 0; i < 18; i++) add(p.x + rs() * 0.8, 0.3, p.z + rs() * 0.8, 0, rnd(1.5, 3.5), 0, 1, 0.35, 0x66ff88); ring(p.x, 0.1, p.z, 0.3, 2, 0x66ff88, 0.5); } break; }
      case 'hit': burst(ev.x, 1.6, ev.z, ev.dot ? 3 : 9, ev.dot ? (KC[ev.k] || 0xff7722) : 0xffffff, 3.5, 0.3, 0.3, 1); break;
      case 'die': { const p = ctx.pos(ev.id); if (p) { burst(p.x, 1.2, p.z, 36, 0xffffff, 5, 0.9, 0.6, 2); smokeBurst(p.x, 0.6, p.z, 14, 0x333344, 2, 1.4, 1.6); ring(p.x, 0.1, p.z, 0.4, 4, 0xffffff, 0.6); shake = Math.max(shake, 0.4); } break; }
    }
  }

  /* ---------------- Proyectiles ---------------- */
  const projVis = new Map();
  function makeProj(k) {
    const st = PK[k] || PK.def;
    const geo = st.shape === 'sphere' ? sphereGeo : st.shape === 'cone' ? coneGeo : st.shape === 'disc' ? cylClosed : boxGeo;
    const mesh = new THREE.Mesh(geo, basic(st.c, 1, true));
    mesh.scale.set(st.s[0], st.s[1], st.s[2]);
    if (st.shape === 'sphere') { const g = new THREE.Mesh(sphereGeo, basic(st.tc, 0.35, true)); g.scale.setScalar(1.7); mesh.add(g); }
    return { mesh, st, x: 0, z: 0, tx: 0, tz: 0, ang: 0, init: false, acc: 0 };
  }
  function projSync(list) {
    const seen = new Set();
    for (const e of list) {
      seen.add(e[0]);
      let v = projVis.get(e[0]);
      if (!v) { v = makeProj(e[1]); projVis.set(e[0], v); scene.add(v.mesh); v.x = e[2]; v.z = e[3]; burst(e[2], 1.5, e[3], 6, col(e[1]), 2, 0.25, 0.4); }
      v.tx = e[2]; v.tz = e[3]; v.ang = e[4];
    }
    for (const [id, v] of projVis) if (!seen.has(id)) { scene.remove(v.mesh); v.mesh.material.dispose(); projVis.delete(id); }
  }
  function updateProj(dt, t) {
    const k = 1 - Math.exp(-dt * 30);
    for (const v of projVis.values()) {
      v.x += (v.tx - v.x) * k; v.z += (v.tz - v.z) * k;
      v.mesh.position.set(v.x, 1.5, v.z); v.mesh.rotation.y = v.ang;
      if (v.st.spin) v.mesh.rotation.y = t * 18;
      v.acc += dt * v.st.tn;
      while (v.acc >= 1) {
        v.acc -= 1;
        add(v.x + rs() * 0.15, 1.5 + rs() * 0.15, v.z + rs() * 0.15, rs() * 0.6, rs() * 0.6, rs() * 0.6, 0.35, v.st.ts, v.st.tc, 0, -0.5);
        if (v.st.smoke && Math.random() < 0.3) addN(v.x, 1.5, v.z, rs() * 0.5, 0.8, rs() * 0.5, 0.7, v.st.ts * 1.2, 0x2a2a2a, 0, 1);
      }
    }
  }

  /* ---------------- Áreas (telegrafiado + zonas persistentes) ---------------- */
  const AZ = {
    chibaku: { tele: 0xaa66ff, zone: 0x5a3a8a, mode: 'in', core: 'sphere' }, vortex: { tele: 0x9a33dd, zone: 0x7a22cc, mode: 'in' },
    paperbomb: { tele: 0xff6633, zone: 0xff7733, mode: 'up' }, mine: { tele: 0xffcc44 }, c0: { tele: 0xff5522 },
    ritual: { tele: 0xcc1133, zone: 0xaa0a2a, mode: 'up', core: 'rune' }, spores: { tele: 0x99dd55, zone: 0x88cc44, mode: 'cloud' },
    flytrap: { tele: 0x44bb44 }
  };
  AZ.def = { tele: 0xff4040 };
  const areaVis = new Map();

  function areaSync(list) {
    const seen = new Set();
    for (const e of list) {
      if (e[5] <= 0 && e[6] <= 0) continue;           // explosión instantánea: no necesita zona
      seen.add(e[0]);
      let v = areaVis.get(e[0]);
      if (!v) { v = { k: e[1], x: e[2], z: e[3], r: e[4], d: e[5], du: e[6], maxD: e[5], zone: false, acc: 0, t: 0 }; areaVis.set(e[0], v); }
      v.d = e[5]; v.du = e[6];
    }
    for (const [id, v] of areaVis) if (!seen.has(id)) { removeArea(v); areaVis.delete(id); }
  }
  function removeArea(v) {
    if (v.g) { scene.remove(v.g); v.ringM.material.dispose(); v.disc.material.dispose(); if (v.core) { v.core.material.dispose(); } }
    if (v.zone) ring(v.x, 0.1, v.z, v.r * 0.8, v.r * 1.05, col(v.k), 0.4, 0.5);
  }
  function updateAreas(dt, t) {
    for (const v of areaVis.values()) {
      const A = AZ[v.k] || AZ.def;
      v.t += dt;
      if (!v.g) {
        v.g = new THREE.Group(); v.g.position.set(v.x, 0.08, v.z);
        v.ringM = new THREE.Mesh(ringGeo, basic(A.tele, 0.9, true)); v.ringM.rotation.x = -Math.PI / 2; v.ringM.scale.set(v.r, v.r, 1);
        v.disc = new THREE.Mesh(discGeo, basic(A.tele, 0.2, true)); v.disc.rotation.x = -Math.PI / 2; v.disc.position.y = -0.02; v.disc.scale.set(0.01, 0.01, 1);
        v.g.add(v.ringM, v.disc); scene.add(v.g);
      }
      if (v.d > 0) {                                   // telegrafiado: círculo que se va llenando
        v.maxD = Math.max(v.maxD, v.d);
        const prog = 1 - v.d / v.maxD;
        v.disc.scale.set(Math.max(0.01, v.r * prog), Math.max(0.01, v.r * prog), 1);
        v.disc.material.opacity = 0.2 + 0.12 * Math.sin(t * 16);
        v.ringM.material.opacity = 0.6 + 0.4 * Math.sin(t * 20);
        v.acc += dt * v.r * 3;
        while (v.acc >= 1) { v.acc -= 1; const a = Math.random() * 6.283; add(v.x + Math.cos(a) * v.r, 0.2, v.z + Math.sin(a) * v.r, 0, rnd(1.5, 3), 0, 0.6, 0.35, A.tele); }
      } else {                                         // zona activa
        if (!v.zone) {
          v.zone = true; v.ringM.material.color.setHex(A.zone || A.tele); v.disc.material.color.setHex(A.zone || A.tele);
          v.disc.scale.set(v.r, v.r, 1); v.disc.material.opacity = 0.22;
          if (A.core === 'sphere') { v.core = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: 0x1a0f2a, transparent: true, opacity: 0.95 })); v.core.position.y = 6; v.core.scale.setScalar(0.1); v.g.add(v.core); }
          if (A.core === 'rune') { v.core = new THREE.Mesh(triGeo, basic(0xff2244, 0.8, true)); v.core.rotation.x = -Math.PI / 2; v.core.position.y = 0.03; v.core.scale.set(v.r * 0.85, v.r * 0.85, 1); v.g.add(v.core); }
        }
        if (v.core) {
          if (A.core === 'sphere') { const s = Math.min(2.4, v.core.scale.x + dt * 6); v.core.scale.setScalar(s); v.core.rotation.y = t * 3; }
          else v.core.rotation.z = t * 1.2;
        }
        v.disc.material.opacity = 0.16 + 0.06 * Math.sin(t * 5);
        v.acc += dt * v.r * 5;
        while (v.acc >= 1) {
          v.acc -= 1;
          const a = Math.random() * 6.283, d = v.r * Math.sqrt(Math.random()), px = v.x + Math.cos(a) * d, pz = v.z + Math.sin(a) * d;
          if (A.mode === 'in') { const sp = 5; addN(px, rnd(0.3, 4), pz, (v.x - px) / Math.max(d, 1) * sp - Math.sin(a) * 4, rnd(0, 2), (v.z - pz) / Math.max(d, 1) * sp + Math.cos(a) * 4, 0.8, 0.7, A.zone, 0, 0.3); }
          else if (A.mode === 'up') add(px, 0.2, pz, rs() * 0.5, rnd(1.5, 4), rs() * 0.5, 0.9, 0.45, A.zone);
          else addN(px, rnd(0.3, 1.6), pz, rs() * 0.6, rnd(0, 0.5), rs() * 0.6, 1.4, 1.5, A.zone, 0, 0.8);
        }
      }
    }
  }

  /* ---------------- Auras de estado y ambiente ---------------- */
  const auraT = {};
  function statusAura(key, x, y, z, bits, dt, t) {
    const a = auraT[key] || (auraT[key] = { f: 0, s: 0 });
    a.f += dt; a.s += dt;
    if (a.f >= 0.04) {
      a.f = 0;
      if (bits & 2) add(x + rs() * 0.4, y + 0.3 + Math.random() * 1.2, z + rs() * 0.4, rs() * 0.4, rnd(1.5, 3), rs() * 0.4, 0.6, 0.6, Math.random() < 0.5 ? 0xff7722 : 0xffcc33);
      if (bits & 4) addN(x + rs() * 0.4, y + Math.random() * 1.4, z + rs() * 0.4, rs() * 0.3, rnd(0.5, 1.5), rs() * 0.3, 0.9, 0.35, 0x7ac13a);
      if (bits & 16) add(x + rs() * 0.5, y + 0.2, z + rs() * 0.5, rs() * 0.3, rnd(0.3, 0.8), rs() * 0.3, 0.6, 0.3, 0x99ccff);
      if (bits & 8) add(x + rs() * 0.8, y + 0.1, z + rs() * 0.8, 0, rnd(0.5, 1.2), 0, 0.5, 0.35, 0x66bb33);
      if (bits & 256) add(x + rs() * 0.5, y + 0.5 + Math.random(), z + rs() * 0.5, rs() * 0.2, 0.2, rs() * 0.2, 0.4, 0.3, 0xffffff);
    }
    if (bits & 128) for (let i = 0; i < 3; i++) { const an = t * 7 + i * 2.094; if (a.s > 0) add(x + Math.cos(an) * 0.6, y + 2.5, z + Math.sin(an) * 0.6, 0, 0, 0, 0.12, 0.3, 0xffee55); }
  }
  function ambient(px, pz, dt) {                      // hojas de Konoha cayendo
    ambT += dt;
    if (ambT < 0.12) return;
    ambT = 0;
    addN(px + rs() * 30, rnd(9, 15), pz + rs() * 30, rs() * 1.2, -rnd(0.8, 1.4), rs() * 1.2, 9, 0.28, Math.random() < 0.7 ? 0x6fbf4a : 0xe08a30, 0, 0);
  }

  /* ---------------- API ---------------- */
  function init(sc) {
    scene = sc;
    PA = Particles(900, true); PN = Particles(320, false);
    scene.add(PA.points, PN.points);
  }
  function setScale(h) { pxScale = h * 0.65; if (PA) { PA.mat.uniforms.uScale.value = pxScale; PN.mat.uniforms.uScale.value = pxScale; } }
  function update(dt, t) {
    for (let i = timed.length - 1; i >= 0; i--) {
      const e = timed[i]; e.t += dt;
      const f = e.t / e.dur;
      if (f >= 1) { scene.remove(e.mesh); const m = e.mesh.material || (e.mesh.children[0] && e.mesh.children[0].material); if (m) m.dispose(); timed.splice(i, 1); }
      else e.fn(f);
    }
    updateProj(dt, t); updateAreas(dt, t);
    PA.update(dt); PN.update(dt);
    shake = Math.max(0, shake - dt * 2.2);
  }
  function dispose() { timed.length = 0; projVis.clear(); areaVis.clear(); }

  return { init, setScale, update, event, projSync, areaSync, statusAura, ambient, burst, ring, explosion, getShake: () => shake, addShake: v => { shake = Math.max(shake, v); }, KC, PK, EX, AZ, dispose };
})();
