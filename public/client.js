const socket = io();
const $ = id => document.getElementById(id);
const rs = () => Math.random() * 2 - 1;

let renderer, sceneLobby, cameraLobby;
let sceneGame, cameraGame, mapObj = null;
let lobbyModels = {};
let colliders = [];
let isPlaying = false;
let myChar = 'itachi';
let myId = null;

let playerYaw = 0, playerPitch = 0;
let keys = { w: false, a: false, s: false, d: false };

// --- Red / predicción ---
let mySpeed = 7, myAbil = null;
let serverMe = null;
// Predicción con reconciliación: cada paso de 50 ms lleva un número; el servidor dice hasta cuál procesó.
const STEP = MapData.STEP;
let seq = 0, acc = 0, simX = 0, simZ = 0, curDx = 0, curDz = 0;
const pending = [];                 // pasos enviados y aún no confirmados por el servidor
const off = { x: 0, z: 0 };         // desfase visual que se disuelve suavemente tras corregir
const dbg = { n: 0, sum: 0, max: 0 };
const _moveDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _proj = new THREE.Vector3();

const remotes = {};                // id -> { c, plate, x, z, yaw, srv, ghost }
const names = {};                  // id -> nombre (para el feed de eliminaciones)
let vm = null;                     // brazos en primera persona
let lastTime = performance.now();
let gameTime = 0;
let currentRoomCode = '';

/* ================= LOBBY 3D ================= */
function initLobby3D() {
    const canvas = $('canvas-lobby');
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    sceneLobby = new THREE.Scene();
    sceneLobby.fog = new THREE.FogExp2(0x000000, 0.05);
    cameraLobby = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    cameraLobby.position.set(0, 8, 14);

    sceneLobby.add(new THREE.AmbientLight(0xffffff, 0.7));
    const spot = new THREE.SpotLight(0xe74c3c, 2); spot.position.set(0, 15, 0); sceneLobby.add(spot);
    const spot2 = new THREE.SpotLight(0x3498db, 2); spot2.position.set(10, 5, 10); sceneLobby.add(spot2);
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 8, 0.5, 32), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    platform.position.y = -0.25; sceneLobby.add(platform);

    lastTime = performance.now();
    animateLobby();
}

function animateLobby() {
    if (isPlaying) return;
    requestAnimationFrame(animateLobby);
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastTime) / 1000); lastTime = now;
    const time = Date.now() * 0.0005;
    cameraLobby.position.set(Math.sin(time) * 14, 6 + Math.sin(time * 2), Math.cos(time) * 14);
    cameraLobby.lookAt(0, 1, 0);
    for (const id in lobbyModels) { Characters.animate(lobbyModels[id], dt, { speed: 0, pitch: 0 }); }
    renderer.render(sceneLobby, cameraLobby);
}

function updateLobbyView(players, hostId) {
    for (const id in lobbyModels) { sceneLobby.remove(lobbyModels[id].root); lobbyModels[id].mats.forEach(m => m.dispose()); }
    lobbyModels = {};
    players.forEach((p, i) => {
        const angle = (i / 10) * Math.PI * 2;
        const c = Characters.build(p.ch);
        c.root.position.set(Math.cos(angle) * 6, 0, Math.sin(angle) * 6);
        c.root.rotation.y = Math.atan2(Math.cos(angle) * 6, Math.sin(angle) * 6);   // mira al centro
        c.root.scale.setScalar(1.5);
        sceneLobby.add(c.root);
        lobbyModels[p.id] = c;
    });
    $('lbl-code').innerText = currentRoomCode;
    const me = players.find(p => p.id === socket.id);
    if (me) { $('lbl-myname').innerText = me.name; $('lbl-mychar').innerText = me.ch.toUpperCase(); }
    $('btnStart').style.display = (hostId === socket.id) ? 'block' : 'none';
}

