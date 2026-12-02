// CrownFall sunucusu: hesaplar (kalıcı), arkadaşlar, klan + sohbet, lobiler (1v1/2v2), yetkili simülasyon, yeniden bağlanma.
const express = require('express'), http = require('http'), path = require('path'), fs = require('fs'), crypto = require('crypto');
const { Server } = require('socket.io');
const { Sim, CARDS } = require('../shared/sim.js');

const app = express(), srv = http.createServer(app), io = new Server(srv);
app.use('/shared', express.static(path.join(__dirname, '../shared')));
app.use(express.static(path.join(__dirname, '../public')));
app.get('/health', (q, r) => r.send('ok'));

const DT = .05, GRACE = 25000;
const DATA = process.env.DATA_DIR || path.join(__dirname, '../data'), DBF = path.join(DATA, 'db.json');
let db = { users: {}, clans: {} };
try { db = JSON.parse(fs.readFileSync(DBF, 'utf8')); } catch (e) { /* ilk çalıştırma */ }
let dirty = false; const persist = () => { dirty = true; };
function flush() { if (!dirty) return; dirty = false; try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(DBF + '.tmp', JSON.stringify(db)); fs.renameSync(DBF + '.tmp', DBF); } catch (e) { console.error('kayıt hatası', e.message); } }
setInterval(flush, 3000).unref(); process.on('SIGINT', () => { flush(); process.exit(0); }); process.on('SIGTERM', () => { flush(); process.exit(0); });

// ---------- küfür filtresi (normalize edip kök/tam eşleşme; sansürler, kullanıcı adı ve klan adı reddedilir) ----------
const norm = w => w.toLowerCase().replace(/[çÇ]/g, 'c').replace(/[ğĞ]/g, 'g').replace(/[ıİ]/g, 'i').replace(/[öÖ]/g, 'o').replace(/[şŞ]/g, 's').replace(/[üÜ]/g, 'u')
  .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/@/g, 'a').replace(/\$/g, 's').replace(/[^a-z]/g, '').replace(/(.)\1{2,}/g, '$1$1');
const BAD_EXACT = new Set(['amk', 'aq', 'oc', 'sik', 'pic', 'got', 'dick', 'ibne', 'gavat', 'yarak', 'yarrak']);
const BAD_PREFIX = ['siktir', 'sikerim', 'sikik', 'sikeyim', 'orospu', 'pezevenk', 'kahpe', 'amina', 'aminakoy', 'gotveren', 'fuck', 'shit', 'bitch', 'asshole', 'cunt', 'nigger', 'nigga', 'whore', 'slut', 'yarrak'];
const badWord = w => { const n = norm(w); return !!n && (BAD_EXACT.has(n) || BAD_PREFIX.some(b => n.startsWith(b))); };
function clean(text) { return String(text).split(/(\s+)/).map(w => /\S/.test(w) && badWord(w) ? '*'.repeat(w.length) : w).join(''); }
const isBad = text => clean(text) !== String(text);
const EMOTES = ['gg', 'laugh', 'cry', 'angry', 'love', 'crown', 'clap', 'think'];

// ---------- yönetici (gizli test menüsü) ----------
// Şifre YALNIZCA sunucu ortam değişkeninden gelir: CROWNFALL_ADMIN_PASSWORD. Tanımlı değilse yönetici girişi tamamen kapalıdır.
// İsteğe bağlı: CROWNFALL_ADMIN_PIDS=pid1,pid2 ile yalnızca bu hesapların deneme yapmasına izin verilir.
const ADMIN_PW = process.env.CROWNFALL_ADMIN_PASSWORD || '';
const ADMIN_PIDS = (process.env.CROWNFALL_ADMIN_PIDS || '').split(',').map(x => x.trim()).filter(Boolean);
const ADMIN_SALT = crypto.randomBytes(16), ADMIN_HASH = ADMIN_PW ? crypto.scryptSync(ADMIN_PW, ADMIN_SALT, 32) : null;
const ADMIN_TRIES = new Map(), ADMIN_LOG = path.join(DATA, 'admin-log.jsonl');
const CHEATS = ['infElixir', 'infCards', 'noDmg', 'maxDmg', 'botStop', 'killTower', 'speed'];
function alog(o) { try { fs.mkdirSync(DATA, { recursive: true }); fs.appendFileSync(ADMIN_LOG, JSON.stringify(Object.assign({ ts: new Date().toISOString() }, o)) + '\n'); } catch (e) { /* günlük yazılamazsa giriş akışı bozulmaz */ } }
const clientIp = s => { const h = s.handshake || {}, f = h.headers && h.headers['x-forwarded-for']; return String(f ? f.split(',')[0] : h.address || 'x').trim(); };

