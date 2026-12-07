// CrownFall sunucusu: hesaplar (kalıcı), arkadaşlar, klan hiyerarşisi + sohbet, liderlik tablosu, bildirimler, lobiler (1v1/2v2),
// yetkili simülasyon, izleyici/tekrar, maç içi hızlı mesaj, yönetici test maçları, yeniden bağlanma.
try { require('dotenv').config(); } catch (e) { /* dotenv isteğe bağlı: .env yoksa ortam değişkenleri kullanılır */ }
const express = require('express'), http = require('http'), path = require('path'), fs = require('fs'), crypto = require('crypto');
const { Server } = require('socket.io');
const { Sim, CARDS } = require('../shared/sim.js');
const createSocial = require('./social.js'), createAdmin = require('./admin.js'), createDraft = require('./draft.js'), { hashPassword, verifyPassword, DUMMY } = require('./auth.js');

const app = express(), srv = http.createServer(app), io = new Server(srv);
app.use('/shared', express.static(path.join(__dirname, '../shared')));
app.use(express.static(path.join(__dirname, '../public')));
app.get('/health', (q, r) => r.json({ ok: true, db: store.kind }));

const DT = .05, GRACE = +process.env.GRACE_MS || 25000, SPEC_DELAY = +process.env.SPEC_DELAY_TICKS || 30, ADMIN_TTL = 4 * 3600e3;
const DATA = process.env.DATA_DIR || path.join(__dirname, '../data');
const db = { users: {}, clans: {}, seasons: {}, replays: [], reports: [], bans: {}, appeals: {} };  // çalışma kümesi; kalıcılık store'da (JSON veya MongoDB)
const store = require('./store')({ env: process.env, dir: DATA, mongoose: global.__CF_MONGOOSE__ });
const persist = () => store.persist();
const flush = () => store.flushNow();
const shutdown = () => store.close().catch(e => console.error('[db] kapanış hatası:', e.message)).finally(() => process.exit(0));
if (require.main === module) { process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown); }

const online = new Map();   // pid -> socket
const lobbies = new Map();  // kod -> {code,mode,need,members:[{sock,pid,deck}],ret,clan,spec,test,owner}
const queues = { '1v1': [], '2v2': [], 'draft': [] };
const tokens = new Map();
const rooms = new Map();    // id -> maç odası (izleme listesi)
const adminTries = {}, ctxLogin = {}, bannedSocks = new Map();
const trackBanned = (uid, sock) => { if (!bannedSocks.has(uid)) bannedSocks.set(uid, new Set()); bannedSocks.get(uid).add(sock); };
const NEED = { '1v1': 2, '2v2': 4, 'draft': 2 };

const byPid = pid => Object.values(db.users).find(u => u.pid === pid);
const byName = n => Object.values(db.users).find(u => u.nl === n.toLowerCase());
const validName = n => typeof n === 'string' && /^[\p{L}\p{N}_ -]{3,14}$/u.test(n.trim());
const cleanDeck = d => (Array.isArray(d) && d.length >= 8 && d.length <= 11 && new Set(d).size === d.length && d.every(k => typeof k === 'string' && CARDS[k])) ? d : Sim.DEFAULT.slice();
const rid = n => crypto.randomBytes(n).toString('hex');
const me = sock => sock.data.uid ? db.users[sock.data.uid] : null;
const sockOf = u => online.get(u.pid);
const status = u => { const s = online.get(u.pid); return !s ? 'off' : (s.data.ref || s.data.spec || s.data.draft) ? 'match' : 'on'; };
const brief = u => ({ pid: u.pid, name: u.name, tr: u.tr, st: status(u) });
const emitTo = (u, ev, d) => { const s = sockOf(u); if (s) s.emit(ev, d); };
const isAdmin = sock => !!sock.data.admin && Date.now() < sock.data.admin;
const NORMAL = Object.keys(CARDS).filter(k => !['hero', 'evolution'].includes(CARDS[k].t));
const botDeck = () => { const a = []; while (a.length < 8) { const k = NORMAL[Math.random() * NORMAL.length | 0]; if (!a.includes(k)) a.push(k); } return a; };

const ctx = { bannedSocks: null, io, db, store, persist, online, byPid, byName, rid, emitTo, sockOf, status, lobbies, NEED, me, rooms, isAdmin, CARDS };
const soc = createSocial(ctx);
ctx.sendMe = sendMe; ctx.soc = soc; ctx.releaseSocket = s => releaseSocket(s);
ctx.bannedSocks = bannedSocks; const admin = createAdmin(ctx); ctx.isMuted = admin.isMuted;
const draft = createDraft(Object.assign(ctx, { startMatch: (...a) => startMatch(...a) }));
function boot() { db.bans = db.bans || {}; db.appeals = db.appeals || {}; soc.migrate(); soc.checkSeason(); admin.expireBans(); setInterval(() => soc.checkSeason(), 10 * 60e3).unref(); setInterval(() => admin.expireBans(), 30e3).unref(); }
let ready;
if (store.initSync) { store.initSync(db); boot(); ready = Promise.resolve(); }
else ready = store.init(db).then(async () => { boot(); await store.seedCards(CARDS); });

