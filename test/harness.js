// Sahte taşıyıcı: express/socket.io kurulu olmadan SUNUCU MANTIĞININ GERÇEK KODUNU (server.js + social.js) çalıştırır.
// Not: Gerçek WebSocket aktarımını test etmez; olay işleyicileri aynıdır.
const Module = require('module'), path = require('path'), fs = require('fs'), os = require('os'), http = require('http');
process.env.DATA_DIR = process.env.DATA_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'cf-'));
process.env.SOLO_COOLDOWN_MS = '0'; process.env.GRACE_MS = '300'; process.env.SPEC_DELAY_TICKS = '4';
const real = { ioSrv: null };
class FakeServer { constructor() { this.h = {}; real.ioSrv = this; } on(ev, fn) { this.h[ev] = fn; } }
const expressFn = () => { const app = () => {}; app.use = () => {}; app.get = () => {}; return app; }; expressFn.static = () => () => {};
const origLoad = Module._load;
Module._load = function (req, ...a) { if (req === 'express') return expressFn; if (req === 'socket.io') return { Server: FakeServer }; return origLoad.call(this, req, ...a); };
const S = require('../server/server.js'); Module._load = origLoad;
let n = 0;
class Client {
  constructor(ip) { this.sid = ++n; this.log = []; this.h = {}; this.on = (e, f) => { (this.h[e] = this.h[e] || []).push(f); };
    this.srv = { data: {}, handshake: { address: ip || '1.1.1.' + n }, connected: true, h: {}, on: (e, f) => { this.srv.h[e] = f; }, emit: (e, d) => { this.log.push([e, d]); (this.h[e] || []).forEach(f => f(d)); if (this.onAny) this.onAny(e, d); }, disconnect: () => { this.srv.connected = false; this.disconnect(); } };
    real.ioSrv.h.connection(this.srv); }
  emit(ev, d) { const f = this.srv.h[ev]; if (f) f(d === undefined ? undefined : JSON.parse(JSON.stringify(d))); }
  disconnect() { this.srv.connected = false; const f = this.srv.h.disconnect; if (f) f(); }
  last(ev) { for (let i = this.log.length - 1; i >= 0; i--) if (this.log[i][0] === ev) return this.log[i][1]; }
  has(ev) { return this.log.some(l => l[0] === ev); }
  all(ev) { return this.log.filter(l => l[0] === ev).map(l => l[1]); }
  clear() { this.log = []; }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
let uid = 0;
async function login(name, extra) { const c = new Client(); c.id = 'testid' + (++uid) + 'x'.repeat(20); c.emit('hello', Object.assign({ id: c.id, name }, extra || {})); c.me = c.last('me'); return c; }
module.exports = { S, Client, sleep, login, real };