const online = new Map();   // pid -> socket
const lobbies = new Map();  // kod -> {code,mode,need,members:[{sock,pid,deck}],ret,clan}
const tokens = new Map();
const NEED = { '1v1': 2, '2v2': 4 };
// Tek yetkili kuyruk yöneticisi: ekleme, iptal, zaman aşımı, kopma ve eşleştirme buradan geçer.
const QTIME = 120000;
const Q = {
  '1v1': [], '2v2': [],
  add(sock, mode, deck) { this.remove(sock); this[mode].push({ sock, deck, t: Date.now() }); this.update(mode); this.match(mode); },
  remove(sock) { let had = false; for (const m of ['1v1', '2v2']) { const q = this[m], i = q.findIndex(e => e.sock === sock); if (i >= 0) { q.splice(i, 1); had = true; this.update(m); } } return had; },
  update(m) { for (const e of this[m]) e.sock.emit('lobby', { code: null, mode: m, have: this[m].length, need: NEED[m] }); },
  match(m) {
    const q = this[m];
    q.splice(0, q.length, ...q.filter(e => e.sock.connected && me(e.sock)));                  // kopmuş soketleri ele
    while (q.length >= NEED[m]) { const es = q.splice(0, NEED[m]); es.forEach(e => e.sock.emit('lobby', null)); startMatch(es.map(e => ({ sock: e.sock, pid: me(e.sock).pid, deck: e.deck })), m); }
    this.update(m);
  },
  sweep(now) { for (const m of ['1v1', '2v2']) for (const e of [...this[m]]) if (now - e.t > QTIME) { this.remove(e.sock); e.sock.emit('lobby', null); e.sock.emit('err', 'Rakip bulunamadı, arama zaman aşımına uğradı'); } }
};
setInterval(() => Q.sweep(Date.now()), 5000).unref();

const byPid = pid => Object.values(db.users).find(u => u.pid === pid);
const byName = n => Object.values(db.users).find(u => u.nl === n.toLowerCase());
const validName = n => typeof n === 'string' && /^[\p{L}\p{N}_ -]{3,14}$/u.test(n.trim());
const cleanDeck = d => (Array.isArray(d) && d.length === 8 && new Set(d).size === 8 && d.every(k => typeof k === 'string' && CARDS[k])) ? d : Sim.DEFAULT.slice();
const rid = n => crypto.randomBytes(n).toString('hex');
const me = sock => sock.data.uid ? db.users[sock.data.uid] : null;
const sockOf = u => online.get(u.pid);
const status = u => { const s = online.get(u.pid); return !s ? 'off' : s.data.ref ? 'match' : 'on'; };
const brief = u => ({ pid: u.pid, name: u.name, tr: u.tr, st: status(u) });
const emitTo = (u, ev, d) => { const s = sockOf(u); if (s) s.emit(ev, d); };

// ---------- profil / arkadaşlar ----------
function clanInfo(c) { return c && { id: c.id, name: c.name, desc: c.desc, badge: c.badge, minTr: c.minTr, count: c.members.length }; }
function sendMe(u) { emitTo(u, 'me', { pid: u.pid, name: u.name, changed: !!u.changed, tr: u.tr, win: u.win, games: u.games, clan: u.clan && db.clans[u.clan] ? clanInfo(db.clans[u.clan]) : null }); }
function sendFriends(u) { emitTo(u, 'friends', u.friends.map(byPid).filter(Boolean).map(brief)); }
function pushPresence(u) { for (const p of u.friends) { const f = byPid(p); if (f) sendFriends(f); } if (u.clan) clanPush(u.clan, 'clan:members'); }

