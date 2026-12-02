// CrownFall – Canvas 2D vektör çizimleri (emoji yok). Birimler, binalar, kuleler, büyüler ve kart resimleri.
const Sprites = (() => {
const TAU = Math.PI * 2;
// v -> [tip, gövde rengi, vurgu rengi, silah]   tip: h insan, k iskelet, g goblin, b hayvan, a uçan, m makine, l balon, s ruh, r taş, B bina
const D = {
  miner: ['h', '#8a6a3a', '#f2c542', 'pick'], giant: ['h', '#c98a5a', '#7a4a2a', 'fist'], minipekka: ['h', '#47568a', '#43e0f0', 'sword'],
  pekka: ['h', '#394a82', '#43e0f0', 'sword'], ghost: ['h', '#b9c6ee', '#ffffff', 'sword'], darkprince: ['h', '#3e2a5c', '#a35de0', 'shield'],
  prince: ['h', '#d6a21a', '#c0392b', 'spear'], musketeer: ['h', '#8e5aa0', '#d9b36c', 'gun'], hunter: ['h', '#5a7a30', '#d9b36c', 'gun'],
  wizard: ['h', '#c0392b', '#ffd75a', 'staff'], executioner: ['h', '#6b2a2a', '#c9c9c9', 'axe'], firecracker: ['h', '#e0603a', '#ffd75a', 'gun'],
  goldenknight: ['h', '#d4af37', '#ffffff', 'sword'], mightyminer: ['h', '#6e6e78', '#f2c542', 'hammer'], littleprince: ['h', '#4a90d9', '#ffd75a', 'sword'],
  megaknight: ['h', '#5a6074', '#c0392b', 'hammer'], skeleton: ['k', '#efe8d0', '#999', 'sword'], guards: ['k', '#e8e0c8', '#c0a020', 'shield'],
  skeletonking: ['k', '#e8dfc2', '#e6b800', 'sword'], goblin: ['g', '#5aa83a', '#8a5a2a', 'sword'], spear: ['g', '#6fb84a', '#8a5a2a', 'spear'],
  hog: ['b', '#a8683c', '#f2c14e'], ramrider: ['b', '#8a8d96', '#c0392b'], minions: ['a', '#4a6fd0', '#a9c2ff'], infernodragon: ['a', '#d35400', '#ffd75a'],
  lavahound: ['a', '#8e2a22', '#ffb347'], pup: ['a', '#d9382c', '#ffb347'], flyingmachine: ['m', '#8a8f9a', '#e0c040'], balloon: ['l', '#d9d9e8', '#444'],
  electrospirit: ['s', '#3a9cff', '#fff35a'], icespirit: ['s', '#8fe3ff', '#ffffff'], golem: ['r', '#7d8089', '#4fe0d0'], golemite: ['r', '#8a8d96', '#4fe0d0'],
  icegolem: ['r', '#a9e4ff', '#ffffff'], cannon: ['B'], tesla: ['B'], infernotower: ['B'], tombstone: ['B'], collector: ['B'], mortar: ['B'], xbow: ['B']
};
const P = (g, f) => { g.beginPath(); f(); };
const circ = (g, x, y, r, fill, stroke) => { g.beginPath(); g.arc(x, y, r, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.stroke(); } };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const grad = (g, x, y, r, c1, c2) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c1); q.addColorStop(1, c2); return q; };

