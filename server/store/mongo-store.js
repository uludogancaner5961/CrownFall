// MongoDB (Mongoose) deposu. Çalışma kümesi bellekte tutulur (mevcut oyun mantığı değişmesin diye); her değişiklik
// belge bazında hash karşılaştırmasıyla MongoDB'ye yazılır (yazma-geçişli). Loglar (moderasyon, kupa, maç, draft) doğrudan MongoDB'ye eklenir.
// MongoDB erişimi YALNIZCA backend'den yapılır; bağlantı bilgisi .env / ortam değişkeninden gelir.
const crypto = require('crypto'), fs = require('fs');
const createModels = require('./models');
const sha = o => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex');
const D = ms => ms == null ? null : new Date(ms), T = d => d ? +new Date(d) : null;
const LOGMODEL = { moderation: 'ModerationLog', trophy: 'TrophyTransaction', matches: 'Match', drafts: 'DraftMatch' };
const NTITLE = { friend: 'Yeni arkadaş', friend_online: 'Arkadaş çevrimiçi', clan: 'Klan', clan_invite: 'Klan daveti', rolechg: 'Klan rütbesi', announce: 'Klan duyurusu', mention: 'Etiketlendin', invite: 'Maç daveti', rank: 'Sıralama', season: 'Sezon', report: 'Bildirim', warn: 'Yönetici uyarısı', ban: 'Hesap kısıtlaması', admin: 'Yönetici' };
const mask = s => String(s).replace(/(mongodb(?:\+srv)?:\/\/)([^@/]+)@/gi, '$1***:***@');

function friendlyError(e, uri) {
  const m = String(e && e.message || e), base = 'MongoDB bağlantısı kurulamadı: ';
  let why = 'Ayrıntı: ' + mask(m);
  if (/ENOTFOUND|EAI_AGAIN/i.test(m)) why = 'Sunucu adresi bulunamadı. MONGODB_URI içindeki host adını kontrol edin.';
  else if (/auth|Authentication failed|bad auth/i.test(m)) why = 'Kimlik doğrulama başarısız. Kullanıcı adı/şifreyi kontrol edin (şifrede özel karakter varsa URL-encode edin).';
  else if (/ECONNREFUSED/i.test(m)) why = 'Bağlantı reddedildi. MongoDB çalışıyor mu? (yerel: mongod; Atlas: IP erişim listesine bu sunucuyu ekleyin)';
  else if (/timed out|Server selection|ETIMEDOUT/i.test(m)) why = 'Zaman aşımı. Atlas kullanıyorsanız "Network Access" bölümünde bu sunucunun IP adresine izin verin.';
  else if (/Invalid.*connection string|URI/i.test(m)) why = 'MONGODB_URI biçimi geçersiz (mongodb://… veya mongodb+srv://… olmalı).';
  const err = new Error(base + why); err.cause = e; return err;
}

