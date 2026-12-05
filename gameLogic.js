// gameLogic.js - Lógica 3D autoritativa para el servidor
const GRAVITY = -25; // Fuerza de gravedad
const JUMP_FORCE = 10; // Fuerza del salto
const R = 0.5; // Radio del jugador (colisión)

// Definición de los 10 Akatsuki (Vida, Velocidad, Cooldowns)
const CH = {
  itachi: { hp: 100, sp: 7.5, k: [{ cd: 0.5 }, { cd: 6 }, { cd: 10 }, { cd: 60 }] }, // M1, H1, H2, Ulti
  kisame: { hp: 130, sp: 6.5, k: [{ cd: 1.0 }, { cd: 7 }, { cd: 12 }, { cd: 60 }] },
  pain:   { hp: 120, sp: 7.0, k: [{ cd: 0.8 }, { cd: 8 }, { cd: 9 }, { cd: 60 }] },
  konan:  { hp: 95,  sp: 8.0, k: [{ cd: 0.6 }, { cd: 6 }, { cd: 8 }, { cd: 60 }] },
  deidara:{ hp: 100, sp: 7.2, k: [{ cd: 1.2 }, { cd: 5 }, { cd: 8 }, { cd: 60 }] },
  sasori: { hp: 110, sp: 6.8, k: [{ cd: 0.7 }, { cd: 7 }, { cd: 9 }, { cd: 60 }] },
  hidan:  { hp: 115, sp: 7.0, k: [{ cd: 1.5 }, { cd: 8 }, { cd: 10 }, { cd: 60 }] },
  kakuzu: { hp: 125, sp: 6.5, k: [{ cd: 0.9 }, { cd: 6 }, { cd: 7 }, { cd: 60 }] },
  zetsu:  { hp: 90,  sp: 8.5, k: [{ cd: 0.5 }, { cd: 9 }, { cd: 10 }, { cd: 60 }] },
  tobi:   { hp: 105, sp: 7.8, k: [{ cd: 0.8 }, { cd: 6 }, { cd: 8 }, { cd: 60 }] }
};

// Crea un jugador con física 3D
const newPlayer = (id, name, ch) => ({
  id, name, ch, 
  x: 0, y: 2, z: 0, // Posición 3D (Y=2 es la altura de los ojos aprox)
  vx: 0, vy: 0, vz: 0, // Velocidades
  yaw: 0, pitch: 0, // Rotación de la cámara
  hp: CH[ch] ? CH[ch].hp : 100, 
  chakra: 100, 
  ultCharge: 0, // 0 a 100
  cd: [0, 0, 0, 0], // Cooldowns M1, H1, H2, Ulti
  stun: 0, 
  alive: true 
});

// Reparte a los jugadores en un círculo gigante en el mapa
function spawn(players) {
  const l = Object.values(players);
  l.forEach((p, i) => {
    const a = (i / l.length) * Math.PI * 2;
    Object.assign(p, { 
      x: Math.cos(a) * 40, y: 2, z: Math.sin(a) * 40, // Nacen en un radio de 40
      vx: 0, vy: 0, vz: 0,
      hp: CH[p.ch] ? CH[p.ch].hp : 100, 
      chakra: 100, ultCharge: 0, cd: [0, 0, 0, 0], stun: 0, alive: true 
    });
  });
}

// Calcula distancia en 3D
const dist3D = (a, b) => Math.sqrt((a.x - b.x)**2 + (a.y - b.y)**2 + (a.z - b.z)**2);

// Función para aplicar daño y cargar la Últi del atacante
function applyDamage(target, damage, attacker) {
  if (!target.alive) return;
  target.hp -= damage;
  if (attacker) {
    attacker.ultCharge = Math.min(100, attacker.ultCharge + (damage * 0.5)); // 50% del daño va a la ulti
  }
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    if (attacker) attacker.ultCharge = Math.min(100, attacker.ultCharge + 20); // 20% extra por kill
  }
}

// Procesa las acciones (M1, H1, H2, Ulti)
function act(g, p, actionIndex) {
  if (!p || !p.alive || p.stun > 0) return;
  const char = CH[p.ch];
  if (!char || p.cd[actionIndex] > 0) return;

  // Validar si tiene la ulti cargada
  if (actionIndex === 3 && p.ultCharge < 100) return;

  p.cd[actionIndex] = char.k[actionIndex].cd;
  
  if (actionIndex === 3) p.ultCharge = 0; // Consume la ulti

  // Lógica de daño básica de ejemplo (el cliente calcula el raycaster, pero aquí validamos el daño cercano)
  // En un FPS real, el cliente envía el impacto exacto. Por ahora, simulamos un área cercana al frente.
  const dirX = Math.sin(p.yaw);
  const dirZ = Math.cos(p.yaw);
  const hitX = p.x + dirX * 10; // 10 metros al frente
  const hitZ = p.z + dirZ * 10;

  for (const q of Object.values(g.players)) {
    if (q === p || !q.alive) continue;
    const dist = Math.sqrt((q.x - hitX)**2 + (q.z - hitZ)**2);
    
    // Si el enemigo está en el área de impacto frontal
    if (dist < 3) {
      let dmg = 10; // Daño base de M1
      if (actionIndex === 1) dmg = 25; // Daño H1
      if (actionIndex === 2) dmg = 30; // Daño H2
      if (actionIndex === 3) dmg = 60; // Daño Ulti
      
      applyDamage(q, dmg, p);
      
      // Efectos de estado (aturdir, empujar)
      if (actionIndex === 2) q.stun = 1.0; // Ejemplo: H2 aturde 1 seg
    }
  }
}

// Bucle de física del servidor (20 Ticks por segundo)
function step(g, dt) {
  g.t += dt;
  
  for (const p of Object.values(g.players)) {
    if (!p.alive) continue;
    
    // Reducir cooldowns
    p.cd = p.cd.map(v => Math.max(0, v - dt));
    p.chakra = Math.min(100, p.chakra + 15 * dt); // Regenerar chakra
    p.stun = Math.max(0, p.stun - dt);

    // Gravedad
    p.vy += GRAVITY * dt;
    
    // Aplicar movimiento con la velocidad enviada por el cliente
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    // Colisión con el suelo (Y=2 es la altura de la cámara, el suelo está en Y=2)
    if (p.y < 2) {
      p.y = 2;
      p.vy = 0;
    }

    // Límites del mapa (100x100 para probar)
    p.x = Math.max(-50, Math.min(50, p.x));
    p.z = Math.max(-50, Math.min(50, p.z));
  }
}

module.exports = { CH, newPlayer, spawn, act, step, applyDamage };
