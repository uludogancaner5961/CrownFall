// CrownFall sosyal sistemler: liderlik tablosu, sezonlar, klan hiyerarşisi + yetkiler, klan sohbeti (filtre/spam/rapor),
// bildirim merkezi. Tüm yetki kontrolleri BURADA, sunucuda yapılır; istemci yalnızca istek gönderir.
module.exports = function createSocial(ctx) {
  const { db, persist, online, byPid, byName, rid, emitTo, sockOf, status, lobbies, NEED } = ctx;

  const RANKS = ['Yeni Üye', 'Üye', 'Kıdemli', 'Eş Lider', 'Lider'];
  const RK = r => RANKS.indexOf(r);
  const MAXC = 30, MAXMSG = 300, HIST = 100;
  const lvl = u => 1 + Math.floor((u.games || 0) / 4);
  const avOf = u => parseInt(String(u.pid).slice(0, 2), 16) % 8;
  const seasonId = (d = new Date()) => d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
  const seasonEnd = (d = new Date()) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);

  // ---------- geriye dönük uyumlu migrasyon (mevcut kayıtlar silinmez) ----------
  function ensureUser(u) {
    if (!u.notifs) u.notifs = [];
    if (!u.s || typeof u.s !== 'object') u.s = { id: db.season, pts: 0, win: 0, games: 0 };
    if (u.seen == null) u.seen = 0;
    if (!u.replays) u.replays = []; if (!u.created) u.created = Date.now();
    return u;
  }
  function ensureClan(c) {
    if (!c.roles) { c.roles = {}; for (const p of c.members) c.roles[p] = p === c.leader ? 'Lider' : 'Üye'; }
    c.roles[c.leader] = 'Lider';
    if (!c.history) c.history = [];
    if (!c.requests) c.requests = [];
    if (!c.policy) c.policy = 'open';
    if (c.ann === undefined) c.ann = null;
    if (c.pinned === undefined) c.pinned = null;
    if (!c.joined) c.joined = {};
    if (!c.created) c.created = Date.now();
    return c;
  }
  function migrate() {
    if (!db.users) db.users = {}; if (!db.clans) db.clans = {};
    if (!db.season) db.season = seasonId();
    if (!db.seasons) db.seasons = {}; if (!db.replays) db.replays = []; if (!db.reports) db.reports = [];
    for (const u of Object.values(db.users)) ensureUser(u);
    for (const c of Object.values(db.clans)) ensureClan(c);
    db.version = 2; persist();
  }

  // ---------- bildirimler ----------
  const unread = u => (u.notifs || []).filter(n => !n.read).length;
  function notify(u, type, text, data) {
    if (!u) return; ensureUser(u);
    const n = { id: rid(4), ts: Date.now(), type, text, read: false, data: data || null };
    u.notifs.unshift(n); if (u.notifs.length > 50) u.notifs.length = 50; persist();
    const s = sockOf(u); if (s) { s.emit('notif', n); s.emit('notif:count', unread(u)); }
    return n;
  }
  const notifyMany = (pids, type, text, data, except) => { for (const p of pids) if (p !== except) notify(byPid(p), type, text, data); };

  // ---------- sezon ----------
  function lbRowsAll(scope, users) { // scope: all | season
    return users.map(u => scope === 'season' ? { u, tr: u.s.pts, win: u.s.win, games: u.s.games } : { u, tr: u.tr, win: u.win, games: u.games });
  }
  function clanStats(c, scope) {
    let tr = 0, win = 0, games = 0;
    for (const p of c.members) { const u = byPid(p); if (!u) continue; ensureUser(u); if (scope === 'season') { tr += u.s.pts; win += u.s.win; games += u.s.games; } else { tr += u.tr; win += u.win; games += u.games; } }
    return { tr, win, games };
  }
  const clanLevel = c => 1 + Math.floor(clanStats(c, 'all').win / 20);
  function checkSeason() {
    const cur = seasonId();
    if (db.season !== cur) { // yeni sezon: eski sezonu arşivle, puanları sıfırla
      const old = db.season;
      const players = lbRowsAll('season', Object.values(db.users)).filter(r => r.games > 0 || r.tr > 0).sort((a, b) => b.tr - a.tr || b.win - a.win).slice(0, 100)
        .map((r, i) => ({ rank: i + 1, pid: r.u.pid, name: r.u.name, pts: r.tr, win: r.win, games: r.games }));
      const clans = Object.values(db.clans).map(c => ({ id: c.id, name: c.name, pts: clanStats(c, 'season').tr })).sort((a, b) => b.pts - a.pts).slice(0, 50).map((c, i) => Object.assign({ rank: i + 1 }, c));
      db.seasons[old] = { id: old, endedAt: Date.now(), players, clans };
      for (const u of Object.values(db.users)) { u.s = { id: cur, pts: 0, win: 0, games: 0 }; u.notifSeason = null; }
      db.season = cur; db.seasonWarned = null; persist();
      for (const u of Object.values(db.users)) notify(u, 'season', 'Yeni sezon (' + cur + ') başladı! Sezon puanları sıfırlandı, ' + old + ' sonuçların arşivlendi.');
      return true;
    }
    const left = seasonEnd() - Date.now();
    if (left < 3 * 864e5 && db.seasonWarned !== cur) { db.seasonWarned = cur; persist(); for (const u of Object.values(db.users)) notify(u, 'season', 'Sezon ' + Math.ceil(left / 864e5) + ' gün içinde sona eriyor!'); }
    return false;
  }
  function onResult(u, delta, won) { ensureUser(u); u.s.pts = Math.max(0, u.s.pts + delta); u.s.games++; if (won) u.s.win++; }

  // ---------- liderlik tablosu ----------
  const CATS = new Set(['tr', 'win', 'level', 'games', 'wr', 'clans']);
  function userRow(r) { const u = r.u; const c = u.clan && db.clans[u.clan]; return { pid: u.pid, name: u.name, av: avOf(u), tr: r.tr, win: r.win, games: r.games, lvl: lvl(u), wr: r.games ? Math.round(r.win / r.games * 1000) / 10 : 0, clan: c ? c.name : null, st: status(u) }; }
  function leaderboard(u0, cat, scope) {
    if (!CATS.has(cat)) cat = 'tr'; if (!['all', 'season', 'friends'].includes(scope)) scope = 'all';
    if (cat === 'clans') {
      const sc = scope === 'season' ? 'season' : 'all';
      const rows = Object.values(db.clans).map(c => { const st = clanStats(c, sc); return { id: c.id, name: c.name, badge: c.badge, tr: st.tr, win: st.win, members: c.members.length, lvl: clanLevel(c) }; })
        .sort((a, b) => b.tr - a.tr || b.win - a.win).map((r, i) => Object.assign(r, { rank: i + 1 }));
      const mine = u0.clan ? rows.find(r => r.id === u0.clan) || null : null;
      return { cat, scope, rows: rows.slice(0, 100), me: mine, season: db.season, endsAt: seasonEnd() };
    }
    let users = Object.values(db.users);
    if (scope === 'friends') users = users.filter(x => x === u0 || u0.friends.includes(x.pid));
    let rows = lbRowsAll(scope === 'season' ? 'season' : 'all', users);
    if (cat === 'wr') rows = rows.filter(r => r.games >= 10);
    const key = { tr: r => [r.tr, r.win], win: r => [r.win, r.tr], level: r => [r.games, r.tr], games: r => [r.games, r.win], wr: r => [r.win / (r.games || 1), r.games] }[cat];
    rows.sort((a, b) => { const x = key(a), y = key(b); return y[0] - x[0] || y[1] - x[1] || (a.u.pid < b.u.pid ? -1 : 1); });
    const out = rows.map((r, i) => Object.assign(userRow(r), { rank: i + 1 }));
    const mine = out.find(r => r.pid === u0.pid) || null;
    return { cat, scope, rows: out.slice(0, 100), me: mine, total: out.length, season: db.season, endsAt: seasonEnd(), needGames: cat === 'wr' && !mine ? 10 : 0 };
  }
  function trRank(u) { let n = 1; for (const x of Object.values(db.users)) if (x.tr > u.tr || (x.tr === u.tr && x.win > u.win)) n++; return n; }
  function afterMatch(u) { // sıralama yükseldiyse bildirim
    const r = trRank(u);
    if (u.lbRank && r < u.lbRank && r <= 100) notify(u, 'rank', 'Liderlik tablosunda yükseldin! Yeni sıran: #' + r);
    u.lbRank = r;
  }

  // ---------- klan yardımcıları ----------
  const clanInfo = c => c && { id: c.id, name: c.name, desc: c.desc, badge: c.badge, minTr: c.minTr, count: c.members.length, policy: c.policy, lvl: clanLevel(c), tr: clanStats(c, 'all').tr };
  const roleOf = (c, pid) => c.roles[pid] || 'Üye';
  const rankOf = (c, pid) => RK(roleOf(c, pid));
  const myClan = u => { const c = u && u.clan && db.clans[u.clan]; return c ? ensureClan(c) : null; };
  function clanMembers(c) {
    return c.members.map(byPid).filter(Boolean).map(m => ({ pid: m.pid, name: m.name, tr: m.tr, st: status(m), role: roleOf(c, m.pid), av: avOf(m), seen: m.seen || 0 }))
      .sort((a, b) => RK(b.role) - RK(a.role) || b.tr - a.tr);
  }
  function msgOut(c, m) {
    const u = byPid(m.pid) || { name: '?', tr: 0, pid: m.pid };
    const o = { id: m.id, t: m.t, ts: m.ts, pid: m.pid, name: u.name, tr: u.tr, av: avOf(u), role: c.members.includes(m.pid) ? roleOf(c, m.pid) : 'Eski Üye', text: m.text, del: !!m.del };
    if (m.t === 'match') { const L = lobbies.get(m.code); Object.assign(o, { code: m.code, mode: m.mode, have: L ? L.members.length : 0, need: NEED[m.mode], open: !!L }); }
    return o;
  }
  function clanFull(c, viewerPid) {
    ensureClan(c); const rk = rankOf(c, viewerPid), st = clanStats(c, 'all');
    const f = Object.assign(clanInfo(c), {
      leader: c.leader, members: clanMembers(c), msgs: c.msgs.slice(-60).map(m => msgOut(c, m)), myRole: roleOf(c, viewerPid), wins: st.win, games: st.games,
      ann: c.ann, pinned: c.pinned, history: c.history.slice(-30).reverse(), created: c.created, hasMore: c.msgs.length > 60,
      perms: perms(rk) });
    if (rk >= RK('Kıdemli')) f.requests = c.requests.map(r => { const u = byPid(r.pid); return u && { pid: u.pid, name: u.name, tr: u.tr, ts: r.ts }; }).filter(Boolean);
    return f;
  }
  const perms = rk => ({ chat: rk >= 1, moderate: rk >= 2, accept: rk >= 2, invite: rk >= 2, announce: rk >= 3, desc: rk >= 3, manage: rk >= 3, settings: rk >= 4, disband: rk >= 4, transfer: rk >= 4 });
  function clanPush(cid, ev, data) {
    const c = db.clans[cid]; if (!c) return;
    for (const p of c.members) { const s = online.get(p); if (!s) continue; let d = data; if (d === undefined) d = ev === 'clan:members' ? { id: c.id, members: clanMembers(c) } : null; s.emit(ev, d); }
  }
  function pushFull(c) { for (const p of c.members) { const s = online.get(p); if (s) s.emit('clan', clanFull(c, p)); } }
  function hist(c, e) { c.history.push(Object.assign({ ts: Date.now() }, e)); if (c.history.length > HIST) c.history.shift(); }
  function addMsg(c, m) { m.id = rid(4); m.ts = Date.now(); c.msgs.push(m); if (c.msgs.length > MAXMSG) c.msgs.splice(0, c.msgs.length - MAXMSG); persist(); return m; }
  const sysMsg = (c, pid, text) => { const m = addMsg(c, { t: 'sys', pid, text }); clanPush(c.id, 'clan:msg', msgOut(c, m)); return m; };
  function detach(c, u) { // üyeyi klandan çıkar; lider ayrılırsa en yüksek rütbeli devralır
    c.members = c.members.filter(p => p !== u.pid); delete c.roles[u.pid]; delete c.joined[u.pid]; u.clan = null;
    if (!c.members.length) { delete db.clans[c.id]; persist(); return; }
    if (c.leader === u.pid) {
      const next = c.members.map(byPid).filter(Boolean).sort((a, b) => RK(roleOf(c, b.pid)) - RK(roleOf(c, a.pid)) || b.tr - a.tr)[0];
      c.leader = next.pid; c.roles[next.pid] = 'Lider'; hist(c, { type: 'transfer', actor: u.name, target: next.name, to: 'Lider' });
      notify(next, 'clan', 'Klan liderliği sana devredildi.'); sysMsg(c, next.pid, next.name + ' yeni klan lideri oldu');
    }
    persist();
  }
  function attach_(c, u, role) {
    c.members.push(u.pid); c.roles[u.pid] = role; c.joined[u.pid] = Date.now(); u.clan = c.id;
    c.requests = c.requests.filter(r => r.pid !== u.pid); hist(c, { type: 'join', target: u.name, to: role });
    sysMsg(c, u.pid, u.name + ' klana katıldı'); notifyMany(c.members, 'clan', u.name + ' klanına katıldı.', { cid: c.id }, u.pid);
    persist();
  }

  // ---------- sohbet filtresi / spam ----------
  const EXACT = new Set(['aq', 'amk', 'amq', 'got', 'pic', 'sik', 'mk', 'oc', 'wtf']);
  const STEMS = ['siktir', 'sikik', 'sikeyim', 'orospu', 'orosbu', 'yarrak', 'yarak', 'ibne', 'gavat', 'pezevenk', 'kahpe', 'fuck', 'shit', 'bitch', 'asshole', 'cunt', 'nigg', 'bastard', 'whore', 'slut', 'dick', 'amina', 'amcik', 'anani', 'ananı'];
  const fold = s => s.toLowerCase().replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/[@4]/g, 'a').replace(/[3]/g, 'e').replace(/[10]/g, m => m === '1' ? 'i' : 'o').replace(/[$5]/g, 's');
  function filterText(t) {
    let bad = false;
    const out = t.replace(/[\p{L}\p{N}@$]+/gu, w => { const f = fold(w).replace(/[^a-z]/g, ''); if (f && (EXACT.has(f) || STEMS.some(s => f.startsWith(fold(s))))) { bad = true; return '*'.repeat(w.length); } return w; });
    return { text: out, bad };
  }
  function spam(sock, text) { // -> hata metni | null
    const d = sock.data, now = Date.now();
    if (d.mute && now < d.mute) return 'Çok hızlı yazıyorsun. ' + Math.ceil((d.mute - now) / 1000) + ' sn sonra tekrar dene.';
    if (now - (d.chat || 0) < 700) return 'Biraz yavaş!';
    d.chat = now; d.chatLog = (d.chatLog || []).filter(t => now - t < 10000); d.chatLog.push(now);
    if (d.chatLog.length > 6) { d.mute = now + 20000; return 'Spam algılandı: 20 sn susturuldun.'; }
    if (d.lastText === text && now - (d.lastAt || 0) < 15000) return 'Aynı mesajı tekrar gönderemezsin.';
    d.lastText = text; d.lastAt = now; return null;
  }

  // ---------- olay bağlayıcı ----------
  function attach(sock) {
    const U = () => ctx.me(sock);
    const need = () => { const u = U(); if (!u) sock.emit('err', 'Önce sunucuya giriş yapılmalı'); return u; };
    const err = m => sock.emit('err', m);
    const needClan = () => { const u = need(); if (!u) return []; const c = myClan(u); if (!c) { err('Bir klanda değilsin'); return []; } return [u, c]; };
    const rate = (k, ms) => { const n = Date.now(); if (n - (sock.data[k] || 0) < ms) return false; sock.data[k] = n; return true; };

    // --- bildirimler ---
    sock.on('notif:list', () => { const u = need(); if (!u) return; sock.emit('notifs', u.notifs.slice(0, 50)); sock.emit('notif:count', unread(u)); });
    sock.on('notif:read', d => { const u = need(); if (!u) return; for (const n of u.notifs) if (!d || !d.id || n.id === d.id) n.read = true; persist(); sock.emit('notif:count', unread(u)); });
    sock.on('notif:clear', () => { const u = need(); if (!u) return; u.notifs = []; persist(); sock.emit('notifs', []); sock.emit('notif:count', 0); });
    sock.on('notif:act', d => { const u = need(); if (!u) return; const n = u.notifs.find(x => x.id === (d && d.id)); if (!n || n.type !== 'clan_invite' || n.done) return err('Bu davet artık geçerli değil');
      n.read = true; n.done = true; persist();
      if (!d.ok) { sock.emit('notifs', u.notifs.slice(0, 50)); return sock.emit('notif:count', unread(u)); }
      const c = db.clans[n.data.cid]; if (!c) return err('Klan artık yok'); if (u.clan) return err('Önce mevcut klanından ayrıl'); if (Date.now() - n.ts > 864e5) return err('Davet süresi doldu'); if (c.members.length >= MAXC) return err('Klan dolu');
      ensureClan(c); attach_(c, u, 'Yeni Üye'); ctx.sendMe(u); sock.emit('clan', clanFull(c, u.pid)); pushFull(c);
      sock.emit('notifs', u.notifs.slice(0, 50)); sock.emit('notif:count', unread(u)); });

    // --- liderlik ---
    sock.on('lb:get', d => { const u = need(); if (!u || !rate('lbT', 700)) return; sock.emit('lb', leaderboard(u, d && d.cat, d && d.scope)); });
    sock.on('lb:seasons', () => { const u = need(); if (!u) return; sock.emit('lb:seasons', Object.values(db.seasons).sort((a, b) => b.endedAt - a.endedAt).slice(0, 12).map(s => ({ id: s.id, endedAt: s.endedAt, top: s.players.slice(0, 3), topClan: s.clans[0] || null, mine: s.players.find(p => p.pid === u.pid) || null }))); });

    // --- klan: listele / kur / katıl / ayrıl ---
    sock.on('clan:list', () => { need(); sock.emit('clans', Object.values(db.clans).map(ensureClan).map(clanInfo).sort((a, b) => b.tr - a.tr).slice(0, 40)); });
    sock.on('clan:get', () => { const u = need(); const c = myClan(u); if (c) sock.emit('clan', clanFull(c, u.pid)); });
    sock.on('clan:create', d => { const u = need(); if (!u) return; if (u.clan) return err('Önce mevcut klanından ayrıl');
      const name = String(d && d.name || '').trim(), desc = filterText(String(d && d.desc || '').trim().slice(0, 80)).text;
      if (!/^[\p{L}\p{N}_ -]{3,16}$/u.test(name)) return err('Klan adı 3-16 karakter olmalı');
      if (filterText(name).bad) return err('Bu klan adı uygun değil');
      if (Object.values(db.clans).some(c => c.name.toLowerCase() === name.toLowerCase())) return err('Bu klan adı alınmış');
      const id = rid(4), c = db.clans[id] = ensureClan({ id, name, desc, badge: (d.badge | 0) % 8, minTr: Math.max(0, Math.min(5000, d.minTr | 0)), members: [u.pid], leader: u.pid, msgs: [], policy: ['open', 'request', 'closed'].includes(d.policy) ? d.policy : 'open' });
      u.clan = id; c.joined[u.pid] = Date.now(); hist(c, { type: 'create', actor: u.name }); addMsg(c, { t: 'sys', pid: u.pid, text: u.name + ' klanı kurdu' }); persist(); ctx.sendMe(u); sock.emit('clan', clanFull(c, u.pid)); });
    sock.on('clan:join', d => { const u = need(); if (!u) return; if (u.clan) return err('Önce mevcut klanından ayrıl'); const c = db.clans[d && d.id]; if (!c) return err('Klan bulunamadı'); ensureClan(c);
      if (c.members.length >= MAXC) return err('Klan dolu'); if (u.tr < c.minTr) return err('Bu klan için ' + c.minTr + ' kupa gerekir');
      if (c.policy === 'closed') return err('Bu klan yalnızca davetle üye alır');
      if (c.policy === 'request') { if (c.requests.some(r => r.pid === u.pid)) return err('Başvurun zaten bekliyor'); c.requests.push({ pid: u.pid, ts: Date.now() }); if (c.requests.length > 30) c.requests.shift(); persist();
        notifyMany(c.members.filter(p => rankOf(c, p) >= RK('Kıdemli')), 'clan', u.name + ' klana katılmak için başvurdu.', { cid: c.id }); pushFull(c); return sock.emit('info', 'Başvurun gönderildi'); }
      attach_(c, u, 'Yeni Üye'); ctx.sendMe(u); sock.emit('clan', clanFull(c, u.pid)); pushFull(c); });
    sock.on('clan:leave', () => { const [u, c] = needClan(); if (!c) return; const cid = c.id, name = u.name; detach(c, u); ctx.sendMe(u); sock.emit('clan', null);
      const c2 = db.clans[cid]; if (c2) { hist(c2, { type: 'leave', target: name }); sysMsg(c2, u.pid, name + ' klandan ayrıldı'); pushFull(c2); } });

    // --- klan yönetimi (HER işlem sunucuda yetki kontrolünden geçer) ---
    sock.on('clan:role', d => { const [u, c] = needClan(); if (!c) return; const t = byPid(d && d.pid), role = d && d.role;
      if (!t || !c.members.includes(t.pid)) return err('Üye bulunamadı'); if (!RANKS.includes(role) || role === 'Lider') return err('Geçersiz rütbe'); if (t.pid === u.pid) return err('Kendi rütbeni değiştiremezsin');
      const A = rankOf(c, u.pid), T = rankOf(c, t.pid), N = RK(role); if (T === N) return err('Üye zaten bu rütbede');
      const ok = A === 4 ? true : A === 3 ? (T < 3 && N <= 2) : A === 2 ? (T === 0 && N === 1) : false;
      if (!ok) return err('Bu işlem için yetkin yok');
      const from = roleOf(c, t.pid); c.roles[t.pid] = role; hist(c, { type: N > T ? 'promote' : 'demote', actor: u.name, target: t.name, from, to: role });
      sysMsg(c, t.pid, t.name + ' ' + (N > T ? 'terfi etti' : 'rütbesi düşürüldü') + ': ' + from + ' → ' + role); notify(t, 'rolechg', N > T ? 'Klanında ' + role + ' rütbesine terfi ettin!' : 'Klan rütben ' + role + ' olarak düşürüldü.', { cid: c.id }); persist(); pushFull(c); });
    sock.on('clan:kick', d => { const [u, c] = needClan(); if (!c) return; const t = byPid(d && d.pid); if (!t || !c.members.includes(t.pid)) return err('Üye bulunamadı'); if (t.pid === u.pid) return err('Kendini atamazsın');
      const A = rankOf(c, u.pid), T = rankOf(c, t.pid); const ok = A === 4 ? true : A === 3 ? T < 3 : A === 2 ? T === 0 : false; if (!ok) return err('Bu işlem için yetkin yok');
      detach(c, t); hist(c, { type: 'kick', actor: u.name, target: t.name }); sysMsg(c, u.pid, t.name + ' klandan çıkarıldı'); notify(t, 'rolechg', c.name + ' klanından çıkarıldın.'); ctx.sendMe(t); emitTo(t, 'clan', null); pushFull(c); });
    sock.on('clan:transfer', d => { const [u, c] = needClan(); if (!c) return; if (c.leader !== u.pid) return err('Yalnızca lider devredebilir'); const t = byPid(d && d.pid); if (!t || t.pid === u.pid || !c.members.includes(t.pid)) return err('Üye bulunamadı');
      c.leader = t.pid; c.roles[t.pid] = 'Lider'; c.roles[u.pid] = 'Eş Lider'; hist(c, { type: 'transfer', actor: u.name, target: t.name, to: 'Lider' }); sysMsg(c, t.pid, u.name + ' liderliği ' + t.name + ' oyuncusuna devretti');
      notify(t, 'rolechg', 'Klan liderliği sana devredildi!'); persist(); pushFull(c); });
    sock.on('clan:disband', () => { const [u, c] = needClan(); if (!c) return; if (c.leader !== u.pid) return err('Yalnızca lider klanı kapatabilir');
      for (const p of [...c.members]) { const m = byPid(p); if (!m) continue; m.clan = null; if (p !== u.pid) notify(m, 'rolechg', c.name + ' klanı lider tarafından kapatıldı.'); ctx.sendMe(m); emitTo(m, 'clan', null); }
      delete db.clans[c.id]; persist(); });
    sock.on('clan:settings', d => { const [u, c] = needClan(); if (!c || !d) return; const A = rankOf(c, u.pid); if (A < 3) return err('Bu işlem için yetkin yok');
      if (typeof d.desc === 'string') c.desc = filterText(d.desc.trim().slice(0, 80)).text;
      if (A === 4) { if (d.minTr != null) c.minTr = Math.max(0, Math.min(5000, d.minTr | 0)); if (['open', 'request', 'closed'].includes(d.policy)) c.policy = d.policy; if (d.badge != null) c.badge = (d.badge | 0) % 8; }
      persist(); pushFull(c); sock.emit('info', 'Klan ayarları güncellendi'); });
    sock.on('clan:invite', d => { const [u, c] = needClan(); if (!c) return; if (rankOf(c, u.pid) < 2) return err('Davet için Kıdemli veya üstü olmalısın'); if (!rate('invT', 1500)) return;
      const t = byName(String(d && d.name || '').trim()); if (!t) return err('Oyuncu bulunamadı'); if (t.clan) return err(t.name + ' zaten bir klanda'); if (c.members.length >= MAXC) return err('Klan dolu');
      if (t.notifs.some(n => n.type === 'clan_invite' && !n.done && n.data.cid === c.id && Date.now() - n.ts < 864e5)) return err('Bu oyuncuya zaten davet gönderilmiş');
      notify(t, 'clan_invite', u.name + ' seni "' + c.name + '" klanına davet etti.', { cid: c.id, from: u.pid }); sock.emit('info', t.name + ' oyuncusuna davet gönderildi'); });
    sock.on('clan:req', d => { const [u, c] = needClan(); if (!c) return; if (rankOf(c, u.pid) < 2) return err('Bu işlem için yetkin yok'); const t = byPid(d && d.pid);
      const i = c.requests.findIndex(r => r.pid === (d && d.pid)); if (i < 0 || !t) return err('Başvuru bulunamadı'); c.requests.splice(i, 1);
      if (!d.ok) { notify(t, 'clan', c.name + ' klanı başvurunu reddetti.'); persist(); return pushFull(c); }
      if (t.clan) { persist(); return err(t.name + ' zaten başka bir klanda'); } if (c.members.length >= MAXC) return err('Klan dolu');
      attach_(c, t, 'Yeni Üye'); notify(t, 'clan', c.name + ' klanına kabul edildin!'); ctx.sendMe(t); emitTo(t, 'clan', clanFull(c, t.pid)); pushFull(c); });
    sock.on('clan:announce', d => { const [u, c] = needClan(); if (!c) return; if (rankOf(c, u.pid) < 3) return err('Duyuru için Eş Lider veya Lider olmalısın');
      const text = filterText(String(d && d.text || '').trim().slice(0, 200)).text; c.ann = text ? { text, by: u.name, ts: Date.now() } : null; persist();
      if (text) { sysMsg(c, u.pid, '📢 Duyuru: ' + text); notifyMany(c.members, 'announce', c.name + ' duyurusu: ' + text.slice(0, 80), { cid: c.id }, u.pid); } pushFull(c); });
    sock.on('clan:pin', d => { const [u, c] = needClan(); if (!c) return; if (rankOf(c, u.pid) < 3) return err('Sabitlemek için Eş Lider veya Lider olmalısın');
      if (!d || !d.id) { c.pinned = null; persist(); return pushFull(c); } const m = c.msgs.find(x => x.id === d.id && x.t === 'm' && !x.del); if (!m) return err('Mesaj bulunamadı');
      c.pinned = { id: m.id, text: m.text, name: (byPid(m.pid) || {}).name || '?', ts: m.ts }; persist(); pushFull(c); });

    // --- klan sohbeti ---
    sock.on('clan:say', d => { const [u, c] = needClan(); if (!c) return; if (ctx.isMuted && ctx.isMuted(u)) return err('Sohbet erişimin bir yönetici tarafından kapatıldı'); if (rankOf(c, u.pid) < 1) return err('Yeni Üyeler sohbete yazamaz. Bir Kıdemli seni "Üye" yapınca yazabilirsin.');
      let text = String(d && d.text || '').replace(/\s+/g, ' ').trim().slice(0, 200); if (!text) return; const e = spam(sock, text); if (e) return err(e);
      const f = filterText(text); text = f.text; if (f.bad) sock.emit('info', 'Mesajındaki uygunsuz kelimeler gizlendi');
      const m = addMsg(c, { t: 'm', pid: u.pid, text }); clanPush(c.id, 'clan:msg', msgOut(c, m));
      const lw = text.toLowerCase(); for (const p of c.members) { const x = byPid(p); if (x && p !== u.pid && lw.includes('@' + x.name.toLowerCase())) notify(x, 'mention', u.name + ' seni klan sohbetinde etiketledi: ' + text.slice(0, 60), { cid: c.id }); } });
    sock.on('clan:history', d => { const [u, c] = needClan(); if (!c) return; const i = d && d.before ? c.msgs.findIndex(m => m.id === d.before) : c.msgs.length; if (i < 0) return;
      const from = Math.max(0, i - 40); sock.emit('clan:history', { msgs: c.msgs.slice(from, i).map(m => msgOut(c, m)), hasMore: from > 0 }); });
    sock.on('clan:del', d => { const [u, c] = needClan(); if (!c) return; const m = c.msgs.find(x => x.id === (d && d.id)); if (!m || m.t !== 'm') return err('Mesaj bulunamadı');
      const A = rankOf(c, u.pid); if (A < 2 || (c.members.includes(m.pid) && rankOf(c, m.pid) > A)) return err('Bu mesajı silme yetkin yok');
      m.del = true; m.text = 'Bu mesaj yönetici tarafından kaldırıldı'; if (c.pinned && c.pinned.id === m.id) c.pinned = null; persist(); clanPush(c.id, 'clan:msg:upd', msgOut(c, m)); });
    sock.on('clan:report', d => { const [u, c] = needClan(); if (!c) return; const m = c.msgs.find(x => x.id === (d && d.id)); if (!m || m.t !== 'm') return err('Mesaj bulunamadı'); if (m.pid === u.pid) return err('Kendi mesajını bildiremezsin');
      if (db.reports.some(r => r.mid === m.id && r.by === u.pid)) return err('Bu mesajı zaten bildirdin');
      db.reports.push({ ts: Date.now(), mid: m.id, cid: c.id, by: u.pid, against: m.pid, text: m.text }); if (db.reports.length > 300) db.reports.shift(); persist();
      notifyMany(c.members.filter(p => rankOf(c, p) >= RK('Eş Lider')), 'report', u.name + ' bir mesajı bildirdi: ' + m.text.slice(0, 50), { cid: c.id }); sock.emit('info', 'Mesaj bildirildi, teşekkürler'); });
  }

  return { addMsg, msgOut, attach, migrate, ensureUser, ensureClan, notify, notifyMany, unread, onResult, afterMatch, checkSeason, clanPush, pushFull, clanInfo, clanFull, myClan, roleOf, rankOf, detach, lvl, avOf, leaderboard, filterText, RANKS, seasonId, hist };
};