module.exports = function createMongoStore(opts) {
  const { uri, jsonFile, log = console } = opts; let mongoose = opts.mongoose, M, db, dirty = false, timer = null, chain = Promise.resolve(); const pending = new Set(), known = {};
  const tpid = u => u.pid;
  const banDoc = b => ({ banId: b.id, userPid: b.pid, userName: b.name, reason: b.reason, type: b.type, startedAt: D(b.startedAt), endsAt: D(b.endsAt), byAdminId: b.by && b.by.pid, byAdminName: b.by && b.by.name, status: b.status, revokedAt: D(b.revokedAt), revokedBy: b.revokedBy || null, revokeReason: b.revokeReason || null, extra: { uid: b.uid } });
  const banFrom = d => ({ id: d.banId, pid: d.userPid, name: d.userName, uid: d.extra && d.extra.uid, reason: d.reason, type: d.type, startedAt: T(d.startedAt), endsAt: T(d.endsAt), by: { pid: d.byAdminId, name: d.byAdminName }, status: d.status, revokedAt: T(d.revokedAt) || undefined, revokedBy: d.revokedBy || undefined, revokeReason: d.revokeReason || undefined });
  const userDoc = u => { const { id, pid, name, nl, pw, tr, win, games, cards, created, seen, notifs, deck, ...rest } = u; const b = u.banId && db.bans[u.banId];
    return { uid: id, pid, username: name, usernameLower: nl, passwordHash: pw || null, trophies: tr | 0, wins: win | 0, losses: Math.max(0, (games | 0) - (win | 0)), games: games | 0, cards: cards || [], createdAt: D(created || Date.now()), lastLogin: seen ? D(seen) : null, status: b && b.status === 'active' ? 'banned' : 'active', extra: rest }; };
  const userFrom = d => Object.assign({}, d.extra, { id: d.uid, pid: d.pid, name: d.username, nl: d.usernameLower, tr: d.trophies, win: d.wins, games: d.games, created: T(d.createdAt), seen: T(d.lastLogin) || 0, notifs: [] }, d.passwordHash ? { pw: d.passwordHash } : {}, d.cards && d.cards.length ? { cards: d.cards } : {});
  const kv = (name, model, get, set) => ({ name, model, keyField: 'key', items: () => get().map(([k, v]) => [k, { key: String(k), data: v }]), load: docs => set(docs) });
  const COLLS = () => [
    { name: 'users', model: 'User', keyField: 'uid', items: () => Object.values(db.users).map(u => [u.id, userDoc(u)]), load: docs => { for (const d of docs) db.users[d.uid] = userFrom(d); } },
    { name: 'notifications', model: 'Notification', keyField: 'nid', items: () => { const o = []; for (const u of Object.values(db.users)) for (const n of u.notifs || []) o.push([n.id, { nid: n.id, userUid: u.id, title: NTITLE[n.type] || 'Bildirim', body: n.text, type: n.type, data: n.data || null, read: !!n.read, done: !!n.done, createdAt: D(n.ts) }]); return o; },
      load: docs => { docs.sort((a, b) => T(b.createdAt) - T(a.createdAt)); for (const d of docs) { const u = db.users[d.userUid]; if (u && u.notifs.length < 50) u.notifs.push({ id: d.nid, ts: T(d.createdAt), type: d.type, text: d.body, read: d.read, data: d.data, done: d.done || undefined }); } } },
    { name: 'decks', model: 'Deck', keyField: 'userUid', items: () => Object.values(db.users).filter(u => u.deck).map(u => [u.id, { userUid: u.id, userPid: u.pid, cards: u.deck, createdAt: D(u.deckAt || u.created || Date.now()), updatedAt: D(u.deckAt || Date.now()) }]), load: docs => { for (const d of docs) { const u = db.users[d.userUid]; if (u) { u.deck = d.cards; u.deckAt = T(d.updatedAt); } } } },
    { name: 'bans', model: 'Ban', keyField: 'banId', items: () => Object.values(db.bans).map(b => [b.id, banDoc(b)]), load: docs => { for (const d of docs) db.bans[d.banId] = banFrom(d); } },
    kv('clans', 'Clan', () => Object.entries(db.clans), docs => { for (const d of docs) db.clans[d.key] = d.data; }),
    kv('seasons', 'Season', () => Object.entries(db.seasons), docs => { for (const d of docs) db.seasons[d.key] = d.data; }),
    kv('replays', 'Replay', () => db.replays.map(r => [r.id, r]), docs => { db.replays = docs.map(d => d.data).sort((a, b) => b.ts - a.ts).slice(0, 40); }),
    kv('reports', 'Report', () => db.reports.map(r => [r.mid + ':' + r.by, r]), docs => { db.reports = docs.map(d => d.data).sort((a, b) => a.ts - b.ts).slice(-300); }),
    kv('appeals', 'Appeal', () => Object.entries(db.appeals), docs => { for (const d of docs) db.appeals[d.key] = d.data; }),
    kv('meta', 'Meta', () => [['main', { season: db.season, seasonWarned: db.seasonWarned || null, version: db.version, importedAt: db.importedAt || null, adminLog: db.adminLog || [] }]], docs => { const m = docs[0] && docs[0].data; if (m) { db.season = m.season; db.seasonWarned = m.seasonWarned; db.version = m.version; db.importedAt = m.importedAt; db.adminLog = m.adminLog || []; } })
  ];

  async function runFlush(only) {
    for (const c of COLLS()) { if (only && !only.includes(c.name)) continue; const Model = M[c.model], kn = known[c.name] || (known[c.name] = new Map()), cur = new Map(c.items()), ops = [], upd = new Map();
      for (const [k, doc] of cur) { const h = sha(doc); if (kn.get(k) !== h) { ops.push({ updateOne: { filter: { [c.keyField]: String(k) }, update: { $set: doc }, upsert: true } }); upd.set(k, h); } }
      const del = []; for (const k of kn.keys()) if (!cur.has(k)) { ops.push({ deleteOne: { filter: { [c.keyField]: String(k) } } }); del.push(k); }
      if (!ops.length) continue; await Model.bulkWrite(ops, { ordered: false }); for (const [k, h] of upd) kn.set(k, h); for (const k of del) kn.delete(k); }
  }
  const schedule = () => { if (timer) return; timer = setTimeout(() => { timer = null; store.flushNow().catch(() => {}); }, 400); timer.unref && timer.unref(); };
  const track = p => { pending.add(p); p.then(() => pending.delete(p), e => { pending.delete(p); log.error('[db] yazma hatası:', mask(e.message)); }); return p; };

  async function load() {
    for (const c of COLLS()) { const docs = await M[c.model].find({}).lean(); c.load(docs); const kn = known[c.name] = new Map(); /* mevcut durumu "yazılmış" say */ }
    for (const c of COLLS()) { const kn = known[c.name]; for (const [k, doc] of c.items()) kn.set(k, sha(doc)); }
  }
  function importJson(json, { merge } = {}) { // idempotent: var olan kayıtlar atlanır
    const n = { users: 0, clans: 0, seasons: 0, replays: 0, reports: 0 };
    for (const [id, u] of Object.entries(json.users || {})) if (!db.users[id]) { db.users[id] = u; u.notifs = u.notifs || []; n.users++; }
    for (const [id, c] of Object.entries(json.clans || {})) if (!db.clans[id]) { db.clans[id] = c; n.clans++; }
    for (const [id, s] of Object.entries(json.seasons || {})) if (!db.seasons[id]) { db.seasons[id] = s; n.seasons++; }
    const rid = new Set(db.replays.map(r => r.id)); for (const r of json.replays || []) if (!rid.has(r.id)) { db.replays.push(r); n.replays++; }
    const rk = new Set(db.reports.map(r => r.mid + ':' + r.by)); for (const r of json.reports || []) if (!rk.has(r.mid + ':' + r.by)) { db.reports.push(r); n.reports++; }
    if (json.season && !db.season) db.season = json.season; if (json.adminLog && !(db.adminLog || []).length) db.adminLog = json.adminLog;
    db.importedAt = db.importedAt || Date.now(); return n;
  }

  const store = {
    kind: 'mongo', importJson,
    async init(target) {
      db = target; db.bans = db.bans || {}; db.appeals = db.appeals || {};
      if (!mongoose) { try { mongoose = require('mongoose'); } catch (e) { throw new Error('MongoDB için "mongoose" paketi gerekli: npm install'); } }
      if (!uri || !/^mongodb(\+srv)?:\/\//i.test(uri)) throw friendlyError(new Error('Invalid connection string URI'), uri);
      try { mongoose.set('sanitizeFilter', true); await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, maxPoolSize: 10 }); } catch (e) { throw friendlyError(e, uri); }
      M = createModels(mongoose); await load();
      if (!Object.keys(db.users).length && !db.importedAt && jsonFile && fs.existsSync(jsonFile)) { // ilk geçiş: mevcut JSON verisini otomatik içe aktar (tek sefer)
        try { const n = importJson(JSON.parse(fs.readFileSync(jsonFile, 'utf8'))); log.log('[db] eski JSON verisi MongoDB\'ye aktarıldı:', JSON.stringify(n)); await store.flushNow(); } catch (e) { log.error('[db] JSON içe aktarma hatası:', e.message); } }
      log.log('[db] MongoDB bağlı (' + mask(uri).replace(/\/\/.*@/, '//') + ')');
    },
    persist() { dirty = true; schedule(); },
    flushNow() { chain = chain.then(async () => { dirty = false; try { await runFlush(); } catch (e) { dirty = true; log.error('[db] MongoDB yazma hatası, yeniden denenecek:', mask(e.message)); throw e; } }); const c = chain; chain = chain.catch(() => {}); return Promise.all([c, ...pending]).then(() => {}); },
    append(coll, doc) { const Model = M[LOGMODEL[coll]]; if (!Model) throw new Error('bilinmeyen koleksiyon ' + coll); doc.createdAt = doc.createdAt || Date.now(); track(Model.create(Object.assign({}, doc, { createdAt: D(doc.createdAt) }))); return doc; },
    update(coll, filter, patch) { const Model = M[LOGMODEL[coll]]; return track(Model.updateOne(filter, { $set: patch })); },
    async list(coll, filter, limit) { const rows = await M[LOGMODEL[coll]].find(filter || {}).sort({ createdAt: -1 }).limit(limit || 50).lean(); return rows.map(r => { const o = Object.assign({}, r); delete o._id; o.createdAt = T(o.createdAt); return o; }); },
    async seedCards(CARDS) { const Card = M.Card, kn = known.cards || (known.cards = new Map()), ops = []; for (const [k, c] of Object.entries(CARDS)) { const u = (c.u && c.u[0]) || {}; const doc = { cardId: k, name: c.n, rarity: c.rar, cost: c.c, damage: (c.dmg || u.dmg || 0), hp: u.hp || 0, type: c.t, level: 1, traits: Object.assign({}, u, c.ability ? { ability: c.ability } : {}), description: c.desc || '' }; const h = sha(doc); if (kn.get(k) !== h) { ops.push({ updateOne: { filter: { cardId: k }, update: { $set: doc }, upsert: true } }); kn.set(k, h); } } if (ops.length) await Card.bulkWrite(ops, { ordered: false }); },
    async close() { try { await store.flushNow(); } catch (e) { /* son deneme */ } if (mongoose && mongoose.disconnect) await mongoose.disconnect(); }
  };
  return store;
};
module.exports.friendlyError = friendlyError; module.exports.mask = mask;