// ---------- profil / arkadaşlar ----------
function sendMe(u) { emitTo(u, 'me', { pid: u.pid, name: u.name, changed: !!u.changed, tr: u.tr, win: u.win, games: u.games, lvl: soc.lvl(u), av: soc.avOf(u), pw: !!u.pw, muted: admin.isMuted(u), season: u.s && u.s.pts, clan: u.clan && db.clans[u.clan] ? soc.clanInfo(db.clans[u.clan]) : null }); }
function sendFriends(u) { emitTo(u, 'friends', u.friends.map(byPid).filter(Boolean).map(brief)); }
function pushPresence(u) { for (const p of u.friends) { const f = byPid(p); if (f) sendFriends(f); } if (u.clan) soc.clanPush(u.clan, 'clan:members'); }

// ---------- lobi / maç ----------
function lobbyInfo(L, m) { return { code: L.code, mode: L.mode, have: L.members.length, need: L.need, ret: L.ret, test: !!L.test, host: !!(m && L.members[0] && L.members[0].sock === m.sock), spec: L.spec !== false }; }
function lobbyPush(L) { for (const m of L.members) m.sock.emit('lobby', lobbyInfo(L, m)); if (L.clan) soc.clanPush(L.clan, 'clan:match', { code: L.code, have: L.members.length, open: true }); }
function lobbyClose(L, msg) { lobbies.delete(L.code); for (const m of L.members) { m.sock.data.lobby = null; m.sock.emit('lobby', null); if (msg) m.sock.emit('err', msg); } if (L.clan) soc.clanPush(L.clan, 'clan:match', { code: L.code, have: 0, open: false }); }
function newLobby(host, mode, ret, clan, o) {
  let code; do { code = rid(2).slice(0, 4).toUpperCase(); } while (lobbies.has(code));
  const L = Object.assign({ code, mode, need: NEED[mode], members: [], ret: ret || null, clan: clan || null, spec: true }, o || {}); lobbies.set(code, L); return L;
}
function addToLobby(sock, L, deck) {
  const u = me(sock); L.members.push({ sock, pid: u.pid, deck: cleanDeck(deck) }); sock.data.lobby = L.code;
  if (L.members.length >= L.need) launch(L); else lobbyPush(L);
}
function launch(L) {
  lobbies.delete(L.code); for (const m of L.members) { m.sock.data.lobby = null; m.sock.emit('lobby', null); }
  if (L.clan) soc.clanPush(L.clan, 'clan:match', { code: L.code, have: L.need, open: false });
  if (L.mode === 'draft') return draft.create(L.members.map(m => ({ sock: m.sock, pid: m.pid })), { ret: L.ret });
  const es = L.members.slice(); while (es.length < L.need) es.push({ bot: true, deck: botDeck(), name: 'Bot ' + (es.length + 1) });
  startMatch(es, L.mode, L.ret, { spec: L.spec !== false, test: !!L.test, owner: L.owner, botDiff: L.botDiff });
}
function leaveWaiting(sock) {
  for (const q of Object.values(queues)) { const i = q.findIndex(e => e.sock === sock); if (i >= 0) q.splice(i, 1); }
  const L = lobbies.get(sock.data.lobby); if (!L) return; sock.data.lobby = null;
  if (L.members[0].sock === sock) lobbyClose(L, L.members.length > 1 ? 'Oda sahibi odadan ayrıldı' : null); else { L.members = L.members.filter(m => m.sock !== sock); lobbyPush(L); sock.emit('lobby', null); }
}

