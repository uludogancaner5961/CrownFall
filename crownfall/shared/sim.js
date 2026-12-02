// CrownFall – oyun motoru. Sunucuda (yetkili) ve istemcide (bota karşı mod) aynı kod çalışır.
// Koordinatlar "kare" birimidir: arena 18x32. Takım 0 altta (y büyük), takım 1 üstte. Takım 0 yukarı (y azalan) yürür.
// 1v1: 2 oyuncu (oyuncu = takım). 2v2: 4 oyuncu; 0,1 -> takım 0 ; 2,3 -> takım 1. Kuleler takım başına ortaktır.
(function (root, isNode) {
'use strict';
const CARDS = isNode ? require('./cards.js') : root.CARDS;
const W = 18, H = 32, RV = 16, BR = [3.5, 14.5], BH = 1.6, TF = .35, AGGRO = 5.5, KING_Y = 4.6;
const hyp = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const TW = { princess: { hp: 1400, dmg: 90, hit: .8, rng: 7.5, r: 1.4 }, king: { hp: 2400, dmg: 100, hit: 1, rng: 7, r: 1.9 } };

class Sim {
  constructor(decks) {
    this.n = decks.length; this.t = 0; this.nid = 1; this.ents = []; this.zones = []; this.pend = []; this.ev = [];
    this.over = false; this.winner = -1; this.phase = 'reg'; this.crowns = [0, 0];
    this.bots = decks.map(() => false); this.bt = decks.map(() => 2); this.level = decks.map(() => 'medium'); this.cheats = {}; this.cheatT = 0;
    this.p = decks.map(d => ({ el: 5, q: shuffle(d), last: null }));
    for (const tm of [0, 1]) {
      const ky = tm ? KING_Y : H - KING_Y, py = tm ? 6.5 : H - 6.5;
      this.tower(tm, 'king', 9, ky, 0); this.tower(tm, 'princess', 3.5, py, 0); this.tower(tm, 'princess', 14.5, py, 1);
    }
  }
  tm(pi) { return this.n === 2 ? pi : pi >> 1; }
  tower(team, key, x, y, lane) {
    const s = TW[key];
    this.ents.push(Object.assign({}, s, { id: this.nid++, team, own: -1, k: 't', key, v: key, x, y, lane, mh: s.hp, cd: 1, act: key !== 'king', ha: 1, st: 0, fr: 0, sl: 0, dep: 0, sh: 0, tg: 0, rt: 0 }));
  }
  mk(team, s, x, y, dep, own) {
    const e = Object.assign({ rng: .25, r: .5, mass: 1, hit: 1, dmg: 0 }, s, { id: this.nid++, team, own, k: s.life ? 'b' : 'u', x, y, mh: s.hp, sh: s.shield || 0, cd: (s.hit || 1) * .5, dep, st: 0, fr: 0, sl: 0, tg: 0, rt: 0, run: 0, sc: s.spawn ? s.spawn.every : 0, gt: 0, lm: s.life || 0 });
    this.ents.push(e); return e;
  }
  // Kural: kendi yarı saha serbest (kral kulesinin arkası dahil). Rakip yarıda, rakibin o şeritteki prenses kulesi yıkıldıysa
  // köprüden 8 kare, iki prenses de yıkıldıysa 13 kare derinliğe kadar açılır.
  static openDepth(team, lane, ents) {
    const al = ents.some(e => e.k === 't' && e.team !== team && e.key === 'princess' && e.lane === lane);
    const other = ents.some(e => e.k === 't' && e.team !== team && e.key === 'princess' && e.lane !== lane);
    return al ? 0 : other ? 8 : 13;
  }
  static canPlace(team, c, x, y, ents) {
    if (!(x >= .5 && x <= W - .5 && y >= .5 && y <= H - .5)) return false;
    if (c.t === 'spell') return true;
    for (const e of ents) if (e.k === 't' && hyp(e.x - x, e.y - y) < e.r * .75 + .5) return false;
    if (Math.abs(y - RV) < .9) return false;
    if (team === 0 ? y > RV : y < RV) return true;
    if (c.any) return true;
    return Math.abs(y - RV) <= Sim.openDepth(team, x < 9 ? 0 : 1, ents);
  }
  play(pi, i, x, y) {
    if (this.over || !(pi >= 0 && pi < this.n) || !Number.isInteger(i) || i < 0 || i > 3) return false;
    if (this.cheats.infElixir && this.tm(pi) === 0) this.p[pi].el = 10;
    x = +x; y = +y; if (!isFinite(x) || !isFinite(y)) return false;
    const p = this.p[pi], team = this.tm(pi), key = p.q[i], c = CARDS[key];
    if (!c || p.el < c.c || !Sim.canPlace(team, c, x, y, this.ents)) return false;
    p.el -= c.c; if (!(this.cheats.infCards && team === 0)) { p.q[i] = p.q[4]; p.q.splice(4, 1); p.q.push(key); } p.last = key;
    if (this.cheats.infElixir && team === 0) p.el = 10;
    this.deploy(team, key, c, x, y, pi); this.ev.push({ e: 'play', team, own: pi, key, x, y }); return true;
  }
  deploy(team, key, c, x, y, own) {
    if (c.t === 'spell') return this.cast(team, key, c, x, y, own);
    for (const s of c.u) {
      const n = s.n || 1;
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.283 + Math.random(), rr = n > 1 ? .9 : 0;
        this.mk(team, s, clamp(x + Math.cos(a) * rr, .5, W - .5), clamp(y + Math.sin(a) * rr, .5, H - .5), 1, own).key = key;
      }
      if (s.land) { this.aoe(team, x, y, s.land.r, s.land.dmg, { air: false }); this.ev.push({ e: 'boom', x, y, r: s.land.r }); }
    }
  }
  // Büyü: elixir düşer, hedefe "uçar", varınca land() alan etkisini uygular.
  cast(team, key, d, x, y, own) {
    if (d.log) return this.land(team, key, d, x, y, own);           // tomruk zaten yuvarlanarak ilerler
    let sx = x, sy = team === 0 ? H : 0, dur = .5;
    const src = this.ents.filter(e => e.k === 't' && e.team === team).sort((a, b) => hyp(a.x - x, a.y - y) - hyp(b.x - x, b.y - y))[0];
    if (src) { sx = src.x; sy = src.y; }
    if (key === 'fireball' || key === 'rocket') dur = clamp(hyp(sx - x, sy - y) / (key === 'rocket' ? 13 : 16), .35, 1.4);
    else if (key === 'arrows') { dur = .8; sx = x; sy = y - 12; }           // gökten yağar
    else if (d.bolt) { dur = .35; sx = x; sy = y - 14; }
    else if (d.fr) dur = .3; else if (d.dmg) dur = .25;
    this.pend.push({ t: 0, dur, team, key, d, x, y, own, sx, sy });
  }
  land(team, key, d, x, y, own) {
    if (d.log) this.zones.push({ team, key, x, y, r: d.r, t: 0, dur: d.dur, vy: team === 0 ? -d.vy : d.vy, gr: 1, once: d.dmg, kb: d.kb, hit: new Set(), own });
    else if (d.bolt) {
      const c = this.ents.filter(e => e.team !== team && hyp(e.x - x, e.y - y) - e.r <= d.r).sort((a, b) => b.hp - a.hp).slice(0, d.bolt);
      for (const e of c) { this.ev.push({ e: 'bolt', x: e.x, y: e.y }); this.hurt(e, d.dmg, true); if (e.hp > 0) e.st = Math.max(e.st, d.st); }
    } else if (d.zone) this.zones.push({ team, key, x, y, r: d.r, t: 0, dur: d.dur, dps: d.dps, pull: d.pull, bld: d.bld, slow: d.slow, spawn: d.spawn, sc: 0, own });
    else this.aoe(team, x, y, d.r, d.dmg, { air: !!d.air, spell: true, kb: d.kb, st: d.st, fr: d.fr });
    this.ev.push({ e: 'spell', key, x, y, r: d.r });
  }
  hurt(t, d, spell) {
    if (t.hp <= 0 || t.dead) return;
    if (this.cheats.noDmg && t.team === 0 && t.k === 'u') return;
    if (spell && t.k === 't') d *= TF;
    if (spell === true && d >= 1) this.ev.push({ e: 'dmg', x: t.x, y: t.y, v: Math.round(d) });
    if (t.sh > 0) { const a = Math.min(t.sh, d); t.sh -= a; d -= a; }
    t.hp -= d;
    if (t.k === 't' && t.key === 'king') t.act = true;
    if (t.hp <= 0) this.die(t);
  }
  die(e) {
    if (e.dead) return; e.dead = true; e.hp = 0;
    this.ev.push({ e: 'die', x: e.x, y: e.y, k: e.k, r: e.r, team: e.team, v: e.v || e.key });
    if (e.ds) for (let i = 0; i < e.ds.n; i++) { const a = i / e.ds.n * 6.283; this.mk(e.team, e.ds.spec, e.x + Math.cos(a) * .7, e.y + Math.sin(a) * .7, .3, e.own).key = e.key; }
    if (e.dsl) this.aoe(e.team, e.x, e.y, e.dsl.r, 0, { air: false, sl: e.dsl.sl });
    if (e.bomb) { this.aoe(e.team, e.x, e.y, e.bomb.r, e.bomb.dmg, { air: false }); this.ev.push({ e: 'boom', x: e.x, y: e.y, r: e.bomb.r }); }
    if (e.k === 't') this.towerDown(e);
  }
  towerDown(e) {
    const o = 1 - e.team;
    if (e.key === 'king') { this.crowns[o] = 3; return this.finish(o); }
    this.crowns[o]++;
    const k = this.ents.find(x => x.team === e.team && x.key === 'king'); if (k) k.act = true;
    if (this.phase === 'ot') this.finish(o);
  }
  finish(w) { if (this.over) return; this.over = true; this.winner = w; this.ev.push({ e: 'end', w }); }
  byHp() {
    const s = [0, 0];
    for (const e of this.ents) if (e.k === 't' && e.hp > 0) s[e.team] += e.hp / e.mh / 3;
    return Math.abs(s[0] - s[1]) < 1e-6 ? -1 : s[0] > s[1] ? 0 : 1;
  }
  aoe(team, x, y, r, dmg, o) {
    for (const e of this.ents.slice()) {
      if (e.team === team || e.hp <= 0 || e.dead || (e.air && !o.air)) continue;
      const d = hyp(e.x - x, e.y - y); if (d - e.r > r) continue;
      if (dmg) this.hurt(e, dmg, o.spell);
      if (e.hp <= 0) continue;
      if (o.st) e.st = Math.max(e.st, o.st); if (o.fr) e.fr = Math.max(e.fr, o.fr); if (o.sl) e.sl = Math.max(e.sl, o.sl);
      if (o.kb && e.k === 'u') { const dd = d || 1; e.x = clamp(e.x + (e.x - x) / dd * o.kb, .5, W - .5); e.y = clamp(e.y + (e.y - y) / dd * o.kb, .5, H - .5); }
    }
  }
  step(dt) {
    if (this.over) return; this.t += dt;
    if (this.phase === 'reg' && this.t >= 180) {
      if (this.crowns[0] !== this.crowns[1]) return this.finish(this.crowns[0] > this.crowns[1] ? 0 : 1);
      this.phase = 'ot'; this.ev.push({ e: 'ot' });
    }
    if (this.phase === 'ot' && this.t >= 300) return this.finish(this.byHp());
    const m = this.t >= 180 ? 3 : this.t >= 120 ? 2 : 1;
    for (const p of this.p) p.el = Math.min(10, p.el + dt * m / 2.8);
    if (this.cheats.infElixir) for (let i = 0; i < this.n; i++) if (this.tm(i) === 0) this.p[i].el = 10;
    if (this.cheats.killTower && (this.cheatT += dt) > 1.5) { this.cheatT = 0; const tw = this.ents.find(e => e.team === 1 && e.k === 't' && e.key === 'princess') || this.ents.find(e => e.team === 1 && e.k === 't'); if (tw) this.hurt(tw, 1e6, false); }
    for (let i = 0; i < this.n; i++) if (this.bots[i]) this.bot(i);
    for (let i = this.pend.length - 1; i >= 0; i--) { const s = this.pend[i]; s.t += dt; if (s.t >= s.dur) { this.pend.splice(i, 1); this.land(s.team, s.key, s.d, s.x, s.y, s.own); } }
    for (const e of this.ents.slice()) if (e.hp > 0 && !e.dead) this.tick(e, dt);
    this.separate(); this.zoneStep(dt);
    this.ents = this.ents.filter(e => e.hp > 0 && !e.dead);
  }
  tick(e, dt) {
    if (e.lm) { e.hp -= e.mh / e.lm * dt; if (e.hp <= 0) return this.die(e); }
    if (e.dep > 0) { e.dep -= dt; return; }
    if (e.fr > 0) { e.fr -= dt; return; }
    if (e.st > 0) { e.st -= dt; return; }
    if (e.sl > 0) e.sl -= dt; e.cd -= dt;
    if (e.k === 't' && !e.act) return;
    if (e.gen) { e.gt += dt; if (e.gt >= e.gen) { e.gt = 0; const p = this.p[e.own]; if (p) p.el = Math.min(10, p.el + 1); } }
    if (e.spawn) { e.sc -= dt; if (e.sc <= 0) { e.sc = e.spawn.every; this.mk(e.team, e.spawn.spec, e.x + Math.random() - .5, e.y + (e.team ? 1.2 : -1.2), .2, e.own).key = e.key; } }
    if (!(e.dmg > 0)) return;
    const t = this.target(e);
    if (!t) { e.tg = 0; return; }
    if (t.id !== e.tg) { e.tg = t.id; e.rt = 0; }
    const d = hyp(t.x - e.x, t.y - e.y) - t.r - e.r;
    if (d <= e.rng) { e.rt += dt; if (e.cd <= 0) this.attack(e, t); } else if (e.k === 'u') this.move(e, t, dt);
  }
  target(e) {
    let b = null, bd = 1e9;
    for (const o of this.ents) {
      if (o.team === e.team || o.hp <= 0 || o.dead) continue;
      if ((o.air && !e.ha) || (e.bo && o.k === 'u')) continue;
      const d = hyp(o.x - e.x, o.y - e.y) - o.r - e.r;
      if (e.minRng && d < e.minRng) continue;
      if (e.k !== 'u' && d > e.rng) continue;
      if (e.k === 'u' && o.k === 'u' && d > AGGRO) continue;
      if (d < bd) { bd = d; b = o; }
    }
    return b;
  }
  attack(e, t) {
    let d = e.dmg; if (e.ramp) d = e.ramp[Math.min(e.ramp.length - 1, e.rt / 1.8 | 0)];
    if (this.cheats.maxDmg && e.team === 0) d *= 50;
    if (e.charged) { d *= 2; e.charged = false; } e.run = 0; e.cd = e.hit;
    if (e.kami) {
      this.aoe(e.team, e.x, e.y, e.kami.r, e.kami.dmg, { air: true, st: e.kami.st, fr: e.kami.fr });
      this.ev.push({ e: 'boom', x: e.x, y: e.y, r: e.kami.r, c: e.kami.fr ? 'freeze' : 'zap' }); return this.die(e);
    }
    if (e.sp) this.aoe(e.team, t.x, t.y, e.sp, d, { air: !!e.ha });
    else { this.hurt(t, d, false); if (e.hitSlow && t.hp > 0) t.sl = Math.max(t.sl, 1.5); }
    if (e.rng > 1.5) this.ev.push({ e: 'shot', x: e.x, y: e.y, x2: t.x, y2: t.y, v: e.v || e.key, air: !!e.air });
    else this.ev.push({ e: 'hit', x: t.x, y: t.y });
  }
  move(e, t, dt) {
    let sp = e.spd * (e.sl > 0 ? .6 : 1);
    if (e.charge) { if (e.run >= 3) e.charged = true; if (e.charged) sp *= 2; }
    let tx = t.x, ty = t.y;
    if (!e.air) {
      const su = e.y < RV ? 0 : 1, st = ty < RV ? 0 : 1;
      if (su !== st) {
        if (e.br === undefined) e.br = Math.abs(e.x - BR[0]) + Math.abs(BR[0] - tx) <= Math.abs(e.x - BR[1]) + Math.abs(BR[1] - tx) ? 0 : 1;
        const bx = BR[e.br], inCor = Math.abs(e.x - bx) <= .5 && Math.abs(e.y - RV) <= 2.2, sg = su ? 1 : -1;
        tx = bx; ty = inCor ? RV - sg * 2.5 : RV + sg * 2.2;
      } else e.br = undefined;
    }
    const dx = tx - e.x, dy = ty - e.y, d = hyp(dx, dy) || 1, s = Math.min(sp * dt, d);
    e.x += dx / d * s; e.y += dy / d * s; e.run += s;
    this.bank(e);
  }
  bank(e) { // kara birlikleri nehre giremez, sadece köprüden geçer
    if (!e.air && Math.abs(e.y - RV) < .55 && !(Math.abs(e.x - BR[0]) <= BH || Math.abs(e.x - BR[1]) <= BH)) e.y = e.y < RV ? RV - .55 : RV + .55;
  }
  separate() {
    const us = [], st = [];
    for (const e of this.ents) { if (e.hp <= 0 || e.dead) continue; (e.k === 'u' ? us : st).push(e); }
    for (let i = 0; i < us.length; i++) {
      const a = us[i];
      for (let j = i + 1; j < us.length; j++) {
        const b = us[j]; if (a.air !== b.air) continue;
        let dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy); const m = a.r + b.r; if (d >= m) continue;
        if (d < 1e-3) { dx = Math.random() - .5; dy = Math.random() - .5; d = hyp(dx, dy) || 1; }
        const o = m - d, wa = b.mass / (a.mass + b.mass), wb = 1 - wa;
        a.x -= dx / d * o * wa; a.y -= dy / d * o * wa; b.x += dx / d * o * wb; b.y += dy / d * o * wb;
      }
      if (!a.air) for (const s of st) { const dx = a.x - s.x, dy = a.y - s.y, d = hyp(dx, dy), m = a.r + s.r * .9; if (d < m && d > 1e-3) { a.x += dx / d * (m - d); a.y += dy / d * (m - d); } }
      a.x = clamp(a.x, .5, W - .5); a.y = clamp(a.y, .5, H - .5); this.bank(a);
    }
  }
  zoneStep(dt) {
    for (const z of this.zones) {
      z.t += dt; if (z.vy) z.y += z.vy * dt;
      for (const o of this.ents) {
        if (o.team === z.team || o.hp <= 0 || o.dead || (z.gr && o.air)) continue;
        const d = hyp(o.x - z.x, o.y - z.y); if (d - o.r > z.r) continue;
        if (z.dps) this.hurt(o, z.dps * dt * (o.k !== 'u' && z.bld ? z.bld : 1), 'zone');
        if (z.pull && o.k === 'u' && d > .2) { const s = Math.min(d, 3 * dt); o.x -= (o.x - z.x) / d * s; o.y -= (o.y - z.y) / d * s; }
        if (z.slow && o.hp > 0) o.sl = Math.max(o.sl, .3);
        if (z.once && !z.hit.has(o.id)) { z.hit.add(o.id); this.hurt(o, z.once, true); if (z.kb && o.k === 'u' && o.hp > 0) o.y = clamp(o.y + (z.vy < 0 ? -1 : 1) * z.kb, .5, H - .5); }
      }
      if (z.spawn) { z.sc -= dt; if (z.sc <= 0) { z.sc = z.spawn.every; const a = Math.random() * 6.283, rr = Math.random() * z.r; this.mk(z.team, z.spawn.spec, clamp(z.x + Math.cos(a) * rr, .5, W - .5), clamp(z.y + Math.sin(a) * rr, .5, H - .5), .2, z.own).key = z.key; } }
    }
    this.zones = this.zones.filter(z => z.t < z.dur);
  }
  // Bot: kolay = yavaş/rastgele; orta = tehdide tepki; zor = iksir yönetimi, karşı kart seçimi, zayıf şeride baskı, karşı atak.
  bot(i) {
    if (this.cheats.botStop || this.t < this.bt[i]) return;
    const lv = this.level[i], D = lv === 'easy' ? [2.4, 2.6] : lv === 'hard' ? [.6, 1.0] : [1.2, 2.2]; this.bt[i] = this.t + D[0] + Math.random() * D[1];
    const tm = this.tm(i), p = this.p[i], hand = p.q.slice(0, 4).map((k, ix) => ({ k, ix, c: CARDS[k] })).filter(h => h.c.c <= p.el);
    if (!hand.length || (lv === 'easy' && Math.random() < .35)) return;
    const my = tm === 0 ? H - KING_Y : KING_Y, back = tm === 0 ? RV + 4 : RV - 4, mineHalf = e => tm === 0 ? e.y > RV : e.y < RV;
    const foes = this.ents.filter(e => e.k === 'u' && e.team !== tm), th = foes.filter(mineHalf).sort((a, b) => Math.abs(a.y - my) - Math.abs(b.y - my));
    if (!th.length && p.el < (lv === 'hard' ? (this.t > 120 ? 5 : 6.5) : 7) && this.t < 150) return;      // iksir biriktir
    let h, x, y;
    if (lv === 'hard') { const r = this.hardPick(tm, hand, th, foes, back); if (!r) return; h = r.h; x = r.x; y = r.y; }
    else {
      h = hand[Math.random() * hand.length | 0]; const c = h.c;
      if (c.t === 'spell') { const tg = th[0] || this.ents.find(e => e.team !== tm && e.key === 'princess'); if (!tg) return; x = tg.x; y = tg.y; }
      else if (c.any) { x = Math.random() < .5 ? 3.5 : 14.5; y = tm === 0 ? 9 : H - 9; }
      else if (c.t === 'building') { x = th[0] ? th[0].x : 9 + (Math.random() - .5) * 4; y = back; }
      else if (th[0] && lv !== 'easy') { x = th[0].x + (Math.random() - .5) * 2; y = back; }
      else { x = Math.random() < .5 ? 3.5 : 14.5; y = tm === 0 ? H - 10 : 10; }
    }
    this.play(i, h.ix, x, y);
  }
  hardPick(tm, hand, th, foes, back) {
    const pr = this.ents.filter(e => e.team !== tm && e.key === 'princess'), t0 = th[0];
    const cl = t0 ? th.filter(e => hyp(e.x - t0.x, e.y - t0.y) < 3) : [], air = th.some(e => e.air), tank = th.some(e => e.hp > 1500 || e.bo), swarm = cl.length >= 3 && cl.every(e => e.hp < 250);
    const weak = pr.slice().sort((a, b) => a.hp - b.hp)[0];
    const lane = weak ? weak.lane : Math.random() < .5 ? 0 : 1;                                             // en zayıf prenses kulesinin şeridine baskı
    const sc = hand.map(h => {
      const c = h.c, us = c.u || []; let s = -c.c * .15 + Math.random() * .3;
      if (t0) {
        if (c.t === 'spell') s += swarm ? 4 : (cl.length >= 2 && (c.dmg || 0) >= 300 ? 1.5 : -3);
        else if (c.t === 'building') s += tank && !air ? 3 : .5;
        else { if (air) s += us.some(q => q.ha) ? 3 : -2; if (tank && us.some(q => (q.dmg || 0) >= 250 || (q.n || 1) >= 3)) s += 2; if (swarm && us.some(q => q.sp)) s += 3; }
      } else if (c.t === 'spell') s += weak && weak.hp < 400 ? 3 : -4;
      else { s += foes.length === 0 ? 1.5 : 0; if (us.some(q => q.bo)) s += 1.5; if (c.t === 'building') s -= 2; }
      return { h, s };
    }).sort((a, b) => b.s - a.s), b = sc[0];
    if (!b || (!t0 && b.s < -1)) return null;
    const c = b.h.c; let x, y;
    if (c.t === 'spell') { const tg = t0 || weak; if (!tg) return null; x = tg.x; y = tg.y; }
    else if (c.any) { x = lane ? 14.5 : 3.5; y = tm === 0 ? 9 : H - 9; }
    else if (t0) { x = c.t === 'building' ? clamp(t0.x, 4.5, 13.5) : t0.x + (Math.random() - .5) * 2; y = c.t === 'building' ? (tm === 0 ? H - 9 : 9) : back; }
    else { x = lane ? 14.5 : 3.5; y = tm === 0 ? H - 10 : 10; }
    return { h: b.h, x, y };
  }
  snap(pi) {
    const p = this.p[pi], ally = this.n === 4 ? this.p[pi ^ 1] : null;
    return {
      t: this.t, ph: this.phase, over: this.over, win: this.winner, cr: this.crowns.slice(), el: p.el, hand: p.q.slice(0, 5),
      ally: ally ? { pi: pi ^ 1, el: ally.el, last: ally.last } : null,
      ents: this.ents.map(e => ({ id: e.id, team: e.team, own: e.own, k: e.k, v: e.v || e.key, x: +e.x.toFixed(2), y: +e.y.toFixed(2), hp: Math.ceil(e.hp), mh: e.mh, sh: Math.ceil(e.sh), r: e.r, air: !!e.air,
        st: e.st > 0 ? 1 : 0, fr: e.fr > 0 ? 1 : 0, dep: e.dep > 0 ? 1 : 0, ak: e.dmg > 0 && e.cd > e.hit - .15 ? 1 : 0, act: e.act ? 1 : 0, lane: e.lane })),
      zs: this.zones.map(z => ({ key: z.key, x: z.x, y: z.y, r: z.r, f: z.t / z.dur, vy: z.vy || 0 })),
      pj: this.pend.map(s => ({ key: s.key, sx: s.sx, sy: s.sy, x: s.x, y: s.y, f: s.t / s.dur, dur: s.dur, r: s.d.r, team: s.team })),
      ev: this.ev.slice()
    };
  }
}
Sim.DEFAULT = ['hog', 'giant', 'musketeer', 'wizard', 'minions', 'skarmy', 'fireball', 'zap'];
if (isNode) module.exports = { Sim, CARDS, W, H };
else { root.Sim = Sim; root.ARENA = { W, H, RV, BR, BH, KING_Y }; }
})(typeof window !== 'undefined' ? window : global, typeof module !== 'undefined');
