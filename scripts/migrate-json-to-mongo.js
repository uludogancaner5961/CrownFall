#!/usr/bin/env node
// Mevcut data/db.json verisini MongoDB'ye taşır. TEKRAR ÇALIŞTIRILABİLİR: MongoDB'de zaten var olan kayıtlar atlanır (mükerrer kayıt oluşmaz).
// Kullanım:  MONGODB_URI="mongodb+srv://..." node scripts/migrate-json-to-mongo.js [data/db.json]
try { require('dotenv').config(); } catch (e) { /* dotenv isteğe bağlı */ }
const fs = require('fs'), path = require('path');
async function migrate({ uri, mongoose, jsonFile, log = console }) {
  if (!fs.existsSync(jsonFile)) throw new Error('JSON dosyası bulunamadı: ' + jsonFile);
  const json = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  const store = require('../server/store/mongo-store')({ uri, mongoose, jsonFile: null, log });
  const db = { users: {}, clans: {}, seasons: {}, replays: [], reports: [], bans: {}, appeals: {} };
  await store.init(db);                       // MongoDB'deki mevcut veriyi yükler
  const before = Object.keys(db.users).length, n = store.importJson(json);
  await store.flushNow(); await store.close();
  log.log('[migrasyon] JSON kullanıcı:', Object.keys(json.users || {}).length, '| Mongo (önce):', before, '| yeni eklenen:', JSON.stringify(n));
  return { before, added: n };
}
module.exports = { migrate };
if (require.main === module) {
  const uri = process.env.MONGODB_URI; if (!uri) { console.error('MONGODB_URI tanımlı değil (.env dosyasına veya ortam değişkenine ekleyin).'); process.exit(1); }
  migrate({ uri, jsonFile: path.resolve(process.argv[2] || path.join(__dirname, '../data/db.json')) }).then(() => process.exit(0), e => { console.error('✖ ' + e.message); process.exit(1); });
}