function releaseSocket(sock) { // ban/oturum sonlandırma: kuyruk, draft, maç, izleme bağlarını temizle
  leaveWaiting(sock); draft.leave(sock); const r = sock.data.ref; if (r && !r.room.done) dropPlayer(r.room, r.p);
  const rm = sock.data.spec; if (rm) { rm.specs.delete(sock); sock.data.spec = null; } if (sock.data.replay) { clearInterval(sock.data.replay.timer); sock.data.replay = null; }
}
function startMatch(entries, mode, ret, o) {
  o = o || {}; const n = entries.length, seed = crypto.randomBytes(4).readUInt32LE(0);
  const simOpts = o.towerHp ? { towerHp: o.towerHp } : undefined;
  const room = { id: rid(4), sim: new Sim(entries.map(e => e.deck), seed, simOpts), draft: o.draft || null, players: [], timer: null, done: false, mode, test: !!o.test, owner: o.owner || null, allowSpec: !!o.spec && !o.test,
    specs: new Set(), used: entries.map(() => []), sq: [], sacc: [], sc: 0, lastSpec: null,
    rec: { id: null, ts: Date.now(), mode, seed, opts: simOpts || null, decks: entries.map(e => e.deck), names: [], trs: [], acts: [], pub: !!o.spec && !o.test } };
  if (o.botDiff) room.sim.botDiff = o.botDiff;
  entries.forEach((e, pi) => {
    const team = n === 2 ? pi : pi >> 1;
    if (e.bot) { room.players.push({ pi, team, sock: null, pid: null, name: e.name || 'Bot', bot: true, dc: null, last: 0 }); room.sim.bots[pi] = true; room.rec.names.push(e.name || 'Bot'); room.rec.trs.push(null); return; }
    const u = byPid(e.pid), p = { pi, team, sock: e.sock, pid: e.pid, name: u.name, token: rid(12), dc: null, last: 0, mute: 0, emo: [] };
    room.players.push(p); tokens.set(p.token, { room, p }); e.sock.data.ref = { room, p }; room.rec.names.push(u.name); room.rec.trs.push(u.tr);
    if (mode !== 'draft' && !o.test && e.deck) { u.deck = e.deck.slice(); u.deckAt = Date.now(); persist(); }
  });
  rooms.set(room.id, room); if (room.test) applyCheats(room);
  room.players.forEach(p => { if (p.bot) return; announce(room, p, ret); const u = byPid(p.pid); if (u) pushPresence(u); });
  room.timer = setInterval(() => tick(room), DT * 1000);
  return room;
}
function announce(room, p, ret) { p.sock.emit('start', { pi: p.pi, team: p.team, n: room.players.length, token: p.token, names: room.players.map(x => x.name), ret: ret || p.ret || null, test: room.test }); if (ret) p.ret = ret; }

// --- kayıt (tekrar için): yalnızca BAŞARILI girişler + bot devralma/bitiş; sim seed'li olduğundan sunucuda birebir yeniden oynatılabilir ---
const act = (room, a) => { if (room.rec && !room.test) room.rec.acts.push([room.sim.tickN].concat(a)); };
function roomPlay(room, pi, i, x, y) { const ok = room.sim.play(pi, i, x, y); if (ok) act(room, ['p', pi, i, +(+x).toFixed(3), +(+y).toFixed(3)]); return ok; }
function setBot(room, pi, v) { if (room.sim.bots[pi] === v) return; room.sim.bots[pi] = v; act(room, ['b', pi, v ? 1 : 0]); }

// --- izleyici akışı: sunucudan alınan, gecikmeli (varsayılan ~1.5 sn), salt-okunur anlık görüntü ---
function specFrame(sim, used, viewers) {
  const sp = sim.snap(0); sp.hand = null; sp.el = null; sp.ally = null; sp.els = sim.p.map(p => Math.floor(p.el * 10) / 10); sp.used = used; sp.v = viewers; sp.n = sim.n; return sp;
}
function sendSpec(room, f) { room.lastSpec = f; for (const s of room.specs) s.emit('spec:snap', f); }
function feedSpec(room) {
  const f = specFrame(room.sim, room.used, room.specs.size); room.sq.push(f);
  if (room.sq.length <= SPEC_DELAY) return;
  const o = room.sq.shift(); room.sacc.push(...o.ev); if (++room.sc % 2) return; o.ev = room.sacc.splice(0); sendSpec(room, o);
}
function specSummary(room) {
  const s = room.sim, hp = [0, 0]; for (const e of s.ents) if (e.k === 't') hp[e.team] += e.hp / e.mh / 3;
  return { id: room.id, mode: room.mode, names: room.rec.names, trs: room.rec.trs, t: s.t, ph: s.phase, cr: s.crowns.slice(), hp: hp.map(x => Math.round(x * 100)), viewers: room.specs.size };
}
function endSpec(room) { // oyun bitti: gecikmeli kuyruğu boşalt, sonra sonucu bildir
  const fin = setInterval(() => { const o = room.sq.shift(); if (!o) { clearInterval(fin); for (const s of room.specs) s.emit('spec:end', { win: room.sim.winner, cr: room.sim.crowns.slice(), names: room.rec.names, used: room.used, t: room.sim.t }); return; } room.sacc.push(...o.ev); if (!room.sq.length) { o.ev = room.sacc.splice(0); sendSpec(room, o); } }, 50);
}