/* ================= JUEGO ================= */
function startGameClient(d) {
    if (isPlaying) return;
    isPlaying = true;
    myId = socket.id;
    $('lobby-screen').style.display = 'none';
    $('char-panel').classList.remove('open');
    $('canvas-lobby').style.display = 'none';
    $('canvas-game').style.display = 'block';
    $('game-ui').style.display = 'block';

    renderer.dispose();
    renderer.forceContextLoss();
    renderer = new THREE.WebGLRenderer({ canvas: $('canvas-game'), antialias: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(1);

    sceneGame = new THREE.Scene();
    sceneGame.background = new THREE.Color(0x8fd0f0);
    sceneGame.fog = new THREE.Fog(0x8fd0f0, 60, 220);

    cameraGame = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 400);
    cameraGame.rotation.order = 'YXZ';
    sceneGame.add(cameraGame);

    mySpeed = d.sp; myChar = d.ch || myChar; myAbil = Abilities.CH[myChar];
    serverMe = null; seq = 0; acc = 0; pending.length = 0; off.x = off.z = 0; simX = d.x; simZ = d.z;
    playerYaw = d.yaw; playerPitch = 0;
    cameraGame.position.set(d.x, 2, d.z);

    sceneGame.add(new THREE.AmbientLight(0xffffff, 0.8));
    const sun = new THREE.DirectionalLight(0xfff2d0, 0.6); sun.position.set(40, 80, 30); sceneGame.add(sun);

    mapObj = crearMapaKonoha(sceneGame, d.seed);
    colliders = mapObj.boxes;
    FX.init(sceneGame); FX.setScale(window.innerHeight);
    buildViewmodel();
    setupAbilityHud();

    setupJoystick(); setupCameraTouch(); setupActionButtons();
    prewarm();

    lastTime = performance.now();
    animateGame();
}

/* ---- precompila shaders para que el primer ataque no congele el teléfono ---- */
function prewarm() {
    try {
        const warm = Characters.build('itachi');
        warm.root.position.set(0, -300, 0);
        const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
        m.position.set(0, -300, 0);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true })); sp.position.set(0, -300, 0);
        sceneGame.add(warm.root, m, sp);
        renderer.compile(sceneGame, cameraGame);
        sceneGame.remove(warm.root, m, sp);
        warm.mats.forEach(x => x.dispose()); m.material.dispose(); m.geometry.dispose(); sp.material.dispose();
    } catch (e) { console.log('prewarm:', e.message); }
}

/* ---- brazos en primera persona ---- */
function buildViewmodel() {
    const cloak = new THREE.MeshLambertMaterial({ color: 0x14141c });
    const skin = new THREE.MeshLambertMaterial({ color: (Characters.LOOK[myChar] || {}).skin || 0xf0d2c0 });
    const mkArm = x => {
        const g = new THREE.Group();
        const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.9), cloak); sleeve.position.z = 0.1;
        const hand = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.22), skin); hand.position.z = -0.42;
        g.add(sleeve, hand); g.position.set(x, -0.42, -0.55); cameraGame.add(g); return g;
    };
    vm = { L: mkArm(-0.4), R: mkArm(0.4), cast: 9, melee: 9, bob: 0 };
}
function updateViewmodel(dt, moving) {
    vm.cast += dt; vm.melee += dt; vm.bob += dt * (moving ? 9 : 2);
    const b = Math.sin(vm.bob) * (moving ? 0.03 : 0.008);
    let cL = 0, cR = 0, rx = 0;
    if (vm.cast < 0.5) { const e = Math.sin(vm.cast / 0.5 * Math.PI); cL = e; cR = e; }
    let mR = 0;
    if (vm.melee < 0.35) { const f = vm.melee / 0.35; mR = f < 0.3 ? f / 0.3 : 1 - (f - 0.3) / 0.7; }
    vm.L.position.set(-0.4 + cL * 0.25, -0.42 + b + cL * 0.22, -0.55 - cL * 0.2);
    vm.R.position.set(0.4 - cR * 0.25 - mR * 0.3, -0.42 + b + cR * 0.22 + mR * 0.15, -0.55 - cR * 0.2 - mR * 0.15);
    vm.L.rotation.x = cL * 0.5; vm.R.rotation.x = cR * 0.5 + mR * 0.8; vm.R.rotation.y = mR * 0.6;
}

