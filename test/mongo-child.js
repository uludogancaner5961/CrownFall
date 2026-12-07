// mongo-server-test.js tarafından iki kez ayrı süreç olarak çalıştırılır (seed → verify). Sahte mongoose + dosya kalıcılığı.
const phase = process.argv[2]; process.env.ADMIN_PASSWORD = 'mongo-test-sifre'; process.env.MONGODB_URI = 'mongodb://fake/crownfall';
const createFake = require('./fake-mongoose.js'); global.__CF_MONGOOSE__ = createFake({ file: process.env.FAKE_FILE });
const { S, Client, sleep, login } = require('./harness.js'); const out = {};
(async () => {
  await S.ready; const { db, store } = S; out.kind = store.kind;
  const call = async (c, op, d) => { const id = Math.random(); c.emit('adm', Object.assign({ op, rid: id }, d || {})); for (let i = 0; i < 100; i++) { const r = c.all('adm:res').find(x => x.rid === id); if (r) return r; await sleep(20); } return { ok: false, error: 'yanıt yok' }; };
  if (phase === 'seed') {
    const legacy = new Client(); legacy.emit('hello', { id: 'legacyidlegacyid0001', name: 'EskiOyuncu' }); out.legacyTr = legacy.last('me') && legacy.last('me').tr;
    const A = await login('MongoA', { tr: 100 }), B = await login('MongoB', { tr: 100 }), C = await login('MongoC', { tr: 50 }), M = await login('MongoAdmin', {});
    A.emit('account:setpw', { pw: 'mongo-sifre-1' }); A.emit('friend:add', { name: 'MongoB' }); A.emit('clan:create', { name: 'Mongo Klan' }); A.emit('queue', { mode: '1v1' }); B.emit('queue', { mode: '1v1' }); await sleep(150);
    const room = A.srv.data.ref.room; const aIsTeam = room.players.find(p => p.pid === db.users[A.id].pid).team; room.sim.finish(aIsTeam); await sleep(150);
    M.emit('admin:login', { pw: process.env.ADMIN_PASSWORD }); out.adm = M.has('admin:ok');
    out.ban = (await call(M, 'ban', { pid: db.users[C.id].pid, dur: '24h', reason: 'mongo ban testi', confirm: true })).ok; out.trophy = (await call(M, 'trophy', { pid: db.users[A.id].pid, mode: 'add', amount: 500, reason: 'mongo kupa testi' })).data;
    out.aTr = db.users[A.id].tr; out.aWin = db.users[A.id].win; out.cid = A.id; out.pid = db.users[A.id].pid; out.ids = { A: A.id, B: B.id, C: C.id }; out.replayId = db.replays[0] && db.replays[0].id; out.matchId = room.id;
    await store.flushNow(); await sleep(100);
  } else {
    const ids = JSON.parse(process.env.IDS); const legacy = new Client(); legacy.emit('hello', { id: 'legacyidlegacyid0001', name: 'EskiOyuncu' }); out.legacyTr = legacy.last('me') && legacy.last('me').tr;
    const A = new Client(); A.emit('hello', { id: ids.A, name: 'MongoA' }); const me = A.last('me'); out.aTr = me.tr; out.aWin = me.win; out.aPw = me.pw; out.aClan = me.clan && me.clan.name; out.friends = (A.last('friends') || []).map(f => f.name);
    const Cc = new Client(); Cc.emit('hello', { id: ids.C, name: 'MongoC' }); out.cBanned = Cc.last('banned') && Cc.last('banned').reason; out.cLoggedIn = Cc.has('me');
    const L = new Client(); L.emit('account:login', { name: 'MongoA', pw: 'mongo-sifre-1' }); out.pwLogin = L.has('account:ok'); const L2 = new Client(); L2.emit('account:login', { name: 'MongoA', pw: 'yanlis' }); out.pwBad = L2.has('account:fail');
    out.matches = (await store.list('matches', { playerPids: process.env.PID }, 5)).length; out.trophyTx = (await store.list('trophy', { userId: process.env.PID }, 5)).map(t => [t.before, t.delta, t.after, t.adminName]); out.modLogs = (await store.list('moderation', {}, 50)).map(m => m.action).filter((v, i, a) => a.indexOf(v) === i).sort();
    A.emit('lb:get', { cat: 'tr', scope: 'all' }); out.lbTop = A.last('lb').rows[0] && A.last('lb').rows[0].name; out.replays = db.replays.length; out.bans = Object.values(db.bans).filter(b => b.status === 'active').length; out.notifs = db.users[ids.B].notifs.length; out.deck = !!db.users[ids.A].deck;
    A.emit('clan:get'); out.clanRole = A.last('clan') && A.last('clan').myRole; const w = new Client(); w.emit('hello', { id: ids.B, name: 'MongoB' }); w.emit('replay:watch', { id: process.env.REPLAY }); out.replayStart = w.has('spec:start');
    const Mm = new Client(); Mm.emit('hello', { id: 'x'.repeat(20), name: 'Yeni' }); out.newUserOk = Mm.has('me');
    await sleep(100); await store.flushNow(); out.cards = createFake({ file: process.env.FAKE_FILE }).__colls().Card.length;
  }
  console.log('@@' + JSON.stringify(out)); process.exit(0);
})().catch(e => { console.log('@@' + JSON.stringify({ error: e.message })); process.exit(1); });