function tick(room) {
  const s = room.sim; s.step(DT);
  for (const e of s.ev) if (e.e === 'play') { const u = room.used[e.own]; if (u && u.length < 60) u.push(e.key); }
  for (const p of room.players) if (p.sock) p.sock.emit('snap', s.snap(p.pi));
  if (room.specs.size) feedSpec(room); else room.sq.length = 0;
  s.ev.length = 0;
  if (s.over && !room.done) { room.done = true; clearInterval(room.timer); settle(room); if (room.specs.size) endSpec(room);
    // oyuncular maç biter bitmez serbest kalır (yeniden oyna / yeni kuyruk hemen çalışsın); izleyici akışı 10 sn daha açık kalır
    for (const p of room.players) { if (p.token) tokens.delete(p.token); clearTimeout(p.dc); if (p.sock && p.sock.data.ref && p.sock.data.ref.room === room) p.sock.data.ref = null; const u = p.pid && byPid(p.pid); if (u) pushPresence(u); }
    setTimeout(() => { rooms.delete(room.id); for (const sp of room.specs) sp.data.spec = null; room.specs.clear(); }, 10000).unref(); }
}
function settle(room) { // kupa/zafer kayıtları sunucuda tutulur (test maçları kayda geçmez)
  if (room.test) return;
  const w = room.sim.winner, four = room.players.length === 4, hum = room.players.filter(p => !p.bot);
  for (const p of hum) { const u = byPid(p.pid); if (!u) continue; u.games++; let d = 0, won = false;
    if (w >= 0) { if (p.team === w) { u.win++; d = four ? 20 : 30; u.tr += d; won = true; } else { d = -(four ? 15 : 25); u.tr = Math.max(0, u.tr + d); } }
    soc.onResult(u, d, won); sendMe(u); }
  const r = room.rec; r.id = room.id; r.dur = room.sim.tickN * DT; r.w = w; r.cr = room.sim.crowns.slice();
  db.replays.unshift(r); if (db.replays.length > 40) db.replays.length = 40;
  for (const p of hum) { const u = byPid(p.pid); if (u) { u.replays.unshift(r.id); if (u.replays.length > 10) u.replays.length = 10; } }
  const res = w < 0 ? 'draw' : 'win';
  store.append('matches', { matchId: room.id, mode: room.mode, players: room.players.map(p => ({ pid: p.pid, name: p.name, team: p.team, bot: !!p.bot, deck: room.rec.decks[p.pi] })), playerPids: hum.map(p => p.pid), cardsUsed: room.used, winnerTeam: w, result: res, crowns: room.sim.crowns.slice(), duration: Math.round(room.sim.tickN * DT), createdAt: Date.now() });
  if (room.draft) store.append('drafts', Object.assign({}, room.draft, { matchId: room.id, result: { winnerTeam: w, crowns: room.sim.crowns.slice(), result: res }, createdAt: Date.now() }));
  persist(); for (const p of hum) { const u = byPid(p.pid); if (u) soc.afterMatch(u); }
}
function dropPlayer(room, p) {
  if (room.done) return;
  if (room.players.length === 2 || room.test && room.owner === p.pid) { act(room, ['f', 1 - p.team]); room.sim.finish(1 - p.team); return; }
  p.gone = true; setBot(room, p.pi, true); // 2v2: bot devralır
  if (room.players.every(q => q.bot || q.gone)) { act(room, ['f', -1]); room.sim.finish(-1); } // kimse kalmadıysa maçı kapat
}

// --- yönetici hileleri: yalnızca YETKİLİ hesabın kendi oluşturduğu TEST maçında, yalnızca o oyuncu/takımı için ---
const CHEATS = ['elixir', 'invincible', 'maxdmg', 'stopbot', 'fastmatch'];
function applyCheats(room) {
  const o = room.owner && online.get(room.owner); const sim = room.sim; sim.cheats = { elixir: false, invincible: false, maxdmg: false, stopbot: false, fastmatch: false };
  if (!room.test || !o || !isAdmin(o)) return;
  const p = room.players.find(x => x.pid === room.owner); if (!p) return; sim.cpi = new Set([p.pi]); sim.cteams = new Set([p.team]);
  for (const k of CHEATS) sim.cheats[k] = !!(o.data.cheats && o.data.cheats[k]);
}

