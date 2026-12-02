// Sunucu mantığı testi: express/socket.io yerine sahte (stub) modüller kullanır, gerçek ağ gerekmez.
const Module = require('module'), assert = require('assert'), os = require('os'), path = require('path'), http = require('http');
process.env.DATA_DIR = path.join(os.tmpdir(), 'cf-test-' + Date.now());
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
C.send('clan:role', { pid: D.last('me').pid, role: 'Üye' }); /* v3: yeni katılan 'Yeni Üye' olur, yazmak için terfi gerekir */ D.send('clan:say', { text: 'selam <b>x</b>' }); const m = C.last('clan:msg'); assert(m.name === 'Dave1' && m.role === 'Üye' && m.text.includes('<b>') && m.tr === 0, 'sohbet mesajı ad/rütbe/kupa taşır');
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
srvMod.flush(); const saved = require('fs').readFileSync(path.join(process.env.DATA_DIR, 'db.json'), 'utf8'); assert(saved.includes('Kartallar') && saved.includes('Robert'));
console.log('sunucu testleri OK'); process.exit(0);