/* ---- HUD de habilidades ---- */
const BTN = ['btn-m1', 'btn-h1', 'btn-h2', 'btn-ult'];
function setupAbilityHud() {
    BTN.forEach((id, i) => { $(id).querySelector('.nm').innerText = myAbil.k[i].name; });
}
function updateHUD(me) {
    $('hp-fill').style.width = Math.max(0, me.hp / me.mhp * 100) + '%';
    $('hp-txt').innerText = me.hp + ' / ' + me.mhp;
    $('ck-fill').style.width = Math.max(0, me.chakra) + '%';
    $('ult-fill').style.width = Math.max(0, me.ultCharge) + '%';
    BTN.forEach((id, i) => {
        const a = myAbil.k[i], b = $(id), cd = me.cd[i];
        const ov = b.querySelector('.cdv');
        if (i === 3) {
            const ready = me.ultCharge >= 100 && cd <= 0;
            b.classList.toggle('ready', ready);
            ov.innerText = cd > 0 ? Math.ceil(cd) : (ready ? '' : me.ultCharge + '%');
        } else ov.innerText = cd > 0 ? Math.ceil(cd) : '';
        b.classList.toggle('dim', cd > 0 || (a.cost || 0) > me.chakra);
    });
    const s = me.s, t = [];
    if (s & 1) t.push('🛡 Escudo'); if (s & 2) t.push('🔥 Quemado'); if (s & 4) t.push('☠ Veneno'); if (s & 8) t.push('⛓ Inmóvil');
    if (s & 16) t.push('❄ Lento'); if (s & 32) t.push('👁 Invisible'); if (s & 64) t.push('✨ Intangible'); if (s & 128) t.push('💫 Aturdido'); if (s & 256) t.push('⚡ Rápido');
    $('status-txt').innerText = t.join('  ');
}

/* ---- números de daño, feed, viñeta ---- */
let dmgCount = 0;
function floatText(x, y, z, text, color, size) {
    if (!cameraGame || dmgCount > 24) return;
    _proj.set(x, y, z).project(cameraGame);
    if (_proj.z > 1) return;
    const el = document.createElement('div');
    el.className = 'dmg'; el.innerText = text; el.style.color = color; el.style.fontSize = (size || 20) + 'px';
    el.style.left = ((_proj.x * 0.5 + 0.5) * window.innerWidth) + 'px';
    el.style.top = ((-_proj.y * 0.5 + 0.5) * window.innerHeight) + 'px';
    $('game-ui').appendChild(el); dmgCount++;
    setTimeout(() => { el.remove(); dmgCount--; }, 900);
}
function feed(text) {
    const el = document.createElement('div'); el.innerText = text; $('killfeed').appendChild(el);
    setTimeout(() => el.remove(), 5000);
    while ($('killfeed').children.length > 4) $('killfeed').firstChild.remove();
}
function flashVignette() { const v = $('hit-vignette'); v.style.opacity = 0.75; setTimeout(() => { v.style.opacity = 0; }, 140); }
function hitMarker() { const c = $('crosshair'); c.classList.add('hit'); setTimeout(() => c.classList.remove('hit'), 120); }

/* ---- eventos del servidor ---- */
const fxCtx = {
    pos(id) {
        if (id === myId) return { x: cameraGame.position.x, y: 2, z: cameraGame.position.z, yaw: playerYaw };
        const r = remotes[id]; return r ? { x: r.x, y: 2, z: r.z, yaw: r.yaw } : null;
    }
};
function handleEvent(ev) {
    switch (ev.e) {
        case 'cast':
            if (ev.id === myId) { if (ev.t === 'melee') vm.melee = 0; else vm.cast = 0; }
            else if (remotes[ev.id]) Characters.trigger(remotes[ev.id].c, ev.t === 'melee' ? 'melee' : 'cast');
            break;
        case 'hit':
            if (ev.id === myId) { flashVignette(); FX.addShake(ev.dot ? 0.05 : Math.min(0.5, ev.d * 0.02)); floatText(cameraGame.position.x, 3, cameraGame.position.z, '-' + ev.d, '#ff5252', 18); }
            else {
                if (remotes[ev.id]) Characters.trigger(remotes[ev.id].c, 'hurt');
                floatText(ev.x, 2.9, ev.z, ev.d, ev.dot ? '#ffa94d' : '#ffffff', ev.dot ? 16 : 24);
                if (ev.by === myId) hitMarker();
            }
            break;
        case 'heal': if (ev.id === myId) floatText(cameraGame.position.x, 3, cameraGame.position.z, '+' + ev.a, '#5dff8a', 22); break;
        case 'die': {
            const who = names[ev.id] || '???', by = ev.by ? names[ev.by] : '';
            feed(by && ev.by !== ev.id ? by + ' eliminó a ' + who : who + ' fue eliminado');
            if (ev.id === myId) { $('dead-txt').style.display = 'block'; }
            break;
        }
    }
    FX.event(ev, fxCtx);
}

