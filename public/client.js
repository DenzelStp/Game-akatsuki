// ==========================================
// CLIENTE 3D - LOBBY ESTILO FREE FIRE (CORREGIDO)
// ==========================================

const socket = io();
const $ = id => document.getElementById(id);

let scene, camera, renderer;
let lobbyModels = {}; 
let myId = null;
let myChar = 'itachi';
let isHost = false;
let currentRoomCode = ''; // Variable para guardar el código

// Posiciones de los 10 slots en un círculo
const SLOTS_POSITIONS = [];
const RADIUS = 6;
for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    SLOTS_POSITIONS.push({
        x: Math.cos(angle) * RADIUS,
        z: Math.sin(angle) * RADIUS,
        yaw: angle + Math.PI 
    });
}

const CHAR_COLORS = {
    itachi: 0xe74c3c, pain: 0x9b59b6, kisame: 0x3498db, konan: 0x1abc9c,
    deidara: 0xf1c40f, sasori: 0xe67e22, hidan: 0xbdc3c7, kakuzu: 0x2ecc71,
    zetsu: 0x7f8c8d, tobi: 0xd35400
};

function init3D() {
    const canvas = $('canvas-lobby');
    
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.05); 
    
    camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 8, 14); 
    camera.lookAt(0, 1, 0);

    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); 
    renderer.shadowMap.enabled = false; 

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    
    const spotLight = new THREE.SpotLight(0xe74c3c, 2); 
    spotLight.position.set(0, 15, 0);
    scene.add(spotLight);
    
    const spotLight2 = new THREE.SpotLight(0x3498db, 2); 
    spotLight2.position.set(10, 5, 10);
    scene.add(spotLight2);

    const platformGeo = new THREE.CylinderGeometry(RADIUS + 1.5, RADIUS + 2, 0.5, 32);
    const platformMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.2, metalness: 0.8 });
    const platform = new THREE.Mesh(platformGeo, platformMat);
    platform.position.y = -0.25;
    scene.add(platform);

    const ringGeo = new THREE.RingGeometry(RADIUS + 1.2, RADIUS + 1.5, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xe74c3c, side: THREE.DoubleSide, transparent: true, opacity: 0.5 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);

    animate();
    window.addEventListener('resize', onWindowResize);
}

// CORREGIDO: Usamos CylinderGeometry en vez de CapsuleGeometry (por compatibilidad)
function createCharacterModel(charId) {
    const group = new THREE.Group();
    const color = CHAR_COLORS[charId] || 0xffffff;

    // Cuerpo (Cilindro)
    const bodyGeo = new THREE.CylinderGeometry(0.4, 0.4, 1.2, 8);
    const bodyMat = new THREE.MeshStandardMaterial({ color: color, roughness: 0.4 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.8;
    group.add(body);

    // Cabeza (Esfera)
    const headGeo = new THREE.SphereGeometry(0.3, 16, 16);
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf1c40f }); 
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.8;
    group.add(head);

    return group;
}

function updateLobby(players, hostId) {
    for (const id in lobbyModels) {
        scene.remove(lobbyModels[id].group);
        scene.remove(lobbyModels[id].sprite);
        delete lobbyModels[id];
    }

    players.forEach((player, index) => {
        const slot = SLOTS_POSITIONS[index];
        
        const group = createCharacterModel(player.ch);
        group.position.set(slot.x, 0, slot.z);
        group.rotation.y = slot.yaw;
        scene.add(group);

        const canvas = document.createElement('canvas');
        canvas.width = 256; canvas.height = 64;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(0, 0, 256, 64);
        ctx.font = 'bold 28px Arial';
        ctx.fillStyle = player.id === socket.id ? '#2ecc71' : '#ffffff'; // Tu nombre en verde
        ctx.textAlign = 'center';
        ctx.fillText(player.name, 128, 42);

        const texture = new THREE.CanvasTexture(canvas);
        const spriteMat = new THREE.SpriteMaterial({ map: texture, depthTest: false });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.position.set(slot.x, 2.5, slot.z); 
        sprite.scale.set(2, 0.5, 1);
        scene.add(sprite);

        lobbyModels[player.id] = { group, sprite };
    });

    // CORREGIDO: Forzamos la actualización del código en pantalla
    if (currentRoomCode) {
        $('lbl-code').innerText = currentRoomCode;
    }

    const me = players.find(p => p.id === socket.id);
    if (me) {
        $('lbl-myname').innerText = me.name;
        $('lbl-mychar').innerText = me.ch.toUpperCase();
    }

    isHost = (hostId === socket.id);
    $('btnStart').style.display = isHost ? 'block' : 'none';
}

function animate() {
    requestAnimationFrame(animate);
    const time = Date.now() * 0.0005;
    camera.position.x = Math.sin(time) * 14;
    camera.position.z = Math.cos(time) * 14;
    camera.position.y = 6 + Math.sin(time * 2) * 1; 
    camera.lookAt(0, 1, 0);

    for (const id in lobbyModels) {
        lobbyModels[id].group.rotation.y += 0.005; 
    }
    renderer.render(scene, camera);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- LÓGICA DE RED Y UI ---

$('btn-create').onclick = () => {
    const name = $('input-name').value || 'Jugador';
    const ch = $('select-char').value;
    socket.emit('create', { name, ch }, (res) => {
        if (!res.ok) return $('error-msg').innerText = res.err;
        enterLobby(res.code);
    });
};

$('btn-join').onclick = () => {
    const name = $('input-name').value || 'Jugador';
    const ch = $('select-char').value;
    const code = $('input-code').value.toUpperCase();
    socket.emit('join', { code, name, ch }, (res) => {
        if (!res.ok) return $('error-msg').innerText = res.err;
        enterLobby(res.code);
    });
};

function enterLobby(code) {
    currentRoomCode = code;
    $('lbl-code').innerText = code; // CORREGIDO: Mostramos el código inmediatamente
    myChar = $('select-char').value;
    $('menu-screen').style.display = 'none';
    $('lobby-screen').style.display = 'flex';
}

$('btn-change-char').onclick = () => {
    $('char-panel').classList.toggle('open');
};

document.querySelectorAll('.char-item').forEach(item => {
    item.onclick = () => {
        document.querySelectorAll('.char-item').forEach(i => i.classList.remove('selected'));
        item.classList.add('selected');
        myChar = item.dataset.id;
        $('lbl-mychar').innerText = myChar.toUpperCase();
        socket.emit('changeChar', { ch: myChar }); 
        $('char-panel').classList.remove('open'); 
    };
});

socket.on('lobby', data => {
    updateLobby(data.players, data.host);
});

$('btnStart').onclick = () => {
    socket.emit('start');
};

socket.on('begin', data => {
    alert('¡La partida va a comenzar! El mapa de Konoha se está cargando...');
    $('lobby-screen').style.display = 'none';
});

window.onload = () => {
    init3D();
};
