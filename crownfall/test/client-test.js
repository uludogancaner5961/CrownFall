// İstemci duman testi: sahte DOM/canvas ile main.js'i çalıştırır (görsel doğruluğu değil, çalışma zamanı hatalarını yakalar).
const vm = require('vm'), fs = require('fs'), assert = require('assert');
const cache = {}, listeners = {}; const rafq = [];
const mkCtx = () => new Proxy({}, { get(t, k) { if (k in t) return t[k]; if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop() {} }); if (k === 'measureText') return () => ({ width: 10 }); return () => {}; }, set(t, k, v) { t[k] = v; return true; } });
const mkEl = key => { const t = { classList: { _s: new Set(), toggle(c, on) { on === undefined ? (this._s.has(c) ? this._s.delete(c) : this._s.add(c)) : on ? this._s.add(c) : this._s.delete(c); }, add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } }, style: {}, dataset: {}, children: [], clientWidth: 400, clientHeight: 700, width: 300, height: 533, textContent: '', innerHTML: '', value: '', tagName: 'DIV' };
  const ctx = mkCtx();
  return new Proxy(t, { get(o, k) { if (k in o) return o[k]; if (k === 'getContext') return () => ctx; if (k === 'getBoundingClientRect') return () => ({ left: 0, top: 0, right: 300, bottom: 533, width: 300, height: 533 }); if (k === 'querySelector') return s => mkEl(s); if (k === 'querySelectorAll') return () => [];
    if (k === 'append' || k === 'replaceChildren' || k === 'appendChild') return (...a) => { o.children.push(...a); }; return () => {}; }, set(o, k, v) { o[k] = v; return true; } }); };
const sel = s => cache[s] || (cache[s] = mkEl(s));
const doc = { querySelector: sel, querySelectorAll: () => [], createElement: t => mkEl(t), addEventListener() {}, fullscreenElement: null, documentElement: mkEl('html') };
const store = {}; const ls = { getItem: k => store[k] || null, setItem: (k, v) => store[k] = v, removeItem: k => delete store[k] };
const sb = { document: doc, localStorage: ls, sessionStorage: ls, console, Math, JSON, Set, Map, Array, Object, Number, String, Uint8Array, Date, performance: { now: () => Date.now() }, setTimeout: (f) => 0, clearTimeout() {}, innerWidth: 1366, innerHeight: 768, devicePixelRatio: 1,
  crypto: { getRandomValues: a => { for (let i = 0; i < a.length; i++) a[i] = Math.random() * 256; return a; } }, matchMedia: () => ({ matches: true }), confirm: () => true, requestAnimationFrame: f => { rafq.push(f); },
  addEventListener: (ev, f) => { (listeners[ev] = listeners[ev] || []).push(f); }, sessionStorage_: ls, location: {} };
sb.window = sb; sb.global = sb; vm.createContext(sb);
const load = f => vm.runInContext(fs.readFileSync(__dirname + '/../' + f, 'utf8'), sb, { filename: f });
vm.runInContext('var module;', sb); load('shared/cards.js'); load('shared/sim.js'); load('public/js/sprites.js'); vm.runInContext('this.Sprites = Sprites;', sb);
load('public/js/main.js');
const fire = (ev, e) => (listeners[ev] || []).forEach(f => f(e));
let ts = 0; const frames = n => { for (let i = 0; i < n; i++) { ts += 16.7; const q = rafq.splice(0); q.forEach(f => f(ts)); } };
frames(5); // menü
sel('#bSettings').onclick(); frames(2); assert(!sel('#settings').classList.contains('hidden'), 'ayarlar açılmalı'); sel('#setBack').onclick();
fire('keydown', { key: 'h', target: { tagName: 'BODY' } }); assert(!sel('#modal').classList.contains('hidden'), 'H şifre penceresini açmalı'); sel('#mbox').children.length;
sel('#bTrain').onclick(); frames(300); sel('#zIn').onclick(); sel('#zIn').onclick(); frames(100); sel('#zOut').onclick(); frames(20); sel('#leave').onclick(); frames(80);
sel('#rBtn').onclick(); frames(3);
assert(sel('#pname').textContent.length > 0, 'menü profili dolmalı');
sel('#bBot').onclick(); frames(30);
assert(sel('#game').classList.contains('hidden') === false, 'oyun ekranı açılmalı');
// kart seç (klavye), arenaya bırak
for (let round = 0; round < 12; round++) {
  frames(150);
  fire('keydown', { key: String(1 + round % 4), target: { tagName: 'BODY' } });
  fire('pointermove', { clientX: 120 + round * 10, clientY: 380 }); frames(2);
  fire('keydown', { key: String(1 + round % 4), target: { tagName: 'BODY' } });    // ikinci basış = imleç konumuna at
}
fire('keydown', { key: '2', target: { tagName: 'BODY' } }); fire('keydown', { key: 'Escape', target: { tagName: 'BODY' } });
fire('contextmenu', { preventDefault() {} });
frames(1200); // ~20 sn daha
assert(sel('#elNum').textContent !== '' && sel('#time').textContent !== '', 'HUD güncelleniyor');
console.log('istemci duman testi OK; süre göstergesi:', sel('#time').textContent, 'iksir:', sel('#elNum').textContent);
