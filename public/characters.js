// Modelos low-poly de los 10 Akatsuki + animaciones procedurales + placa de nombre.
// Todo generado por código. Cada personaje usa ~8-12 mallas para cuidar el rendimiento.
const Characters = (function () {
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const coneGeo = new THREE.ConeGeometry(0.5, 1, 5);
  const texCache = {};

  function canvasTex(key, w, h, draw) {
    if (texCache[key]) return texCache[key];
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv);
    t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    return (texCache[key] = t);
  }

  const hex = n => '#' + ('000000' + n.toString(16)).slice(-6);

  // Nube roja con borde blanco de la capa Akatsuki
  function cloud(g, x, y, s) {
    const path = () => {
      g.beginPath();
      g.arc(x, y, 7 * s, 0, 6.3); g.arc(x + 9 * s, y - 4 * s, 8 * s, 0, 6.3);
      g.arc(x + 19 * s, y, 7 * s, 0, 6.3); g.arc(x + 9 * s, y + 4 * s, 8 * s, 0, 6.3);
    };
    g.fillStyle = '#e8e8f0'; path(); g.fill();
    g.save(); g.translate(x + 9 * s, y); g.scale(0.78, 0.78); g.translate(-(x + 9 * s), -y);
    g.fillStyle = '#c4161c'; path(); g.fill(); g.restore();
  }

  function cloakTex(front, base) {
    return canvasTex('cloak' + front + base, 128, 128, (g, w, h) => {
      g.fillStyle = hex(base); g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      for (let i = 0; i < 6; i++) g.fillRect(i * 22 + 4, 0, 2, h);   // pliegues
      if (front) { cloud(g, 14, 30, 1); cloud(g, 80, 70, 1); cloud(g, 28, 104, 0.9); }
      else cloud(g, 36, 56, 2.2);
    });
  }

  // Textura de la cara: (g,w,h) 64x64
  const eye = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const FACES = {
    itachi: (g) => {
      g.fillStyle = '#f0d2c0'; g.fillRect(0, 0, 64, 64);
      eye(g, 12, 26, 14, 9, '#fff'); eye(g, 38, 26, 14, 9, '#fff');
      eye(g, 16, 27, 7, 7, '#d41414'); eye(g, 42, 27, 7, 7, '#d41414');
      eye(g, 18, 29, 2, 2, '#000'); eye(g, 44, 29, 2, 2, '#000');
      g.fillStyle = '#7a5a5a'; g.fillRect(10, 38, 3, 12); g.fillRect(51, 38, 3, 12);   // ojeras
    },
    kisame: (g) => {
      g.fillStyle = '#5a86c8'; g.fillRect(0, 0, 64, 64);
      eye(g, 13, 26, 11, 7, '#eef'); eye(g, 40, 26, 11, 7, '#eef'); eye(g, 17, 27, 3, 5, '#000'); eye(g, 44, 27, 3, 5, '#000');
      g.fillStyle = '#2d4f8a'; for (let i = 0; i < 3; i++) { g.fillRect(3, 34 + i * 5, 10, 2); g.fillRect(51, 34 + i * 5, 10, 2); }
      g.fillStyle = '#1a1a22'; g.fillRect(14, 48, 36, 4); g.fillStyle = '#fff'; for (let i = 0; i < 8; i++) g.fillRect(15 + i * 4.4, 48, 2, 3);
    },
    pain: (g) => {
      g.fillStyle = '#e8c9b0'; g.fillRect(0, 0, 64, 64);
      eye(g, 11, 25, 15, 11, '#b9a3e6'); eye(g, 38, 25, 15, 11, '#b9a3e6');
      g.strokeStyle = '#4a2a80'; g.lineWidth = 1.2;
      for (const cx of [18.5, 45.5]) for (let r = 2; r <= 5; r += 1.5) { g.beginPath(); g.arc(cx, 30.5, r, 0, 6.3); g.stroke(); }
      g.fillStyle = '#9a9aa8'; for (let i = 0; i < 4; i++) { g.fillRect(29 + i * 2, 24 - i % 2 * 3, 2, 2); g.fillRect(6, 40 + i * 4, 2, 2); g.fillRect(56, 40 + i * 4, 2, 2); }
      g.fillStyle = '#a04040'; g.fillRect(25, 46, 14, 2);
    },
    konan: (g) => {
      g.fillStyle = '#f2d4c0'; g.fillRect(0, 0, 64, 64);
      eye(g, 12, 26, 14, 8, '#fff'); eye(g, 38, 26, 14, 8, '#fff'); eye(g, 16, 27, 7, 7, '#d98a1e'); eye(g, 42, 27, 7, 7, '#d98a1e');
      eye(g, 12, 23, 14, 2, '#5a5ad0'); eye(g, 38, 23, 14, 2, '#5a5ad0');
      g.fillStyle = '#c0405a'; g.fillRect(26, 46, 12, 3); g.fillStyle = '#aaa'; g.fillRect(30, 50, 3, 3);
    },
    deidara: (g) => {
      g.fillStyle = '#f2d4c0'; g.fillRect(0, 0, 64, 64);
      eye(g, 38, 26, 14, 9, '#fff'); eye(g, 42, 27, 7, 7, '#3a8ae0'); eye(g, 45, 29, 2, 2, '#000');
      g.fillStyle = '#b05050'; g.fillRect(22, 46, 20, 2); g.fillRect(40, 44, 3, 3);
    },
    sasori: (g) => {
      g.fillStyle = '#f2c9b0'; g.fillRect(0, 0, 64, 64);
      eye(g, 12, 26, 14, 8, '#fff'); eye(g, 38, 26, 14, 8, '#fff'); eye(g, 16, 27, 7, 7, '#7a4a2a'); eye(g, 42, 27, 7, 7, '#7a4a2a');
      g.fillStyle = '#b07060'; g.fillRect(26, 46, 12, 2);
    },
    hidan: (g) => {
      g.fillStyle = '#f2d4c0'; g.fillRect(0, 0, 64, 64);
      eye(g, 12, 25, 14, 9, '#fff'); eye(g, 38, 25, 14, 9, '#fff'); eye(g, 16, 26, 7, 7, '#c0308a'); eye(g, 42, 26, 7, 7, '#c0308a');
      g.fillStyle = '#4a1a1a'; g.fillRect(16, 44, 32, 7); g.fillStyle = '#fff'; for (let i = 0; i < 8; i++) g.fillRect(17 + i * 4, 44, 3, 3);
    },
    kakuzu: (g) => {
      g.fillStyle = '#26262c'; g.fillRect(0, 0, 64, 64);
      eye(g, 10, 24, 16, 10, '#b01818'); eye(g, 38, 24, 16, 10, '#b01818'); eye(g, 16, 26, 5, 6, '#46d05a'); eye(g, 43, 26, 5, 6, '#46d05a');
      g.fillStyle = '#7a1a1a'; for (let i = 0; i < 7; i++) g.fillRect(10 + i * 7, 42, 2, 12);   // costuras
      g.fillRect(8, 46, 48, 2);
    },
    zetsu: (g) => {
      g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, 32, 64); g.fillStyle = '#101010'; g.fillRect(32, 0, 32, 64);
      eye(g, 14, 26, 12, 12, '#e8d820'); eye(g, 38, 26, 12, 12, '#e8d820'); eye(g, 19, 29, 3, 6, '#000'); eye(g, 43, 29, 3, 6, '#000');
    },
    tobi: (g) => {
      g.fillStyle = '#e8731a'; g.fillRect(0, 0, 64, 64);
      g.strokeStyle = '#1a1a1a'; g.lineWidth = 3; g.beginPath();
      for (let a = 0; a < 18; a += 0.2) { const r = 2 + a * 1.3; const px = 46 + Math.cos(a) * r * 0.6, py = 40 + Math.sin(a) * r * 0.6; a ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.stroke(); g.fillStyle = '#000'; g.beginPath(); g.arc(44, 28, 5, 0, 6.3); g.fill();
    }
  };

  // Diseño por personaje: colores base, escala, extras
  const LOOK = {
    itachi:  { sc: 1.0,  skin: 0xf0d2c0, hair: 0x14141c, cloak: 0x14141c },
    kisame:  { sc: 1.2,  skin: 0x5a86c8, hair: 0x2a3a6a, cloak: 0x14141c },
    pain:    { sc: 1.0,  skin: 0xe8c9b0, hair: 0xe8761e, cloak: 0x14141c },
    konan:   { sc: 0.95, skin: 0xf2d4c0, hair: 0x2a3070, cloak: 0x14141c },
    deidara: { sc: 1.0,  skin: 0xf2d4c0, hair: 0xf4d36a, cloak: 0x14141c },
    sasori:  { sc: 0.9,  skin: 0xf2c9b0, hair: 0xb5321f, cloak: 0x14141c },
    hidan:   { sc: 1.0,  skin: 0xf2d4c0, hair: 0xe8e8f0, cloak: 0x14141c },
    kakuzu:  { sc: 1.1,  skin: 0x26262c, hair: 0x1b1b1f, cloak: 0x14141c },
    zetsu:   { sc: 1.0,  skin: 0xf4f4f4, hair: 0x2e8a3a, cloak: 0x101010 },
    tobi:    { sc: 1.0,  skin: 0xe8731a, hair: 0x101014, cloak: 0x14141c }
  };

  function build(ch) {
    const L = LOOK[ch] || LOOK.itachi;
    const mats = [], cache = {};
    const mat = (color, map) => {
      const key = color + (map ? map.uuid : '');
      if (!cache[key]) {
        cache[key] = new THREE.MeshLambertMaterial({ color: map ? 0xffffff : color, map: map || null, transparent: true });
        mats.push(cache[key]);
      }
      return cache[key];
    };
    const mk = (parent, w, h, d, color, x, y, z, geo) => {
      const m = new THREE.Mesh(geo || boxGeo, typeof color === 'object' && color.isMaterial ? color : mat(color));
      m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m;
    };

    const root = new THREE.Group();
    const rig = new THREE.Group(); rig.scale.setScalar(0.88 * L.sc); root.add(rig);

    // Piernas
    const legL = new THREE.Group(), legR = new THREE.Group();
    legL.position.set(-0.22, 0.62, 0); legR.position.set(0.22, 0.62, 0);
    mk(legL, 0.3, 0.62, 0.34, 0x22222a, 0, -0.31, 0); mk(legR, 0.3, 0.62, 0.34, 0x22222a, 0, -0.31, 0);
    rig.add(legL, legR);

    // Cuerpo con capa (material por cara: frente = -Z índice 5, espalda = +Z índice 4)
    const body = new THREE.Group(); body.position.y = 0.62; rig.add(body);
    const side = mat(L.cloak);
    let front = mat(L.cloak, cloakTex(true, L.cloak)), back = mat(L.cloak, cloakTex(false, L.cloak));
    if (ch === 'zetsu') front = mat(0xffffff, canvasTex('zbody', 64, 64, (g) => { g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, 32, 64); g.fillStyle = '#101010'; g.fillRect(32, 0, 32, 64); }));
    const torso = new THREE.Mesh(boxGeo, [side, side, side, side, back, front]);
    torso.scale.set(1.0, 1.15, 0.62); torso.position.y = 0.5; body.add(torso);

    // Brazos (pivote en el hombro)
    const armL = new THREE.Group(), armR = new THREE.Group();
    armL.position.set(-0.64, 1.0, 0); armR.position.set(0.64, 1.0, 0);
    mk(armL, 0.3, 0.95, 0.34, L.cloak, 0, -0.42, 0); mk(armR, 0.3, 0.95, 0.34, L.cloak, 0, -0.42, 0);
    body.add(armL, armR);

    // Cabeza (pivote en el cuello)
    const head = new THREE.Group(); head.position.set(0, 1.12, 0); body.add(head);
    const faceMat = mat(0xffffff, canvasTex('face' + ch, 64, 64, FACES[ch] || FACES.itachi));
    const skin = mat(L.skin);
    const hm = new THREE.Mesh(boxGeo, [skin, skin, skin, skin, skin, faceMat]);
    hm.scale.set(0.56, 0.56, 0.56); hm.position.y = 0.3; head.add(hm);

    const hair = L.hair, extra = {};
    const spike = (parent, x, y, z, s, color, rz) => { const c = mk(parent, s * 0.5, s, s * 0.5, color, x, y, z, coneGeo); c.rotation.z = rz || 0; return c; };

    // ---- extras por personaje ----
    switch (ch) {
      case 'itachi':
        mk(head, 0.6, 0.2, 0.6, hair, 0, 0.62, 0.02); mk(head, 0.6, 0.7, 0.16, hair, 0, 0.3, 0.3);
        mk(head, 0.1, 0.5, 0.1, hair, -0.3, 0.35, -0.26); mk(head, 0.1, 0.5, 0.1, hair, 0.3, 0.35, -0.26);
        mk(head, 0.62, 0.1, 0.6, 0x8a8a96, 0, 0.5, -0.01); mk(head, 0.2, 0.12, 0.02, 0xcfcfdc, 0, 0.5, -0.31);
        mk(body, 1.1, 0.3, 0.7, 0x2a2a34, 0, 1.0, 0);   // cuello alto
        break;
      case 'kisame':
        mk(head, 0.6, 0.16, 0.6, hair, 0, 0.62, 0); spike(head, -0.2, 0.8, 0, 0.35, hair, 0.2); spike(head, 0.2, 0.8, 0, 0.35, hair, -0.2); spike(head, 0, 0.88, 0, 0.45, hair);
        mk(body, 0.34, 1.9, 0.18, 0x6a6a78, 0.15, 0.5, 0.45).rotation.z = 0.25;      // Samehada vendada
        mk(body, 0.4, 0.5, 0.2, 0x9a9a8a, 0.35, 1.35, 0.47).rotation.z = 0.25;
        break;
      case 'pain':
        mk(head, 0.6, 0.14, 0.6, hair, 0, 0.62, 0); for (let i = -1; i <= 1; i++) spike(head, i * 0.2, 0.8, 0.02, 0.38, hair, -i * 0.25);
        spike(head, -0.34, 0.5, 0, 0.3, hair, 1.1); spike(head, 0.34, 0.5, 0, 0.3, hair, -1.1);
        mk(body, 1.1, 0.3, 0.7, 0x2a2a34, 0, 1.0, 0);
        break;
      case 'konan':
        mk(head, 0.6, 0.18, 0.6, hair, 0, 0.62, 0); mk(head, 0.6, 0.45, 0.14, hair, 0, 0.4, 0.3);
        mk(head, 0.24, 0.24, 0.12, 0xffffff, -0.3, 0.58, -0.18);                              // flor de papel
        mk(body, 0.14, 1.4, 0.8, 0xf4f4ff, -0.9, 0.9, 0.35).rotation.z = 0.5;               // alas de papel
        mk(body, 0.14, 1.4, 0.8, 0xf4f4ff, 0.9, 0.9, 0.35).rotation.z = -0.5;
        break;
      case 'deidara':
        mk(head, 0.6, 0.16, 0.6, hair, 0, 0.62, 0); mk(head, 0.6, 0.9, 0.16, hair, 0, 0.1, 0.3);
        mk(head, 0.3, 0.5, 0.1, hair, -0.15, 0.4, -0.29);                                     // flequillo sobre el ojo izq
        mk(head, 0.16, 0.2, 0.16, hair, 0, 0.8, 0.1);                                         // coleta alta
        mk(head, 0.62, 0.1, 0.6, 0x3a3a6a, 0, 0.5, -0.01);
        mk(head, 0.12, 0.12, 0.22, 0xcc3333, -0.18, 0.28, -0.34);                             // visor
        break;
      case 'sasori':
        mk(head, 0.6, 0.18, 0.6, hair, 0, 0.62, 0); spike(head, -0.15, 0.82, -0.1, 0.3, hair, 0.3); spike(head, 0.15, 0.82, -0.1, 0.3, hair, -0.3);
        for (let i = 0; i < 4; i++) mk(body, 0.3 - i * 0.03, 0.3, 0.3 - i * 0.03, 0x4a4a28, 0, 0.9 - i * 0.05, 0.6 + i * 0.35).rotation.x = -i * 0.35;   // cola de Hiruko
        mk(body, 0.18, 0.5, 0.18, 0xcc2a2a, 0, 1.7, 2.0).rotation.x = -1.0;
        break;
      case 'hidan': {
        mk(head, 0.6, 0.2, 0.6, hair, 0, 0.62, 0.02); mk(head, 0.6, 0.5, 0.14, hair, 0, 0.35, 0.3);
        mk(body, 0.24, 0.24, 0.05, 0x1a1a1a, 0, 0.75, -0.33).rotation.z = 0.78;             // collar de Jashin
        const sc = new THREE.Group(); sc.position.set(0, -0.9, -0.2); armR.add(sc);          // guadaña en la mano
        mk(sc, 0.08, 2.2, 0.08, 0x4a2a1a, 0, 0.5, 0); mk(sc, 0.9, 0.12, 0.05, 0xc02020, -0.4, 1.6, 0); mk(sc, 0.7, 0.1, 0.05, 0x2a2a2a, -0.55, 1.3, 0); mk(sc, 0.5, 0.1, 0.05, 0x2a2a2a, -0.45, 1.05, 0);
        extra.weapon = sc; break;
      }
      case 'kakuzu':
        mk(head, 0.64, 0.64, 0.64, 0x1b1b1f, 0, 0.3, 0.02).scale.z = 0.6;                    // capucha negra
        mk(body, 0.1, 1.6, 0.1, 0x111111, -0.25, 0.3, 0.4); mk(body, 0.1, 1.6, 0.1, 0x111111, 0.25, 0.3, 0.45);   // hilos
        mk(body, 0.5, 0.5, 0.3, 0x3a1a1a, 0, 0.9, 0.5);                                        // máscaras en la espalda
        break;
      case 'zetsu':
        for (const sx of [-1, 1]) {                                                           // venus atrapamoscas
          const p1 = mk(head, 0.9, 1.0, 0.1, 0x2e9a3a, sx * 0.55, 0.45, 0.05); p1.rotation.z = -sx * 0.5;
          mk(head, 0.5, 0.6, 0.1, 0xc8e848, sx * 0.4, 0.4, 0.07).rotation.z = -sx * 0.5;
        }
        mk(head, 0.7, 0.4, 0.5, 0x2e8a3a, 0, 0.7, 0.1);
        break;
      case 'tobi':
        mk(head, 0.6, 0.12, 0.6, hair, 0, 0.62, 0.02); for (let i = -2; i <= 2; i++) spike(head, i * 0.14, 0.7, 0.15, 0.3, hair, -i * 0.2);
        break;
    }

    // Escudo (se muestra mientras hay escudo/invulnerabilidad)
    const aura = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0x9a6aff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
    aura.position.y = 1.1; aura.scale.setScalar(2.2); aura.visible = false; root.add(aura);

    return {
      root, rig, parts: { legL, legR, body, armL, armR, head }, mats, aura, ch,
      anim: { phase: 0, cast: 9, melee: 9, hurt: 9, t: Math.random() * 6, dead: 0, spawn: 0, flash: false, ghost: false }
    };
  }

  function trigger(c, kind) {
    if (kind === 'melee') c.anim.melee = 0;
    else if (kind === 'cast') c.anim.cast = 0;
    else if (kind === 'hurt') c.anim.hurt = 0;
  }

  const lerp = (a, b, f) => a + (b - a) * f;

  function animate(c, dt, st) {
    const a = c.anim, P = c.parts;
    a.t += dt; a.cast += dt; a.melee += dt; a.hurt += dt; a.spawn = Math.min(1, a.spawn + dt * 2.5);
    if (st.dead) a.dead = Math.min(1, a.dead + dt * 1.8);
    const sp = Math.min(1.2, st.speed || 0);
    if (sp > 0.05) a.phase += dt * (5 + sp * 9);
    const sw = Math.sin(a.phase) * 0.95 * Math.min(1, sp * 1.6);
    P.legL.rotation.x = sw; P.legR.rotation.x = -sw;

    let aL = -sw * 0.75 + Math.sin(a.t * 1.6) * 0.04, aR = sw * 0.75 - Math.sin(a.t * 1.6) * 0.04;
    if (a.melee < 0.4) {                                  // golpe: levantar y bajar
      const f = a.melee / 0.4;
      aR = f < 0.3 ? lerp(0, -2.5, f / 0.3) : lerp(-2.5, 0.7, (f - 0.3) / 0.7);
      P.body.rotation.y = f < 0.3 ? 0.4 * (f / 0.3) : lerp(0.4, -0.5, (f - 0.3) / 0.7);
    } else P.body.rotation.y *= 0.8;
    if (a.cast < 0.7) {                                   // lanzar técnica: brazos al frente
      const e = Math.sin(Math.min(1, a.cast / 0.7) * Math.PI);
      aL = -1.6 * e; aR = -1.6 * e;
    }
    P.armL.rotation.x = aL; P.armR.rotation.x = aR;
    P.armL.rotation.z = 0.08 + Math.sin(a.t * 1.3) * 0.02; P.armR.rotation.z = -0.08 - Math.sin(a.t * 1.3) * 0.02;
    P.body.rotation.x = (a.hurt < 0.25 ? -0.25 * (1 - a.hurt / 0.25) : 0) + sp * 0.06;
    P.head.rotation.x = Math.max(-0.7, Math.min(0.7, (st.pitch || 0) * 0.6));
    c.rig.position.y = Math.abs(Math.sin(a.phase)) * 0.05 * Math.min(1, sp * 1.6) + Math.sin(a.t * 2) * 0.01;

    // muerte: cae hacia atrás
    const e = a.dead * a.dead * (3 - 2 * a.dead);
    c.root.rotation.x = -Math.PI / 2 * e;
    c.rig.position.y += 0.1 * e;
    c.root.scale.setScalar(0.2 + 0.8 * a.spawn);

    const flash = a.hurt < 0.12;
    if (flash !== a.flash) { a.flash = flash; c.mats.forEach(m => m.emissive.setHex(flash ? 0x771515 : 0x000000)); }
  }

  function setGhost(c, on) { c.mats.forEach(m => { m.opacity = on ? 0.3 : 1; }); c.anim.ghost = on; }

  // Placa con nombre + barra de vida (un solo sprite por jugador)
  function makeNameplate(name) {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 40;
    const g = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv); tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sprite.scale.set(2.6, 0.81, 1);
    let last = -1;
    return {
      sprite,
      set(hp, mhp) {
        const v = Math.round(hp / mhp * 100);
        if (v === last) return; last = v;
        g.clearRect(0, 0, 128, 40);
        g.font = 'bold 16px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#000'; g.fillStyle = '#fff';
        g.strokeText(name, 64, 15); g.fillText(name, 64, 15);
        g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(14, 22, 100, 10);
        g.fillStyle = v > 50 ? '#3ddc5c' : v > 25 ? '#f1c40f' : '#e74c3c'; g.fillRect(15, 23, 98 * v / 100, 8);
        tex.needsUpdate = true;
      }
    };
  }

  return { build, animate, trigger, setGhost, makeNameplate, LOOK };
})();
