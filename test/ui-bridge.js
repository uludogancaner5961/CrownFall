// Gerçek tarayıcı (Chromium) + GERÇEK istemci arayüzü + gerçek sunucu mantığı. Socket.IO taşıyıcısı sahte (bkz. harness.js).
const http = require('http'), fs = require('fs'), path = require('path');
const { Client, S } = require('./harness.js');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };
const FAKE_IO = `window.io=function(){const h={};const s={connected:false,on:(e,f)=>{(h[e]=h[e]||[]).push(f);},emit:(e,d)=>{window.__toServer(e,d===undefined?null:d);},disconnect(){},connect(){window.__reconnect().then(()=>{s.connected=true;(h.connect||[]).forEach(f=>f());});}};
window.__fromServer=(e,d)=>{(h[e]||[]).forEach(f=>f(d===null?undefined:d));};window.__sockDisconnected=()=>{s.connected=false;(h.disconnect||[]).forEach(f=>f());};setTimeout(()=>{s.connected=true;(h.connect||[]).forEach(f=>f());},40);return s;};`;
function serve() { return new Promise(res => { const srv = http.createServer((q, r) => { let u = q.url.split('?')[0]; if (u === '/socket.io/socket.io.js') { r.writeHead(200, { 'content-type': TYPES['.js'] }); return r.end(''); }
  const f = u.startsWith('/shared/') ? path.join(ROOT, u) : path.join(ROOT, 'public', u === '/' ? 'index.html' : u); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); r.end(b); }); }); srv.listen(0, () => res({ srv, port: srv.address().port })); }); }
async function openPage(browser, port, viewport, name) {
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 600, isMobile: viewport.width < 600 }); const page = await ctx.newPage(); page.errors = [];
  page.on('pageerror', e => page.errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') page.errors.push('console: ' + m.text()); });
  const holder = { cl: null }; let chain = Promise.resolve();
  const wire = () => { const cl = new Client(); cl.name = name; holder.cl = cl; cl.onAny = (e, d) => { chain = chain.then(() => page.evaluate(([e, d]) => window.__fromServer && window.__fromServer(e, d === undefined ? null : d), [e, d === undefined ? null : JSON.parse(JSON.stringify(d))]).catch(() => {})); };
    const od = cl.srv.disconnect; cl.srv.disconnect = (...a) => { od(...a); chain = chain.then(() => page.evaluate(() => window.__sockDisconnected && window.__sockDisconnected()).catch(() => {})); }; return cl; };
  wire(); await page.exposeFunction('__toServer', (e, d) => { holder.cl.emit(e, d === null ? undefined : d); }); await page.exposeFunction('__reconnect', () => { wire(); });
  await page.addInitScript(FAKE_IO); if (name) await page.addInitScript(n => { if (!localStorage.getItem('cf')) localStorage.setItem('cf', JSON.stringify({ name: n })); }, name);
  await page.goto('http://localhost:' + port + '/'); await page.waitForTimeout(300); return { page, ctx, get cl() { return holder.cl; } };
}
module.exports = { serve, openPage, S };