/* ---- reconciliación: parte de lo que confirmó el servidor y re-aplica los pasos pendientes ---- */
function reconcile(me) {
    while (pending.length && pending[0].seq <= me.sq) pending.shift();
    let x = me.x, z = me.z;
    for (const inp of pending) {
        if (inp.locked) continue;
        const r = MapData.slide(colliders, x, z, inp.dx * mySpeed * inp.mv * STEP, inp.dz * mySpeed * inp.mv * STEP);
        x = r.x; z = r.z;
    }
    const ex = x - simX, ez = z - simZ, e = Math.hypot(ex, ez);
    simX = x; simZ = z;
    if (e > 8) { off.x = off.z = 0; }                 // teletransporte real (salto Kamui): sin suavizar
    else { off.x -= ex; off.z -= ez; }                 // corrección invisible: se disuelve en ~80 ms
    dbg.n++; dbg.sum += e; if (e > dbg.max) dbg.max = e;
}

/* ---- jugadores remotos ---- */
function createRemote(p) {
    const c = Characters.build(p.ch);
    sceneGame.add(c.root);
    const plate = Characters.makeNameplate(p.name);
    sceneGame.add(plate.sprite);
    return { c, plate, x: p.x, z: p.z, yaw: p.yaw, srv: p, ghost: false, sc: c.rig.scale.x / 0.88 };
}
const AURA = { itachi: [0x9a6aff, 3.0], hidan: [0xcc1144, 2.2] };
function updateRemotes(dt, t) {
    for (const id in remotes) {
        const r = remotes[id], s = r.srv;
        const k = 1 - Math.exp(-dt * 14);
        const px = r.x, pz = r.z;
        r.x += (s.x - r.x) * k; r.z += (s.z - r.z) * k;
        const speed = Math.hypot(r.x - px, r.z - pz) / Math.max(dt, 0.001);
        let dy = s.yaw - r.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        r.yaw += dy * (1 - Math.exp(-dt * 16));
        const c = r.c, invis = !!(s.s & 32) && s.alive;
        c.root.position.set(r.x, s.y - 2, r.z); c.root.rotation.y = r.yaw;
        c.root.visible = !invis;
        const ghost = !!(s.s & 64);
        if (ghost !== r.ghost) { r.ghost = ghost; Characters.setGhost(c, ghost); }
        const shield = !!(s.s & 1);
        c.aura.visible = shield || ghost;
        if (c.aura.visible) {
            const a = shield ? (AURA[s.ch] || [0x66ccff, 2.0]) : [0xb090ff, 1.9];
            c.aura.material.color.setHex(a[0]); c.aura.scale.setScalar(a[1] * (1 + Math.sin(t * 5) * 0.04));
        }
        Characters.animate(c, dt, { speed: Math.min(1.2, speed / 7), dead: !s.alive, pitch: s.pitch });
        r.plate.sprite.visible = s.alive && !invis;
        r.plate.sprite.position.set(r.x, s.y - 2 + 2.75 * r.sc, r.z);
        r.plate.set(s.hp, s.mhp);
        FX.statusAura(id, r.x, s.y - 2, r.z, s.alive ? s.s : 0, dt, t);
        if (invis && speed > 1 && Math.random() < 0.5) FX.burst(r.x, 0.2, r.z, 1, 0x8a6a3a, 1, 0.5, 0.4, 1);
    }
}
function removeRemote(id) {
    const r = remotes[id]; if (!r) return;
    sceneGame.remove(r.c.root); sceneGame.remove(r.plate.sprite);
    r.c.mats.forEach(m => m.dispose()); delete remotes[id];
}

