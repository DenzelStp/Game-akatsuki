// client.js - Lógica completa del cliente (Lobby + FPS)
const socket = io();
const $ = id => document.getElementById(id);

// --- VARIABLES GLOBALES ---
let renderer, sceneLobby, cameraLobby;
let sceneGame, cameraGame;
let lobbyModels = {};
let colliders = [];
let isPlaying = false;
let myChar = 'itachi';

// Variables de FPS
let playerYaw = 0, playerPitch = 0;
let keys = { w:false, a:false, s:false, d:false };
const CHAR_COLORS = {
    itachi: 0xe74c3c, pain: 0x9b59b6, kisame: 0x3498db, konan: 0x1abc9c,
    deidara: 0xf1c40f, sasori: 0xe67e22, hidan: 0xbdc3c7, kakuzu: 0x2ecc71,
    zetsu: 0x7f8c8d, tobi: 0xd35400
};

// --- INICIALIZACIÓN DEL LOBBY 3D ---
function initLobby3D() {
    const canvas = $('canvas-lobby');
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    sceneLobby = new THREE.Scene();
    sceneLobby.fog = new THREE.FogExp2(0x000000, 0.05);
    
    cameraLobby = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    cameraLobby.position.set(0, 8, 14);
    
    // Luces
    sceneLobby.add(new THREE.AmbientLight(0xffffff, 0.6));
    const spot = new THREE.SpotLight(0xe74c3c, 2); spot.position.set(0, 15, 0); sceneLobby.add(spot);
    const spot2 = new THREE.SpotLight(0x3498db, 2); spot2.position.set(10, 5, 10); sceneLobby.add(spot2);

    // Plataforma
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

// --- INICIALIZACIÓN DEL JUEGO FPS 3D ---
function startGameClient() {
    isPlaying = true;
    $('lobby-screen').style.display = 'none';
    $('char-panel').classList.remove('open');
    $('canvas-lobby').style.display = 'none';
    
    $('canvas-game').style.display = 'block';
    $('game-ui').style.display = 'block';

    renderer = new THREE.WebGLRenderer({ canvas: $('canvas-game'), antialias: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(1); // Rendimiento para A02s

    sceneGame = new THREE.Scene();
    sceneGame.background = new THREE.Color(0x87ceeb);
    sceneGame.fog = new THREE.Fog(0x87ceeb, 20, 100);

    cameraGame = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 500);
    cameraGame.rotation.order = 'YXZ';
    cameraGame.position.set(0, 2, 0);

    sceneGame.add(new THREE.AmbientLight(0xffffff, 0.7));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.5);
    dirLight.position.set(10, 20, 10);
    sceneGame.add(dirLight);

    colliders = crearMapaKonoha(sceneGame);

    setupJoystick();
    setupCameraTouch();
    setupActionButtons();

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

    const speed = 10;
    const moveDir = new THREE.Vector3();
    if (keys.w) moveDir.z -= 1;
    if (keys.s) moveDir.z += 1;
    if (keys.a) moveDir.x -= 1;
    if (keys.d) moveDir.x += 1;
    moveDir.normalize();

    moveDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), playerYaw);
    
    const newPos = cameraGame.position.clone();
    newPos.x += moveDir.x * speed * dt;
    newPos.z += moveDir.z * speed * dt;
    newPos.y = 2;

    const playerBox = new THREE.Box3().setFromCenterAndSize(newPos, new THREE.Vector3(1, 2, 1));
    let collision = false;
    for (let i = 0; i < colliders.length; i++) {
        if (playerBox.intersectsBox(colliders[i])) { collision = true; break; }
    }
    if (!collision) cameraGame.position.copy(newPos);

    cameraGame.rotation.y = playerYaw;
    cameraGame.rotation.x = playerPitch;

    if (now % 50 < 16) {
        socket.emit('move', { vx: moveDir.x * speed, vz: moveDir.z * speed, yaw: playerYaw, pitch: playerPitch });
    }

    renderer.render(sceneGame, cameraGame);
}

// --- CONTROLES TÁCTILES ---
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

// --- RED Y UI (LOBBY) ---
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
socket.on('begin', data => startGameClient());
socket.on('err', msg => alert("Servidor: " + msg));

socket.on('snap', data => {
    if (!isPlaying) return;
    const me = data.players.find(p => p.id === socket.id);
    if (me) {
        $('hp-fill').style.width = Math.max(0, (me.hp / 100) * 100) + '%';
        $('ck-fill').style.width = Math.max(0, me.chakra) + '%';
        $('ult-fill').style.width = Math.max(0, me.ultCharge) + '%';
    }
});

// --- LÓGICA DEL BOTÓN PANTALLA COMPLETA Y ROTACIÓN ---
$('btn-fullscreen').addEventListener('click', async () => {
    const elem = document.documentElement; // Toda la página

    try {
        // 1. Pedir Pantalla Completa
        if (elem.requestFullscreen) {
            await elem.requestFullscreen();
        } else if (elem.webkitRequestFullscreen) { /* Safari/iOS */
            await elem.webkitRequestFullscreen();
        } else if (elem.msRequestFullscreen) { /* IE/Edge */
            await elem.msRequestFullscreen();
        }

        // 2. Intentar forzar el giro horizontal (Landscape)
        // Nota: El bloqueo de orientación SOLO funciona si ya estamos en pantalla completa
        if (screen.orientation && screen.orientation.lock) {
            await screen.orientation.lock('landscape');
        }
        
        // Ocultar el botón después de activarlo para que no estorbe
        $('btn-fullscreen').style.display = 'none';

    } catch (err) {
        console.log("Error al intentar pantalla completa/rotación: ", err);
        alert("Tu navegador no soporta el giro automático, por favor gira el teléfono manualmente.");
    }
});

window.onload = () => { initLobby3D(); };
