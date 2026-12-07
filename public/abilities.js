// Personajes y habilidades. COMPARTIDO servidor/cliente.
// t: melee | proj | ray | self | aoe | area
// k[0]=M1, k[1]=Habilidad 1, k[2]=Habilidad 2, k[3]=ÚLTI
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Abilities = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const CH = {
    itachi: { name: 'Itachi', hp: 100, sp: 7.5, k: [
      { name: 'Kunai', t: 'proj', cd: 0.45, cost: 0, dmg: 9, speed: 46, r: 0.35, life: 0.62, fx: 'kunai' },
      { name: 'Katon: Goka Mekkyaku', t: 'proj', cd: 6, cost: 20, dmg: 0, speed: 24, r: 1.2, life: 1.2, fx: 'fireball',
        boom: { r: 3.6, dmg: 24, eff: { burn: { t: 3, dps: 4 } } } },
      { name: 'Amaterasu', t: 'ray', cd: 10, cost: 30, dmg: 6, range: 38, w: 1.6, fx: 'blackflame', eff: { burn: { t: 6, dps: 7 } } },
      { name: 'Susanoo', t: 'self', cd: 3, cost: 0, shield: { t: 7, red: 0.7 }, aoe: { r: 7, dmg: 30, eff: { knock: { dist: 5, dir: 'away' } } }, fx: 'susanoo' }
    ] },
    kisame: { name: 'Kisame', hp: 130, sp: 6.5, k: [
      { name: 'Samehada', t: 'melee', cd: 0.8, cost: 0, dmg: 16, range: 4.2, arc: 0.85, fx: 'slashBlue' },
      { name: 'Suiton: Tiburón', t: 'proj', cd: 7, cost: 20, dmg: 20, speed: 28, r: 1.1, life: 1.0, fx: 'shark', eff: { slow: { t: 2, m: 0.5 } } },
      { name: 'Suiton: Gran Cascada', t: 'aoe', at: 'self', cd: 11, cost: 30, r: 9, dmg: 14, eff: { knock: { dist: 8, dir: 'away' }, slow: { t: 2, m: 0.5 } }, fx: 'wave' },
      { name: 'Gran Tiburón', t: 'proj', cd: 3, cost: 0, dmg: 0, speed: 22, r: 2, life: 1.5, fx: 'bigshark',
        boom: { r: 7, dmg: 55, eff: { knock: { dist: 8, dir: 'away' } } } }
    ] },
    pain: { name: 'Pain', hp: 120, sp: 7.0, k: [
      { name: 'Barra de chakra', t: 'melee', cd: 0.7, cost: 0, dmg: 14, range: 4.6, arc: 0.7, fx: 'stab' },
      { name: 'Shinra Tensei', t: 'aoe', at: 'self', cd: 9, cost: 30, r: 11, dmg: 18, eff: { knock: { dist: 14, dir: 'away' } }, fx: 'shinra' },
      { name: "Bansho Ten'in", t: 'ray', cd: 8, cost: 25, dmg: 6, range: 32, w: 1.6, eff: { knock: { dist: 16, dir: 'toward' }, stun: 0.7 }, fx: 'pull' },
      { name: 'Chibaku Tensei', t: 'area', at: 'aim', dist: 14, cd: 3, cost: 0, r: 12, delay: 0.9, dmg: 40, eff: { stun: 1.5 }, dur: 2.5, pull: 12, fx: 'chibaku' }
    ] },
    konan: { name: 'Konan', hp: 95, sp: 8.0, k: [
      { name: 'Shuriken de papel', t: 'proj', cd: 0.4, cost: 0, dmg: 8, speed: 44, r: 0.35, life: 0.7, fx: 'paper' },
      { name: 'Danza de papel', t: 'proj', cd: 5, cost: 20, cnt: 5, spread: 0.8, dmg: 11, speed: 34, r: 0.5, life: 0.6, fx: 'paper' },
      { name: 'Alas de papel', t: 'self', cd: 8, cost: 20, dash: 10, speed: { t: 2.5, m: 1.4 }, fx: 'wings' },
      { name: 'Mar de bombas de papel', t: 'area', at: 'aim', dist: 16, cd: 3, cost: 0, r: 12, delay: 1.2, dmg: 48, eff: { knock: { dist: 6, dir: 'away' } }, dur: 3, tick: 6, fx: 'paperbomb' }
    ] },
    deidara: { name: 'Deidara', hp: 100, sp: 7.2, k: [
      { name: 'Bomba C1', t: 'proj', cd: 0.9, cost: 0, dmg: 0, speed: 30, r: 0.5, life: 0.8, fx: 'clay', boom: { r: 2.4, dmg: 10 } },
      { name: 'C2: Dragón', t: 'proj', cd: 6, cost: 20, dmg: 0, speed: 20, r: 0.9, life: 1.4, fx: 'dragon', boom: { r: 4, dmg: 24 } },
      { name: 'C1: Micro-minas', t: 'area', at: 'aim', dist: 7, cd: 5, cost: 15, r: 4, delay: 1.0, dmg: 26, fx: 'mine' },
      { name: 'C0: Explosión masiva', t: 'area', at: 'aim', dist: 14, cd: 3, cost: 0, r: 13, delay: 1.6, dmg: 70, eff: { knock: { dist: 10, dir: 'away' } }, fx: 'c0' }
    ] },
    sasori: { name: 'Sasori', hp: 110, sp: 6.8, k: [
      { name: 'Hoja de marioneta', t: 'melee', cd: 0.6, cost: 0, dmg: 13, range: 4, arc: 0.8, fx: 'slashGrey' },
      { name: 'Cola venenosa', t: 'proj', cd: 6, cost: 20, dmg: 12, speed: 38, r: 0.5, life: 0.85, fx: 'poison', eff: { poison: { t: 5, dps: 4 } } },
      { name: 'Hilos de chakra', t: 'ray', cd: 9, cost: 25, dmg: 5, range: 28, w: 1.6, eff: { knock: { dist: 12, dir: 'toward' }, stun: 1.0 }, fx: 'threads' },
      { name: 'Hyakki no Soen', t: 'proj', cd: 3, cost: 0, cnt: 14, spread: 1.1, dmg: 12, speed: 40, r: 0.5, life: 0.75, fx: 'puppet' }
    ] },
    hidan: { name: 'Hidan', hp: 115, sp: 7.0, k: [
      { name: 'Guadaña', t: 'melee', cd: 1.1, cost: 0, dmg: 18, range: 4.6, arc: 1.0, fx: 'scythe' },
      { name: 'Guadaña voladora', t: 'proj', cd: 7, cost: 20, dmg: 22, speed: 32, r: 0.8, life: 0.9, fx: 'scytheThrow', eff: { slow: { t: 1.5, m: 0.6 } } },
      { name: 'Bendición de Jashin', t: 'self', cd: 12, cost: 25, heal: 25, shield: { t: 4, red: 0.5 }, fx: 'jashin' },
      { name: 'Ritual de Jashin', t: 'area', at: 'self', cd: 3, cost: 0, r: 8, delay: 0.3, dmg: 0, dur: 5, tick: 6, slow: 0.6, healOwner: 4, fx: 'ritual' }
    ] },
    kakuzu: { name: 'Kakuzu', hp: 125, sp: 6.5, k: [
      { name: 'Puño de hilos', t: 'melee', cd: 0.8, cost: 0, dmg: 15, range: 3.9, arc: 0.8, fx: 'punch' },
      { name: 'Raiton: Gian', t: 'ray', cd: 6, cost: 20, dmg: 24, range: 34, w: 1.3, pierce: true, fx: 'lightning' },
      { name: 'Katon: Zukokku', t: 'proj', cd: 7, cost: 25, dmg: 0, speed: 26, r: 1.0, life: 1.1, fx: 'fireball2',
        boom: { r: 3.6, dmg: 16, eff: { burn: { t: 3, dps: 5 } } } },
      { name: 'Cinco corazones', t: 'proj', cd: 3, cost: 0, cnt: 3, spread: 0.55, dmg: 0, speed: 28, r: 1.2, life: 1.1, fx: 'fireball2',
        boom: { r: 3.8, dmg: 26, eff: { burn: { t: 3, dps: 4 } } } }
    ] },
    zetsu: { name: 'Zetsu', hp: 90, sp: 8.5, k: [
      { name: 'Zarpazo', t: 'melee', cd: 0.5, cost: 0, dmg: 11, range: 3.6, arc: 0.9, fx: 'claw' },
      { name: 'Esporas', t: 'area', at: 'aim', dist: 14, cd: 8, cost: 20, r: 5, delay: 0.3, dmg: 0, dur: 4, tick: 4, slow: 0.7, fx: 'spores' },
      { name: 'Camuflaje', t: 'self', cd: 10, cost: 25, invis: 3, speed: { t: 3, m: 1.5 }, fx: 'burrow' },
      { name: 'Planta carnívora', t: 'area', at: 'self', cd: 3, cost: 0, r: 9, delay: 0.6, dmg: 35, eff: { root: 2.5 }, fx: 'flytrap' }
    ] },
    tobi: { name: 'Tobi', hp: 105, sp: 7.8, k: [
      { name: 'Gunbai', t: 'melee', cd: 0.8, cost: 0, dmg: 14, range: 4.2, arc: 0.85, fx: 'gunbai' },
      { name: 'Kamui: intangible', t: 'self', cd: 9, cost: 25, invuln: 1.6, fx: 'phase' },
      { name: 'Kamui: salto', t: 'self', cd: 6, cost: 20, blink: 16, fx: 'blink' },
      { name: 'Kamui: vórtice', t: 'area', at: 'aim', dist: 12, cd: 3, cost: 0, r: 9, delay: 0.6, dmg: 40, eff: { stun: 0.8 }, dur: 2, pull: 18, fx: 'vortex' }
    ] }
  };

  return { CH };
});
