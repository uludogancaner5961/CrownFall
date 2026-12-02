// 50 kartın tamamı veri olarak burada. Motor (sim.js) bu alanları yorumlar.
// hp,dmg,hit(sn),spd(kare/sn),rng,air,ha(havaya vurur),bo(sadece bina),sp(alan),r,mass,
// kami,charge,shield,ramp,ds(ölünce doğurur),dsl,bomb,land,life,spawn,gen,minRng,hitSlow
(function (root, isNode) {
const SK = { hp: 32, dmg: 32, hit: 1, spd: 1.9, r: .35, v: 'skeleton' };
const T = (n, c, rar, cat, em, u, x) => Object.assign({ n, c, t: 'troop', rar, cat, em, u: [].concat(u) }, x);
const B = (n, c, rar, em, u) => ({ n, c, t: 'building', rar, cat: 'Bina', em, u: [u] });
const S = (n, c, rar, em, x) => Object.assign({ n, c, t: 'spell', rar, cat: 'Büyü', em }, x);
const C = {
  // BÜYÜLER
  fireball: S('Alev Topu', 4, 'rare', '', { r: 2.5, dmg: 325, kb: 1.2, air: 1 }),
  zap: S('Çarpma', 2, 'common', '', { r: 2.5, dmg: 100, st: .5, air: 1 }),
  log: S('Tomruk', 2, 'legendary', '', { log: 1, r: 1.3, dmg: 240, kb: 1.8, dur: 2.4, vy: 4.5 }),
  poison: S('Zehir', 4, 'epic', '', { r: 3.5, dur: 8, dps: 55, air: 1, zone: 1 }),
  rocket: S('Roket', 6, 'rare', '', { r: 2, dmg: 700, kb: .8, air: 1 }),
  tornado: S('Kasırga', 3, 'epic', '', { r: 4, dur: 2.5, dps: 25, pull: 1, air: 1, zone: 1 }),
  lightning: S('Yıldırım', 6, 'epic', '', { r: 3.5, bolt: 3, dmg: 400, st: .5, air: 1 }),
  arrows: S('Oklar', 3, 'common', '', { r: 4, dmg: 120, air: 1 }),
  quake: S('Deprem', 3, 'rare', '', { r: 3.5, dur: 3, dps: 40, bld: 3, slow: 1, zone: 1 }),
  freeze: S('Buz Büyüsü', 4, 'epic', '', { r: 3, dmg: 30, fr: 4, air: 1 }),
  // HÜCUM
  hog: T('Domuz Binicisi', 4, 'rare', 'Hücum', '', { hp: 800, dmg: 140, hit: 1.4, spd: 2.6, bo: 1, r: .55, mass: 2 }),
  ramrider: T('Koç Binicisi', 5, 'legendary', 'Hücum', '', { hp: 1400, dmg: 150, hit: 1.2, spd: 2.2, bo: 1, r: .65, mass: 5, hitSlow: 1 }),
  graveyard: S('Mezarlık', 5, 'legendary', '', { cat: 'Hücum', r: 3.5, dur: 10, zone: 1, spawn: { spec: SK, every: .5 } }),
  miner: T('Madenci', 3, 'legendary', 'Hücum', '', { hp: 950, dmg: 160, hit: 1.2, spd: 1.8, r: .5 }, { any: 1 }),
  balloon: T('Balon', 5, 'epic', 'Hücum', '', { hp: 1100, dmg: 400, hit: 3, spd: 1.2, air: 1, bo: 1, r: .6, bomb: { r: 2, dmg: 150 } }),
  giant: T('Dev', 5, 'rare', 'Hücum', '', { hp: 2100, dmg: 130, hit: 1.5, spd: .9, bo: 1, r: .75, mass: 8 }),
  golem: T('Golem', 8, 'epic', 'Hücum', '', { hp: 3600, dmg: 200, hit: 2.5, spd: .8, bo: 1, r: .9, mass: 12,
    ds: { n: 2, spec: { hp: 550, dmg: 60, hit: 2.5, spd: .9, bo: 1, r: .6, mass: 4, v: 'golemite' } } }),
  lavahound: T('Lav Tazısı', 7, 'legendary', 'Hücum', '', { hp: 3200, dmg: 45, hit: 1.3, spd: .9, air: 1, bo: 1, r: .8, mass: 6,
    ds: { n: 6, spec: { hp: 170, dmg: 45, hit: 1.3, spd: 1.8, air: 1, ha: 1, r: .35, v: 'pup' } } }),
  mortar: B('Havan', 4, 'common', '', { hp: 700, dmg: 120, sp: 1.5, hit: 4, rng: 11, minRng: 3.5, life: 30, r: .9 }),
  xbow: B('X-Yayı', 6, 'epic', '', { hp: 800, dmg: 28, hit: .3, rng: 11, life: 30, r: .9 }),
  // SAVUNMA / TANK KATİLİ
  minipekka: T('Mini P.E.K.K.A', 4, 'rare', 'Savunma', '', { hp: 760, dmg: 340, hit: 1.6, spd: 1.8, r: .5, mass: 3 }),
  pekka: T('P.E.K.K.A', 7, 'epic', 'Savunma', '', { hp: 3200, dmg: 640, hit: 1.8, spd: .9, r: .75, mass: 8 }),
  ghost: T('Kraliyet Hayaleti', 3, 'legendary', 'Savunma', '', { hp: 1000, dmg: 100, sp: 1.2, hit: 1.8, spd: 1.8, r: .5 }),
  darkprince: T('Kara Prens', 4, 'epic', 'Savunma', '', { hp: 900, shield: 230, dmg: 180, sp: 1.4, hit: 1.3, spd: 1.7, r: .55, mass: 3 }),
  prince: T('Prens', 5, 'epic', 'Savunma', '', { hp: 1200, dmg: 260, hit: 1.4, spd: 1.2, charge: 1, r: .6, mass: 4 }),
  skarmy: T('İskelet Ordusu', 3, 'epic', 'Savunma', '', Object.assign({ n: 12 }, SK)),
  guards: T('Muhafızlar', 3, 'epic', 'Savunma', '', { n: 3, hp: 110, shield: 100, dmg: 65, hit: 1.1, spd: 1.2, rng: 1.5, r: .4 }),
  goblins: T('Goblin Çetesi', 3, 'common', 'Savunma', '', [
    { n: 3, hp: 90, dmg: 55, hit: .9, spd: 2.4, r: .38, v: 'goblin' },
    { n: 3, hp: 70, dmg: 45, hit: 1.1, spd: 1.5, rng: 4.5, ha: 1, r: .36, v: 'spear' }]),
  infernodragon: T('İnferno Ejderhası', 4, 'legendary', 'Savunma', '', { hp: 950, dmg: 14, ramp: [14, 30, 70], hit: .4, rng: 3.2, spd: 1.8, air: 1, ha: 1, r: .55 }),
  minions: T('Minyonlar', 3, 'common', 'Savunma', '', { n: 3, hp: 100, dmg: 42, hit: 1, spd: 1.8, air: 1, ha: 1, r: .38 }),
  // MENZİLLİ DESTEK
  musketeer: T('Silahşor', 4, 'rare', 'Destek', '', { hp: 340, dmg: 105, hit: 1, spd: 1.2, rng: 5.5, ha: 1, r: .45 }),
  wizard: T('Büyücü', 5, 'rare', 'Destek', '', { hp: 340, dmg: 135, hit: 1.4, spd: 1.2, rng: 5, ha: 1, sp: 1.5, r: .45 }),
  executioner: T('Cellat', 5, 'epic', 'Destek', '', { hp: 900, dmg: 100, sp: 1.3, hit: 2.4, rng: 4.5, ha: 1, spd: 1.2, r: .55, mass: 3 }),
  hunter: T('Avcı', 4, 'epic', 'Destek', '', { hp: 700, dmg: 170, hit: 1.8, rng: 3.5, ha: 1, sp: .8, spd: 1.2, r: .55 }),
  flyingmachine: T('Uçan Makine', 4, 'rare', 'Destek', '', { hp: 290, dmg: 90, hit: 1.1, rng: 4.5, ha: 1, air: 1, spd: 1.8, r: .5 }),
  electrospirit: T('Elektro Ruh', 1, 'common', 'Destek', '', { hp: 200, dmg: 1, hit: 1, spd: 2.2, r: .4, kami: { r: 1.6, dmg: 60, st: .5 } }),
  icespirit: T('Buz Ruhu', 1, 'common', 'Destek', '', { hp: 200, dmg: 1, hit: 1, spd: 2.2, r: .4, kami: { r: 1.6, dmg: 45, fr: 1.2 } }),
  skeletons: T('İskeletler', 1, 'common', 'Destek', '', Object.assign({ n: 3 }, SK)),
  icegolem: T('Buz Golemi', 2, 'rare', 'Destek', '', { hp: 1000, dmg: 50, hit: 2.5, spd: .9, bo: 1, r: .65, mass: 6, dsl: { r: 2.5, sl: 2 } }),
  firecracker: T('Ateş Okçusu', 3, 'rare', 'Destek', '', { hp: 150, dmg: 65, hit: 2.5, rng: 6, ha: 1, sp: 1, spd: 1.2, r: .45 }),
  // BİNALAR VE ÖZEL
  tesla: B('Tesla', 4, 'common', '', { hp: 700, dmg: 95, hit: .9, rng: 5.5, ha: 1, life: 30, r: .9 }),
  cannon: B('Top', 3, 'common', '', { hp: 650, dmg: 85, hit: .8, rng: 5.5, life: 30, r: .9 }),
  infernotower: B('Cehennem Kulesi', 5, 'rare', '', { hp: 800, dmg: 18, ramp: [18, 40, 90], hit: .4, rng: 6.5, ha: 1, life: 30, r: .9 }),
  tombstone: B('Mezar Taşı', 3, 'rare', '', { hp: 500, life: 30, spawn: { spec: SK, every: 3.5 }, r: .9 }),
  collector: B('İksir Toplayıcısı', 6, 'rare', '', { hp: 700, life: 70, gen: 9, r: .9 }),
  goldenknight: T('Altın Şövalye', 4, 'legendary', 'Özel', '', { hp: 1100, dmg: 150, hit: 1.1, spd: 1.8, r: .55, mass: 3 }),
  skeletonking: T('İskelet Kral', 4, 'legendary', 'Özel', '', { hp: 2000, dmg: 150, hit: 1.6, sp: 1.2, spd: 1.2, r: .7, mass: 5 }),
  mightyminer: T('Güçlü Madenci', 4, 'legendary', 'Özel', '', { hp: 1500, dmg: 80, ramp: [80, 160, 300], hit: 1, spd: 1.5, r: .6, mass: 4 }),
  littleprince: T('Küçük Prens', 3, 'legendary', 'Özel', '', { hp: 700, dmg: 90, hit: .9, rng: 5, ha: 1, spd: 1.2, r: .5 }),
  megaknight: T('Mega Şövalye', 7, 'legendary', 'Özel', '', { hp: 2200, dmg: 220, sp: 1.6, hit: 1.7, spd: 1.2, r: .7, mass: 8, land: { r: 2.5, dmg: 200 } }),
};
for (const k in C) { const c = C[k]; c.key = k; delete c.em; if (c.u) for (const s of c.u) { s.v = s.v || k; delete s.em; } }
if (isNode) module.exports = C; else root.CARDS = C;
})(typeof window !== 'undefined' ? window : global, typeof module !== 'undefined');
