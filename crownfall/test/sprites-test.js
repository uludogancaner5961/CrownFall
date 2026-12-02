// Sprite kodunu sahte canvas bağlamıyla çalıştırır: yazım hatası/çökme yakalar (görsel kaliteyi ölçmez).
global.CARDS = require('../shared/cards.js'); const Sprites = require('../public/js/sprites.js');
const calls = {};
const mkctx = () => new Proxy({}, { get(t, k) { if (k in t) return t[k]; if (k === 'createRadialGradient') return () => ({ addColorStop() {} });
  return (...a) => { calls[k] = (calls[k] || 0) + 1; }; }, set(t, k, v) { t[k] = v; return true; } });
const g = mkctx(); let n = 0;
const vs = new Set(Object.keys(Sprites.D)); for (const c of Object.values(CARDS)) if (c.u) for (const s of c.u) { vs.add(s.v); if (s.ds) vs.add(s.ds.spec.v); if (s.spawn) vs.add(s.spawn.spec.v); }
for (const v of vs) { if (!Sprites.D[v]) throw new Error('sprite tanımı yok: ' + v); for (const ak of [0, 1]) { Sprites.draw(g, v, 10, 10, 12, { col: '#f00', t: 1.3, ak, id: 3 }); n++; } Sprites.proj(g, v, 1, 1, .5, 30); }
for (const k of Object.keys(CARDS)) { Sprites.card({ width: 100, height: 100, getContext: () => g }, k); if (CARDS[k].t === 'spell') Sprites.spell(g, k, 5, 5, 40, 1); }
for (const k of [true, false]) { Sprites.tower(g, 0, 0, 50, '#00f', k, k, 0); } Sprites.rubble(g, 0, 0, 40);
console.log('sprite çizimi OK:', vs.size, 'görsel anahtar,', n, 'çağrı; kart resmi 50');
