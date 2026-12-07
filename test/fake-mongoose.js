// Test amaçlı SAHTE mongoose: kullandığımız API alt kümesini bellekte (+ isteğe bağlı dosyada) taklit eder.
// Gerçek MongoDB DEĞİLDİR. Şemada olmayan alanları atar (strict) ve unique indeksleri uygular, böylece eşleme hataları yakalanır.
const fs = require('fs'); const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z$/;
module.exports = function createFake({ file } = {}) {
  let colls = {}; let seq = 0;
  if (file && fs.existsSync(file)) colls = JSON.parse(fs.readFileSync(file, 'utf8'), (k, v) => typeof v === 'string' && ISO.test(v) ? new Date(v) : v);
  const save = () => { if (file) fs.writeFileSync(file, JSON.stringify(colls)); };
  const clone = o => JSON.parse(JSON.stringify(o), (k, v) => typeof v === 'string' && ISO.test(v) ? new Date(v) : v);
  const get = (d, k) => d[k];
  const match = (d, f) => Object.keys(f || {}).every(k => { const v = f[k], x = get(d, k); if (v && typeof v === 'object' && !(v instanceof Date)) throw new Error('fake: operatör filtreleri desteklenmiyor (NoSQL enjeksiyonu şüphesi): ' + k); return Array.isArray(x) ? x.includes(v) : (x instanceof Date && v instanceof Date ? +x === +v : x === v); });
  class Schema { constructor(def, opt) { this.def = def; this.opt = opt; } index() {} }
  Schema.Types = { Mixed: { __mixed: true } };
  const models = {};
  const api = { Schema, models, set() {}, async connect(uri) { if (/bad-host/.test(uri)) throw new Error('getaddrinfo ENOTFOUND bad-host'); if (/badauth/.test(uri)) throw new Error('Authentication failed.'); if (/refuse/.test(uri)) throw new Error('connect ECONNREFUSED 127.0.0.1:27017'); api.connected = true; }, async disconnect() { api.connected = false; },
    model(name, schema) {
      const rows = colls[name] = colls[name] || []; const def = schema.def, fields = new Set(Object.keys(def)), uniques = Object.keys(def).filter(k => def[k] && def[k].unique);
      const strict = d => { const o = {}; for (const k of Object.keys(d)) if (fields.has(k)) o[k] = d[k]; return o; };
      const checkUnique = (doc, self) => { for (const u of uniques) if (rows.some(r => r !== self && r[u] === doc[u])) throw new Error('E11000 duplicate key error ' + name + '.' + u + ': ' + doc[u]); for (const k of Object.keys(def)) if (def[k] && def[k].required && (doc[k] === undefined || doc[k] === null)) throw new Error(name + ' validation: ' + k + ' gerekli'); };
      const insert = d => { const doc = clone(strict(d)); doc._id = 'oid' + (++seq); checkUnique(doc); rows.push(doc); return doc; };
      class Q { constructor(f) { this.f = f; this.s = null; this.l = 0; } sort(s) { this.s = s; return this; } limit(n) { this.l = n; return this; } lean() { return this; } exec() { let r = rows.filter(d => match(d, this.f)); if (this.s) { const [k, dir] = Object.entries(this.s)[0]; r = r.slice().sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (dir < 0 ? -1 : 1)); } if (this.l) r = r.slice(0, this.l); return Promise.resolve(r.map(clone)); } then(a, b) { return this.exec().then(a, b); } }
      const Model = {
        find: f => new Q(f), async create(d) { const r = insert(d); save(); return r; }, async insertMany(ds) { const r = ds.map(insert); save(); return r; },
        async countDocuments(f) { return rows.filter(d => match(d, f)).length; }, async deleteMany(f) { for (let i = rows.length - 1; i >= 0; i--) if (match(rows[i], f)) rows.splice(i, 1); save(); },
        async updateOne(f, u) { const d = rows.find(x => match(x, f)); if (d) Object.assign(d, clone(strict(u.$set))); save(); },
        async bulkWrite(ops) { for (const op of ops) { if (op.updateOne) { const { filter, update, upsert } = op.updateOne; const d = rows.find(x => match(x, filter)); if (d) { const n = clone(strict(update.$set)); const prev = Object.assign({}, d); Object.assign(d, n); try { checkUnique(d, d); } catch (e) { Object.assign(d, prev); throw e; } } else if (upsert) insert(Object.assign({}, filter, update.$set)); } else if (op.deleteOne) { const i = rows.findIndex(x => match(x, op.deleteOne.filter)); if (i >= 0) rows.splice(i, 1); } else if (op.insertOne) insert(op.insertOne.document); } save(); return {}; }
      };
      Model.__rows = rows; models[name] = Model; return Model; }
  };
  api.__colls = () => colls; return api;
};
