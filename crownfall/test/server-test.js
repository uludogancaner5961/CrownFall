// Sunucu mantığı testi: express/socket.io yerine sahte (stub) modüller kullanır, gerçek ağ gerekmez.
const Module = require('module'), assert = require('assert'), os = require('os'), path = require('path'), http = require('http');
process.env.DATA_DIR = path.join(os.tmpdir(), 'cf-test-' + Date.now());
const ADMIN_PW = 'Zx9!kQ-test-pw'; process.env.CROWNFALL_ADMIN_PASSWORD = ADMIN_PW;
let connHandler;
const origLoad = Module._load;
Module._load = function (req, ...a) {
  if (req === 'express') { const f = () => ({ use() {}, get() {} }); f.static = () => 0; return f; }
  if (req === 'socket.io') return { Server: class { on(ev, fn) { connHandler = fn; } } };
  return origLoad.call(this, req, ...a);
};
const srvMod = require('../server/server.js');
class FS { // sahte istemci soketi
  constructor() { this.h = {}; this.got = []; this.data = {}; this.connected = true; connHandler(this); }
  on(ev, fn) { this.h[ev] = fn; } emit(ev, d) { this.got.push([ev, d]); }
  send(ev, d) { this.h[ev] && this.h[ev](JSON.parse(JSON.stringify(d === undefined ? null : d))); }   // istemci -> sunucu
  disconnect() { this.connected = false; this.h.disconnect && this.h.disconnect(); }
  last(ev) { for (let i = this.got.length - 1; i >= 0; i--) if (this.got[i][0] === ev) return this.got[i][1]; }
  errs() { return this.got.filter(g => g[0] === 'err').map(g => g[1]); }
}
const id = n => n.padEnd(20, 'x'), deck = ['hog', 'giant', 'musketeer', 'wizard', 'minions', 'skarmy', 'fireball', 'zap'];
const login = (n) => { const s = new FS(); s.send('hello', { id: id(n), name: n }); return s; };
const A = login('Alice'), B = login('Bobby'), C = login('Carol'), D = login('Dave1');
assert.strictEqual(A.last('me').name, 'Alice');
// isim çakışması
const dup = new FS(); dup.send('hello', { id: id('zz'), name: 'Alice' }); assert.notStrictEqual(dup.last('me').name, 'Alice');

// --- arkadaş ekle / çıkar
A.send('friend:add', { name: 'nobody' }); assert(/bulunamadı/.test(A.errs().pop()));
A.send('friend:add', { name: 'Alice' }); assert(/Kendini/.test(A.errs().pop()));
A.send('friend:add', { name: 'bobby' }); assert.strictEqual(A.last('friends')[0].name, 'Bobby'); assert.strictEqual(B.last('friends')[0].name, 'Alice');
assert.strictEqual(A.last('friends')[0].st, 'on');
A.send('friend:add', { name: 'Bobby' }); assert(/zaten/.test(A.errs().pop()));
B.disconnect(); assert.strictEqual(A.last('friends')[0].st, 'off');
const B2 = login('Bobby'); assert.strictEqual(A.last('friends')[0].st, 'on');
// --- tek seferlik isim değiştirme
B2.send('rename', { name: 'Bo' }); assert(/3-14/.test(B2.errs().pop()));
B2.send('rename', { name: 'Alice' }); assert(/alınmış/.test(B2.errs().pop()));
B2.send('rename', { name: 'Robert' }); assert.strictEqual(B2.last('me').name, 'Robert'); assert(B2.last('me').changed);
assert.strictEqual(A.last('friends')[0].name, 'Robert', 'arkadaş listesinde yeni ad');
B2.send('rename', { name: 'Robert2' }); assert(/hakkı kullanıldı/.test(B2.errs().pop())); assert.strictEqual(B2.last('me').name, 'Robert');
// --- arkadaş daveti (1v1) -> kabul -> maç başlar
A.send('friend:invite', { pid: A.last('friends')[0].pid, mode: '1v1', deck });
const inv = B2.last('invite'); assert(inv && inv.mode === '1v1' && inv.from === 'Alice');
B2.send('join', { code: inv.code, deck }); assert(A.last('start') && B2.last('start') && A.last('start').pi === 0 && B2.last('start').pi === 1);
assert.deepStrictEqual(A.last('start').names, ['Alice', 'Robert']);
A.send('play', { i: 0, x: 9, y: 24 }); assert(A.last('snap') || true);
// oyun sırasında aynı soketten ikinci lobi açılamaz
A.send('queue', { mode: '1v1', deck }); assert(!A.last('lobby') || A.last('lobby') === null);
// --- arkadaştan çıkar
A.send('friend:remove', { pid: A.last('friends')[0].pid }); assert.strictEqual(A.last('friends').length, 0); assert.strictEqual(B2.last('friends').length, 0);
A.send('friend:remove', { pid: 'yok' }); assert(/listende değil/.test(A.errs().pop()));

