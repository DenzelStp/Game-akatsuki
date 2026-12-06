const socket = io();
const $ = id => document.getElementById(id);

let renderer, sceneLobby, cameraLobby;
let sceneGame, cameraGame;
let lobbyModels = {};
let colliders = [];
let isPlaying = false;
let myChar = 'itachi';

let playerYaw = 0, playerPitch = 0;
let keys = { w:false, a:false, s:false, d:false };

// --- Red / predicción ---
let mySpeed = 7;          // la fija el servidor según tu personaje
let serverMe = null;      // tu último estado según el servidor
let idleTime = 0;         // segundos sin moverte (para corregir suavemente)
let inputDx = 0, inputDz = 0;
let inputTimer = null;
const _moveDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

const CHAR_COLORS = {
    itachi: 0xe74c3c, pain: 0x9b59b6, kisame: 0x3498db, konan: 0x1abc9c,
    deidara: 0xf1c40f, sasori: 0xe67e22, hidan: 0xbdc3c7, kakuzu: 0x2ecc71,
    zetsu: 0x7f8c8d, tobi: 0xd35400
};

function initLobby3D() {
    const canvas = $('canvas-lobby');
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    sceneLobby = new THREE.Scene();
    sceneLobby.fog = new THREE.FogExp2(0x000000, 0.05);

    cameraLobby = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    cameraLobby.position.set(0, 8, 14);

    sceneLobby.add(new THREE.AmbientLight(0xffffff, 0.6));
    const spot = new THREE.SpotLight(0xe74c3c, 2); spot.position.set(0, 15, 0); sceneLobby.add(spot);
    const spot2 = new THREE.SpotLight(0x3498db, 2); spot2.position.set(10, 5, 10); sceneLobby.add(spot2);

    const platform = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 8, 0.5, 32), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    platform.position.y = -0.25;
    sceneLobby.add(platform);

    animateLobby();
}

function animateLobby() {
    if (isPlaying) return;
    requestAnimationFrame(animateLobby);
    const time = Date.now() * 0.0005;
    cameraLobby.position.x = Math.sin(time) * 14;
    cameraLobby.position.z = Math.cos(time) * 14;
    cameraLobby.position.y = 6 + Math.sin(time * 2) * 1;
    cameraLobby.lookAt(0, 1, 0);
    for (const id in lobbyModels) lobbyModels[id].rotation.y += 0.005;
    renderer.render(sceneLobby, cameraLobby);
}

function updateLobbyView(players, hostId) {
    for (const id in lobbyModels) sceneLobby.remove(lobbyModels[id]);
    lobbyModels = {};

    players.forEach((p, i) => {
        const angle = (i / 10) * Math.PI * 2;
        const x = Math.cos(angle) * 6;
        const z = Math.sin(angle) * 6;

        const group = new THREE.Group();
        group.position.set(x, 0, z);
        group.rotation.y = angle + Math.PI;

        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 8), new THREE.MeshStandardMaterial({ color: CHAR_COLORS[p.ch] || 0xffffff }));
        body.position.y = 0.8; group.add(body);

        const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 16), new THREE.MeshStandardMaterial({ color: 0xf1c40f }));
        head.position.y = 1.8; group.add(head);

        sceneLobby.add(group);
        lobbyModels[p.id] = group;
    });

    $('lbl-code').innerText = currentRoomCode;
    const me = players.find(p => p.id === socket.id);
    if (me) { $('lbl-myname').innerText = me.name; $('lbl-mychar').innerText = me.ch.toUpperCase(); }
    $('btnStart').style.display = (hostId === socket.id) ? 'block' : 'none';
}

function startGameClient(d) {
    if (isPlaying) return;           // evita arrancar dos veces
    isPlaying = true;
    $('lobby-screen').style.display = 'none';
    $('char-panel').classList.remove('open');
    $('canvas-lobby').style.display = 'none';
    $('canvas-game').style.display = 'block';
    $('game-ui').style.display = 'block';

    // libera el contexto WebGL del lobby antes de crear el del juego
    renderer.dispose();
    renderer.forceContextLoss();

    renderer = new THREE.WebGLRenderer({ canvas: $('canvas-game'), antialias: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(1);

    sceneGame = new THREE.Scene();
    sceneGame.background = new THREE.Color(0x87ceeb);
    sceneGame.fog = new THREE.Fog(0x87ceeb, 20, 100);

    cameraGame = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 500);
    cameraGame.rotation.order = 'YXZ';

    // posición, dirección y velocidad que decide el servidor
    mySpeed = d.sp;
    serverMe = null;
    idleTime = 0;
    playerYaw = d.yaw;
    playerPitch = 0;
    cameraGame.position.set(d.x, 2, d.z);

    sceneGame.add(new THREE.AmbientLight(0xffffff, 0.7));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.5);
    dirLight.position.set(10, 20, 10);
    sceneGame.add(dirLight);

    // mismo mapa que el servidor (misma semilla)
    colliders = crearMapaKonoha(sceneGame, d.seed);

    setupJoystick();
    setupCameraTouch();
    setupActionButtons();

    // entrada al servidor a ritmo fijo (20 veces por segundo)
    inputTimer = setInterval(() => {
        socket.emit('move', { dx: inputDx, dz: inputDz, yaw: playerYaw, pitch: playerPitch });
    }, 50);

    lastTime = performance.now();
    animateGame();
}