function weapon(g, w, u, acc, sw, ph, col) {
  g.save(); g.translate(.72 * u, .15 * u); g.rotate(sw ? 1.0 : -.3 + ph * .15); g.lineCap = 'round'; g.lineWidth = Math.max(2, u * .13);
  if (w === 'sword') { g.strokeStyle = '#dfe6ee'; P(g, () => { g.moveTo(0, 0); g.lineTo(0, -1.15 * u); }); g.stroke(); g.strokeStyle = acc; P(g, () => { g.moveTo(-.25 * u, -.1 * u); g.lineTo(.25 * u, -.1 * u); }); g.stroke(); }
  else if (w === 'spear') { g.strokeStyle = '#8a5a2a'; P(g, () => { g.moveTo(0, .4 * u); g.lineTo(0, -1.5 * u); }); g.stroke(); g.fillStyle = '#e6edf5'; P(g, () => { g.moveTo(0, -1.9 * u); g.lineTo(-.18 * u, -1.45 * u); g.lineTo(.18 * u, -1.45 * u); }); g.fill(); }
  else if (w === 'hammer' || w === 'club') { g.strokeStyle = '#7a4a22'; P(g, () => { g.moveTo(0, .2 * u); g.lineTo(0, -1.1 * u); }); g.stroke(); g.fillStyle = w === 'hammer' ? '#9aa3b0' : '#8a5a2a'; rr(g, -.35 * u, -1.5 * u, .7 * u, .5 * u, .1 * u); g.fill(); g.fillStyle = acc; g.fillRect(-.35 * u, -1.28 * u, .7 * u, .08 * u); }
  else if (w === 'axe') { g.strokeStyle = '#7a4a22'; P(g, () => { g.moveTo(0, .3 * u); g.lineTo(0, -1.3 * u); }); g.stroke(); g.fillStyle = '#cfd6de'; P(g, () => { g.moveTo(0, -1.3 * u); g.quadraticCurveTo(.7 * u, -1.35 * u, .55 * u, -.65 * u); g.lineTo(0, -.85 * u); }); g.fill(); }
  else if (w === 'pick') { g.strokeStyle = '#7a4a22'; P(g, () => { g.moveTo(0, .3 * u); g.lineTo(0, -1.2 * u); }); g.stroke(); g.strokeStyle = '#cfd6de'; P(g, () => { g.arc(0, -1.2 * u, .5 * u, Math.PI * 1.1, Math.PI * 1.9); }); g.stroke(); }
  else if (w === 'staff') { g.strokeStyle = '#6b4a2a'; P(g, () => { g.moveTo(0, .5 * u); g.lineTo(0, -1.4 * u); }); g.stroke(); circ(g, 0, -1.5 * u, .24 * u, grad(g, 0, -1.5 * u, .3 * u, '#fff', acc)); }
  else if (w === 'gun') { g.rotate(-1.2); g.fillStyle = '#3a3a44'; rr(g, -.12 * u, -.25 * u, 1.1 * u, .26 * u, .05 * u); g.fill(); g.fillStyle = '#8a5a2a'; g.fillRect(-.3 * u, -.22 * u, .25 * u, .2 * u); }
  g.restore();
  if (w === 'shield') { circ(g, -.7 * u, .25 * u, .42 * u, '#aab3c0', '#333'); circ(g, -.7 * u, .25 * u, .26 * u, col); }
  if (w === 'fist') { circ(g, .85 * u, .25 * u + (sw ? .3 * u : 0), .3 * u, '#e0a878'); circ(g, -.85 * u, .25 * u, .3 * u, '#e0a878'); }
}
function human(g, d, u, col, t, ak, id, key) {
  const [, body, acc, w] = d, ph = Math.sin(t * 10 + id);
  g.fillStyle = col; P(g, () => { g.moveTo(-.6 * u, -.2 * u); g.lineTo(.6 * u, -.2 * u); g.lineTo(.85 * u, .9 * u + ph * .05 * u); g.lineTo(-.85 * u, .9 * u - ph * .05 * u); g.closePath(); }); g.fill();
  g.fillStyle = '#3a2a1a'; g.fillRect(-.4 * u, .55 * u + ph * .16 * u, .3 * u, .4 * u); g.fillRect(.1 * u, .55 * u - ph * .16 * u, .3 * u, .4 * u);
  g.fillStyle = body; rr(g, -.5 * u, -.35 * u, u, .95 * u, .25 * u); g.fill(); g.fillStyle = acc; g.fillRect(-.5 * u, .22 * u, u, .13 * u);
  g.fillStyle = col; circ(g, -.55 * u, -.2 * u, .22 * u, col); circ(g, .55 * u, -.2 * u, .22 * u, col);
  circ(g, 0, -.75 * u, .42 * u, key === 'ghost' ? '#e8f0ff' : '#f0c9a0');
  if (w === 'staff') { g.fillStyle = body; P(g, () => { g.moveTo(0, -1.8 * u); g.lineTo(-.55 * u, -.9 * u); g.lineTo(.55 * u, -.9 * u); }); g.fill(); g.fillStyle = acc; g.fillRect(-.5 * u, -1 * u, u, .1 * u); }
  else if (w === 'gun') { g.fillStyle = body; rr(g, -.55 * u, -1.1 * u, 1.1 * u, .22 * u, .1 * u); g.fill(); g.fillStyle = body; P(g, () => g.arc(0, -1.1 * u, .35 * u, Math.PI, 0)); g.fill(); }
  else { g.fillStyle = acc; P(g, () => g.arc(0, -.82 * u, .45 * u, Math.PI, 0)); g.fill(); if (key === 'megaknight' || key === 'pekka') { g.fillStyle = '#eee'; P(g, () => { g.moveTo(-.4 * u, -1 * u); g.lineTo(-.7 * u, -1.5 * u); g.lineTo(-.2 * u, -1.1 * u); }); g.fill(); P(g, () => { g.moveTo(.4 * u, -1 * u); g.lineTo(.7 * u, -1.5 * u); g.lineTo(.2 * u, -1.1 * u); }); g.fill(); } }
  g.fillStyle = key === 'minipekka' || key === 'pekka' ? '#43e0f0' : '#222'; g.fillRect(-.2 * u, -.7 * u, .12 * u, .1 * u); g.fillRect(.08 * u, -.7 * u, .12 * u, .1 * u);
  weapon(g, w, u, acc, ak, ph, col);
}
function skel(g, d, u, col, t, ak, id, key) {
  const ph = Math.sin(t * 11 + id), [, body, acc, w] = d;
  g.strokeStyle = body; g.lineWidth = Math.max(2, u * .14); g.lineCap = 'round';
  P(g, () => { g.moveTo(-.2 * u, .4 * u); g.lineTo(-.25 * u, .95 * u + ph * .12 * u); g.moveTo(.2 * u, .4 * u); g.lineTo(.25 * u, .95 * u - ph * .12 * u); }); g.stroke();
  g.fillStyle = col; rr(g, -.45 * u, -.3 * u, .9 * u, .75 * u, .2 * u); g.fill(); g.strokeStyle = body; g.lineWidth = Math.max(1, u * .08);
  for (let i = 0; i < 3; i++) P(g, () => { g.moveTo(-.3 * u, (-.1 + i * .2) * u); g.lineTo(.3 * u, (-.1 + i * .2) * u); }); g.stroke();
  circ(g, 0, -.65 * u, .42 * u, body); g.fillStyle = '#222'; circ(g, -.17 * u, -.68 * u, .1 * u, '#222'); circ(g, .17 * u, -.68 * u, .1 * u, '#222'); g.fillRect(-.12 * u, -.4 * u, .24 * u, .07 * u);
  if (key === 'skeletonking') { g.fillStyle = acc; P(g, () => { g.moveTo(-.4 * u, -.95 * u); g.lineTo(-.4 * u, -1.4 * u); g.lineTo(-.2 * u, -1.15 * u); g.lineTo(0, -1.5 * u); g.lineTo(.2 * u, -1.15 * u); g.lineTo(.4 * u, -1.4 * u); g.lineTo(.4 * u, -.95 * u); }); g.fill(); }
  weapon(g, w, u * .9, acc, ak, ph, col);
}
function gob(g, d, u, col, t, ak, id) {
  const ph = Math.sin(t * 12 + id), [, body, acc, w] = d;
  g.fillStyle = '#6b4a2a'; g.fillRect(-.3 * u, .5 * u + ph * .14 * u, .25 * u, .4 * u); g.fillRect(.05 * u, .5 * u - ph * .14 * u, .25 * u, .4 * u);
  g.fillStyle = acc; rr(g, -.4 * u, -.2 * u, .8 * u, .8 * u, .2 * u); g.fill(); g.fillStyle = col; g.fillRect(-.4 * u, .1 * u, .8 * u, .15 * u);
  P(g, () => { g.moveTo(-.4 * u, -.7 * u); g.lineTo(-.95 * u, -.9 * u); g.lineTo(-.4 * u, -.45 * u); g.moveTo(.4 * u, -.7 * u); g.lineTo(.95 * u, -.9 * u); g.lineTo(.4 * u, -.45 * u); }); g.fillStyle = body; g.fill();
  circ(g, 0, -.65 * u, .5 * u, body); g.fillStyle = '#ffec6a'; circ(g, -.2 * u, -.7 * u, .12 * u, '#ffec6a'); circ(g, .2 * u, -.7 * u, .12 * u, '#ffec6a'); g.fillStyle = '#fff'; g.fillRect(-.2 * u, -.4 * u, .1 * u, .1 * u); g.fillRect(.1 * u, -.4 * u, .1 * u, .1 * u);
  weapon(g, w, u * .85, '#aaa', ak, ph, col);
}
function beast(g, d, u, col, t, ak, id, key) {
  const [, body, acc] = d, ph = Math.sin(t * 14 + id);
  g.fillStyle = '#3a2a1a'; for (const sx of [-.55, -.2, .2, .55]) g.fillRect(sx * u - .08 * u, .7 * u + ph * .12 * u * (sx > 0 ? 1 : -1), .17 * u, .35 * u);
  g.fillStyle = body; g.beginPath(); g.ellipse(0, .15 * u, .85 * u, .75 * u, 0, 0, TAU); g.fill();
  g.fillStyle = col; rr(g, -.55 * u, -.15 * u, 1.1 * u, .35 * u, .12 * u); g.fill();
  if (key === 'hog') { circ(g, 0, .85 * u, .45 * u, '#b27a4c'); g.fillStyle = '#f0a0a0'; g.beginPath(); g.ellipse(0, 1.05 * u, .3 * u, .2 * u, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.fillRect(-.28 * u, .98 * u, .1 * u, .25 * u); g.fillRect(.18 * u, .98 * u, .1 * u, .25 * u); circ(g, -.2 * u, .75 * u, .07 * u, '#111'); circ(g, .2 * u, .75 * u, .07 * u, '#111');
    circ(g, 0, -.5 * u, .38 * u, '#f0c9a0'); g.fillStyle = acc; P(g, () => g.arc(0, -.56 * u, .4 * u, Math.PI, 0)); g.fill(); g.strokeStyle = '#9aa3b0'; g.lineWidth = Math.max(2, u * .15); P(g, () => { g.moveTo(.45 * u, -.1 * u); g.lineTo(.9 * u, ak ? -.9 * u : -.6 * u); }); g.stroke(); circ(g, .9 * u, ak ? -.9 * u : -.6 * u, .22 * u, '#8a5a2a'); }
  else { circ(g, 0, .85 * u, .5 * u, '#9a9da6'); g.strokeStyle = '#e8e0c8'; g.lineWidth = Math.max(2, u * .14); P(g, () => { g.arc(-.45 * u, .75 * u, .35 * u, Math.PI * .9, Math.PI * 1.9); }); g.stroke(); P(g, () => { g.arc(.45 * u, .75 * u, .35 * u, Math.PI * 1.1, Math.PI * 2.1); }); g.stroke(); circ(g, -.2 * u, .85 * u, .06 * u, '#111'); circ(g, .2 * u, .85 * u, .06 * u, '#111');
    circ(g, 0, -.5 * u, .38 * u, '#f0c9a0'); g.fillStyle = acc; P(g, () => g.arc(0, -.56 * u, .4 * u, Math.PI, 0)); g.fill(); }
}
function air(g, d, u, col, t, ak, id, key) {
  const [, body, acc] = d, fl = Math.sin(t * 18 + id), big = key === 'lavahound' || key === 'infernodragon';
  g.fillStyle = body; for (const s of [-1, 1]) { g.save(); g.translate(s * .5 * u, 0); g.rotate(s * (.5 + fl * .45)); g.beginPath(); g.ellipse(s * .6 * u, -.1 * u, (big ? 1.1 : .7) * u, .38 * u, 0, 0, TAU); g.fill(); g.restore(); }
  g.fillStyle = col; g.beginPath(); g.ellipse(0, .1 * u, .6 * u, .75 * u, 0, 0, TAU); g.fill(); g.fillStyle = body; g.beginPath(); g.ellipse(0, .1 * u, .5 * u, .65 * u, 0, 0, TAU); g.fill();
  circ(g, 0, -.45 * u, .42 * u, body); g.fillStyle = '#fff'; circ(g, -.17 * u, -.5 * u, .12 * u, '#fff'); circ(g, .17 * u, -.5 * u, .12 * u, '#fff'); circ(g, -.17 * u, -.5 * u, .05 * u, '#111'); circ(g, .17 * u, -.5 * u, .05 * u, '#111');
  if (key === 'minions' || key === 'pup') { g.fillStyle = acc; P(g, () => { g.moveTo(-.12 * u, -.25 * u); g.lineTo(0, -.1 * u); g.lineTo(.12 * u, -.25 * u); }); g.fill(); }
  else { g.fillStyle = ak ? '#fff176' : acc; P(g, () => { g.moveTo(-.2 * u, -.75 * u); g.lineTo(0, (ak ? -1.5 : -1.15) * u); g.lineTo(.2 * u, -.75 * u); }); g.fill(); }
}
function machine(g, d, u, col, t) {
  g.fillStyle = '#555'; g.beginPath(); g.ellipse(0, .3 * u, .9 * u, .6 * u, 0, 0, TAU); g.fill(); g.fillStyle = d[1]; g.beginPath(); g.ellipse(0, .1 * u, .8 * u, .6 * u, 0, 0, TAU); g.fill(); g.fillStyle = col; g.fillRect(-.8 * u, -.05 * u, 1.6 * u, .2 * u);
  circ(g, 0, -.15 * u, .3 * u, '#9fd8ff', '#333'); g.fillStyle = '#222'; rr(g, -.12 * u, .35 * u, .24 * u, .6 * u, .06 * u); g.fill();
  g.strokeStyle = d[2]; g.lineWidth = Math.max(2, u * .12); const a = t * 30; P(g, () => { g.moveTo(Math.cos(a) * u * 1.2, -.55 * u + Math.sin(a) * .3 * u); g.lineTo(-Math.cos(a) * u * 1.2, -.55 * u - Math.sin(a) * .3 * u); }); g.stroke(); circ(g, 0, -.55 * u, .12 * u, '#333');
}
function balloon(g, d, u, col, t, ak, id) {
  const sw = Math.sin(t * 3 + id) * .05 * u; g.strokeStyle = '#6b4a2a'; g.lineWidth = 2; P(g, () => { g.moveTo(-.4 * u, .3 * u); g.lineTo(-.25 * u, 1 * u); g.moveTo(.4 * u, .3 * u); g.lineTo(.25 * u, 1 * u); }); g.stroke();
  g.fillStyle = '#6b4a2a'; rr(g, -.4 * u, .95 * u, .8 * u, .5 * u, .1 * u); g.fill(); circ(g, 0, 1 * u, .25 * u, '#222'); g.fillStyle = '#eee'; g.fillRect(-.08 * u, .95 * u, .06 * u, .08 * u); g.fillRect(.04 * u, .95 * u, .06 * u, .08 * u);
  g.save(); g.translate(sw, 0); g.beginPath(); g.ellipse(0, -.5 * u, .95 * u, 1.15 * u, 0, 0, TAU); g.fillStyle = col; g.fill();
  g.save(); g.clip(); g.fillStyle = '#e8e8f0'; for (const x of [-.55, .05]) g.fillRect(x * u, -2 * u, .35 * u, 3 * u); g.restore();
  g.strokeStyle = '#222'; g.lineWidth = 2; g.stroke(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-.35 * u, -.9 * u, .2 * u, .35 * u, .5, 0, TAU); g.fill(); g.restore();
}
function spirit(g, d, u, col, t, ak, id, key) {
  const b = 1 + Math.sin(t * 8 + id) * .07; g.save(); g.scale(b, 1 / b); g.fillStyle = grad(g, 0, 0, 1.3 * u, '#ffffffaa', 'transparent'); circ(g, 0, 0, 1.3 * u, g.fillStyle);
  circ(g, 0, 0, .85 * u, d[1], d[2]); g.restore();
  if (key === 'icespirit') { g.strokeStyle = '#fff'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + t; P(g, () => { g.moveTo(Math.cos(a) * .85 * u, Math.sin(a) * .85 * u); g.lineTo(Math.cos(a) * 1.25 * u, Math.sin(a) * 1.25 * u); }); g.stroke(); } }
  else { g.strokeStyle = d[2]; g.lineWidth = 2; P(g, () => { g.moveTo(-.5 * u, -.2 * u); g.lineTo(-.15 * u, .1 * u); g.lineTo(-.3 * u, .1 * u); g.lineTo(.1 * u, .5 * u); }); g.stroke(); }
  circ(g, -.28 * u, -.15 * u, .13 * u, '#fff'); circ(g, .28 * u, -.15 * u, .13 * u, '#fff'); circ(g, -.28 * u, -.13 * u, .06 * u, '#111'); circ(g, .28 * u, -.13 * u, .06 * u, '#111'); g.fillStyle = '#222'; g.fillRect(-.15 * u, .2 * u, .3 * u, .08 * u);
}
function rock(g, d, u, col, t, ak, id) {
  const ph = Math.sin(t * 6 + id) * .06 * u; g.fillStyle = '#4a4d55'; g.fillRect(-.6 * u, .7 * u + ph, .4 * u, .45 * u); g.fillRect(.2 * u, .7 * u - ph, .4 * u, .45 * u);
  g.fillStyle = d[1]; rr(g, -.95 * u, -.55 * u, 1.9 * u, 1.45 * u, .3 * u); g.fill(); g.strokeStyle = '#0006'; g.lineWidth = 2; g.stroke();
  g.strokeStyle = d[2]; g.lineWidth = Math.max(2, u * .08); P(g, () => { g.moveTo(-.4 * u, -.3 * u); g.lineTo(-.15 * u, 0); g.lineTo(-.45 * u, .35 * u); g.moveTo(.45 * u, -.2 * u); g.lineTo(.2 * u, .15 * u); g.lineTo(.5 * u, .5 * u); }); g.stroke();
  circ(g, -1.05 * u, .3 * u + (ak ? .3 * u : 0), .38 * u, d[1], '#0006'); circ(g, 1.05 * u, .3 * u, .38 * u, d[1], '#0006');
  g.fillStyle = col; rr(g, -.6 * u, -.55 * u, 1.2 * u, .18 * u, .06 * u); g.fill(); rr(g, -.4 * u, -1.1 * u, .8 * u, .6 * u, .15 * u); g.fillStyle = d[1]; g.fill(); g.stroke(); circ(g, -.15 * u, -.8 * u, .09 * u, d[2]); circ(g, .15 * u, -.8 * u, .09 * u, d[2]);
}
function building(g, key, u, col, t, ak) {
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, .9 * u, 1.2 * u, .5 * u, 0, 0, TAU); g.fill();
  const stone = (x, y, w, h) => { g.fillStyle = '#8a8d98'; rr(g, x, y, w, h, u * .12); g.fill(); g.strokeStyle = '#555a66'; g.lineWidth = 2; g.stroke(); };
  if (key === 'cannon') { circ(g, 0, .45 * u, 1 * u, '#7a6a55', '#3a2a1a'); circ(g, -.75 * u, .75 * u, .35 * u, '#5a3a1a', '#222'); circ(g, .75 * u, .75 * u, .35 * u, '#5a3a1a', '#222'); g.save(); g.rotate(ak ? .04 : 0); g.fillStyle = '#2a2d34'; rr(g, -.32 * u, -.9 * u, .64 * u, 1.5 * u, .2 * u); g.fill(); g.fillStyle = col; g.fillRect(-.32 * u, -.2 * u, .64 * u, .15 * u); g.restore(); }
  else if (key === 'tesla') { stone(-.8 * u, .1 * u, 1.6 * u, .9 * u); g.fillStyle = '#3a3a44'; g.fillRect(-.12 * u, -.9 * u, .24 * u, 1.1 * u); circ(g, 0, -1 * u, .38 * u, grad(g, 0, -1 * u, .5 * u, '#fff', ak ? '#8ff' : '#3cf')); g.strokeStyle = '#9ff'; g.lineWidth = 2; for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2; P(g, () => { g.moveTo(0, -1 * u); g.lineTo(Math.cos(a) * .8 * u, -1 * u + Math.sin(a) * .8 * u); }); g.stroke(); } g.fillStyle = col; g.fillRect(-.8 * u, .1 * u, 1.6 * u, .15 * u); }
  else if (key === 'infernotower') { stone(-.7 * u, -.5 * u, 1.4 * u, 1.5 * u); for (let i = -1; i <= 1; i++) { g.fillStyle = '#8a8d98'; g.fillRect(i * .5 * u - .15 * u, -.8 * u, .3 * u, .3 * u); } g.fillStyle = col; g.fillRect(-.7 * u, 0, 1.4 * u, .15 * u); const f = 1 + Math.sin(t * 15) * .15; g.fillStyle = '#ff8a1a'; P(g, () => { g.moveTo(-.35 * u, -.8 * u); g.quadraticCurveTo(0, -1.9 * u * f, .35 * u, -.8 * u); }); g.fill(); g.fillStyle = '#ffe36a'; P(g, () => { g.moveTo(-.17 * u, -.8 * u); g.quadraticCurveTo(0, -1.4 * u * f, .17 * u, -.8 * u); }); g.fill(); }
  else if (key === 'tombstone') { g.fillStyle = '#5a4a3a'; g.beginPath(); g.ellipse(0, .85 * u, 1.1 * u, .4 * u, 0, 0, TAU); g.fill(); g.fillStyle = '#a4a8b4'; P(g, () => { g.moveTo(-.65 * u, .8 * u); g.lineTo(-.65 * u, -.3 * u); g.arc(0, -.3 * u, .65 * u, Math.PI, 0); g.lineTo(.65 * u, .8 * u); }); g.fill(); g.strokeStyle = '#555a66'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#6a6e7a'; g.fillRect(-.08 * u, -.6 * u, .16 * u, .7 * u); g.fillRect(-.3 * u, -.35 * u, .6 * u, .16 * u); g.fillStyle = col; g.fillRect(.5 * u, -.2 * u, .5 * u, .3 * u); }
  else if (key === 'collector') { stone(-.8 * u, .2 * u, 1.6 * u, .8 * u); g.fillStyle = '#c9d6e8'; rr(g, -.6 * u, -.8 * u, 1.2 * u, 1.2 * u, .5 * u); g.fill(); g.fillStyle = '#a24bd9'; rr(g, -.5 * u, -.2 * u + Math.sin(t * 3) * .05 * u, 1 * u, .55 * u, .25 * u); g.fill(); for (let i = 0; i < 3; i++) circ(g, (-.25 + i * .25) * u, (-.5 - ((t * 1.5 + i * .4) % 1) * .4) * u, .08 * u, '#f0b8ff'); g.fillStyle = col; g.fillRect(-.8 * u, .2 * u, 1.6 * u, .13 * u); }
  else if (key === 'mortar') { stone(-.9 * u, .1 * u, 1.8 * u, .9 * u); g.save(); g.rotate(-.2); g.fillStyle = '#2a2d34'; rr(g, -.45 * u, -.85 * u, .9 * u, 1.1 * u, .3 * u); g.fill(); g.fillStyle = '#4a4d56'; g.beginPath(); g.ellipse(0, -.85 * u, .45 * u, .18 * u, 0, 0, TAU); g.fill(); g.restore(); g.fillStyle = col; g.fillRect(-.9 * u, .1 * u, 1.8 * u, .13 * u); }
  else if (key === 'xbow') { g.fillStyle = '#7a5a30'; rr(g, -.8 * u, .1 * u, 1.6 * u, .9 * u, .12 * u); g.fill(); g.strokeStyle = '#3a2a10'; g.lineWidth = 3; g.stroke(); g.strokeStyle = '#5a3a1a'; g.lineWidth = Math.max(3, u * .15); P(g, () => { g.moveTo(-1.1 * u, -.5 * u); g.quadraticCurveTo(0, -1 * u, 1.1 * u, -.5 * u); }); g.stroke(); g.strokeStyle = '#ddd'; g.lineWidth = 1.5; P(g, () => { g.moveTo(-1.1 * u, -.5 * u); g.lineTo(0, ak ? .1 * u : -.1 * u); g.lineTo(1.1 * u, -.5 * u); }); g.stroke(); g.strokeStyle = '#c9c9c9'; g.lineWidth = 3; P(g, () => { g.moveTo(0, .3 * u); g.lineTo(0, -.9 * u); }); g.stroke(); g.fillStyle = col; g.fillRect(-.8 * u, .1 * u, 1.6 * u, .13 * u); }
}
// ---- ana çizim ----
function draw(g, v, x, y, R, o) {
  const d = D[v] || D.giant, u = R * 1.15; g.save(); g.translate(x, y); o = o || {}; const t = o.t || 0, col = o.col || '#3fa7ff', ak = o.ak ? 1 : 0, id = o.id || 0;
  if (v === 'ghost') g.globalAlpha *= .7;
  const k = d[0];
  if (k === 'h') human(g, d, u, col, t, ak, id, v); else if (k === 'k') skel(g, d, u, col, t, ak, id, v); else if (k === 'g') gob(g, d, u, col, t, ak, id);
  else if (k === 'b') beast(g, d, u, col, t, ak, id, v); else if (k === 'a') air(g, d, u, col, t, ak, id, v); else if (k === 'm') machine(g, d, u, col, t);
  else if (k === 'l') balloon(g, d, u, col, t, ak, id); else if (k === 's') spirit(g, d, u, col, t, ak, id, v); else if (k === 'r') rock(g, d, u, col, t, ak, id);
  else building(g, v, u, col, t, ak);
  g.restore();
}
function tower(g, x, y, s, col, king, active, t) {
  g.save(); g.translate(x, y); const h = s / 2;
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(0, h * .85, h * 1.05, h * .4, 0, 0, TAU); g.fill();
  g.fillStyle = '#9a9dab'; rr(g, -h * .85, -h * .6, h * 1.7, h * 1.5, h * .18); g.fill(); g.strokeStyle = '#4e5260'; g.lineWidth = 3; g.stroke();
  g.strokeStyle = '#5e6272'; g.lineWidth = 1.5; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const bx = -h * .85 + c * h * .425 + (r & 1) * h * .2; P(g, () => { g.rect(bx, -h * .6 + r * h * .375, h * .425, h * .375); }); g.stroke(); }
  g.fillStyle = col; rr(g, -h * .85, -h * .1, h * 1.7, h * .28, h * .06); g.fill();
  g.fillStyle = '#b4b7c4'; for (let i = 0; i < 4; i++) { g.fillRect(-h * .85 + i * h * .5, -h * .85, h * .36, h * .3); g.strokeRect(-h * .85 + i * h * .5, -h * .85, h * .36, h * .3); }
  g.fillStyle = '#2a2d3a'; rr(g, -h * .2, h * .3, h * .4, h * .6, h * .15); g.fill();
  if (king) { g.fillStyle = '#ffd23f'; g.strokeStyle = '#8a5a00'; g.lineWidth = 2; P(g, () => { g.moveTo(-h * .5, -h * .85); g.lineTo(-h * .55, -h * 1.5); g.lineTo(-h * .25, -h * 1.2); g.lineTo(0, -h * 1.6); g.lineTo(h * .25, -h * 1.2); g.lineTo(h * .55, -h * 1.5); g.lineTo(h * .5, -h * .85); g.closePath(); }); g.fill(); g.stroke(); circ(g, 0, -h * 1.1, h * .1, '#e0392f');
    if (!active) { g.fillStyle = 'rgba(0,0,0,.35)'; rr(g, -h * .85, -h * .6, h * 1.7, h * 1.5, h * .18); g.fill(); } }
  else { g.fillStyle = col; P(g, () => { g.moveTo(-h * .6, -h * .85); g.lineTo(0, -h * 1.55); g.lineTo(h * .6, -h * .85); g.closePath(); }); g.fill(); g.strokeStyle = '#0006'; g.stroke(); g.fillStyle = '#ffd23f'; circ(g, 0, -h * 1.0, h * .12, '#ffd23f'); }
  g.restore();
}
function rubble(g, x, y, s) { g.save(); g.translate(x, y); for (let i = 0; i < 7; i++) { const a = i * 2.4, r = s * .3 * (i % 3 + 1) / 3; g.fillStyle = i % 2 ? '#7c7f8b' : '#5f6370'; rr(g, Math.cos(a) * r - s * .12, Math.sin(a) * r * .6 - s * .08, s * .26, s * .18, 3); g.fill(); } g.restore(); }
// ---- büyü ikonları ----
function spell(g, key, x, y, s, t) {
  g.save(); g.translate(x, y); t = t || 0; const u = s / 2;
  if (key === 'fireball' || key === 'rocket') { g.rotate(key === 'rocket' ? -.6 : 0); if (key === 'rocket') { g.fillStyle = '#c9ced8'; rr(g, -.3 * u, -1 * u, .6 * u, 1.5 * u, .3 * u); g.fill(); g.fillStyle = '#d9382c'; P(g, () => { g.moveTo(-.3 * u, -.7 * u); g.quadraticCurveTo(0, -1.5 * u, .3 * u, -.7 * u); }); g.fill(); circ(g, 0, -.1 * u, .16 * u, '#6cf'); g.fillStyle = '#ff9a1a'; P(g, () => { g.moveTo(-.25 * u, .5 * u); g.lineTo(0, 1.3 * u + Math.sin(t * 30) * .1 * u); g.lineTo(.25 * u, .5 * u); }); g.fill(); }
    else { g.fillStyle = '#ff6a1a'; P(g, () => { g.moveTo(0, -1.3 * u); g.quadraticCurveTo(1.1 * u, -.3 * u, .8 * u, .5 * u); g.quadraticCurveTo(0, 1.2 * u, -.8 * u, .5 * u); g.quadraticCurveTo(-1.1 * u, -.3 * u, 0, -1.3 * u); }); g.fill(); g.fillStyle = '#ffc93a'; P(g, () => { g.moveTo(0, -.6 * u); g.quadraticCurveTo(.6 * u, .1 * u, .4 * u, .5 * u); g.quadraticCurveTo(0, .95 * u, -.4 * u, .5 * u); g.quadraticCurveTo(-.6 * u, .1 * u, 0, -.6 * u); }); g.fill(); circ(g, 0, .3 * u, .25 * u, '#fff6c0'); } }
  else if (key === 'zap' || key === 'lightning') { if (key === 'lightning') { circ(g, -.3 * u, -.9 * u, .5 * u, '#8a93a8'); circ(g, .3 * u, -.95 * u, .55 * u, '#9aa3b8'); circ(g, .8 * u, -.8 * u, .4 * u, '#8a93a8'); } g.fillStyle = '#ffe84a'; g.strokeStyle = '#a07a00'; g.lineWidth = 2; P(g, () => { g.moveTo(.3 * u, -1 * u); g.lineTo(-.5 * u, .1 * u); g.lineTo(-.05 * u, .1 * u); g.lineTo(-.35 * u, 1.2 * u); g.lineTo(.6 * u, -.2 * u); g.lineTo(.15 * u, -.2 * u); g.closePath(); }); g.fill(); g.stroke(); }
  else if (key === 'log') { g.rotate(-.5); g.fillStyle = '#9a6a38'; rr(g, -1.2 * u, -.4 * u, 2.4 * u, .8 * u, .35 * u); g.fill(); g.strokeStyle = '#5a3a1a'; g.lineWidth = 2; g.stroke(); circ(g, 1.15 * u, 0, .4 * u, '#c99a5a', '#5a3a1a'); circ(g, 1.15 * u, 0, .2 * u, '#a8783e', '#5a3a1a'); g.beginPath(); g.moveTo(-.6 * u, -.4 * u); g.lineTo(-.6 * u, .4 * u); g.moveTo(.2 * u, -.4 * u); g.lineTo(.2 * u, .4 * u); g.stroke(); }
  else if (key === 'poison') { g.fillStyle = '#7ae03a'; P(g, () => { g.moveTo(0, -1.2 * u); g.quadraticCurveTo(1 * u, .1 * u, .75 * u, .7 * u); g.quadraticCurveTo(0, 1.4 * u, -.75 * u, .7 * u); g.quadraticCurveTo(-1 * u, .1 * u, 0, -1.2 * u); }); g.fill(); g.strokeStyle = '#2a6a10'; g.lineWidth = 2; g.stroke(); circ(g, -.2 * u, .4 * u, .22 * u, '#d4ffa0'); circ(g, .25 * u, .1 * u, .15 * u, '#d4ffa0'); circ(g, .05 * u, .75 * u, .1 * u, '#d4ffa0'); }
  else if (key === 'tornado') { for (let i = 0; i < 5; i++) { g.strokeStyle = i % 2 ? '#dfe4ec' : '#aeb6c4'; g.lineWidth = Math.max(3, u * .22); const w = (1.2 - i * .2) * u, yy = (-1 + i * .5) * u + Math.sin(t * 6 + i) * .05 * u; P(g, () => { g.moveTo(-w, yy); g.quadraticCurveTo(0, yy + .35 * u, w, yy); }); g.stroke(); } }
  else if (key === 'arrows') { for (const [ax, ay] of [[-.6, .1], [0, -.2], [.6, .1]]) { g.save(); g.translate(ax * u, ay * u); g.rotate(.3); g.strokeStyle = '#7a5a2a'; g.lineWidth = Math.max(2, u * .12); P(g, () => { g.moveTo(0, -1 * u); g.lineTo(0, .9 * u); }); g.stroke(); g.fillStyle = '#d0d6de'; P(g, () => { g.moveTo(0, 1.25 * u); g.lineTo(-.2 * u, .8 * u); g.lineTo(.2 * u, .8 * u); }); g.fill(); g.fillStyle = '#e0392f'; P(g, () => { g.moveTo(0, -1 * u); g.lineTo(-.25 * u, -1.3 * u); g.lineTo(0, -.7 * u); g.lineTo(.25 * u, -1.3 * u); }); g.fill(); g.restore(); } }
  else if (key === 'quake') { g.fillStyle = '#7a5a3a'; circ(g, 0, .2 * u, 1.1 * u, '#6a4c2e'); g.strokeStyle = '#2a1a0a'; g.lineWidth = Math.max(2, u * .12); P(g, () => { g.moveTo(-.8 * u, -.6 * u); g.lineTo(-.2 * u, -.1 * u); g.lineTo(-.5 * u, .3 * u); g.lineTo(.1 * u, .7 * u); g.moveTo(.8 * u, -.3 * u); g.lineTo(.2 * u, .1 * u); g.lineTo(.6 * u, .6 * u); }); g.stroke(); g.fillStyle = '#9a8a7a'; circ(g, -.7 * u, .7 * u, .2 * u, '#9a8a7a'); circ(g, .8 * u, -.7 * u, .16 * u, '#9a8a7a'); }
  else if (key === 'freeze') { g.strokeStyle = '#cdf3ff'; g.lineWidth = Math.max(3, u * .16); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; P(g, () => { g.moveTo(Math.cos(a) * 1.2 * u, Math.sin(a) * 1.2 * u); g.lineTo(-Math.cos(a) * 1.2 * u, -Math.sin(a) * 1.2 * u); }); g.stroke(); } circ(g, 0, 0, .35 * u, '#8fe3ff', '#fff'); }
  else if (key === 'graveyard') { g.fillStyle = grad(g, 0, .3 * u, 1.3 * u, '#c58bff88', 'transparent'); circ(g, 0, .3 * u, 1.3 * u, g.fillStyle); g.fillStyle = '#9a9eaa'; P(g, () => { g.moveTo(-.55 * u, .9 * u); g.lineTo(-.55 * u, -.3 * u); g.arc(0, -.3 * u, .55 * u, Math.PI, 0); g.lineTo(.55 * u, .9 * u); }); g.fill(); g.strokeStyle = '#4a4e5a'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#5a5e6a'; g.fillRect(-.07 * u, -.6 * u, .14 * u, .6 * u); g.fillRect(-.27 * u, -.38 * u, .54 * u, .14 * u); }
  g.restore();
}
// ---- mermi çizimi (px,py: ekran konumu, a: açı) ----
function proj(g, v, x, y, a, size) {
  g.save(); g.translate(x, y); g.rotate(a);
  const arch = v === 'spear' || v === 'littleprince' || v === 'hunter' || v === 'goldenknight';
  if (v === 'king' || v === 'princess' || v === 'musketeer' || v === 'firecracker' || v === 'hunter' || v === 'flyingmachine') { g.fillStyle = '#2b2b33'; circ(g, 0, 0, size * .09, '#2b2b33'); g.fillStyle = '#ffd36a'; circ(g, -size * .1, 0, size * .05, '#ffd36a'); }
  else if (v === 'wizard' || v === 'infernodragon' || v === 'infernotower' || v === 'tesla') { circ(g, 0, 0, size * .14, grad(g, 0, 0, size * .16, '#fff', v === 'tesla' ? '#4cf' : '#ff6a1a')); }
  else if (v === 'cannon' || v === 'mortar' || v === 'executioner') { circ(g, 0, 0, size * .14, '#22242a'); }
  else { g.strokeStyle = '#7a5a2a'; g.lineWidth = Math.max(2, size * .05); P(g, () => { g.moveTo(-size * .3, 0); g.lineTo(size * .2, 0); }); g.stroke(); g.fillStyle = '#d0d6de'; P(g, () => { g.moveTo(size * .32, 0); g.lineTo(size * .18, -size * .06); g.lineTo(size * .18, size * .06); }); g.fill(); }
  g.restore();
}
// ---- kart resmi ----
const RC = { common: ['#9aa4b5', '#3a4254'], rare: ['#ff9d2e', '#5a3410'], epic: ['#c15bff', '#3c1860'], legendary: ['#4ff0e0', '#0e4a52'] };
function card(cv, key) {
  const c = CARDS[key], g = cv.getContext('2d'), w = cv.width, h = cv.height, rc = RC[c.rar];
  g.clearRect(0, 0, w, h); g.fillStyle = grad(g, w / 2, h * .55, w * .7, rc[0] + '55', rc[1]); g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(w / 2, h * .82, w * .32, h * .08, 0, 0, TAU); g.fill();
  if (c.t === 'spell') spell(g, key, w / 2, h * .52, w * .62, 0);
  else { const n = c.u.reduce((a, s) => a + (s.n || 1), 0), vs = c.u.map(s => s.v); const R = w * (n > 1 ? .2 : .26);
    if (n > 1) { const pos = vs.length > 1 ? [[.32, .58, 0], [.68, .58, 1], [.5, .45, 0]] : [[.3, .6], [.7, .6], [.5, .48]]; pos.forEach((p, i) => draw(g, vs[vs.length > 1 ? (i === 2 ? 1 : p[2]) : 0], w * p[0], h * p[1], R, { col: '#3fa7ff', id: i })); }
    else draw(g, vs[0], w / 2, h * .56, R, { col: '#3fa7ff' }); }
}
return { draw, tower, rubble, spell, proj, card, D, RC };
})();
if (typeof module !== 'undefined') module.exports = Sprites;
