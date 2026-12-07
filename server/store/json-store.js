// JSON dosya deposu (MONGODB_URI tanımlı değilse; geliştirme/yedek). Arayüz Mongo deposuyla aynıdır.
const fs = require('fs'), path = require('path');
const CAP = { moderation: 5000, trophy: 5000, matches: 2000, drafts: 1000 };
module.exports = function createJsonStore({ dir }) {
  const file = path.join(dir, 'db.json'); let db = null, dirty = false, timer = null;
  const store = {
    kind: 'json',
    initSync(target) { db = target; try { Object.assign(db, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { /* ilk çalıştırma */ } db.logs = db.logs || {}; for (const k of Object.keys(CAP)) db.logs[k] = db.logs[k] || []; timer = setInterval(() => { store.flushNow(); }, 3000); timer.unref && timer.unref(); },
    persist() { dirty = true; },
    async flushNow() { if (!dirty) return; dirty = false; try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(db)); fs.renameSync(file + '.tmp', file); } catch (e) { dirty = true; console.error('[db] kayıt hatası:', e.message); } },
    append(coll, doc) { const a = db.logs[coll]; if (!a) throw new Error('bilinmeyen koleksiyon ' + coll); doc.createdAt = doc.createdAt || Date.now(); a.unshift(doc); if (a.length > CAP[coll]) a.length = CAP[coll]; dirty = true; return doc; },
    async update(coll, filter, patch) { const a = db.logs[coll]; const d = a.find(x => Object.keys(filter).every(k => x[k] === filter[k])); if (d) { Object.assign(d, patch); dirty = true; } },
    async list(coll, filter, limit) { const a = db.logs[coll] || []; const m = (x, k, v) => Array.isArray(x[k]) ? x[k].includes(v) : x[k] === v; return a.filter(x => Object.keys(filter || {}).every(k => m(x, k, filter[k]))).slice(0, limit || 50); },
    async seedCards() {}, async close() { clearInterval(timer); await store.flushNow(); }
  };
  return store;
};