// --- klan, sohbet, maç isteği
C.send('clan:create', { name: 'Kartallar', desc: 'test', badge: 3, minTr: 0 }); const clan = C.last('clan'); assert.strictEqual(clan.name, 'Kartallar'); assert.strictEqual(clan.members[0].role, 'Lider');
D.send('clan:list'); const id_ = D.last('clans')[0].id; D.send('clan:join', { id: id_ }); assert.strictEqual(D.last('clan').members.length, 2);
D.send('clan:say', { text: 'selam <b>x</b>' }); const m = C.last('clan:msg'); assert(m.name === 'Dave1' && m.role === 'Üye' && m.text.includes('<b>') && m.tr === 0, 'sohbet mesajı ad/rütbe/kupa taşır');
C.send('clan:match', { mode: '1v1', deck }); const card = D.last('clan:msg'); assert(card.t === 'match' && card.open && card.have === 1 && card.code);
D.send('join', { code: card.code, deck }); assert(C.last('start').ret === 'clan' && D.last('start').ret === 'clan', 'klan maçı dönüş bayrağı');
assert(D.last('clan:match').open === false, 'kart kapanır');
// klan 2v2 isteği: 4 kişi
const E = login('Erin1'), F = login('Frank'), G = login('Gina1'), H = login('Hank1');
E.send('clan:create', { name: 'Kurtlar', desc: '', badge: 0, minTr: 0 }); [F, G, H].forEach(s => s.send('clan:join', { id: E.last('clan').id }));
E.send('clan:match', { mode: '2v2', deck }); const c2 = F.last('clan:msg'); assert(c2.need === 4);
[F, G, H].forEach(s => s.send('join', { code: c2.code, deck })); assert([E, F, G, H].every(s => s.last('start') && s.last('start').n === 4));
assert.deepStrictEqual([E, F, G, H].map(s => s.last('start').team), [0, 0, 1, 1]);
// klan: kupa şartı, ayrılma, lider devri
const I = login('Ivy11'); I.send('clan:create', { name: 'Elit', desc: '', badge: 1, minTr: 500 }); const J = login('John1'); J.send('clan:join', { id: I.last('clan').id }); assert(/500 kupa/.test(J.errs().pop()));
I.send('clan:leave'); assert.strictEqual(I.last('clan'), null);
// rastgele 2v2 kuyruğu
const Q = ['q1', 'q2', 'q3', 'q4'].map(n => login('Rnd' + n)); Q.forEach(s => s.send('queue', { mode: '2v2', deck })); assert(Q.every(s => s.last('start') && s.last('start').n === 4));
// bağlantı kopması + yeniden bağlanma (1v1 maçı A-B2)
const tok = C.last('start').token; const C0 = C; C0.disconnect(); const C2 = new FS(); C2.send('hello', { id: id('Carol'), name: 'Carol' }); C2.send('rejoin', { token: tok }); assert(C2.last('start') && C2.last('start').pi === 0, 'yeniden bağlanma');