// ---------- klan ----------
function clanMembers(c) { return c.members.map(byPid).filter(Boolean).map(m => Object.assign(brief(m), { role: m.pid === c.leader ? 'Lider' : 'Üye' })); }
function msgOut(c, m) { const u = byPid(m.pid) || { name: '?', tr: 0 }; const o = { id: m.id, t: m.t, ts: m.ts, pid: m.pid, name: u.name, tr: u.tr, role: m.pid === c.leader ? 'Lider' : 'Üye', text: m.text, emote: m.emote, deck: m.deck, res: m.res };
  if (m.t === 'match') { const L = lobbies.get(m.code); Object.assign(o, { code: m.code, mode: m.mode, have: L ? L.members.length : 0, need: NEED[m.mode], open: !!L }); } return o; }
function clanPush(cid, ev, data) { const c = db.clans[cid]; if (!c) return; const d = data || (ev === 'clan:members' ? { id: c.id, members: clanMembers(c) } : null);
  for (const p of c.members) { const s = online.get(p); if (s) s.emit(ev, d); } }
function clanFull(c) { return Object.assign(clanInfo(c), { leader: c.leader, members: clanMembers(c), msgs: c.msgs.slice(-60).map(m => msgOut(c, m)) }); }
function addMsg(c, m) { m.id = rid(4); m.ts = Date.now(); c.msgs.push(m); if (c.msgs.length > 150) c.msgs.splice(0, c.msgs.length - 150); persist(); return m; }
function leaveClan(u) {
  const c = db.clans[u.clan]; u.clan = null; if (!c) return; c.members = c.members.filter(p => p !== u.pid);
  if (!c.members.length) delete db.clans[c.id]; else { if (c.leader === u.pid) c.leader = c.members[0]; clanPush(c.id, 'clan:members'); }
  persist();
}

// ---------- lobi / maç ----------
function lobbyInfo(L) { return { code: L.code, mode: L.mode, have: L.members.length, need: L.need, ret: L.ret }; }
function lobbyPush(L) { for (const m of L.members) m.sock.emit('lobby', lobbyInfo(L)); if (L.clan) clanPush(L.clan, 'clan:match', { code: L.code, have: L.members.length, open: true }); }
function lobbyClose(L, msg) { lobbies.delete(L.code); for (const m of L.members) { m.sock.data.lobby = null; m.sock.emit('lobby', null); if (msg) m.sock.emit('err', msg); } if (L.clan) clanPush(L.clan, 'clan:match', { code: L.code, have: 0, open: false }); }
function newLobby(host, mode, ret, clan) {
  let code; do { code = rid(2).slice(0, 4).toUpperCase(); } while (lobbies.has(code));
  const L = { code, mode, need: NEED[mode], members: [], ret: ret || null, clan: clan || null }; lobbies.set(code, L); return L;
}
function addToLobby(sock, L, deck) {
  const u = me(sock); L.members.push({ sock, pid: u.pid, deck: cleanDeck(deck) }); sock.data.lobby = L.code;
  if (L.members.length >= L.need) { lobbies.delete(L.code); for (const m of L.members) { m.sock.data.lobby = null; m.sock.emit('lobby', null); } if (L.clan) clanPush(L.clan, 'clan:match', { code: L.code, have: L.need, open: false }); startMatch(L.members, L.mode, L.ret); }
  else lobbyPush(L);
}
function leaveWaiting(sock) {
  Q.remove(sock);
  const L = lobbies.get(sock.data.lobby); if (!L) return; sock.data.lobby = null;
  if (L.members[0].sock === sock) lobbyClose(L, L.members.length > 1 ? 'Oda sahibi odadan ayrıldı' : null); else { L.members = L.members.filter(m => m.sock !== sock); lobbyPush(L); sock.emit('lobby', null); }
}

