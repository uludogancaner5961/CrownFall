// Eski şemadaki (klan rütbesi/sezon/bildirim alanı olmayan) db.json ile açılış: veri silinmemeli, yeni alanlar eklenmeli
const fs = require('fs'), path = require('path'), os = require('os');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cfmig-')); process.env.DATA_DIR = dir;
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ users: {
  idAAAAAAAAAAAAAAAA: { id: 'idAAAAAAAAAAAAAAAA', pid: 'aa01', name: 'EskiLider', nl: 'eskilider', changed: true, tr: 1200, win: 40, games: 90, friends: ['bb02'], clan: 'c1' },
  idBBBBBBBBBBBBBBBB: { id: 'idBBBBBBBBBBBBBBBB', pid: 'bb02', name: 'EskiUye', nl: 'eskiuye', changed: false, tr: 800, win: 10, games: 30, friends: ['aa01'], clan: 'c1' } },
  clans: { c1: { id: 'c1', name: 'EskiKlan', desc: 'd', badge: 2, minTr: 0, members: ['aa01', 'bb02'], leader: 'aa01', msgs: [{ id: 'm1', t: 'm', ts: 1, pid: 'bb02', text: 'eski mesaj' }] } } }));
const { S } = require('./harness.js'); const assert = require('assert'); const { db } = S;
assert.strictEqual(db.users.idAAAAAAAAAAAAAAAA.tr, 1200, 'kupa korunmalı'); assert.strictEqual(db.users.idBBBBBBBBBBBBBBBB.name, 'EskiUye');
assert.deepStrictEqual(db.clans.c1.roles, { aa01: 'Lider', bb02: 'Üye' }, 'mevcut üyeler "Üye", lider "Lider" olmalı');
assert.strictEqual(db.clans.c1.msgs[0].text, 'eski mesaj'); assert.ok(db.users.aa01 === undefined);
for (const u of Object.values(db.users)) { assert.ok(Array.isArray(u.notifs) && u.s && u.s.pts === 0 && Array.isArray(u.replays)); }
assert.strictEqual(db.version, 2); assert.ok(db.seasons && db.replays && db.reports);
(async () => { const { login, sleep } = require('./harness.js'); const c = await login('x', {}); // eski oyuncu giriş yapınca klan verisi rütbeli gelir
  const { Client } = require('./harness.js'); const k = new Client(); k.emit('hello', { id: 'idBBBBBBBBBBBBBBBB', name: 'EskiUye' }); const f = k.last('clan'); assert.ok(f && f.myRole === 'Üye' && f.members.find(m => m.name === 'EskiLider').role === 'Lider');
  console.log('migrasyon testi ✓ (mevcut kayıtlar korundu, roller/sezon/bildirim alanları eklendi)'); process.exit(0); })();