/* ---- bucle principal ---- */
function animateGame() {
    if (!isPlaying) return;
    requestAnimationFrame(animateGame);

    const now = performance.now();
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now; gameTime += dt;

    const dead = serverMe && !serverMe.alive;
    const locked = dead || (serverMe && serverMe.rt);
    const mv = serverMe ? serverMe.mv : 1;

    _moveDir.set(0, 0, 0);
    if (!dead) {
        if (keys.w) _moveDir.z -= 1;
        if (keys.s) _moveDir.z += 1;
        if (keys.a) _moveDir.x -= 1;
        if (keys.d) _moveDir.x += 1;
        _moveDir.normalize();
        _moveDir.applyAxisAngle(_up, playerYaw);
    }
    curDx = _moveDir.x; curDz = _moveDir.z;
    const moving = _moveDir.lengthSq() > 0 && !locked;

    // Pasos fijos de 50 ms (igual que el servidor). Si un frame se retrasa, se recuperan los pasos perdidos.
    acc += Math.min(dt, 0.3);
    let guard = 0;
    while (acc >= STEP && guard++ < 6) {
        acc -= STEP;
        if (dead) continue;
        seq++;
        if (!locked) {
            const r = MapData.slide(colliders, simX, simZ, curDx * mySpeed * mv * STEP, curDz * mySpeed * mv * STEP);
            simX = r.x; simZ = r.z;
        }
        pending.push({ seq, dx: curDx, dz: curDz, mv, locked: !!locked });
        if (pending.length > 40) pending.shift();
        socket.emit('move', { seq, dx: curDx, dz: curDz, yaw: playerYaw, pitch: playerPitch });
    }
    if (acc >= STEP) acc = 0;

    // posición visible = paso simulado + avance parcial + desfase de corrección que se disuelve
    let vx = simX, vz = simZ;
    if (moving && acc > 0) {
        const r = MapData.slide(colliders, simX, simZ, curDx * mySpeed * mv * acc, curDz * mySpeed * mv * acc);
        vx = r.x; vz = r.z;
    }
    const kd = Math.exp(-dt * 12);
    off.x *= kd; off.z *= kd;
    const pos = cameraGame.position;
    pos.set(vx + off.x, 2, vz + off.z);

    const sh = FX.getShake();
    cameraGame.rotation.y = playerYaw + rs() * sh * 0.03;
    cameraGame.rotation.x = playerPitch + rs() * sh * 0.03;
    cameraGame.rotation.z = rs() * sh * 0.02;

    updateViewmodel(dt, moving);
    updateRemotes(dt, gameTime);
    mapObj.update(dt, gameTime);
    FX.ambient(pos.x, pos.z, dt);
    if (serverMe) FX.statusAura('me', pos.x, 0, pos.z, serverMe.alive ? (serverMe.s & ~1 & ~32) : 0, dt, gameTime);
    FX.update(dt, gameTime);

    renderer.render(sceneGame, cameraGame);
}

/* ================= CONTROLES ================= */
function setupJoystick() {
    const zone = $('joystick-zone'), knob = $('joystick-knob');
    let joyId = null;
    zone.addEventListener('touchstart', e => { e.preventDefault(); joyId = e.changedTouches[0].identifier; }, { passive: false });
    zone.addEventListener('touchmove', e => {
        e.preventDefault();
        for (let t of e.changedTouches) {
            if (t.identifier === joyId) {
                const rect = zone.getBoundingClientRect();
                let dx = t.clientX - (rect.left + rect.width / 2), dy = t.clientY - (rect.top + rect.height / 2);
                const max = rect.width / 2 - 10, d = Math.hypot(dx, dy);
                if (d > max) { dx = dx / d * max; dy = dy / d * max; }
                knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
                keys.w = dy < -15; keys.s = dy > 15; keys.a = dx < -15; keys.d = dx > 15;
            }
        }
    }, { passive: false });
    const end = e => { for (let t of e.changedTouches) if (t.identifier === joyId) { joyId = null; knob.style.transform = 'translate(-50%, -50%)'; keys.w = keys.s = keys.a = keys.d = false; } };
    zone.addEventListener('touchend', end);
    zone.addEventListener('touchcancel', end);
}