let lastTime = performance.now();
function animateGame() {
    if (!isPlaying) return;
    requestAnimationFrame(animateGame);

    const now = performance.now();
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;

    const dead = serverMe && !serverMe.alive;

    // dirección de movimiento en coordenadas del mundo (longitud 0 o 1)
    _moveDir.set(0, 0, 0);
    if (!dead) {
        if (keys.w) _moveDir.z -= 1;
        if (keys.s) _moveDir.z += 1;
        if (keys.a) _moveDir.x -= 1;
        if (keys.d) _moveDir.x += 1;
        _moveDir.normalize();
        _moveDir.applyAxisAngle(_up, playerYaw);
    }
    inputDx = _moveDir.x;
    inputDz = _moveDir.z;
    const moving = _moveDir.lengthSq() > 0;

    // predicción local: misma función de movimiento que el servidor
    const pos = cameraGame.position;
    if (moving) {
        const r = MapData.slide(colliders, pos.x, pos.z, _moveDir.x * mySpeed * dt, _moveDir.z * mySpeed * dt);
        pos.x = r.x;
        pos.z = r.z;
        idleTime = 0;
    } else {
        idleTime += dt;
    }
    pos.y = 2;

    // reconciliación con el servidor
    if (serverMe) {
        const ex = serverMe.x - pos.x, ez = serverMe.z - pos.z;
        const err = Math.hypot(ex, ez);
        if (err > 6) {
            // desincronización grave: obedece al servidor
            pos.x = serverMe.x; pos.z = serverMe.z;
        } else if (idleTime > 0.4 && err > 0.01) {
            // quieto: acércate suavemente a la posición del servidor
            const k = Math.min(1, dt * 8);
            pos.x += ex * k; pos.z += ez * k;
        }
    }

    cameraGame.rotation.y = playerYaw;
    cameraGame.rotation.x = playerPitch;

    renderer.render(sceneGame, cameraGame);
}

function setupJoystick() {
    const zone = $('joystick-zone'), knob = $('joystick-knob');
    let joyId = null;
    zone.addEventListener('touchstart', e => { e.preventDefault(); joyId = e.changedTouches[0].identifier; }, { passive: false });
    zone.addEventListener('touchmove', e => {
        e.preventDefault();
        for (let t of e.changedTouches) {
            if (t.identifier === joyId) {
                const rect = zone.getBoundingClientRect();
                let dx = t.clientX - (rect.left + rect.width/2);
                let dy = t.clientY - (rect.top + rect.height/2);
                const max = rect.width / 2 - 10;
                const d = Math.hypot(dx, dy);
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
        if (e.target.id === 'joystick-zone' || e.target.classList.contains('action-btn')) return;
        touchId = e.changedTouches[0].identifier; lastX = e.changedTouches[0].clientX; lastY = e.changedTouches[0].clientY;
    }, { passive: false });
    canvas.addEventListener('touchmove', e => {
        for (let t of e.changedTouches) {
            if (t.identifier === touchId) {
                playerYaw -= (t.clientX - lastX) * 0.005;
                playerPitch -= (t.clientY - lastY) * 0.005;
                playerPitch = Math.max(-Math.PI/2 + 0.1, Math.min(Math.PI/2 - 0.1, playerPitch));
                lastX = t.clientX; lastY = t.clientY;
            }
        }
    }, { passive: false });
    canvas.addEventListener('touchend', e => { for (let t of e.changedTouches) if (t.identifier === touchId) touchId = null; });
}

function setupActionButtons() {
    $('btn-m1').ontouchstart = (e) => { e.preventDefault(); socket.emit('act', { n: 0 }); };
    $('btn-h1').ontouchstart = (e) => { e.preventDefault(); socket.emit('act', { n: 1 }); };
    $('btn-h2').ontouchstart = (e) => { e.preventDefault(); socket.emit('act', { n: 2 }); };
    $('btn-ult').ontouchstart = (e) => { e.preventDefault(); socket.emit('act', { n: 3 }); };
}

let currentRoomCode = '';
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
socket.on('err', msg => alert("Servidor: " + msg));

socket.on('snap', data => {
    if (!isPlaying) return;
    const me = data.players.find(p => p.id === socket.id);
    if (me) {
        serverMe = me;
        $('hp-fill').style.width = Math.max(0, (me.hp / 100) * 100) + '%';
        $('ck-fill').style.width = Math.max(0, me.chakra) + '%';
        $('ult-fill').style.width = Math.max(0, me.ultCharge) + '%';
    }
});

// Ajusta renderer y cámara al cambiar el tamaño (rotar, pantalla completa)
window.addEventListener('resize', () => {
    const w = window.innerWidth, h = window.innerHeight;
    if (renderer) renderer.setSize(w, h);
    const cam = isPlaying ? cameraGame : cameraLobby;
    if (cam) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
});

$('btn-fullscreen').addEventListener('click', async () => {
    const elem = document.documentElement;
    try {
        if (elem.requestFullscreen) await elem.requestFullscreen();
        else if (elem.webkitRequestFullscreen) await elem.webkitRequestFullscreen();

        if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');

        $('btn-fullscreen').style.display = 'none';
    } catch (err) {
        console.log("Error fullscreen: ", err);
    }
});

window.onload = () => { initLobby3D(); };
