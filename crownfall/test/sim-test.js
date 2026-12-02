const { Sim, CARDS } = require('../shared/sim.js');
const assert = require('assert');
const keys = Object.keys(CARDS);
assert.strictEqual(keys.length, 50);
const D8 = Sim.DEFAULT;
const mk = (k, el = 10) => { const s = new Sim([D8, D8]); s.p[0].q = [k, ...D8.filter(x => x !== k).slice(0, 7)]; s.p[0].el = el; s.p[1].q = D8.slice(); return s; };
const run = (s, sec) => { for (let i = 0; i < sec * 20; i++) s.step(.05); };

// 1) 50 kart: yerleştir + simüle et
for (const k of keys) {
  const s = mk(k); s.p[1].q = ['giant', 'hog', 'minions', 'zap', 'skarmy', 'fireball', 'wizard', 'musketeer']; s.p[1].el = 10; s.play(1, 0, 9, 10); s.play(1, 2, 5, 12); run(s, 3);
  assert(s.play(0, 0, 9, CARDS[k].t === 'spell' ? 10 : 24), 'yerleştirilemedi ' + k); run(s, 20);
  for (const e of s.ents) assert(isFinite(e.x + e.y + e.hp), 'NaN ' + k);
}
console.log('50 kart OK');

// 2) HER BÜYÜ gerçekten hasar veriyor / etki uyguluyor (düşman birlik + düşman prenses kulesi hedefte)
for (const k of keys.filter(k => CARDS[k].t === 'spell' && k !== 'graveyard')) {
  const s = mk(k); const c = CARDS[k];
  s.p[1].q = ['musketeer', 'minions', 'hog', 'zap', 'skarmy', 'fireball', 'wizard', 'giant']; s.p[1].el = 10;
  s.play(1, 0, 3.5, 9.5); s.play(1, 1, 4.5, 9.5); run(s, 2.5);   // düşman prenses kulesinin önünde birlikler
  const tw = s.ents.find(e => e.team === 1 && e.key === 'princess' && e.lane === 0);
  const un = s.ents.filter(e => e.team === 1 && e.k === 'u'); assert(un.length >= 3, 'hedef birlik yok');
  const before = new Map(s.ents.map(e => [e.id, e.hp])), twB = tw.hp;
  assert(s.play(0, 0, 3.8, k === 'log' ? 12 : 9.5), 'büyü atılamadı ' + k);   // rakip yarıya atılabilir
  run(s, 3);
  const hit = s.ents.filter(e => e.team === 1 && before.has(e.id) && e.hp < before.get(e.id)).length + un.filter(u => !s.ents.includes(u)).length;
  assert(hit > 0 || tw.hp < twB, 'büyü etkisiz: ' + k);
  console.log('  büyü', k, 'etkilenen', hit, 'kule hasarı', Math.round(twB - tw.hp));
}
// fireball seyahat süresi: atıldığı anda hasar yok, sonra var
{ const s = mk('fireball'); s.p[1].q = ['giant', ...D8.slice(0, 7)]; s.p[1].el = 10; s.play(1, 0, 9, 9); run(s, 3); const g = s.ents.find(e => e.team === 1 && e.k === 'u'); const h0 = g.hp;
  s.play(0, 0, g.x, g.y); s.step(.05); assert(g.hp === h0 && s.pend.length === 1, 'uçuş sırasında hasar olmamalı'); run(s, 1.6); assert(g.hp < h0 && s.pend.length === 0, 'varınca hasar'); }
console.log('büyüler OK');

// 3) yerleştirme alanı kuralları
{ const s = mk('giant'); const c = CARDS.giant, E = s.ents;
  assert(!Sim.canPlace(0, c, 3.5, 12, E) && !Sim.canPlace(0, c, 9, 5, E), 'başta rakip yarıya konamaz');
  assert(Sim.canPlace(0, c, 9, 31, E), 'kral kulesinin arkası açık');
  const king = E.find(e => e.team === 0 && e.key === 'king'); assert(king.y < 29 && king.y > 26.5, 'kral kulesi öne alınmış: ' + king.y);
  const pl = E.find(e => e.team === 1 && e.key === 'princess' && e.lane === 0); s.hurt(pl, 99999, false); s.step(.05);
  assert(Sim.canPlace(0, c, 3.5, 12, s.ents) && !Sim.canPlace(0, c, 3.5, 5, s.ents), 'sol şerit 8 kare açılır');
  assert(!Sim.canPlace(0, c, 14.5, 12, s.ents), 'sağ şerit kapalı kalır');
  const pr = s.ents.find(e => e.team === 1 && e.key === 'princess' && e.lane === 1); s.hurt(pr, 99999, false); s.step(.05);
  assert(Sim.canPlace(0, c, 14.5, 8, s.ents) && Sim.canPlace(0, c, 3.5, 5, s.ents), 'iki kule yıkılınca neredeyse tüm yarı açık');
  assert(s.crowns[0] === 2); }