// ---------- bağlantı ----------
io.on('connection', sock => {
  const U = () => me(sock);
  const need = () => { const u = U(); if (!u) sock.emit('err', 'Önce sunucuya giriş yapılmalı'); return u; };
  soc.attach(sock); admin.attach(sock);
  const busy = () => !!(sock.data.ref || sock.data.draft);

  sock.on('hello', d => {
    const id = d && d.id; if (typeof id !== 'string' || id.length < 16 || id.length > 64) return;
    let u = db.users[id];
    if (!u) { let nm = String((d.name || 'Oyuncu')).replace(/[^\p{L}\p{N}_ -]/gu, '').trim().slice(0, 14); if (nm.length < 3) nm = 'Oyuncu';
      while (byName(nm)) nm = nm.slice(0, 10) + (1000 + Math.random() * 9000 | 0);
      u = db.users[id] = { id, pid: rid(6), name: nm, nl: nm.toLowerCase(), changed: false, tr: Math.min(5000, Math.max(0, d.tr | 0)), win: Math.max(0, d.win | 0), games: Math.max(0, d.games | 0), friends: [], clan: null, created: Date.now() }; persist(); }
    soc.ensureUser(u);
    const bn = admin.activeBan(u); if (bn) { sock.data.bannedUid = id; sock.data.uid = null; trackBanned(id, sock); return sock.emit('banned', admin.bannedPayload(bn)); }
    const old = online.get(u.pid); if (old && old !== sock) { old.data.uid = null; old.disconnect(true); }
    const wasAway = Date.now() - (u.seen || 0) > 3 * 60e3;
    sock.data.uid = id; online.set(u.pid, sock); sendMe(u); sendFriends(u); pushPresence(u);
    if (wasAway) for (const p of u.friends) { const f = byPid(p); if (f) { f.notifs = f.notifs.filter(n => !(n.type === 'friend_online' && n.data && n.data.pid === u.pid)); soc.notify(f, 'friend_online', u.name + ' çevrimiçi oldu.', { pid: u.pid }); } }
    u.seen = Date.now(); persist(); sock.emit('notif:count', soc.unread(u)); draft.onHello(sock, u);
    if (u.clan && db.clans[u.clan]) sock.emit('clan', soc.clanFull(db.clans[u.clan], u.pid)); else if (u.clan) { u.clan = null; sendMe(u); }
  });

  // ---- Yönetici girişi: şifre YALNIZCA sunucu ortam değişkeninde (ADMIN_PASSWORD) tutulur ----
  const sha = x => crypto.createHash('sha256').update(String(x)).digest();
  sock.on('admin:login', d => {
    const u = need(); if (!u) return;
    const ip = sock.handshake.address, now = Date.now(), A = (adminTries[ip] = adminTries[ip] || { n: 0, until: 0 });
    if (now < A.until) return sock.emit('admin:fail', 'Çok fazla deneme. ' + Math.ceil((A.until - now) / 1000) + ' sn bekle.');
    const secret = process.env.ADMIN_PASSWORD;
    const ok = !!secret && d && typeof d.pw === 'string' && d.pw.length < 200 && crypto.timingSafeEqual(sha(d.pw), sha(secret));
    if (ok) { A.n = 0; sock.data.admin = now + ADMIN_TTL; sock.data.cheats = sock.data.cheats || {}; admin.log(u, null, 'admin_login', 'Yönetici girişi', 'admin'); return sock.emit('admin:ok'); }
    A.n++; (db.adminLog = db.adminLog || []).push({ t: now, ip, pid: u.pid }); if (db.adminLog.length > 200) db.adminLog.shift(); persist();
    console.warn('[admin] başarısız giriş', ip, u.pid); admin.log(null, u, 'admin_login_fail', 'Başarısız yönetici girişi', 'admin');
    if (A.n >= 5) { A.until = now + 60000; A.n = 0; }
    sock.emit('admin:fail', secret ? 'Yanlış şifre.' : 'Sunucuda ADMIN_PASSWORD tanımlı değil.');
  });
  const adminOnly = () => { if (!isAdmin(sock)) { sock.emit('err', 'Yetkisiz işlem'); return false; } return true; };
  // test maçı: yönetici kendi özel odasını (1v1/2v2) açar; eksik oyuncular botla dolar; izleme varsayılan kapalı
  sock.on('admin:test', d => { const u = need(); if (!u || !adminOnly() || busy()) return; leaveWaiting(sock); const mode = d && d.mode === '2v2' ? '2v2' : '1v1';
    const L = newLobby(sock, mode, null, null, { test: true, owner: u.pid, spec: !!(d && d.spec), botDiff: ['easy', 'medium', 'hard'].includes(d && d.diff) ? d.diff : 'medium' }); addToLobby(sock, L, d && d.deck); });
  sock.on('lobby:start', () => { const u = need(); if (!u) return; const L = lobbies.get(sock.data.lobby); if (!L || !L.test || L.members[0].sock !== sock) return sock.emit('err', 'Maçı yalnızca test odasının sahibi başlatabilir'); if (!adminOnly()) return; launch(L); });
  sock.on('admin:cheat', d => {
    const u = need(); if (!u || !adminOnly() || !d || typeof d.on !== 'boolean') return; const k = String(d.key);
    sock.data.cheats = sock.data.cheats || {};
    const r = sock.data.ref, room = r && r.room;
    if (CHEATS.includes(k) || k === 'instantwin') {
      if (r && !(room.test && room.owner === u.pid)) { sock.emit('err', 'Hileler yalnızca kendi oluşturduğun test maçlarında kullanılabilir'); return sock.emit('admin:cheats', Object.assign({}, sock.data.cheats, { [k]: false })); } // herkese açık/dereceli maç: engelle
      if (k === 'instantwin') { if (d.on && room) room.sim.cheatKill(r.p.team); return sock.emit('admin:cheats', sock.data.cheats); }
      sock.data.cheats[k] = d.on; if (room) applyCheats(room);
    } else if (['gold', 'xp'].includes(k)) sock.data.cheats[k] = d.on; // hesap ekonomisi istemcide tutulur
    sock.emit('admin:cheats', sock.data.cheats);
  });
  sock.on('rename', d => { const u = need(); if (!u) return;
    if (u.changed) return sock.emit('err', 'İsim değiştirme hakkı kullanıldı');
    const nm = String(d && d.name || '').trim(); if (!validName(nm)) return sock.emit('err', 'İsim 3-14 karakter olmalı (harf, rakam, _ - boşluk)');
    if (soc.filterText(nm).bad) return sock.emit('err', 'Bu isim uygun değil');
    const o = byName(nm); if (o && o !== u) return sock.emit('err', 'Bu kullanıcı adı alınmış');
    u.name = nm; u.nl = nm.toLowerCase(); u.changed = true; persist(); sendMe(u); sendFriends(u); pushPresence(u);
    for (const r of [...new Set(Object.values(db.users).filter(x => x.friends.includes(u.pid)))]) sendFriends(r);
    if (u.clan) soc.clanPush(u.clan, 'clan:members'); sock.emit('info', 'Kullanıcı adın "' + nm + '" olarak değişti. Bu hak bir daha kullanılamaz.');
  });
  // Bot maçı sonucu istemciden bildirilir (sunucu doğrulayamaz): liderlik tablosunu korumak için sınırlandırıldı
  const SOLO_CD = +process.env.SOLO_COOLDOWN_MS || 60000, SOLO_CAP = 1000;
  sock.on('solo', d => { const u = U(); if (!u || busy()) return; const now = Date.now(); if (now - (u.soloAt || 0) < SOLO_CD) return; u.soloAt = now; u.games++;
    if (d && d.w) { u.win++; if (u.tr < SOLO_CAP) u.tr = Math.min(SOLO_CAP, u.tr + 15); } else if (d && d.w === false) u.tr = Math.max(0, u.tr - 10);
    persist(); sendMe(u); });

  // arkadaşlar
  sock.on('friend:add', d => { const u = need(); if (!u) return; const nm = String(d && d.name || '').trim();
    if (!nm) return sock.emit('err', 'Kullanıcı adı gir');
    const f = byName(nm); if (!f) return sock.emit('err', '"' + nm + '" adlı kullanıcı bulunamadı');
    if (f === u) return sock.emit('err', 'Kendini arkadaş olarak ekleyemezsin');
    if (u.friends.includes(f.pid)) return sock.emit('err', f.name + ' zaten arkadaş listende');
    u.friends.push(f.pid); f.friends.push(u.pid); persist(); sendFriends(u); sendFriends(f);
    sock.emit('info', f.name + ' arkadaş listene eklendi'); emitTo(f, 'info', u.name + ' seni arkadaş olarak ekledi'); soc.notify(f, 'friend', u.name + ' seni arkadaş olarak ekledi.', { pid: u.pid });
  });
  sock.on('friend:remove', d => { const u = need(); if (!u) return; const f = byPid(d && d.pid);
    if (!f || !u.friends.includes(f.pid)) return sock.emit('err', 'Bu kişi arkadaş listende değil');
    u.friends = u.friends.filter(p => p !== f.pid); f.friends = f.friends.filter(p => p !== u.pid); persist(); sendFriends(u); sendFriends(f); sock.emit('info', f.name + ' arkadaşlıktan çıkarıldı');
  });
  sock.on('friend:invite', d => { const u = need(); if (!u || busy()) return; const f = byPid(d && d.pid), mode = d && d.mode === '2v2' ? '2v2' : '1v1';
    if (!f || !u.friends.includes(f.pid)) return sock.emit('err', 'Bu kişi arkadaş listende değil');
    const fs_ = sockOf(f); if (!fs_) return sock.emit('err', f.name + ' çevrimdışı'); if (fs_.data.ref || fs_.data.draft) return sock.emit('err', f.name + ' şu an maçta');
    leaveWaiting(sock); const L = newLobby(sock, mode); addToLobby(sock, L, d.deck); fs_.emit('invite', { code: L.code, mode, from: u.name }); soc.notify(f, 'invite', u.name + ' seni ' + mode + ' maça davet etti (kod: ' + L.code + ').', { code: L.code });
    sock.emit('info', f.name + ' adlı arkadaşına ' + mode + ' daveti gönderildi');
  });

  // eşleşme / oda
  sock.on('queue', d => { const u = need(); if (!u || busy()) return; leaveWaiting(sock); const mode = d && d.mode === '2v2' ? '2v2' : d && d.mode === 'draft' ? 'draft' : '1v1', q = queues[mode];
    q.push({ sock, deck: cleanDeck(d && d.deck) }); sock.emit('lobby', { code: null, mode, have: q.length, need: NEED[mode] });
    if (q.length >= NEED[mode]) { const es = q.splice(0, NEED[mode]).filter(e => e.sock.connected); if (es.length < NEED[mode]) { es.forEach(e => q.push(e)); return; } es.forEach(e => { e.sock.data.lobby = null; e.sock.emit('lobby', null); }); if (mode === 'draft') draft.create(es.map(e => ({ sock: e.sock, pid: me(e.sock).pid }))); else startMatch(es.map(e => ({ sock: e.sock, pid: me(e.sock).pid, deck: e.deck })), mode, null, { spec: true }); }
    else for (const e of q) e.sock.emit('lobby', { code: null, mode, have: q.length, need: NEED[mode] }); });
  sock.on('create', d => { const u = need(); if (!u || busy()) return; leaveWaiting(sock); addToLobby(sock, newLobby(sock, d && d.mode === '2v2' ? '2v2' : d && d.mode === 'draft' ? 'draft' : '1v1', null, null, { spec: !(d && d.spec === false) }), d && d.deck); });
  sock.on('join', d => { const u = need(); if (!u || busy()) return; const L = lobbies.get(String(d && d.code || '').toUpperCase().trim());
    if (!L || L.members.some(m => m.sock === sock)) return sock.emit('err', 'Oda bulunamadı veya kapandı'); leaveWaiting(sock); addToLobby(sock, L, d.deck); });
  sock.on('cancel', () => leaveWaiting(sock));
  sock.on('play', d => { const r = sock.data.ref; if (!r || !d) return; const now = Date.now(); if (now - r.p.last < 120) return; r.p.last = now; roomPlay(r.room, r.p.pi, d.i | 0, +d.x, +d.y); });
  sock.on('leave', () => { const r = sock.data.ref; if (r) dropPlayer(r.room, r.p); });
  sock.on('rejoin', d => { const t = tokens.get(d && d.token); if (!t || t.room.done || !me(sock) || me(sock).pid !== t.p.pid) return sock.emit('err', 'Maç bulunamadı'); clearTimeout(t.p.dc); t.p.dc = null; t.p.gone = false; t.p.sock = sock; sock.data.ref = t; if (t.room.players.length === 4) setBot(t.room, t.p.pi, false); announce(t.room, t.p); });

  // ---- maç içi hızlı mesaj / emoji (hazır içerik; sunucu doğrular, bekleme + spam sınırı) ----
  const EMO = { m: 8, e: 10 };
  sock.on('emote', d => { const r = sock.data.ref; if (!r || !d || !(d.k in EMO) || !Number.isInteger(d.id) || d.id < 0 || d.id >= EMO[d.k]) return; const p = r.p, now = Date.now(); const mu = me(sock); if (mu && admin.isMuted(mu)) return sock.emit('err', 'Sohbet erişimin kapatıldı');
    if (now < p.mute) return sock.emit('err', 'Çok hızlı mesaj gönderiyorsun'); if (now - (p.lastEmo || 0) < 1500) return; p.lastEmo = now;
    p.emo = p.emo.filter(t => now - t < 10000); p.emo.push(now); if (p.emo.length > 5) { p.mute = now + 15000; p.emo = []; return sock.emit('err', 'Spam algılandı: 15 sn susturuldun'); }
    const out = { pi: p.pi, team: p.team, k: d.k, id: d.id }; for (const q of r.room.players) if (q.sock) q.sock.emit('emote', out); for (const s of r.room.specs) s.emit('emote', out); });

  // ---- izleyici (salt okunur) ----
  const stopWatch = () => { const rm = sock.data.spec; if (rm) { rm.specs.delete(sock); sock.data.spec = null; } if (sock.data.replay) { clearInterval(sock.data.replay.timer); sock.data.replay = null; } };
  sock.on('spec:list', () => { if (!need()) return; const live = [...rooms.values()].filter(r => r.allowSpec && !r.done).map(specSummary).sort((a, b) => Math.max(...b.trs) - Math.max(...a.trs));
    sock.emit('spec:list', { live, replays: replayList(U()) }); });
  sock.on('spec:watch', d => { const u = need(); if (!u) return; if (busy()) return sock.emit('err', 'Maçtayken başka maçı izleyemezsin'); const room = rooms.get(d && d.id);
    if (!room || !room.allowSpec || room.done) return sock.emit('err', 'Maç bulunamadı, bitti veya izlemeye kapalı'); stopWatch(); leaveWaiting(sock);
    room.specs.add(sock); sock.data.spec = room; sock.emit('spec:start', { id: room.id, mode: room.mode, names: room.rec.names, trs: room.rec.trs, n: room.players.length, replay: false, delay: SPEC_DELAY * DT }); if (room.lastSpec) sock.emit('spec:snap', room.lastSpec); });
  sock.on('spec:leave', stopWatch);
  const replayList = u => { const own = new Set(u ? u.replays : []); return db.replays.filter(r => r.pub || own.has(r.id)).slice(0, 25).map(r => ({ id: r.id, ts: r.ts, mode: r.mode, names: r.names, trs: r.trs, dur: r.dur, w: r.w, cr: r.cr, mine: own.has(r.id) })); };
  sock.on('replay:watch', d => { const u = need(); if (!u) return; if (busy()) return sock.emit('err', 'Maçtayken tekrar izleyemezsin'); const rec = db.replays.find(r => r.id === (d && d.id)); if (!rec) return sock.emit('err', 'Tekrar bulunamadı');
    if (!rec.pub && !u.replays.includes(rec.id)) return sock.emit('err', 'Bu tekrarı izleme iznin yok'); stopWatch(); leaveWaiting(sock);
    const sim = new Sim(rec.decks, rec.seed, rec.opts || undefined), used = rec.decks.map(() => []), R = { timer: null, speed: 1, i: 0 }; sock.data.replay = R;
    sock.emit('spec:start', { id: rec.id, mode: rec.mode, names: rec.names, trs: rec.trs, n: rec.decks.length, replay: true, dur: rec.dur });
    let acc = [], k = 0;
    R.timer = setInterval(() => { for (let s = 0; s < R.speed * 2 && !sim.over; s++) { while (R.i < rec.acts.length && rec.acts[R.i][0] <= sim.tickN) { const a = rec.acts[R.i++]; if (a[1] === 'p') sim.play(a[2], a[3], a[4], a[5]); else if (a[1] === 'b') sim.bots[a[2]] = !!a[3]; else if (a[1] === 'f') sim.finish(a[2]); }
        sim.step(DT); for (const e of sim.ev) if (e.e === 'play' && used[e.own].length < 60) used[e.own].push(e.key); acc.push(...sim.ev); sim.ev.length = 0; }
      const f = specFrame(sim, used, 1); f.ev = acc.splice(0); f.rp = { speed: R.speed, t: sim.t, dur: rec.dur }; sock.emit('spec:snap', f);
      if (sim.over) { clearInterval(R.timer); sock.emit('spec:end', { win: sim.winner, cr: sim.crowns.slice(), names: rec.names, used, t: sim.t, replay: true }); } }, 100); });
  sock.on('replay:speed', d => { const R = sock.data.replay; if (R && [1, 2, 4].includes(d && d.s)) R.speed = d.s; });

  sock.on('disconnect', () => {
    if (sock.data.bannedUid && bannedSocks.has(sock.data.bannedUid)) bannedSocks.get(sock.data.bannedUid).delete(sock);
    const u = U(); leaveWaiting(sock); stopWatch(); draft.onDisconnect(sock);
    if (u && online.get(u.pid) === sock) { online.delete(u.pid); u.seen = Date.now(); persist(); pushPresence(u); }
    const r = sock.data.ref; if (!r || r.room.done || r.p.sock !== sock) return;
    r.p.sock = null; r.p.dc = setTimeout(() => dropPlayer(r.room, r.p), GRACE);
  });

  // ---- draft ----
  sock.on('draft:pick', d => draft.pick(sock, d));
  sock.on('draft:leave', () => draft.leave(sock));
  // ---- hesap: isteğe bağlı parola (başka cihazdan giriş için) ----
  sock.on('account:setpw', d => { const u = need(); if (!u) return; const pw = d && d.pw; if (typeof pw !== 'string' || pw.length < 6 || pw.length > 64) return sock.emit('err', 'Şifre 6-64 karakter olmalı');
    if (u.pw && !verifyPassword(String(d.old || ''), u.pw)) return sock.emit('err', 'Mevcut şifre hatalı'); u.pw = hashPassword(pw); persist(); sendMe(u); sock.emit('info', 'Şifren kaydedildi. Başka cihazdan "Hesaba Giriş" ile girebilirsin.'); store.flushNow().catch(() => {}); });
  sock.on('account:login', d => { const ip = sock.handshake.address, T = (ctxLogin[ip] = ctxLogin[ip] || { n: 0, until: 0 }), now = Date.now();
    if (now < T.until) return sock.emit('account:fail', 'Çok fazla deneme. ' + Math.ceil((T.until - now) / 1000) + ' sn bekle.');
    const name = String(d && d.name || '').trim().slice(0, 14), pw = String(d && d.pw || '').slice(0, 64), u = name ? byName(name) : null; const okp = u && u.pw ? verifyPassword(pw, u.pw) : (verifyPassword(pw, DUMMY), false);
    if (!okp) { T.n++; if (T.n >= 5) { T.until = now + 5 * 60e3; T.n = 0; } return sock.emit('account:fail', 'Kullanıcı adı veya şifre hatalı'); } T.n = 0;
    const bn = admin.activeBan(u); if (bn) { sock.data.bannedUid = u.id; trackBanned(u.id, sock); return sock.emit('banned', admin.bannedPayload(bn)); } sock.emit('account:ok', { id: u.id, name: u.name }); });

  // klan maçı daveti (rütbe: Üye ve üstü)
  sock.on('clan:match', d => { const u = need(); if (!u || busy()) return; const c = soc.myClan(u); if (!c) return sock.emit('err', 'Bir klanda değilsin');
    if (soc.rankOf(c, u.pid) < 1) return sock.emit('err', 'Klan maçı açmak için Üye rütbesi gerekir'); const mode = d && d.mode === '2v2' ? '2v2' : '1v1';
    leaveWaiting(sock); const L = newLobby(sock, mode, 'clan', c.id); const m = soc.addMsg(c, { t: 'match', pid: u.pid, mode, code: L.code, text: '' }); addToLobby(sock, L, d.deck); soc.clanPush(c.id, 'clan:msg', soc.msgOut(c, m)); });
});

if (require.main === module) { const PORT = process.env.PORT || 3000;
  ready.then(() => srv.listen(PORT, '0.0.0.0', () => console.log('CrownFall http://0.0.0.0:' + PORT + ' · depo: ' + store.kind)), e => { console.error('\n✖ ' + e.message + '\n'); process.exit(1); }); }
module.exports = { io, db, lobbies, rooms, queues, flush, soc, admin, draft, store, ready, startMatch, tokens };
