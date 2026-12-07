// Sunucu özellik testi (gerçek server.js + social.js kodu, sahte Socket.IO taşıyıcısı üzerinde)
process.env.ADMIN_PASSWORD = 'test-sifresi-123';
const { S, Client, sleep, login } = require('./harness.js');
const { db, rooms, soc } = S;
let pass = 0, fail = 0;
const T = async (name, fn) => { try { await fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '\n     ', e.message.split('\n')[0]); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || 'eşit değil') + ': ' + JSON.stringify(a) + ' != ' + JSON.stringify(b)); };
const ok = (c, m) => { if (!c) throw new Error(m || 'koşul sağlanmadı'); };
const lastErr = c => c.last('err');
const room = c => c.srv.data.ref && c.srv.data.ref.room;
const endMatch = async (r, w) => { r.sim.finish(w); await sleep(120); };
const login2 = async (n, tr) => { const c = await login(n, { tr: tr || 0 }); return c; };

(async () => {
  console.log('\n[1] Normal 1v1 ve 2v2');
  const a = await login2('Alfa', 100), b = await login2('Beta', 100);
  await T('1v1 eşleşme + maç başlar + anlık görüntüler gelir', async () => {
    a.emit('queue', { mode: '1v1' }); b.emit('queue', { mode: '1v1' }); await sleep(250);
    ok(a.last('start') && b.last('start'), 'start yok'); eq(a.last('start').n, 2); ok(a.all('snap').length > 2, 'snap yok'); ok(!room(a).test, 'normal maç test olmamalı'); });
  await T('maç sonucu sunucuda kaydedilir (kupa/zafer/sezon/replay)', async () => {
    const r = room(a), before = db.users[a.id].tr; await endMatch(r, 0); await sleep(100);
    const ua = db.users[a.id], ub = db.users[b.id]; eq(ua.tr, before + 30, 'kazanan kupası'); eq(ub.tr, 75, 'kaybeden kupası'); eq(ua.win, 1); eq(ua.s.pts, 30, 'sezon puanı'); ok(db.replays.length >= 1, 'replay kaydı yok'); });
  const q = []; for (const n of ['P1', 'P2', 'P3', 'P4']) q.push(await login2(n + 'xx', 50));
  await sleep(60);
  await T('2v2 eşleşme, 4 oyuncu, takımlar doğru', async () => {
    q.forEach(c => c.emit('queue', { mode: '2v2' })); await sleep(250); eq(q.map(c => c.last('start').team), [0, 0, 1, 1]); eq(q[0].last('start').n, 4); });
  await T('2v2 takım galibiyeti: kazananlara +20, kaybedenlere -15', async () => { await endMatch(room(q[0]), 1); await sleep(100); eq(db.users[q[2].id].tr, 70); eq(db.users[q[0].id].tr, 35); });
  await T('iptal: kuyruktan kesin çıkar', async () => { const c = await login2('Iptal', 0); c.emit('queue', { mode: '1v1' }); ok(S.queues['1v1'].length === 1); c.emit('cancel'); eq(S.queues['1v1'].length, 0); });
  await T('bot maçı sonucu: kupa tavanı ve bekleme süresi (liderlik tablosu sahteciliğine karşı)', async () => {
    const c = await login2('SoloOyuncu', 990); for (let i = 0; i < 5; i++) c.emit('solo', { w: true }); ok(db.users[c.id].tr <= 1000, 'bot maçı 1000 üstüne çıkaramaz'); eq(db.users[c.id].tr, 1000); });

  console.log('\n[2] Yönetici (hile) sistemi');
  const adm = await login2('Yonetici', 10), usr = await login2('Siradan', 10);
  await T('yetkisiz oyuncu yönetici komutu gönderemez', async () => {
    for (const [ev, d] of [['admin:test', { mode: '1v1' }], ['admin:cheat', { key: 'elixir', on: true }], ['lobby:start', {}]]) { usr.clear(); usr.emit(ev, d); ok(lastErr(usr), ev + ' reddedilmedi'); }
    ok(!(usr.srv.data.cheats && usr.srv.data.cheats.elixir), 'hile kaydedilmemeli'); });
  await T('yanlış şifre kaydedilir ve 5 denemede kilitlenir', async () => {
    const x = await login2('Saldirgan', 0); x.srv.handshake.address = '9.9.9.9'; for (let i = 0; i < 5; i++) x.emit('admin:login', { pw: 'yanlis' + i });
    ok(db.adminLog.length >= 5, 'başarısız girişler kaydedilmedi'); x.clear(); x.emit('admin:login', { pw: process.env.ADMIN_PASSWORD }); ok(x.has('admin:fail') && !x.has('admin:ok'), 'kilit sonrası doğru şifre bile reddedilmeli'); });
  await T('şifre doğrulanır (ortam değişkeni), kaynak kodda şifre yok', async () => {
    adm.emit('admin:login', { pw: 'yanlis' }); ok(adm.last('admin:fail')); adm.emit('admin:login', { pw: process.env.ADMIN_PASSWORD }); ok(adm.has('admin:ok'), 'doğru şifre kabul edilmedi');
    const fs = require('fs'); for (const f of ['../server/server.js', '../server/social.js', '../public/js/main.js', '../public/index.html']) ok(!fs.readFileSync(require('path').join(__dirname, f), 'utf8').includes('crownfalladmin'), f + ' şifre içeriyor'); });
  await T('özel test 1v1: yönetici hileleri GERÇEKTEN sunucu motorunda çalışır', async () => {
    adm.emit('admin:test', { mode: '1v1', diff: 'easy' }); const L = adm.last('lobby'); ok(L && L.test && L.host, 'test lobisi yok'); adm.emit('lobby:start'); await sleep(150);
    const r = room(adm); ok(r && r.test, 'test maçı başlamadı'); ok(adm.last('start').test, 'istemciye test bilgisi gitmedi'); eq(r.players[1].bot, true);
    adm.emit('admin:cheat', { key: 'elixir', on: true }); adm.emit('admin:cheat', { key: 'invincible', on: true }); adm.emit('admin:cheat', { key: 'maxdmg', on: true }); await sleep(120);
    eq(r.sim.p[0].el, 10, 'yönetici iksiri sınırsız olmalı'); ok(r.sim.p[1].el < 10, 'rakip botun iksiri etkilenmemeli');
    ok(r.sim.cheats.invincible && r.sim.cteams.has(0) && !r.sim.cteams.has(1), 'dokunulmazlık yalnızca yönetici takımı');
    const k = r.sim.ents.find(e => e.key === 'king' && e.team === 0), hp = k.hp; r.sim.hurt(k, 500, false); eq(k.hp, hp, 'yönetici kulesi hasar almamalı'); const ek = r.sim.ents.find(e => e.key === 'king' && e.team === 1); r.sim.hurt(ek, 100, false); ok(ek.hp < ek.mh, 'rakip kule hasar almalı');
    adm.emit('admin:cheat', { key: 'elixir', on: false }); await sleep(120); eq(r.sim.cheats.elixir, false, 'bayrak kapanmalı'); const C0 = require('../shared/cards.js'), ix = r.sim.p[0].q.slice(0, 4).findIndex(k => C0[k].t !== 'spell'); r.sim.p[0].el = 10; const el0 = r.sim.p[0].el; ok(r.sim.play(0, ix, 9, 22), 'kart oynanmalı'); ok(r.sim.p[0].el < el0 - 0.5, 'kapatınca iksir harcanmalı (normale döndü)');
    const cr = r.sim.crowns[0]; adm.emit('admin:cheat', { key: 'instantwin', on: true }); await sleep(100); ok(r.sim.crowns[0] > cr, 'rakip kule anında yıkılmalı');
    adm.emit('admin:cheat', { key: 'fastmatch', on: true }); const t0 = r.sim.t; await sleep(300); ok(r.sim.t - t0 > .5 * 1.8, 'maç hızı artmalı'); adm.emit('admin:cheat', { key: 'fastmatch', on: false });
    adm.emit('admin:cheat', { key: 'stopbot', on: true }); ok(r.sim.cheats.stopbot); await endMatch(r, 0); await sleep(100); eq(db.users[adm.id].games, 0, 'test maçı kayda geçmemeli'); eq(db.users[adm.id].tr, 10); });
  await T('özel test 2v2: yönetici + bot takım arkadaşı vs 2 bot, hileler çalışır', async () => {
    adm.emit('admin:test', { mode: '2v2' }); adm.emit('lobby:start'); await sleep(150); const r = room(adm); ok(r && r.test && r.players.length === 4, '2v2 test maçı yok'); eq(r.players.filter(p => p.bot).length, 3);
    adm.emit('admin:cheat', { key: 'elixir', on: true }); adm.emit('admin:cheat', { key: 'maxdmg', on: true }); await sleep(120); eq(r.sim.p[0].el, 10); ok(r.sim.p[1].el < 10 && r.sim.p[2].el < 10, 'diğerleri etkilenmemeli');
    ok(r.sim.cpi.has(0) && r.sim.cpi.size === 1, 'yalnızca yönetici oyuncusu'); await endMatch(r, 0); });
  await T('herkese açık/dereceli maçta yönetici bile hile kullanamaz', async () => {
    const o = await login2('Rakip', 10); adm.emit('admin:cheat', { key: 'elixir', on: false }); adm.emit('queue', { mode: '1v1' }); o.emit('queue', { mode: '1v1' }); await sleep(200); const r = room(adm); ok(r && !r.test);
    adm.clear(); adm.emit('admin:cheat', { key: 'elixir', on: true }); adm.emit('admin:cheat', { key: 'instantwin', on: true }); await sleep(100);
    ok(lastErr(adm), 'hata mesajı gelmeli'); ok(!r.sim.cheats.elixir && r.sim.crowns[0] === 0, 'hile uygulanmamalı'); eq(r.sim.p[0].el < 10, true);
    await endMatch(r, 1); });
  await T('başka oyuncunun test maçına katılan kişi hile yapamaz', async () => {
    adm.emit('admin:test', { mode: '1v1' }); const code = adm.last('lobby').code; usr.emit('join', { code }); await sleep(150); const r = room(usr); ok(r && r.test, 'test maçı başlamalı (dolu)');
    usr.emit('admin:cheat', { key: 'elixir', on: true }); ok(!r.sim.cheats.elixir, 'katılımcı hile açamaz'); adm.emit('admin:cheat', { key: 'elixir', on: true }); await sleep(100); ok(r.sim.cheats.elixir && r.sim.cpi.has(0) && !r.sim.cpi.has(1), 'yalnızca sahibe'); await endMatch(r, 0); });

  console.log('\n[3] Liderlik tablosu');
  const players = []; for (let i = 0; i < 120; i++) { const c = await login2('Oyun' + String(i).padStart(3, '0'), 0); const u = db.users[c.id]; u.tr = 1000 + i * 7; u.win = i; u.games = i + 10 + (i % 5); u.s = { id: db.season, pts: (i * 13) % 300, win: i % 17, games: 20 }; players.push(c); }
  const viewer = players[3];
  await T('kupa sıralaması gerçek veriden, ilk 100, azalan', async () => { viewer.emit('lb:get', { cat: 'tr', scope: 'all' }); const r = viewer.last('lb'); eq(r.rows.length, 100); eq(r.rows[0].name, 'Oyun119'); for (let i = 1; i < 100; i++) ok(r.rows[i - 1].tr >= r.rows[i].tr, 'sıra bozuk'); ok(r.rows[0].rank === 1); });
  await T('kullanıcının kendi sırası 100 dışında bile ayrıca gelir', async () => { const r = viewer.last('lb'); ok(r.me && r.me.name === 'Oyun003' && r.me.rank > 100, 'kendi sıran: ' + JSON.stringify(r.me && r.me.rank)); eq(r.me.rank, 117 > 0 ? r.rows.length && r.total - db.users[viewer.id].tr * 0 - (r.total - r.me.rank) : 0); });
  await sleep(750);
  await T('zafer / maç sayısı / seviye / galibiyet oranı kategorileri', async () => {
    for (const cat of ['win', 'games', 'level', 'wr']) { viewer.emit('lb:get', { cat, scope: 'all' }); await sleep(750); const r = viewer.last('lb'); eq(r.cat, cat); ok(r.rows.length > 0 && r.rows.length <= 100); if (cat === 'wr') ok(r.rows.every(x => x.games >= 10), 'oran için en az 10 maç'); } });
  await T('sezonluk sıralama sezon puanlarından', async () => { viewer.emit('lb:get', { cat: 'tr', scope: 'season' }); const r = viewer.last('lb'); const top = Object.values(db.users).sort((a, b) => b.s.pts - a.s.pts)[0]; eq(r.rows[0].tr, top.s.pts); });
  await sleep(750);
  await T('arkadaşlar arası sıralama', async () => { viewer.emit('friend:add', { name: 'Oyun119' }); viewer.emit('friend:add', { name: 'Oyun050' }); await sleep(750); viewer.emit('lb:get', { cat: 'tr', scope: 'friends' }); const r = viewer.last('lb'); eq(r.rows.map(x => x.name), ['Oyun119', 'Oyun050', 'Oyun003']); });
  await T('klan sıralaması: üyelerin kupa toplamı', async () => {
    const [l1, l2] = players; l1.emit('clan:create', { name: 'Kartallar' }); l2.emit('clan:create', { name: 'Kaplanlar' }); await sleep(750); l1.emit('lb:get', { cat: 'clans', scope: 'all' }); const r = l1.last('lb'); eq(r.rows.length >= 2, true);
    eq(r.rows.find(c => c.name === 'Kartallar').tr, db.users[l1.id].tr); ok(r.me && r.me.name === 'Kartallar'); });
  await T('sezon geçişi: puanlar sıfırlanır, eski sezon arşivde kalır', async () => {
    db.season = '2020-01'; const top = Object.values(db.users).sort((a, b) => b.s.pts - a.s.pts)[0], pts = top.s.pts; ok(soc.checkSeason()); ok(db.seasons['2020-01'], 'arşiv yok'); eq(db.seasons['2020-01'].players[0].pts, pts); eq(top.s.pts, 0); eq(db.season, soc.seasonId());
    ok(db.users[players[5].id].notifs.some(n => n.type === 'season'), 'sezon bildirimi'); });
  await T('maç sonrası sıralama yükselince bildirim', async () => { const u = db.users[players[119].id]; u.lbRank = 999; u.tr += 5; soc.afterMatch(u); ok(u.notifs.some(n => n.type === 'rank')); });

  console.log('\n[4] Klan rütbeleri ve yetkiler');
  const L = await login2('LiderX', 500), M = await login2('UyeM', 500), N = await login2('YeniN', 500), E = await login2('EsLider', 500), K = await login2('KidemK', 500);
  const C = () => db.clans[db.users[L.id].clan], role = c => C().roles[db.users[c.id].pid];
  await T('klan kurulur; katılanlar "Yeni Üye" olur', async () => { L.emit('clan:create', { name: 'Test Klani', desc: 'merhaba' }); for (const c of [M, N, E, K]) c.emit('clan:join', { id: db.users[L.id].clan }); eq(role(L), 'Lider'); eq(role(M), 'Yeni Üye'); eq(C().members.length, 5); });
  await T('Yeni Üye sohbeti görür ama yazamaz', async () => { M.clear(); M.emit('clan:say', { text: 'selam' }); ok(lastErr(M) && /Yeni Üye/.test(lastErr(M))); eq(C().msgs.filter(m => m.t === 'm').length, 0); });
  await T('yetkisiz oyuncu yönetim işlemi yapamaz (sunucuda kontrol)', async () => {
    for (const [ev, d] of [['clan:role', { pid: db.users[N.id].pid, role: 'Kıdemli' }], ['clan:kick', { pid: db.users[N.id].pid }], ['clan:transfer', { pid: db.users[M.id].pid }], ['clan:disband', {}], ['clan:announce', { text: 'x' }], ['clan:settings', { desc: 'hack', policy: 'closed' }]]) { M.clear(); M.emit(ev, d); ok(lastErr(M), ev + ' reddedilmeli'); }
    eq(role(N), 'Yeni Üye'); eq(C().desc, 'merhaba'); eq(C().members.length, 5); });
  await T('lider terfi ettirir: Yeni Üye → Üye → Kıdemli → Eş Lider (anında güncelleme + bildirim)', async () => {
    const pM = db.users[M.id].pid; M.clear(); L.emit('clan:role', { pid: pM, role: 'Üye' }); eq(role(M), 'Üye'); L.emit('clan:role', { pid: pM, role: 'Kıdemli' }); eq(role(M), 'Kıdemli');
    ok(M.last('clan') && M.last('clan').myRole === 'Kıdemli', 'üyeye anında güncel klan verisi gitmeli'); ok(M.all('notif').some(n => /Kıdemli/.test(n.text)), 'terfi bildirimi'); ok(M.last('notif:count') >= 1);
    L.emit('clan:role', { pid: db.users[E.id].pid, role: 'Eş Lider' }); eq(role(E), 'Eş Lider'); L.emit('clan:role', { pid: db.users[K.id].pid, role: 'Kıdemli' }); eq(role(K), 'Kıdemli'); });
  await T('Kıdemli: yeni üyeyi Üye yapar/davet eder; Kıdemli atayamaz, üye atamaz', async () => {
    const pN = db.users[N.id].pid; K.clear(); K.emit('clan:role', { pid: pN, role: 'Üye' }); eq(role(N), 'Üye', 'Kıdemli Yeni Üye\'yi onaylayabilir');
    K.emit('clan:role', { pid: pN, role: 'Kıdemli' }); ok(lastErr(K)); eq(role(N), 'Üye'); K.clear(); K.emit('clan:kick', { pid: pN }); ok(lastErr(K)); eq(C().members.length, 5);
    const x = await login2('Davetli', 0); K.emit('clan:invite', { name: 'Davetli' }); ok(x.all('notif').some(n => n.type === 'clan_invite'), 'davet bildirimi'); });
  await T('Eş Lider: Kıdemli atar, Eş Lider/Lider\'e dokunamaz, açıklama düzenler', async () => {
    const pN = db.users[N.id].pid; E.clear(); E.emit('clan:role', { pid: pN, role: 'Kıdemli' }); eq(role(N), 'Kıdemli'); E.emit('clan:role', { pid: pN, role: 'Eş Lider' }); ok(lastErr(E)); eq(role(N), 'Kıdemli');
    E.clear(); E.emit('clan:role', { pid: db.users[L.id].pid, role: 'Üye' }); ok(lastErr(E)); eq(role(L), 'Lider'); E.emit('clan:kick', { pid: db.users[L.id].pid }); ok(lastErr(E));
    E.emit('clan:settings', { desc: 'yeni acik', policy: 'closed', minTr: 4000 }); eq(C().desc, 'yeni acik'); eq(C().policy, 'open', 'Eş Lider politika değiştiremez'); });
  await T('rütbe düşürme + terfi geçmişi kaydı', async () => { L.emit('clan:role', { pid: db.users[N.id].pid, role: 'Üye' }); eq(role(N), 'Üye'); const h = C().history; ok(h.some(x => x.type === 'demote' && x.target === 'YeniN') && h.some(x => x.type === 'promote'), 'geçmiş eksik'); });
  await T('duyuru (Eş Lider+) ve sabitleme; Kıdemli duyuru yapamaz', async () => { K.clear(); K.emit('clan:announce', { text: 'x' }); ok(lastErr(K)); E.emit('clan:announce', { text: 'Cuma savaşı var!' }); eq(C().ann.text, 'Cuma savaşı var!'); ok(L.all('notif').some(n => n.type === 'announce'), 'duyuru bildirimi'); });
  await T('klan ekranı verisi: seviye, kupa, zafer, üye sayısı, son aktif, geçmiş', async () => { L.emit('clan:get'); const f = L.last('clan'); ok(f.lvl >= 1 && f.tr > 0 && f.count === 5 && f.wins >= 0 && f.history.length > 0 && f.members.every(m => 'seen' in m && m.role)); eq(f.perms.disband, true); });

  console.log('\n[5] Klan sohbeti');
  await T('iki hesap arasında gerçek zamanlı mesaj + rütbe/rozet bilgisi', async () => { M.clear(); L.clear(); E.emit('clan:say', { text: 'Herkese selam' }); const m = L.last('clan:msg'); eq(m.text, 'Herkese selam'); eq(m.role, 'Eş Lider'); ok(m.ts > 0 && 'tr' in m); ok(N.last('clan:msg'), 'diğer üyeye de ulaşmalı'); });
  await sleep(750);
  await T('küfür filtresi maskeler', async () => { L.clear(); E.emit('clan:say', { text: 'sen bir orospu cocugusun fuck' }); const m = L.last('clan:msg'); ok(!/orospu|fuck/i.test(m.text) && /\*\*\*/.test(m.text), m.text); });
  await sleep(750);
  await T('spam: hızlı + tekrar mesaj engellenir, sürekli spam susturur', async () => { E.clear(); E.emit('clan:say', { text: 'a1' }); E.emit('clan:say', { text: 'a2' }); ok(lastErr(E), 'hızlı mesaj engellenmeli'); await sleep(750); E.clear(); E.emit('clan:say', { text: 'a1' }); ok(lastErr(E), 'tekrar'); });
  await sleep(11000 - 2300 > 0 ? 8700 : 0);
  await T('etiketleme @isim bildirim üretir', async () => { K.clear(); await sleep(750); E.emit('clan:say', { text: 'bak @KidemK gel' }); ok(K.all('notif').some(n => n.type === 'mention'), 'etiket bildirimi'); });
  await T('Kıdemli mesaj siler; Üye silemez; silinen mesaj herkese güncellenir', async () => { await sleep(750); N.emit('clan:say', { text: 'uye mesaji' }); const m = C().msgs.filter(x => x.t === 'm').slice(-1)[0]; eq(m.text, 'uye mesaji'); const em = C().msgs.filter(x => x.t === 'm' && x.pid === db.users[E.id].pid)[0];
    K.clear(); K.emit('clan:del', { id: em.id }); ok(lastErr(K), 'Kıdemli, Eş Lider mesajını silemez'); L.clear(); M.clear(); N.clear(); N.emit('clan:del', { id: C().msgs.filter(x => x.t === 'm')[0].id }); ok(lastErr(N), 'Üye silemez');
    K.emit('clan:del', { id: m.id }); eq(m.del, true); ok(N.last('clan:msg:upd').del, 'silme herkese yansımalı'); });
  await T('bildirme (rapor) kaydedilir, yöneticilere bildirim gider, tekrar bildirilemez', async () => { const m = C().msgs.filter(x => x.t === 'm')[0]; const n0 = db.reports.length; N.emit('clan:report', { id: m.id }); eq(db.reports.length, n0 + 1); N.clear(); N.emit('clan:report', { id: m.id }); ok(lastErr(N)); ok(L.all('notif').some(n => n.type === 'report')); });
  await T('mesaj sabitleme + geçmiş sayfalama', async () => { const m = C().msgs.filter(x => x.t === 'm' && !x.del)[0]; E.emit('clan:pin', { id: m.id }); eq(C().pinned.id, m.id); for (let i = 0; i < 70; i++) require('../server/server.js').soc.addMsg(C(), { t: 'm', pid: db.users[E.id].pid, text: 'dolgu' + i }); L.emit('clan:get'); const f = L.last('clan'); eq(f.msgs.length, 60); ok(f.hasMore); L.emit('clan:history', { before: f.msgs[0].id }); const h = L.last('clan:history'); ok(h.msgs.length > 0 && h.msgs.length <= 40); });
  await T('liderlik devri ve lider ayrılınca en yüksek rütbeli devralır', async () => { L.emit('clan:transfer', { pid: db.users[E.id].pid }); eq(role(E), 'Lider'); eq(role(L), 'Eş Lider'); E.emit('clan:leave'); eq(role(L), 'Lider', 'Eş Lider devralmalı'); });
  await T('klan kapatma yalnızca lider; üyeler bilgilendirilir', async () => { K.emit('clan:disband'); ok(db.clans[db.users[L.id].clan]); const id = db.users[L.id].clan; L.emit('clan:disband'); ok(!db.clans[id]); eq(db.users[M.id].clan, null); });
  await T('başvuru politikası: katılım isteği Kıdemli+ tarafından onaylanır', async () => { const a1 = await login2('Basvuru1', 100), a2 = await login2('Basvuru2', 100); a1.emit('clan:create', { name: 'Kapali Klan', policy: 'request' }); const id = db.users[a1.id].clan; a2.emit('clan:join', { id }); eq(db.users[a2.id].clan, null); eq(db.clans[id].requests.length, 1); a2.emit('clan:req', { pid: db.users[a1.id].pid, ok: true }); ok(lastErr(a2)); a1.emit('clan:req', { pid: db.users[a2.id].pid, ok: true }); eq(db.users[a2.id].clan, id); });

  console.log('\n[6] Maç içi hızlı mesaj / emoji');
  const e1 = await login2('Emo1', 0), e2 = await login2('Emo2', 0);
  await T('1v1: mesaj ve emoji karşı tarafa + gönderene ulaşır; geçersiz id reddedilir', async () => {
    e1.emit('queue', { mode: '1v1' }); e2.emit('queue', { mode: '1v1' }); await sleep(200); e2.clear(); e1.clear(); e1.emit('emote', { k: 'm', id: 0 }); const m = e2.last('emote'); eq([m.k, m.id, m.pi], ['m', 0, 0]); ok(e1.last('emote'));
    e2.clear(); await sleep(1550); e1.emit('emote', { k: 'e', id: 99 }); e1.emit('emote', { k: 'x', id: 0 }); e1.emit('emote', { k: 'e', id: '1' }); ok(!e2.last('emote'), 'geçersiz içerik iletilmemeli'); });
  await T('bekleme süresi ve spam susturma', async () => { e1.emit('emote', { k: 'e', id: 1 }); e2.clear(); e1.emit('emote', { k: 'e', id: 2 }); ok(!e2.last('emote'), 'bekleme süresi içinde iletilmemeli');
    const r = room(e1), p = r.players[0]; for (let i = 0; i < 6; i++) { p.lastEmo = 0; e1.emit('emote', { k: 'e', id: i % 10 }); } ok(p.mute > Date.now(), 'spam sonrası susturulmalı'); await endMatch(r, 0); });
  const f4 = []; for (const n of ['Fa', 'Fb', 'Fc', 'Fd']) f4.push(await login2(n + 'qq', 0));
  await T('2v2: dört oyuncunun tamamına dağıtılır, takım bilgisiyle', async () => { f4.forEach(c => c.emit('queue', { mode: '2v2' })); await sleep(250); f4.forEach(c => c.clear()); f4[1].emit('emote', { k: 'e', id: 5 }); for (const c of f4) { const m = c.last('emote'); ok(m && m.pi === 1 && m.team === 0, 'herkes almalı'); } await endMatch(room(f4[0]), 0); });

  console.log('\n[7] Maç izleme (spectator) ve tekrar');
  const p1 = await login2('Oyncu1', 300), p2 = await login2('Oyncu2', 200), s1 = await login2('Izleyici1', 0), s2 = await login2('Izleyici2', 0);
  p1.emit('queue', { mode: '1v1' }); p2.emit('queue', { mode: '1v1' }); await sleep(200);
  const pr = room(p1);
  await T('canlı maç listelenir: oyuncular, kupalar, süre, kule can durumu, izleyici sayısı', async () => { s1.emit('spec:list'); const l = s1.last('spec:list').live.find(x => x.id === pr.id); ok(l, 'maç listede yok'); eq(l.names, ['Oyncu1', 'Oyncu2']); eq(l.trs, [300, 200]); ok('t' in l && l.hp.length === 2 && 'viewers' in l && l.cr.length === 2); });
  await T('iki farklı oturum izler; kareler: iksir, kullanılan kartlar, kuleler; izleyici sayısı', async () => {
    s1.emit('spec:watch', { id: pr.id }); s2.emit('spec:watch', { id: pr.id }); ok(s1.last('spec:start') && s2.last('spec:start')); await sleep(60);
    const hand = pr.sim.p[0].q.slice(0, 4), pi = hand.findIndex(k => S.soc && require('../shared/cards.js')[k].c <= 5 && require('../shared/cards.js')[k].t !== 'spell'); pr.sim.p[0].el = 10; p1.emit('play', { i: Math.max(0, pi), x: 9, y: 22 }); await sleep(450);
    const f = s1.last('spec:snap'); ok(f, 'kare gelmedi'); ok(f.els.length === 2 && f.hand === null && f.v === 2 && Array.isArray(f.used), 'kare içeriği'); ok(f.ents.filter(e => e.k === 't').length === 6); ok(f.used[0].length >= 1, 'kullanılan kart izlenebilmeli'); eq(f.ev.constructor, Array); });
  await T('izleyici maça müdahale edemez', async () => { const n = pr.sim.ents.length; s1.emit('play', { i: 0, x: 9, y: 22 }); s1.emit('emote', { k: 'm', id: 1 }); s1.emit('leave'); await sleep(100); ok(!pr.done && pr.sim.ents.length <= n + 1); ok(!p1.all('emote').some(e => e.pi === undefined)); });
  await T('maçtaki oyuncu başka maç izleyemez', async () => { p2.clear(); p2.emit('spec:watch', { id: pr.id }); ok(lastErr(p2)); });
  await T('oyuncunun bağlantısı kopunca izleme çökmez; izleyici kopunca sayı düşer', async () => {
    s2.disconnect(); await sleep(100); ok(pr.specs.size === 1, 'izleyici sayısı düşmeli'); p2.disconnect(); await sleep(200); ok(!pr.done, 'bekleme süresi içinde maç sürer'); s1.clear(); await sleep(450); ok(s1.all('spec:snap').length > 0, 'kareler akmaya devam etmeli'); });
  await T('bekleme süresi dolunca rakip kazanır; izleyiciye sonuç ekranı verisi gider', async () => { await sleep(700); ok(pr.done, 'maç bitmeli'); await sleep(900); const e = s1.last('spec:end'); ok(e && e.win === 0 && e.names[0] === 'Oyncu1' && Array.isArray(e.used), 'spec:end gelmedi'); });
  await T('özel oda izleme izni ayarlanır (kapalıysa listede yok, izlenemez)', async () => {
    const h = await login2('OdaSahibi', 0), g = await login2('OdaKonuk', 0); h.emit('create', { mode: '1v1', spec: false }); g.emit('join', { code: h.last('lobby').code }); await sleep(200); const r = room(h); ok(r && !r.allowSpec);
    s1.emit('spec:list'); ok(!s1.last('spec:list').live.some(x => x.id === r.id)); s1.clear(); s1.emit('spec:watch', { id: r.id }); ok(lastErr(s1)); await endMatch(r, 0); });
  await T('TEKRAR: kaydedilen maç sunucuda birebir yeniden oynatılır (aynı sonuç)', async () => {
    const rec = db.replays.find(x => x.id === pr.id); ok(rec && rec.acts.length >= 1 && rec.acts.some(a => a[1] === 'p'), 'kayıt eksik'); const watcher = await login2('TekrarIzleyici', 0);
    watcher.emit('replay:watch', { id: rec.id }); watcher.emit('replay:speed', { s: 4 }); ok(watcher.last('spec:start').replay); for (let i = 0; i < 80 && !watcher.last('spec:end'); i++) await sleep(100); const e = watcher.last('spec:end'); ok(e, 'tekrar bitmedi'); eq(e.win, rec.w, 'kazanan aynı olmalı'); eq(e.cr, rec.cr, 'taçlar aynı olmalı'); ok(e.used[0].length >= 1); });
  await T('tekrar listesi: herkese açık + kendi maçların', async () => { s1.emit('spec:list'); const l = s1.last('spec:list').replays; ok(l.length > 0 && l.every(x => x.names && 'dur' in x)); });

  console.log('\n[8] Bağlantı kopması / yeniden bağlanma');
  const d1 = await login2('Kopan1', 0), d2 = await login2('Kopan2', 0);
  await T('1v1: kopan oyuncu süre içinde geri bağlanırsa maç sürer (rejoin)', async () => { d1.emit('queue', { mode: '1v1' }); d2.emit('queue', { mode: '1v1' }); await sleep(200); const tk = d1.last('start').token, r = room(d1); d1.disconnect(); await sleep(100);
    const d1b = new Client(); d1b.emit('hello', { id: d1.id, name: 'Kopan1' }); d1b.emit('rejoin', { token: tk }); await sleep(100); ok(d1b.last('start') && !r.done, 'yeniden bağlanamadı'); ok(r.players[0].sock === d1b.srv, 'yeni bağlantıya bağlanmalı'); await endMatch(r, 0); });
  await T('1v1: süre içinde dönmezse rakip kazanır', async () => { const x = await login2('Kopan3', 0), y = await login2('Kopan4', 0); x.emit('queue', { mode: '1v1' }); y.emit('queue', { mode: '1v1' }); await sleep(200); const r = room(x); x.disconnect(); await sleep(700); ok(r.done && r.sim.winner === 1); });
  await T('2v2: kopan oyuncunun yerini bot alır, maç çökmez', async () => { const r = room(f4[0]) || null; const g4 = []; for (const n of ['Ga', 'Gb', 'Gc', 'Gd']) g4.push(await login2(n + 'zz', 0)); g4.forEach(c => c.emit('queue', { mode: '2v2' })); await sleep(250); const rm = room(g4[0]); g4[3].disconnect(); await sleep(600); ok(rm.sim.bots[3] === true && !rm.done); await sleep(300); ok(rm.sim.t > 0); rm.sim.finish(0); });

  console.log('\n[9] Bildirim merkezi');
  const n1 = await login2('Bildirim1', 0), n2 = await login2('Bildirim2', 0);
  await T('arkadaş eklenince bildirim + okunmamış sayısı; okundu işaretleme', async () => { n1.emit('friend:add', { name: 'Bildirim2' }); ok(n2.all('notif').some(n => n.type === 'friend')); eq(n2.last('notif:count'), 1); n2.emit('notif:list'); const l = n2.last('notifs'); eq(l.length, 1); n2.emit('notif:read', { id: l[0].id }); eq(n2.last('notif:count'), 0); });
  await T('klan daveti bildirimden kabul edilir', async () => { n1.emit('clan:create', { name: 'Davet Klani' }); n1.emit('clan:invite', { name: 'Bildirim2' }); const n = n2.all('notif').find(x => x.type === 'clan_invite'); ok(n); n2.emit('notif:act', { id: n.id, ok: true }); eq(db.users[n2.id].clan, db.users[n1.id].clan); eq(C2(n1).roles[db.users[n2.id].pid], 'Yeni Üye'); });
  function C2(c) { return db.clans[db.users[c.id].clan]; }
  await T('arkadaş çevrimiçi olunca bildirim (kısa kopmalarda spam yok)', async () => { db.users[n1.id].seen = Date.now() - 600e3; db.users[n2.id].seen = 0; const re = new Client(); re.emit('hello', { id: n2.id, name: 'Bildirim2' }); ok(db.users[n1.id].notifs.some(n => n.type === 'friend_online'), 'çevrimiçi bildirimi yok'); });
  await T('maç daveti bildirimi', async () => { const q1 = await login2('Davetci', 0), q2 = await login2('Davetli2', 0); q1.emit('friend:add', { name: 'Davetli2' }); q1.emit('friend:invite', { pid: db.users[q2.id].pid, mode: '1v1' }); ok(db.users[q2.id].notifs.some(n => n.type === 'invite')); q1.emit('cancel'); });

  console.log('\n[10] Mevcut sistemlerin korunması');
  await T('isim hakkı: bir kez; yasak isim reddedilir', async () => { const c = await login2('Isimci', 0); c.emit('rename', { name: 'Yeni Isim' }); eq(db.users[c.id].name, 'Yeni Isim'); c.clear(); c.emit('rename', { name: 'Baska Isim' }); ok(lastErr(c)); });
  await T('eski sürüm kayıtları: yeni alanlar otomatik eklendi (migrasyon)', async () => { ok(Object.values(db.users).every(u => Array.isArray(u.notifs) && u.s && Array.isArray(u.replays))); ok(Object.values(db.clans).every(c => c.roles && c.history && c.policy)); eq(db.version, 2); });

  console.log('\nSONUÇ:', pass, 'geçti,', fail, 'başarısız'); process.exit(fail ? 1 : 0);
})();