function randDeck() { const ks = Object.keys(CARDS), a = []; while (a.length < 8) { const k = ks[Math.random() * ks.length | 0]; if (!a.includes(k)) a.push(k); } return a; }
function startMatch(entries, mode, ret, opts) {
  opts = opts || {}; const test = !!opts.test, n = test ? 2 : entries.length;
  const sim = new Sim(test ? [entries[0].deck, randDeck()] : entries.map(e => e.deck));
  if (test) { sim.bots[1] = true; sim.level[1] = ['easy', 'medium', 'hard'].includes(opts.level) ? opts.level : 'medium'; }
  const room = { sim, players: [], timer: null, done: false, mode, test };
  entries.forEach((e, pi) => { const u = byPid(e.pid), p = { pi, team: n === 2 ? pi : pi >> 1, sock: e.sock, pid: e.pid, name: u.name, token: rid(12), dc: null, last: 0 }; room.players.push(p); tokens.set(p.token, { room, p }); e.sock.data.ref = { room, p }; });
  room.players.forEach(p => { announce(room, p, ret); const u = byPid(p.pid); if (u) pushPresence(u); });
  room.timer = setInterval(() => tick(room), DT * 1000);
  return room;
}
function announce(room, p, ret) { p.sock.emit('start', { pi: p.pi, team: p.team, n: room.sim.n, token: p.token, names: room.test ? [p.name, 'Bot'] : room.players.map(x => x.name), ret: ret || p.ret || null, test: room.test }); if (ret) p.ret = ret; }
function tick(room) {
  const s = room.sim, k = room.test && s.cheats.speed ? 3 : 1;   // hız hilesi yalnızca test odasında
  for (let i = 0; i < k; i++) s.step(DT);
  for (const p of room.players) if (p.sock) p.sock.emit('snap', s.snap(p.pi));
  s.ev.length = 0;
  if (s.over && !room.done) { room.done = true; clearInterval(room.timer); settle(room);
    setTimeout(() => { for (const p of room.players) { tokens.delete(p.token); clearTimeout(p.dc); if (p.sock && p.sock.data.ref && p.sock.data.ref.room === room) p.sock.data.ref = null; const u = byPid(p.pid); if (u) pushPresence(u); } }, 10000); }
}
function settle(room) { // kupa/zafer kayıtları yalnızca sunucuda ve yalnızca gerçek (test olmayan) maçlarda tutulur
  if (room.test) return;
  const w = room.sim.winner, four = room.sim.n === 4;
  for (const p of room.players) { const u = byPid(p.pid); if (!u) continue; u.games++; let dtr = 0;
    if (w >= 0) { if (p.team === w) { u.win++; dtr = four ? 20 : 30; } else dtr = -Math.min(u.tr, four ? 15 : 25); } u.tr += dtr;
    u.last = { w: w < 0 ? 0 : p.team === w ? 1 : -1, cr: [room.sim.crowns[p.team], room.sim.crowns[1 - p.team]], mode: four ? '2v2' : '1v1', opp: room.players.filter(x => x.team !== p.team).map(x => x.name).join(' & '), ts: Date.now(), dtr };
    emitTo(u, 'me', { pid: u.pid, name: u.name, changed: !!u.changed, tr: u.tr, win: u.win, games: u.games, clan: u.clan && db.clans[u.clan] ? clanInfo(db.clans[u.clan]) : null }); }
  persist();
}
function dropPlayer(room, p) { if (room.done) return; if (room.sim.n === 2) room.sim.finish(1 - p.team); else room.sim.bots[p.pi] = true; } // 2v2: bot devralır

