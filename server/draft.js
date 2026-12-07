// Draft modu: ortak 40 kartlık havuz, sıralı 16 seçim (8+8), seçim başına 15 sn, süre dolunca otomatik rastgele seçim.
// Tüm doğrulama sunucudadır: sıra, kart havuzda mı, daha önce seçilmiş mi, süre.
module.exports = function createDraft(ctx) {
  const { CARDS, rid, store, byPid, startMatch } = ctx;
  const secsNow = () => +process.env.DRAFT_SECONDS || 15, GRACE = +process.env.GRACE_MS || 25000, POOL = 40, PICKS = 16, FINISH_DELAY = +process.env.DRAFT_END_DELAY_MS || 1600;
  const drafts = new Map(), draftOf = new Map();
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
  const poolKeys = () => shuffle(Object.keys(CARDS).filter(k => !['hero', 'evolution'].includes(CARDS[k].t))).slice(0, POOL);
  const live = d => d.players.filter(p => p.sock && !p.gone);
  const emitAll = (d, ev, data) => { for (const p of live(d)) p.sock.emit(ev, data); };
  const view = (d, p) => ({ id: d.id, you: p.pi, names: d.players.map(x => x.name), trs: d.players.map(x => x.tr), pool: d.pool, order: d.order, secs: d.secs, n: d.n, ends: d.ends, history: d.log.map(l => ({ n: l.n, pi: l.pi, key: l.card, auto: l.auto })) });

  function create(entries, o) {
    const first = Math.random() < .5 ? 0 : 1, order = Array.from({ length: PICKS }, (_, i) => (i + first) % 2);
    const d = { id: rid(4), secs: secsNow(), players: entries.map((e, pi) => { const u = byPid(e.pid); return { pi, sock: e.sock, pid: e.pid, name: u.name, tr: u.tr, picks: [], gone: false, goneAt: 0 }; }), pool: poolKeys(), taken: new Map(), order, n: 0, timer: null, ends: 0, turnStart: 0, log: [], startedAt: Date.now(), ret: (o && o.ret) || null, done: false };
    drafts.set(d.id, d); for (const p of d.players) { draftOf.set(p.pid, d); p.sock.data.draft = d.id; p.sock.data.lobby = null; p.sock.emit('lobby', null); }
    for (const p of d.players) p.sock.emit('draft:start', view(d, p)); turn(d); return d;
  }
  function clear(d) { clearTimeout(d.timer); d.timer = null; }
  function release(d) { drafts.delete(d.id); for (const p of d.players) { if (draftOf.get(p.pid) === d) draftOf.delete(p.pid); if (p.sock && p.sock.data.draft === d.id) p.sock.data.draft = null; } }
  function turn(d) {
    if (d.done) return; if (d.n >= PICKS) return; const now = Date.now();
    if (d.players.some(p => p.gone && now - p.goneAt > GRACE)) return abort(d, 'Rakibin bağlantısı koptu, draft iptal edildi');
    const p = d.players[d.order[d.n]], ms = p.gone ? 900 : d.secs * 1000; d.turnStart = now; d.ends = now + ms; emitAll(d, 'draft:turn', { id: d.id, n: d.n, pi: p.pi, ends: d.ends, now: Date.now(), secs: d.secs }); clear(d); d.timer = setTimeout(() => autoPick(d), ms);
  }
  function autoPick(d) { if (d.done) return; const left = d.pool.filter(k => !d.taken.has(k)); if (!left.length) return; place(d, d.players[d.order[d.n]], left[Math.random() * left.length | 0], true); }
  function place(d, p, key, auto) {
    clear(d); const ms = Math.min(d.secs * 1000, Date.now() - d.turnStart); d.taken.set(key, p.pi); p.picks.push(key); d.log.push({ n: d.n, pi: p.pi, pid: p.pid, card: key, auto: !!auto, ms, at: Date.now() });
    emitAll(d, 'draft:pick', { id: d.id, n: d.n, pi: p.pi, key, auto: !!auto, ms }); d.n++;
    if (d.n >= PICKS) { d.timer = setTimeout(() => finish(d), FINISH_DELAY); return; } turn(d);
  }
  function pick(sock, data) {
    const d = drafts.get(sock.data.draft); if (!d || d.done || d.n >= PICKS || !data || data.id !== d.id || typeof data.key !== 'string') return;
    const p = d.players.find(x => x.sock === sock); if (!p) return; if (d.order[d.n] !== p.pi) return sock.emit('err', 'Sıra sende değil');
    if (!d.pool.includes(data.key)) return sock.emit('err', 'Bu kart havuzda yok'); if (d.taken.has(data.key)) return sock.emit('err', 'Bu kart zaten seçildi'); place(d, p, data.key, false);
  }
  function finish(d) {
    if (d.done || d.closed) return; clear(d); if (d.players.some(p => p.gone || !p.sock || !p.sock.connected)) return abort(d, 'Rakibin bağlantısı koptu, draft iptal edildi'); d.done = true; d.closed = true;
    emitAll(d, 'draft:end', { id: d.id, picks: d.players.map(p => p.picks) });
    const rec = { playerPids: d.players.map(p => p.pid), pool: d.pool, pickOrder: d.log.map(l => ({ n: l.n, pi: l.pi, pid: l.pid, card: l.card, auto: l.auto, ms: l.ms, at: l.at })), picks: d.players.map(p => p.picks), pickTimes: d.log.map(l => l.ms) };
    const entries = d.players.map(p => ({ sock: p.sock, pid: p.pid, deck: p.picks.slice() })); release(d);
    startMatch(entries, 'draft', d.ret, { spec: true, towerHp: 4500, draft: rec });
  }
  function abort(d, reason) {
    if (d.closed) return; d.closed = true; d.done = true; clear(d); emitAll(d, 'draft:abort', { id: d.id, reason }); release(d);
    store.append('drafts', { matchId: 'iptal-' + d.id, playerPids: d.players.map(p => p.pid), pool: d.pool, pickOrder: d.log.map(l => ({ n: l.n, pi: l.pi, pid: l.pid, card: l.card, auto: l.auto, ms: l.ms, at: l.at })), picks: d.players.map(p => p.picks), pickTimes: d.log.map(l => l.ms), result: { aborted: true, reason }, createdAt: Date.now() });
  }
  function leave(sock) { const d = drafts.get(sock.data.draft); if (!d || d.done) return false; const p = d.players.find(x => x.sock === sock); if (p) { sock.emit('draft:abort', { id: d.id, reason: 'Draftı terk ettin' }); sock.data.draft = null; p.sock = null; p.gone = true; } abort(d, 'Rakip draftı terk etti'); return true; }
  function onDisconnect(sock) { const d = drafts.get(sock.data.draft); if (!d || d.done) return; const p = d.players.find(x => x.sock === sock); if (!p) return; p.gone = true; p.goneAt = Date.now();
    if (d.players.every(x => x.gone)) return abort(d, 'İki oyuncu da ayrıldı'); if (d.order[d.n] === p.pi && d.n < PICKS) { clear(d); turn(d); } }
  function onHello(sock, u) { const d = draftOf.get(u.pid); if (!d || d.done) return false; const p = d.players.find(x => x.pid === u.pid); if (!p) return false; p.sock = sock; p.gone = false; sock.data.draft = d.id; sock.emit('draft:start', view(d, p));
    if (d.n < PICKS) sock.emit('draft:turn', { id: d.id, n: d.n, pi: d.order[d.n], ends: d.ends, now: Date.now(), secs: d.secs }); return true; }
  return { create, pick, leave, onDisconnect, onHello, has: pid => draftOf.has(pid), drafts, POOL, PICKS };
};