console.log('yerleştirme alanı OK');

// 4) kural testleri
{ const s = mk('giant'); s.p[0].q = ['giant', 'hog', 'zap', 'fireball', 'cannon', 'wizard', 'minions', 'skarmy']; s.p[0].el = 5;
  assert(!s.play(0, 0, 9, 16) && !s.play(0, 0, 3.5, 25.5)); assert(s.play(0, 0, 9, 22));
  assert(s.p[0].q[0] === 'cannon' && s.p[0].q[4] === 'wizard' && s.p[0].q[7] === 'giant' && !s.play(0, 1, 9, 22)); }
console.log('kurallar OK');

// 5) 2v2: 4 oyuncu, takım eşleşmesi, kule ortak, bot maçı biter
{ const s = new Sim([D8, D8, D8, D8]); assert([0, 1, 2, 3].map(i => s.tm(i)).join() === '0,0,1,1');
  s.p[1].q = ['giant', ...D8.slice(0, 7)]; s.p[1].el = 10; s.p[3].q = ['hog', ...D8.slice(0, 7)]; s.p[3].el = 10;
  assert(s.play(1, 0, 9, 24) && s.play(3, 0, 9, 8)); const sn = s.snap(0); assert(sn.ally.pi === 1 && s.snap(2).ally.pi === 3);
  assert(sn.ents.filter(e => e.own === 1).length === 1 && sn.ents.filter(e => e.own === 3).length === 1, 'sahip bilgisi'); }
let wins = [0, 0, 0];
for (let g = 0; g < 8; g++) { const rd = () => { const a = []; while (a.length < 8) { const k = keys[Math.random() * keys.length | 0]; if (!a.includes(k)) a.push(k); } return a; };
  const s = new Sim([rd(), rd(), rd(), rd()]); s.bots = [true, true, true, true]; let n = 0; while (!s.over && n < 7000) { s.step(.05); n++; }
  assert(s.over && s.t <= 300.1); wins[s.winner < 0 ? 2 : s.winner]++; }
console.log('2v2 bot maçları OK', wins);
{ let w = [0, 0, 0], ms = 0; for (let g = 0; g < 10; g++) { const rd = () => { const a = []; while (a.length < 8) { const k = keys[Math.random() * keys.length | 0]; if (!a.includes(k)) a.push(k); } return a; };
  const s = new Sim([rd(), rd()]); s.bots = [true, true]; const t0 = Date.now(); let n = 0; while (!s.over && n < 7000) { s.step(.05); n++; } ms += Date.now() - t0; assert(s.over); w[s.winner < 0 ? 2 : s.winner]++; }
  console.log('1v1 bot maçları OK', w, 'ms/maç', ms / 10 | 0); }

// 6) hileler yalnızca sim.cheats ile (varsayılan boş) çalışır ve kapatınca normale döner
{ const s = mk('giant', 5); assert.deepStrictEqual(s.cheats, {}); s.cheats.infElixir = true; s.step(.05); assert(s.p[0].el === 10); s.cheats.infElixir = false; s.p[0].el = 5; s.step(.05); assert(s.p[0].el < 10, 'kapatınca normale döner');
  const t = mk('giant', 10); t.cheats.infCards = true; const q0 = t.p[0].q.slice(); t.play(0, 0, 9, 22); assert.deepStrictEqual(t.p[0].q, q0, 'sınırsız kart: kart döngüye girmez');
  const u = mk('giant'); u.cheats.noDmg = true; u.play(0, 0, 9, 22); u.p[1].q = ['hog', ...D8.slice(0, 7)]; u.p[1].el = 10; u.play(1, 0, 9, 8); run(u, 40); const g = u.ents.find(e => e.team === 0 && e.k === 'u'); assert(!g || g.hp === g.mh, 'hasar gelmez');
  const v = mk('giant'); v.cheats.killTower = true; v.cheats.botStop = true; run(v, 12); assert(v.crowns[0] >= 3 || v.over, 'kule yıkma hilesi'); }
// 7) bot seviyeleri: zor > orta > kolay (aynı desteyle, yan değiştirerek)
{ const play = (a, b, aTeam) => { const s = new Sim([D8, D8]); s.bots = [true, true]; s.level[aTeam] = a; s.level[1 - aTeam] = b; let n = 0; while (!s.over && n < 7000) { s.step(.05); n++; } return s.winner === aTeam ? 1 : s.winner < 0 ? .5 : 0; };
  const rate = (a, b, N = 30) => { let w = 0; for (let g = 0; g < N; g++) w += play(a, b, g % 2); return w / N; };
  const hE = rate('hard', 'easy'), mE = rate('medium', 'easy'), hM = rate('hard', 'medium'); console.log('bot başarı oranları: zor>kolay', hE.toFixed(2), 'orta>kolay', mE.toFixed(2), 'zor>orta', hM.toFixed(2)); assert(hE > .8 && mE > .65 && hM > .5, 'seviye sıralaması'); }