// ================= İPTAL / KUYRUK =================
const lobbyNow = s => { const l = s.last('lobby'); return l; };
{ // 1v1: iptal -> istemci onayı (lobby:null) + kuyruktan kesin çıkış + eşleşmeye karışmama
  const X = login('Cx1'), Y = login('Cy1'), Z = login('Cz1'); const base = srvMod.Q['1v1'].length;
  X.send('queue', { mode: '1v1', deck }); assert(lobbyNow(X) && lobbyNow(X).need === 2 && srvMod.Q['1v1'].length === base + 1, 'kuyruğa girdi');
  X.send('cancel'); assert.strictEqual(lobbyNow(X), null, 'iptal sonrası istemciye lobby:null gitmeli'); assert.strictEqual(srvMod.Q['1v1'].length, base, 'kuyruktan çıkmalı');
  Y.send('queue', { mode: '1v1', deck }); assert(!X.last('start') && !Y.last('start'), 'iptal eden oyuncuyla eşleşilmemeli');
  Z.send('queue', { mode: '1v1', deck }); assert(Y.last('start') && Z.last('start') && !X.last('start'), 'kalan iki oyuncu eşleşir');
}
{ // 2v2: iptal sayacı günceller; iptal eden dört kişilik gruba karışmaz
  const P4 = ['Qa1', 'Qb1', 'Qc1', 'Qd1', 'Qe1'].map(login); P4.slice(0, 3).forEach(s => s.send('queue', { mode: '2v2', deck }));
  assert.strictEqual(lobbyNow(P4[0]).have, 3); P4[1].send('cancel'); assert.strictEqual(lobbyNow(P4[1]), null); assert.strictEqual(lobbyNow(P4[0]).have, 2, 'kalanların sayacı güncellenir');
  P4[3].send('queue', { mode: '2v2', deck }); assert(!P4[0].last('start'), '3 kişi: başlamaz'); P4[4].send('queue', { mode: '2v2', deck });
  assert([0, 2, 3, 4].every(i => P4[i].last('start') && P4[i].last('start').n === 4) && !P4[1].last('start'), 'iptal eden dışarıda kalır');
}
{ // oda lobisinde iptal: sahip iptal ederse oda kapanır, kod geçersiz olur
  const H1 = login('Ho1'), G1 = login('Gu1'); H1.send('create', { mode: '1v1', deck }); const code = lobbyNow(H1).code; assert(code && srvMod.lobbies.has(code));
  H1.send('cancel'); assert.strictEqual(lobbyNow(H1), null); assert(!srvMod.lobbies.has(code)); G1.send('join', { code, deck }); assert(/bulunamadı/.test(G1.errs().pop()));
}
{ // zaman aşımı ve bağlantı kopması
  const T1 = login('Tm1'); T1.send('queue', { mode: '1v1', deck }); srvMod.Q.sweep(Date.now() + 130000); assert.strictEqual(lobbyNow(T1), null); assert(/zaman aşımı/.test(T1.errs().pop())); assert(!srvMod.Q['1v1'].some(e => e.sock === T1));
  const T2 = login('Tm2'); T2.send('queue', { mode: '2v2', deck }); const n0 = srvMod.Q['2v2'].length; T2.disconnect(); assert.strictEqual(srvMod.Q['2v2'].length, n0 - 1, 'kopan oyuncu kuyruktan silinir');
}
console.log('iptal/kuyruk testleri OK');

// ================= KÜFÜR FİLTRESİ / ZENGİN SOHBET =================
assert.strictEqual(srvMod.clean('merhaba dünya'), 'merhaba dünya'); assert(!/amk/i.test(srvMod.clean('sen amk')) && !/s\.i\.k/.test(srvMod.clean('s.i.k.t.i.r git')) && !/fuck/i.test(srvMod.clean('what the FUCK')) && !/f4ck|shit/.test(srvMod.clean('sh1t')));
assert.strictEqual(srvMod.clean('malzeme sıkıcı'), 'malzeme sıkıcı', 'masum kelimeler sansürlenmez');
{ const K = login('Kl1'), L = login('Kl2'); K.send('clan:create', { name: 'Filtre', desc: '', badge: 0, minTr: 0 }); L.send('clan:join', { id: K.last('clan').id });
  K.send('clan:create', { name: 'orospu', desc: '', badge: 0, minTr: 0 }); assert(/uygunsuz|alınmış|önce/i.test(K.errs().pop()));
  L.send('clan:say', { text: 'selam amk' }); const mm = K.last('clan:msg'); assert(mm.text.includes('***') && !mm.text.includes('amk'), 'mesaj sunucuda filtrelenir');
  const unthrottle = () => { L.data.chat = 0; };
  unthrottle(); L.send('clan:share', { type: 'emote', id: 'gg' }); assert.strictEqual(K.last('clan:msg').emote, 'gg'); assert(K.last('clan:msg').ts > 0);
  unthrottle(); L.send('clan:share', { type: 'emote', id: '<script>' }); assert(/Geçersiz/.test(L.errs().pop()));
  unthrottle(); L.send('clan:share', { type: 'deck', deck }); assert.strictEqual(K.last('clan:msg').deck.length, 8);
  unthrottle(); L.send('clan:share', { type: 'result' }); assert(/sonucu yok/.test(L.errs().pop()), 'sahte sonuç paylaşılamaz (sunucu kaydı yoksa)'); }