io.on('connection', sock => {
  const U = () => me(sock);
  const need = () => { const u = U(); if (!u) sock.emit('err', 'Önce sunucuya giriş yapılmalı'); return u; };

  sock.on('hello', d => {
    const id = d && d.id; if (typeof id !== 'string' || id.length < 16 || id.length > 64) return;
    let u = db.users[id];
    if (!u) { let nm = String((d.name || 'Oyuncu')).replace(/[^\p{L}\p{N}_ -]/gu, '').trim().slice(0, 14); if (nm.length < 3 || isBad(nm)) nm = 'Oyuncu';
      while (byName(nm)) nm = nm.slice(0, 10) + (1000 + Math.random() * 9000 | 0);
      u = db.users[id] = { id, pid: rid(6), name: nm, nl: nm.toLowerCase(), changed: false, tr: 0, win: 0, games: 0, friends: [], clan: null }; persist(); }
    const old = online.get(u.pid); if (old && old !== sock) { old.data.uid = null; old.disconnect(true); }
    sock.data.uid = id; online.set(u.pid, sock); sendMe(u); sendFriends(u); pushPresence(u);
    if (u.clan && db.clans[u.clan]) sock.emit('clan', clanFull(db.clans[u.clan])); else if (u.clan) { u.clan = null; sendMe(u); }
  });
  sock.on('rename', d => { const u = need(); if (!u) return;
    if (u.changed) return sock.emit('err', 'İsim değiştirme hakkı kullanıldı');
    const nm = String(d && d.name || '').trim(); if (!validName(nm)) return sock.emit('err', 'İsim 3-14 karakter olmalı (harf, rakam, _ - boşluk)');
    if (isBad(nm)) return sock.emit('err', 'Uygunsuz kullanıcı adı'); const o = byName(nm); if (o && o !== u) return sock.emit('err', 'Bu kullanıcı adı alınmış');
    u.name = nm; u.nl = nm.toLowerCase(); u.changed = true; persist(); sendMe(u); sendFriends(u); pushPresence(u);
    for (const r of [...new Set(Object.values(db.users).filter(x => x.friends.includes(u.pid)))]) sendFriends(r);
    if (u.clan) clanPush(u.clan, 'clan:members'); sock.emit('info', 'Kullanıcı adın "' + nm + '" olarak değişti. Bu hak bir daha kullanılamaz.');
  });

  // arkadaşlar
  sock.on('friend:add', d => { const u = need(); if (!u) return; const nm = String(d && d.name || '').trim();
    if (!nm) return sock.emit('err', 'Kullanıcı adı gir');
    const f = byName(nm); if (!f) return sock.emit('err', '"' + nm + '" adlı kullanıcı bulunamadı');
    if (f === u) return sock.emit('err', 'Kendini arkadaş olarak ekleyemezsin');
    if (u.friends.includes(f.pid)) return sock.emit('err', f.name + ' zaten arkadaş listende');
    u.friends.push(f.pid); f.friends.push(u.pid); persist(); sendFriends(u); sendFriends(f);
    sock.emit('info', f.name + ' arkadaş listene eklendi'); emitTo(f, 'info', u.name + ' seni arkadaş olarak ekledi');
  });
  sock.on('friend:remove', d => { const u = need(); if (!u) return; const f = byPid(d && d.pid);
    if (!f || !u.friends.includes(f.pid)) return sock.emit('err', 'Bu kişi arkadaş listende değil');
    u.friends = u.friends.filter(p => p !== f.pid); f.friends = f.friends.filter(p => p !== u.pid); persist(); sendFriends(u); sendFriends(f); sock.emit('info', f.name + ' arkadaşlıktan çıkarıldı');
  });
  sock.on('friend:invite', d => { const u = need(); if (!u || sock.data.ref) return; const f = byPid(d && d.pid), mode = d && d.mode === '2v2' ? '2v2' : '1v1';
    if (!f || !u.friends.includes(f.pid)) return sock.emit('err', 'Bu kişi arkadaş listende değil');
    const fs_ = sockOf(f); if (!fs_) return sock.emit('err', f.name + ' çevrimdışı'); if (fs_.data.ref) return sock.emit('err', f.name + ' şu an maçta');
    leaveWaiting(sock); const L = newLobby(sock, mode); addToLobby(sock, L, d.deck); fs_.emit('invite', { code: L.code, mode, from: u.name });
    sock.emit('info', f.name + ' adlı arkadaşına ' + mode + ' daveti gönderildi');
  });

  // eşleşme / oda
  sock.on('queue', d => { const u = need(); if (!u || sock.data.ref) return; leaveWaiting(sock); Q.add(sock, d && d.mode === '2v2' ? '2v2' : '1v1', cleanDeck(d && d.deck)); });
  sock.on('create', d => { const u = need(); if (!u || sock.data.ref) return; leaveWaiting(sock); addToLobby(sock, newLobby(sock, d && d.mode === '2v2' ? '2v2' : '1v1'), d && d.deck); });
  sock.on('join', d => { const u = need(); if (!u || sock.data.ref) return; const L = lobbies.get(String(d && d.code || '').toUpperCase().trim());
    if (!L || L.members.some(m => m.sock === sock)) return sock.emit('err', 'Oda bulunamadı veya kapandı'); leaveWaiting(sock); addToLobby(sock, L, d.deck); });
  sock.on('cancel', () => { leaveWaiting(sock); sock.emit('lobby', null); });   // istemciye de kesin onay
  sock.on('play', d => { const r = sock.data.ref; if (!r || !d) return; const now = Date.now(); if (now - r.p.last < 120) return; r.p.last = now; r.room.sim.play(r.p.pi, d.i | 0, +d.x, +d.y); });
  sock.on('leave', () => { const r = sock.data.ref; if (r) dropPlayer(r.room, r.p); });
  sock.on('rejoin', d => { const t = tokens.get(d && d.token); if (!t || t.room.done || !me(sock) || me(sock).pid !== t.p.pid) return sock.emit('err', 'Maç bulunamadı'); clearTimeout(t.p.dc); t.p.sock = sock; sock.data.ref = t; if (t.room.sim.n === 4) t.room.sim.bots[t.p.pi] = false; announce(t.room, t.p); });

  // klan
  sock.on('clan:list', () => { need(); sock.emit('clans', Object.values(db.clans).map(clanInfo).sort((a, b) => b.count - a.count).slice(0, 30)); });
  sock.on('clan:create', d => { const u = need(); if (!u) return; if (u.clan) return sock.emit('err', 'Önce mevcut klanından ayrıl');
    const name = String(d && d.name || '').trim(), desc = String(d && d.desc || '').trim().slice(0, 80);
    if (!/^[\p{L}\p{N}_ -]{3,16}$/u.test(name)) return sock.emit('err', 'Klan adı 3-16 karakter olmalı');
    if (isBad(name) || isBad(desc)) return sock.emit('err', 'Klan adı/açıklaması uygunsuz içerik taşıyor'); if (Object.values(db.clans).some(c => c.name.toLowerCase() === name.toLowerCase())) return sock.emit('err', 'Bu klan adı alınmış');
    const c = db.clans[rid(4)] = { id: null, name, desc, badge: (d.badge | 0) % 8, minTr: Math.max(0, Math.min(5000, d.minTr | 0)), members: [u.pid], leader: u.pid, msgs: [] };
    c.id = Object.keys(db.clans).find(k => db.clans[k] === c); u.clan = c.id; addMsg(c, { t: 'sys', pid: u.pid, text: u.name + ' klanı kurdu' }); persist(); sendMe(u); sock.emit('clan', clanFull(c)); });
  sock.on('clan:join', d => { const u = need(); if (!u) return; if (u.clan) return sock.emit('err', 'Önce mevcut klanından ayrıl'); const c = db.clans[d && d.id];
    if (!c) return sock.emit('err', 'Klan bulunamadı'); if (c.members.length >= 30) return sock.emit('err', 'Klan dolu'); if (u.tr < c.minTr) return sock.emit('err', 'Bu klan için ' + c.minTr + ' kupa gerekir');
    c.members.push(u.pid); u.clan = c.id; const m = addMsg(c, { t: 'sys', pid: u.pid, text: u.name + ' klana katıldı' }); persist(); sendMe(u); sock.emit('clan', clanFull(c)); clanPush(c.id, 'clan:members'); clanPush(c.id, 'clan:msg', msgOut(c, m)); });
  sock.on('clan:leave', () => { const u = need(); if (!u || !u.clan) return; const cid = u.clan, c = db.clans[cid]; if (c) { const m = addMsg(c, { t: 'sys', pid: u.pid, text: u.name + ' klandan ayrıldı' }); leaveClan(u); if (db.clans[cid]) clanPush(cid, 'clan:msg', msgOut(c, m)); } else u.clan = null; sendMe(u); sock.emit('clan', null); });
  sock.on('clan:get', () => { const u = need(); if (u && u.clan && db.clans[u.clan]) sock.emit('clan', clanFull(db.clans[u.clan])); });
  sock.on('clan:say', d => { const u = need(); if (!u || !u.clan) return; const c = db.clans[u.clan]; const text = clean(String(d && d.text || '').trim().slice(0, 200)); if (!c || !text) return;
    const now = Date.now(); if (now - (sock.data.chat || 0) < 500) return; sock.data.chat = now; clanPush(c.id, 'clan:msg', msgOut(c, addMsg(c, { t: 'm', pid: u.pid, text }))); });
  sock.on('clan:share', d => { const u = need(); if (!u || !u.clan || !d) return; const c = db.clans[u.clan]; if (!c) return;
    const now = Date.now(); if (now - (sock.data.chat || 0) < 500) return; sock.data.chat = now; let m = null;
    if (d.type === 'emote' && EMOTES.includes(d.id)) m = { t: 'emote', pid: u.pid, emote: d.id, text: '' };
    else if (d.type === 'deck' && Array.isArray(d.deck) && d.deck.length === 8 && new Set(d.deck).size === 8 && d.deck.every(k => CARDS[k])) m = { t: 'deck', pid: u.pid, deck: d.deck, text: '' };
    else if (d.type === 'result' && u.last) m = { t: 'result', pid: u.pid, res: u.last, text: '' };     // sonuç kartı sunucu kaydından alınır, istemciden değil
    else return sock.emit('err', d.type === 'result' ? 'Paylaşılacak maç sonucu yok' : 'Geçersiz paylaşım');
    clanPush(c.id, 'clan:msg', msgOut(c, addMsg(c, m))); });
  sock.on('clan:match', d => { const u = need(); if (!u || !u.clan || sock.data.ref) return; const c = db.clans[u.clan], mode = d && d.mode === '2v2' ? '2v2' : '1v1'; if (!c) return;
    leaveWaiting(sock); const L = newLobby(sock, mode, 'clan', c.id); const m = addMsg(c, { t: 'match', pid: u.pid, mode, code: L.code, text: '' }); addToLobby(sock, L, d.deck); clanPush(c.id, 'clan:msg', msgOut(c, m)); });

  // --- yönetici: oturum + yetki + hız sınırı sunucuda; istemciden gelen onay kutusu değerlerine yalnızca test odasında uyulur
  const isAdmin = () => (sock.data.adminUntil || 0) > Date.now();
  sock.on('admin:login', d => {
    const u = U(), key = clientIp(sock), now = Date.now(), a = ADMIN_TRIES.get(key) || { n: 0, until: 0 };
    if (a.until > now) { alog({ ev: 'locked', ip: key, pid: u && u.pid }); return sock.emit('admin:res', { ok: false, msg: 'Çok fazla deneme. Daha sonra tekrar dene.' }); }
    const pw = String(d && d.password || '').slice(0, 200), allowed = !!(u && ADMIN_HASH && (!ADMIN_PIDS.length || ADMIN_PIDS.includes(u.pid)));
    const h = crypto.scryptSync(pw, ADMIN_SALT, 32), ok = allowed && crypto.timingSafeEqual(h, ADMIN_HASH);
    if (!ok) { if (++a.n >= 5) { a.until = now + 15 * 60000; a.n = 0; } ADMIN_TRIES.set(key, a); alog({ ev: 'fail', ip: key, pid: u && u.pid }); return sock.emit('admin:res', { ok: false, msg: 'Giriş başarısız' }); }
    ADMIN_TRIES.delete(key); sock.data.adminUntil = now + 2 * 3600000; alog({ ev: 'ok', ip: key, pid: u.pid }); sock.emit('admin:res', { ok: true });
  });
  sock.on('admin:test', d => { if (!isAdmin() || sock.data.ref) return; const u = U(); if (!u) return; leaveWaiting(sock);
    startMatch([{ sock, pid: u.pid, deck: cleanDeck(d && d.deck) }], '1v1', null, { test: true, level: d && d.level }); alog({ ev: 'test-match', pid: u.pid }); sock.emit('admin:state', {}); });
  sock.on('admin:cheat', d => { if (!isAdmin() || !d) return; const r = sock.data.ref;
    if (!r || !r.room.test) return sock.emit('admin:res', { ok: true, msg: 'Hileler yalnızca yönetici test maçında çalışır' });
    if (d.key === 'off') r.room.sim.cheats = {}; else if (CHEATS.includes(d.key)) r.room.sim.cheats[d.key] = !!d.on;
    sock.emit('admin:state', Object.assign({}, r.room.sim.cheats)); });

  sock.on('disconnect', () => {
    const u = U(); leaveWaiting(sock);
    if (u && online.get(u.pid) === sock) { online.delete(u.pid); pushPresence(u); }
    const r = sock.data.ref; if (!r || r.room.done || r.p.sock !== sock) return;
    r.p.sock = null; r.p.dc = setTimeout(() => dropPlayer(r.room, r.p), GRACE);
  });
});

if (require.main === module) { const PORT = process.env.PORT || 3000; srv.listen(PORT, '0.0.0.0', () => console.log('CrownFall http://0.0.0.0:' + PORT)); }
module.exports = { io, db, lobbies, flush, Q, clean };