function setupCameraTouch() {
    const canvas = $('canvas-game');
    let touchId = null, lastX = 0, lastY = 0;
    canvas.addEventListener('touchstart', e => {
        if (touchId !== null) return;
        touchId = e.changedTouches[0].identifier; lastX = e.changedTouches[0].clientX; lastY = e.changedTouches[0].clientY;
    }, { passive: false });
    canvas.addEventListener('touchmove', e => {
        for (let t of e.changedTouches) {
            if (t.identifier === touchId) {
                playerYaw -= (t.clientX - lastX) * 0.005;
                playerPitch -= (t.clientY - lastY) * 0.005;
                playerPitch = Math.max(-Math.PI / 2 + 0.1, Math.min(Math.PI / 2 - 0.1, playerPitch));
                lastX = t.clientX; lastY = t.clientY;
            }
        }
    }, { passive: false });
    const end = e => { for (let t of e.changedTouches) if (t.identifier === touchId) touchId = null; };
    canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
}

function setupActionButtons() {
    BTN.forEach((id, n) => {
        const b = $(id); let timer = null;
        const fire = () => socket.emit('act', { n });
        b.ontouchstart = e => { e.preventDefault(); fire(); if (n === 0) timer = setInterval(fire, 120); };   // M1: mantener = ataque continuo
        const stop = e => { e.preventDefault(); if (timer) { clearInterval(timer); timer = null; } };
        b.ontouchend = stop; b.ontouchcancel = stop;
    });
}

/* ================= MENÚ / LOBBY ================= */
$('btn-create').onclick = () => {
    socket.emit('create', { name: $('input-name').value || 'Jugador', ch: $('select-char').value }, res => {
        if (!res.ok) return $('error-msg').innerText = res.err;
        currentRoomCode = res.code;
        $('menu-screen').style.display = 'none'; $('lobby-screen').style.display = 'flex';
        $('lbl-code').innerText = res.code;
    });
};
$('btn-join').onclick = () => {
    socket.emit('join', { code: $('input-code').value.toUpperCase(), name: $('input-name').value || 'Jugador', ch: $('select-char').value }, res => {
        if (!res.ok) return $('error-msg').innerText = res.err;
        currentRoomCode = res.code;
        $('menu-screen').style.display = 'none'; $('lobby-screen').style.display = 'flex';
        $('lbl-code').innerText = res.code;
    });
};
$('btn-change-char').onclick = () => $('char-panel').classList.toggle('open');
document.querySelectorAll('.char-item').forEach(item => {
    item.onclick = () => {
        document.querySelectorAll('.char-item').forEach(i => i.classList.remove('selected'));
        item.classList.add('selected');
        myChar = item.dataset.id;
        socket.emit('changeChar', { ch: myChar });
        $('char-panel').classList.remove('open');
    };
});
$('btnStart').onclick = () => socket.emit('start');

socket.on('lobby', data => updateLobbyView(data.players, data.host));
socket.on('begin', data => startGameClient(data));
socket.on('err', msg => alert('Servidor: ' + msg));

socket.on('snap', data => {
    if (!isPlaying) return;
    const seen = {};
    for (const p of data.players) {
        names[p.id] = p.name; seen[p.id] = true;
        if (p.id === myId) { serverMe = p; updateHUD(p); reconcile(p); continue; }
        if (!remotes[p.id]) remotes[p.id] = createRemote(p);
        remotes[p.id].srv = p;
    }
    for (const id in remotes) if (!seen[id]) removeRemote(id);
    FX.projSync(data.pr); FX.areaSync(data.ar);
    for (const ev of data.ev) handleEvent(ev);
});

socket.on('end', d => {
    $('end-title').innerText = d.winner ? (d.winner.name === (names[myId]) && serverMe && serverMe.alive ? '¡VICTORIA!' : 'GANADOR: ' + d.winner.name) : 'EMPATE';
    $('end-screen').style.display = 'flex';
});
$('btn-restart').onclick = () => location.reload();

window.addEventListener('resize', () => {
    const w = window.innerWidth, h = window.innerHeight;
    if (renderer) renderer.setSize(w, h);
    const cam = isPlaying ? cameraGame : cameraLobby;
    if (cam) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
    if (isPlaying) FX.setScale(h);
});

$('btn-fullscreen').addEventListener('click', async () => {
    const elem = document.documentElement;
    try {
        if (elem.requestFullscreen) await elem.requestFullscreen();
        else if (elem.webkitRequestFullscreen) await elem.webkitRequestFullscreen();
        if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
        $('btn-fullscreen').style.display = 'none';
    } catch (err) { console.log('Error fullscreen: ', err); }
});

window.onload = () => { initLobby3D(); };