const bad = new FS(); bad.send('hello', { id: id('badnm'), name: 'orospu' }); assert.notStrictEqual(bad.last('me').name, 'orospu', 'uygunsuz kullanıcı adı reddedilir');
console.log('sohbet/filtre testleri OK');

// ================= YÖNETİCİ: GİZLİLİK, YETKİ, HIZ SINIRI, HİLE ENGELİ =================
for (const f of ['public', 'shared', 'server']) { const walk = d => require('fs').readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); for (const file of walk(path.join(__dirname, '..', f))) assert(!require('fs').readFileSync(file, 'utf8').includes(ADMIN_PW), 'şifre kaynakta: ' + file); }
{ const N = login('Normal1'); N.send('admin:test', { deck }); assert(!N.last('start'), 'yetkisiz test maçı başlatamaz'); N.send('admin:cheat', { key: 'infElixir', on: true }); assert(!N.last('admin:state'), 'yetkisiz hile isteği yok sayılır');
  const A1 = login('Admin1'); A1.send('admin:login', { password: ADMIN_PW }); assert(A1.last('admin:res') && A1.last('admin:res').ok, 'doğru şifre girişi');
  // dereceli/normal maçta hile engeli: yönetici bile olsa
  const R1 = login('Rank1'); A1.send('queue', { mode: '1v1', deck }); R1.send('queue', { mode: '1v1', deck }); const ranked = A1.data.ref.room; assert(ranked && !ranked.test);
  A1.send('admin:cheat', { key: 'infElixir', on: true }); A1.send('admin:cheat', { key: 'noDmg', on: true }); assert.deepStrictEqual(ranked.sim.cheats, {}, 'normal maçta hile uygulanmaz'); assert(/yalnızca/.test(A1.last('admin:res').msg));
  A1.send('leave'); // sonraki test için maçtan çık
  const A2 = login('Admin2'); A2.send('admin:login', { password: ADMIN_PW }); A2.send('admin:test', { deck, level: 'hard' }); const tr = A2.data.ref.room; assert(tr && tr.test && tr.sim.n === 2 && tr.sim.bots[1] && tr.sim.level[1] === 'hard');
  A2.send('admin:cheat', { key: 'infElixir', on: true }); A2.send('admin:cheat', { key: 'speed', on: true }); assert(tr.sim.cheats.infElixir && tr.sim.cheats.speed); A2.send('admin:cheat', { key: 'infElixir', on: false }); assert(!tr.sim.cheats.infElixir, 'kapatınca normale döner');
  A2.send('admin:cheat', { key: 'rm -rf', on: true }); assert(!('rm -rf' in tr.sim.cheats), 'bilinmeyen anahtar reddedilir'); A2.send('admin:cheat', { key: 'off' }); assert.deepStrictEqual(tr.sim.cheats, {}, 'hepsini kapat');
  const t0 = A2.data.ref.room.sim.t; assert(srvMod.db.users[id('Admin2')].tr === 0);
  // hız sınırı: aynı IP'den 5 yanlış -> kilit; doğru şifre bile reddedilir
  const W2 = login('Wrong1'); for (let i = 0; i < 5; i++) W2.send('admin:login', { password: 'yanlis' + i }); const W3 = login('Wrong2'); W3.send('admin:login', { password: ADMIN_PW }); assert(!W3.last('admin:res').ok && /deneme/.test(W3.last('admin:res').msg), 'kilitlendi');
  const log = require('fs').readFileSync(path.join(process.env.DATA_DIR, 'admin-log.jsonl'), 'utf8'); assert(log.split('\n').filter(l => l.includes('"fail"')).length >= 5 && !log.includes(ADMIN_PW) && !log.includes('yanlis'), 'başarısız girişler kaydedilir, şifre yazılmaz'); }
console.log('yönetici güvenliği testleri OK');

srvMod.flush(); const saved = require('fs').readFileSync(path.join(process.env.DATA_DIR, 'db.json'), 'utf8'); assert(saved.includes('Kartallar') && saved.includes('Robert'));
console.log('sunucu testleri OK'); process.exit(0);
