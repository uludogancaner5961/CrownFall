(() => {
'use strict';
const $ = s => document.querySelector(s);
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
const { W, H, RV, BR, BH, KING_Y } = ARENA;
const KEYS = Object.keys(CARDS);
// [kupa eşiği, ad, çim1, çim2, nehir, dekor, patika]
const THEMES = [[0, 'Başlangıç Arenası', '#6bbf4f', '#63b448', '#3d8fd1', 'tree', '#c9b78f'], [300, 'Orman Arenası', '#3f9a4a', '#388c42', '#2f84b8', 'pine', '#b4a47c'],
  [600, 'Buz Arenası', '#d3ecf7', '#c6e2f2', '#6fb7e8', 'ice', '#a9c8dc'], [1000, 'Volkan Arenası', '#6a4540', '#5f3c38', '#e8532a', 'lava', '#8a6a5a'],
  [1500, 'Ejderha Arenası', '#5a4c80', '#514474', '#3aa6a0', 'crystal', '#9a90b8'], [2000, 'Efsanevi Arena', '#d2ad42', '#c8a23a', '#7a5cd6', 'gold', '#f0dca0']];
const SPELLCOL = { fireball: '#ff7a2a', rocket: '#ff5a2a', zap: '#ffe84a', lightning: '#ffe84a', arrows: '#b58a55', freeze: '#7fe4ff', poison: '#6fe03a', tornado: '#c8d0d8', quake: '#8a6a40', graveyard: '#b070ff', log: '#a0703a' };
const BADGE = ['#e0392f', '#2f7bff', '#3fc93a', '#f0a020', '#a04bd9', '#1fc8b8', '#e0609a', '#8a93a8'];
const CROWN = '<svg viewBox="0 0 64 48"><use href="#crown"/></svg>';
const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');

let P = JSON.parse(localStorage.getItem('cf') || 'null') || {};
P = Object.assign({ name: 'Oyuncu' + (100 + Math.random() * 900 | 0), tr: 0, win: 0, games: 0, deck: Sim.DEFAULT.slice(), id: hex(16), changed: false }, P);
if (!Array.isArray(P.deck) || P.deck.length !== 8 || P.deck.some(k => !CARDS[k])) P.deck = Sim.DEFAULT.slice();
P.set = Object.assign({ vol: .6, q: 'high', fps: 60, fxd: 100, zoom: 100 }, P.set || {});
const save = () => localStorage.setItem('cf', JSON.stringify(P));
let zoom = Math.min(1.6, Math.max(1, P.set.zoom / 100)), testMatch = false, botLevel = 'medium', lastR = 0, cancelling = false, training = false;
const theme = () => { let t = THEMES[0]; for (const x of THEMES) if (P.tr >= x[0]) t = x; return t; };
const toast = (m, ms = 2200) => { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), ms); };

// ---------- ekran yönetimi ----------
const screens = { menu: $('#menu'), cards: $('#cards'), social: $('#social'), settings: $('#settings'), game: $('#game') };
let inGame = false;
function show(id) { for (const k in screens) screens[k].classList.toggle('hidden', k !== id); $('#fx').style.display = id === 'game' ? 'none' : 'block'; if (id === 'menu') refreshMenu(); }
const fullscreen = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); };
$('#bFull').onclick = $('#gFull').onclick = fullscreen;

// ---------- modal ----------
const closeModal = () => $('#modal').classList.add('hidden');
function modal(build) { const m = $('#mbox'); m.innerHTML = ''; build(m); $('#modal').classList.remove('hidden'); }
function ask(o) {
  modal(m => {
    m.append(el('h3', '', o.title)); if (o.msg) m.append(el('div', 'msgt', o.msg));
    const ins = o.fields.map(f => { const i = el('input'); i.placeholder = f.ph; i.maxLength = f.max || 20; if (f.val) i.value = f.val; if (f.type) i.type = f.type; m.append(i); return i; });
    const er = el('div', 'err'), row = el('div', 'row'), ok = el('button', 'btn green', o.ok || 'Tamam'), no = el('button', 'btn dark', 'Vazgeç');
    m.append(er); row.append(ok, no); m.append(row); no.onclick = closeModal;
    const go = () => { if (o.onOk(ins.map(i => i.value.trim()), er) !== false) closeModal(); };
    ok.onclick = go; ins.forEach(i => i.onkeydown = e => { if (e.key === 'Enter') go(); }); if (ins[0]) ins[0].focus();
  });
}

// ---------- ağ ----------
let sock = null, friends = [], clan = null, clans = [], roomMode = '1v1', mode = 'menu', me = 0, myTeam = 0, nPl = 2, names = [], ret = null, S = null, sim = null;
const send = (ev, d) => { if (!sock || !sock.connected) { toast('Sunucuya bağlı değilsin (çevrimdışı)'); return false; } sock.emit(ev, d); return true; };
const info = d => Object.assign({ deck: P.deck }, d);
function connect() {
  if (typeof io === 'undefined') { $('#conn-st').textContent = 'Sunucu yok: yalnızca "Bota Karşı" çalışır'; return; }
  sock = io();
  sock.on('connect', () => { $('#conn-st').textContent = 'Sunucu: bağlı'; $('#conn').classList.add('hidden'); sock.emit('hello', { id: P.id, name: P.name, tr: P.tr, win: P.win, games: P.games });
    const tk = sessionStorage.getItem('cfTok'); if (tk && inGame && mode === 'online' && !(S && S.over)) sock.emit('rejoin', { token: tk }); });
  sock.on('disconnect', () => { $('#conn-st').textContent = 'Sunucu: bağlantı yok'; if (inGame && mode === 'online' && !(S && S.over)) $('#conn').classList.remove('hidden'); });
  sock.on('me', d => { Object.assign(P, { pid: d.pid, name: d.name, changed: d.changed, tr: d.tr, win: d.win, games: d.games }); save(); refreshMenu(); });
  sock.on('friends', d => { friends = d; renderFriends(); $('#fcount').textContent = friends.filter(f => f.st !== 'off').length || ''; });
  sock.on('err', m => toast(m)); sock.on('info', m => toast(m));
  sock.on('invite', d => { const b = $('#invite'); b.innerHTML = ''; b.append(el('span', '', d.from + ' seni ' + d.mode + ' maça davet ediyor')); const a = el('button', 'btn green', 'Kabul'), r = el('button', 'btn dark', 'Reddet');
    a.onclick = () => { b.classList.add('hidden'); send('join', info({ code: d.code })); }; r.onclick = () => b.classList.add('hidden'); b.append(a, r); b.classList.remove('hidden'); clearTimeout(b.h); b.h = setTimeout(() => b.classList.add('hidden'), 60000); });
  sock.on('lobby', l => renderWait(l));
  sock.on('admin:res', d => { if (d.msg) toast(d.msg); if (d.ok && !d.msg) { admAuth = true; admOpen = true; admPanel({}); } });
  sock.on('admin:state', st => { admPanel(st); });
  sock.on('start', d => { testMatch = !!d.test; cancelling = false; me = d.pi; myTeam = d.team; nPl = d.n; names = d.names; ret = d.ret; mode = 'online'; sessionStorage.setItem('cfTok', d.token); $('#invite').classList.add('hidden'); if (!inGame) enter(); });
  sock.on('snap', s => { S = s; S.at = performance.now(); onSnap(); });
  sock.on('clan', c => { clan = c; renderClan(); });
  sock.on('clans', l => { clans = l; if (!clan) renderClan(); });
  sock.on('clan:members', d => { if (clan && clan.id === d.id) { clan.members = d.members; renderClan(true); } });
  sock.on('clan:msg', m => { if (!clan) return; clan.msgs.push(m); if (!$('#pClan').classList.contains('hidden') && !screens.social.classList.contains('hidden')) addMsg(m, true); });
  sock.on('clan:match', d => { for (const c of document.querySelectorAll('.mc[data-code="' + d.code + '"]')) updateCard(c, d.have, d.open); if (clan) for (const m of clan.msgs) if (m.code === d.code) { m.have = d.have; m.open = d.open; } });
}
function renderWait(l) {
  const w = $('#wait'); if (!l) { cancelling = false; w.classList.add('hidden'); return; } if (cancelling) return;     // iptal edildi: gecikmiş güncellemeler pencereyi geri açmasın
  w.classList.remove('hidden'); w.innerHTML = '';
  w.append(el('div', '', l.code ? 'Oda kodu: ' + l.code : (l.mode + ' rakip aranıyor…')), el('div', 'msgt', l.have + ' / ' + l.need + ' oyuncu' + (l.code ? ' · arkadaşların bu kodla katılabilir' : '')));
  const b = el('button', 'btn dark', 'İptal'); b.onclick = () => { cancelling = true; w.classList.add('hidden'); w.innerHTML = ''; if (sock && sock.connected) sock.emit('cancel'); else cancelling = false; }; w.append(b);
}

// ---------- menü ----------
function refreshMenu() {
  $('#pname').textContent = P.name; $('#plvl').textContent = 'Seviye ' + (1 + Math.floor(P.games / 4)); $('#ptr').textContent = P.tr + ' kupa'; $('#pwin').textContent = P.win + ' zafer'; $('#parena').textContent = theme()[1];
  const b = $('#bRename'); b.disabled = !!P.changed; b.textContent = P.changed ? 'İsim hakkı kullanıldı' : 'Adı Değiştir';
}
$('#bRename').onclick = () => {
  if (P.changed) return toast('İsim değiştirme hakkı kullanıldı');
  if (!sock || !sock.connected) return toast('İsmini değiştirmek için sunucuya bağlı olmalısın');
  ask({ title: 'Kullanıcı Adını Değiştir', msg: 'DİKKAT: Bu hak yalnızca 1 kez kullanılabilir. Yeni adın arkadaşlarında, klanında ve maçlarda görünür.', fields: [{ ph: 'Yeni kullanıcı adı (3-14)', max: 14, val: P.name }], ok: 'Onayla',
    onOk: ([n], er) => { if (!/^[\p{L}\p{N}_ -]{3,14}$/u.test(n)) { er.textContent = 'İsim 3-14 karakter olmalı (harf, rakam, _ - boşluk)'; return false; } send('rename', { name: n }); } });
};
const setMode = m => { roomMode = m; $('#m1').classList.toggle('on', m === '1v1'); $('#m2').classList.toggle('on', m === '2v2'); };
$('#m1').onclick = () => setMode('1v1'); $('#m2').onclick = () => setMode('2v2');
$('#bPlay').onclick = () => { cancelling = false; send('queue', info({ mode: '1v1' })); };
$('#b2v2').onclick = () => { cancelling = false; send('queue', info({ mode: '2v2' })); };
$('#bCreate').onclick = () => { cancelling = false; send('create', info({ mode: roomMode })); };
$('#bJoin').onclick = () => { const c = $('#code').value.trim(); if (c.length < 4) return toast('4 haneli oda kodunu yaz'); send('join', info({ code: c })); };
function startBot(train) {
  const bd = []; while (bd.length < 8) { const k = KEYS[Math.random() * KEYS.length | 0]; if (!bd.includes(k)) bd.push(k); }
  sim = new Sim([P.deck, bd]); sim.bots = [false, true]; sim.level[1] = botLevel; training = !!train;
  if (train) sim.cheats = { botStop: true, infElixir: true };           // yalnızca çevrimdışı eğitim: kupa/ödül yok, sunucuya bildirilmez
  me = 0; myTeam = 0; nPl = 2; names = [P.name, train ? 'Eğitim' : 'Bot (' + { easy: 'Kolay', medium: 'Orta', hard: 'Zor' }[botLevel] + ')']; ret = null; mode = 'solo'; testMatch = false; enter();
}
$('#bBot').onclick = () => startBot(false); $('#bTrain').onclick = () => startBot(true);
document.querySelectorAll('#lvSeg button').forEach(b => { b.onclick = () => { botLevel = b.dataset.l; document.querySelectorAll('#lvSeg button').forEach(x => x.classList.toggle('on', x === b)); }; });
const addFriendModal = () => ask({ title: 'Arkadaş Ekle', msg: 'Eklemek istediğin oyuncunun kullanıcı adını yaz.', fields: [{ ph: 'Kullanıcı adı', max: 14 }], ok: 'Ekle',
  onOk: ([n], er) => { if (!n) { er.textContent = 'Kullanıcı adı gir'; return false; } if (!send('friend:add', { name: n })) return false; } });
$('#bAddFriend').onclick = $('#fAdd').onclick = addFriendModal;
$('#bFriends').onclick = () => openSocial('friends'); $('#bClan').onclick = () => openSocial('clan');
$('#tFriends').onclick = () => openSocial('friends'); $('#tClan').onclick = () => openSocial('clan'); $('#sBack').onclick = () => show('menu');

// ---------- kart ekranları ----------
const stat = k => { const c = CARDS[k]; if (c.t === 'spell') return c.dmg ? c.dmg + ' hasar' : c.dps ? (c.dps * c.dur | 0) + ' hasar' : 'etki'; const u = c.u[0], n = c.u.reduce((a, s) => a + (s.n || 1), 0); return u.hp + ' can' + (n > 1 ? ' ×' + n : ''); };
function fillCard(d, key, opt) {
  opt = opt || {}; const c = CARDS[key]; d.className = 'cd r-' + c.rar + (opt.cls ? ' ' + opt.cls : ''); d.dataset.k = key; d.replaceChildren();
  const cv = el('canvas'); cv.width = cv.height = 96; Sprites.card(cv, key); d.append(cv, el('div', 'nm', c.n));
  const dp = el('div', 'dp'); dp.innerHTML = '<svg viewBox="0 0 24 30"><use href="#drop"/></svg>'; dp.append(el('span', '', c.c)); d.append(dp);
  if (opt.kb) d.append(el('div', 'kb', '[' + opt.kb + ']')); if (opt.stat) d.append(el('div', 'st', stat(key)));
  return d;
}
let editMode = false, cat = 'Tümü', draft = [];
function openCards(edit) { editMode = edit; draft = P.deck.slice(); cat = 'Tümü'; show('cards'); $('#cTitle').textContent = edit ? 'Deste Düzenle (8 kart)' : 'Kart Koleksiyonu (' + KEYS.length + ' kart)'; for (const id of ['#deckBar', '#avg', '#cSave']) $(id).classList.toggle('hidden', !edit); drawCards(); }
function drawCards() {
  const cats = ['Tümü', ...new Set(KEYS.map(k => CARDS[k].cat))]; const f = $('#filters'); f.replaceChildren();
  for (const c of cats) { const b = el('button', c === cat ? 'on' : '', c); b.onclick = () => { cat = c; drawCards(); }; f.append(b); }
  const g = $('#grid'); g.replaceChildren();
  for (const k of KEYS.filter(k => cat === 'Tümü' || CARDS[k].cat === cat).sort((a, b) => CARDS[a].c - CARDS[b].c)) {
    const d = fillCard(el('div'), k, { stat: 1, cls: editMode && draft.includes(k) ? 'in' : '' });
    d.onclick = () => { if (!editMode) return toast(CARDS[k].n + ' · ' + CARDS[k].cat + ' · ' + { common: 'Sıradan', rare: 'Nadir', epic: 'Destansı', legendary: 'Efsanevi' }[CARDS[k].rar]);
      const i = draft.indexOf(k); if (i >= 0) draft.splice(i, 1); else if (draft.length < 8) draft.push(k); else return toast('Deste dolu: önce bir kartı çıkar'); drawCards(); };
    g.append(d);
  }
  if (editMode) { const bar = $('#deckBar'); bar.replaceChildren(); for (let i = 0; i < 8; i++) { const d = el('div'); if (draft[i]) { fillCard(d, draft[i]); d.onclick = () => { draft.splice(i, 1); drawCards(); }; } else d.className = 'cd'; bar.append(d); }
    $('#avg').textContent = 'Ortalama iksir: ' + (draft.length ? (draft.reduce((a, k) => a + CARDS[k].c, 0) / draft.length).toFixed(1) : '-') + '  ·  ' + draft.length + '/8'; }
}
$('#cSave').onclick = () => { if (draft.length !== 8) return toast('Destede 8 kart olmalı'); P.deck = draft.slice(); save(); toast('Deste kaydedildi'); show('menu'); };
$('#cBack').onclick = () => show('menu'); $('#bColl').onclick = () => openCards(false); $('#bDeck').onclick = () => openCards(true);

// ---------- arkadaşlar & klan ----------
function openSocial(tab) {
  show('social'); $('#tFriends').classList.toggle('on', tab === 'friends'); $('#tClan').classList.toggle('on', tab === 'clan'); $('#pFriends').classList.toggle('hidden', tab !== 'friends'); $('#pClan').classList.toggle('hidden', tab !== 'clan');
  if (tab === 'friends') renderFriends(); else { if (sock && sock.connected) { send('clan:get'); if (!clan) send('clan:list'); } renderClan(); }
}
const STL = { on: 'Çevrimiçi', off: 'Çevrimdışı', match: 'Maçta' };
function renderFriends() {
  const l = $('#flist'); if (!l) return; l.replaceChildren();
  if (!sock || !sock.connected) return l.append(el('div', 'msgt', 'Arkadaş listesi için sunucuya bağlı olmalısın.'));
  if (!friends.length) l.append(el('div', 'msgt', 'Henüz arkadaşın yok. "Arkadaş Ekle" ile kullanıcı adı girerek ekleyebilirsin.'));
  for (const f of [...friends].sort((a, b) => (b.st !== 'off') - (a.st !== 'off') || a.name.localeCompare(b.name))) {
    const r = el('div', 'item'); r.append(el('span', 'dot ' + f.st), el('b', '', f.name), el('small', '', STL[f.st] + ' · ' + f.tr + ' kupa'));
    for (const m of ['1v1', '2v2']) { const b = el('button', 'mini', m + ' Davet'); b.disabled = f.st !== 'on'; b.onclick = () => send('friend:invite', info({ pid: f.pid, mode: m })); r.append(b); }
    const rm = el('button', 'mini red', 'Arkadaştan Çıkar'); rm.onclick = () => { if (confirm(f.name + ' arkadaş listenden çıkarılsın mı?')) send('friend:remove', { pid: f.pid }); }; r.append(rm); l.append(r);
  }
}
function badge(i, name, big) { const b = el('div', 'badge', (name || '?')[0].toUpperCase()); b.style.background = BADGE[i % 8]; if (big) b.style.cssText += 'width:3rem;height:3rem;font-size:1.4rem'; return b; }
let chatBox = null;
function renderClan(keepChat) {
  const p = $('#pClan'); if (!p || screens.social.classList.contains('hidden')) return;
  if (!sock || !sock.connected) { p.replaceChildren(el('div', 'msgt', 'Klan için sunucuya bağlı olmalısın.')); return; }
  if (!clan) {
    p.replaceChildren(); const top = el('div', 'row bar'), mk = el('button', 'btn green', 'Klan Kur'); mk.onclick = createClanModal; top.append(mk); p.append(top, el('div', 'msgt', 'Katılabileceğin klanlar:'));
    if (!clans.length) p.append(el('div', 'msgt', 'Henüz klan yok. İlk klanı sen kur!'));
    for (const c of clans) { const r = el('div', 'item'); r.append(badge(c.badge, c.name), el('b', '', c.name), el('small', '', c.count + ' üye · min ' + c.minTr + ' kupa')); const j = el('button', 'mini', 'Katıl'); j.onclick = () => send('clan:join', { id: c.id }); r.append(j); p.append(r); }
    return;
  }
  if (keepChat && chatBox) { const ml = p.querySelector('.members'); if (ml) { ml.replaceChildren(); fillMembers(ml); } return; }
  p.replaceChildren(); const hd = el('div', 'item'); hd.append(badge(clan.badge, clan.name, 1)); const t = el('div'); t.style.flex = '1'; t.append(el('b', '', clan.name), el('div', 'msgt', (clan.desc || 'Açıklama yok') + ' · min ' + clan.minTr + ' kupa'));
  hd.append(t); const lv = el('button', 'mini red', 'Klandan Ayrıl'); lv.onclick = () => { if (confirm('Klandan ayrılmak istiyor musun?')) send('clan:leave'); }; hd.append(lv); p.append(hd);
  const mr = el('div', 'row'), m1 = el('button', 'btn blue', 'Dostluk Maçı İsteği (1v1)'), m2 = el('button', 'btn red', '2v2 Maç İsteği'); m1.onclick = () => send('clan:match', info({ mode: '1v1' })); m2.onclick = () => send('clan:match', info({ mode: '2v2' })); mr.append(m1, m2); p.append(mr);
  const ml = el('div', 'members'); ml.style.cssText = 'display:flex;gap:.4rem;flex-wrap:wrap'; fillMembers(ml); p.append(ml);
  chatBox = el('div', 'chat'); p.append(chatBox); for (const m of clan.msgs) addMsg(m); chatBox.scrollTop = chatBox.scrollHeight;
  const pk = el('div', 'picker'); for (const id of EMOTES) { const b = el('button'); b.innerHTML = emoteSvg(id); b.title = id; b.onclick = () => send('clan:share', { type: 'emote', id }); pk.append(b); }
  const sh = el('div', 'row'), sd = el('button', 'mini', 'Desteyi Paylaş'), sr = el('button', 'mini', 'Son Maç Sonucunu Paylaş'); sd.onclick = () => send('clan:share', { type: 'deck', deck: P.deck }); sr.onclick = () => send('clan:share', { type: 'result' }); sh.append(sd, sr); p.append(pk, sh);
  const ci = el('div', 'chatin'), inp = el('input'); inp.placeholder = 'Klana mesaj yaz…'; inp.maxLength = 200; const sb = el('button', 'btn green', 'Gönder');
  const go = () => { if (inp.value.trim()) { send('clan:say', { text: inp.value }); inp.value = ''; } }; sb.onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') go(); }; ci.append(inp, sb); p.append(ci);
}
function fillMembers(ml) { for (const m of clan.members) { const s = el('span', 'item'); s.append(el('span', 'dot ' + m.st), el('b', '', m.name), el('small', '', m.role + ' · ' + m.tr)); ml.append(s); } }
function updateCard(c, have, open) { const b = c.querySelector('button'), t = c.querySelector('b'); t.textContent = t.dataset.base + ' — ' + have + '/' + c.dataset.need; if (b) { b.disabled = !open || c.dataset.host === P.pid; b.textContent = open ? (c.dataset.host === P.pid ? 'Bekleniyor' : 'Katıl') : 'Başladı/Kapandı'; } }
const EMOTES = ['gg', 'laugh', 'cry', 'angry', 'love', 'crown', 'clap', 'think'];
function emoteSvg(id) {
  const face = '<circle cx="32" cy="32" r="28" fill="#ffd23f" stroke="#a56a00" stroke-width="3"/>', eyes = '<circle cx="23" cy="26" r="3.5" fill="#333"/><circle cx="41" cy="26" r="3.5" fill="#333"/>';
  const M = { gg: '<circle cx="32" cy="32" r="28" fill="#2f7bff" stroke="#ffd23f" stroke-width="4"/><text x="32" y="40" font-size="24" font-weight="900" text-anchor="middle" fill="#ffe36a" font-family="sans-serif">GG</text>',
    laugh: face + eyes + '<path d="M17 36 Q32 58 47 36 Z" fill="#7a2a1a"/>', cry: face + eyes + '<path d="M22 47 Q32 39 42 47" fill="none" stroke="#333" stroke-width="3"/><path d="M21 31 q-4 9 0 13 q4 -4 0 -13Z" fill="#5ab4ff"/>',
    angry: '<circle cx="32" cy="32" r="28" fill="#ee4b3a" stroke="#7a1010" stroke-width="3"/>' + eyes + '<path d="M16 17 L28 23 M48 17 L36 23" stroke="#222" stroke-width="4" stroke-linecap="round"/><path d="M22 46 Q32 38 42 46" fill="none" stroke="#222" stroke-width="3"/>',
    love: '<circle cx="32" cy="32" r="28" fill="#ff8fb4" stroke="#a02050" stroke-width="3"/><path d="M32 46 C10 30 22 14 32 26 C42 14 54 30 32 46Z" fill="#e0203f" stroke="#fff" stroke-width="2"/>',
    crown: '<circle cx="32" cy="32" r="28" fill="#2f7bff" stroke="#ffd23f" stroke-width="3"/><svg x="10" y="14" width="44" height="34" viewBox="0 0 64 48"><use href="#crown"/></svg>',
    clap: '<circle cx="32" cy="32" r="28" fill="#ffd23f" stroke="#a56a00" stroke-width="3"/><path d="M20 38 L26 22 Q30 18 33 22 L30 34Z M44 38 L38 22 Q34 18 31 22 L34 34Z" fill="#ffe9a0" stroke="#a56a00" stroke-width="2"/><path d="M12 14 l5 4 M52 14 l-5 4 M32 6 v6" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
    think: face + eyes + '<path d="M24 45 H40" stroke="#333" stroke-width="3" stroke-linecap="round"/><text x="46" y="14" font-size="16" font-weight="900" fill="#333" font-family="sans-serif">?</text>' };
  return '<svg viewBox="0 0 64 64">' + (M[id] || M.gg) + '</svg>';
}
function addMsg(m, scroll) {
  if (!chatBox) return; const tm = new Date(m.ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); let d;
  if (m.t === 'sys') d = el('div', 'msg sys', m.text + ' · ' + tm);
  else {
    d = el('div', 'bub' + (m.pid === P.pid ? ' me' : '')); const h = el('div', 'bh'); h.append(el('b', '', m.name), el('span', 'chip', m.role), el('span', 'chip', m.tr + ' kupa'), el('span', 'tm', tm)); d.append(h);
    if (m.t === 'emote') { const e = el('div', 'emo'); e.innerHTML = emoteSvg(m.emote); d.append(e); }
    else if (m.t === 'deck') { const g = el('div', 'dk'); for (const k of m.deck) g.append(fillCard(el('div'), k)); d.append(g, el('div', 'msgt', 'Ortalama iksir: ' + (m.deck.reduce((a, k) => a + CARDS[k].c, 0) / 8).toFixed(1)));
      const cp = el('button', 'mini', 'Bu desteyi kullan'); cp.onclick = () => { P.deck = m.deck.slice(); save(); toast('Deste kaydedildi'); }; d.append(cp); }
    else if (m.t === 'result') { const r = m.res; d.className += ' rs'; d.classList.toggle('l', r.w < 0); const c = el('div'); c.innerHTML = Array.from({ length: 3 }, (_, i) => '<span class="' + (i < r.cr[0] ? '' : 'off') + '" style="display:inline-block">' + CROWN + '</span>').join('');
      d.append(el('div', 't', r.w > 0 ? 'ZAFER' : r.w < 0 ? 'MAĞLUBİYET' : 'BERABERLİK'), c, el('div', 'msgt', r.mode + ' · ' + r.opp + ' ile · ' + r.cr[0] + '-' + r.cr[1] + ' taç · ' + (r.dtr >= 0 ? '+' : '') + r.dtr + ' kupa')); }
    else if (m.t === 'match') {
      d.className = 'mc'; d.replaceChildren(); d.dataset.code = m.code; d.dataset.need = m.need; d.dataset.host = m.pid; const b = el('b', '', ''); b.dataset.base = m.name + (m.mode === '2v2' ? ' · 2v2 Maç İsteği' : ' · Dostluk Maçı İsteği'); d.append(b);
      const j = el('button', 'btn green', 'Katıl'); j.onclick = () => send('join', info({ code: m.code })); d.append(j); updateCard(d, m.have, m.open);
    } else d.append(el('div', 'txt', m.text));
  }
  chatBox.append(d); if (scroll) chatBox.scrollTop = chatBox.scrollHeight;
}
function createClanModal() {
  let badgeI = 0; modal(m => {
    m.append(el('h3', '', 'Klan Kur')); const n = el('input'), d = el('input'), t = el('input'); n.placeholder = 'Klan adı (3-16)'; n.maxLength = 16; d.placeholder = 'Açıklama'; d.maxLength = 80; t.placeholder = 'Kupa gereksinimi (0)'; t.type = 'number'; t.min = 0; m.append(n, d, t);
    const sw = el('div', 'row'); BADGE.forEach((c, i) => { const b = el('button', 'badge'); b.style.background = c; b.style.opacity = i ? .5 : 1; b.onclick = () => { badgeI = i; [...sw.children].forEach((x, j) => x.style.opacity = j === i ? 1 : .5); }; sw.append(b); }); m.append(el('div', 'msgt', 'Rozet'), sw);
    const row = el('div', 'row'), ok = el('button', 'btn green', 'Kur'), no = el('button', 'btn dark', 'Vazgeç'); no.onclick = closeModal; ok.onclick = () => { if (send('clan:create', { name: n.value, desc: d.value, badge: badgeI, minTr: +t.value || 0 })) closeModal(); }; row.append(ok, no); m.append(row);
  });
}

// ---------- oyun durumu ----------
const cv = $('#cv'), ctx = cv.getContext('2d');
let T = 20, dpr = 1, bg = null, shake = 0, sel = -1, mouse = null, resultShown = false, last = 0, acc = 0, frameNo = 0, lastCr = '';
const vis = new Map(), parts = [], fx = [], handEls = [];
let vx = 0, vy = 0;
const V = (x, y) => { vx = myTeam ? (W - x) * T : x * T; vy = myTeam ? (H - y) * T : y * T; };
const handEl = $('#hand'), nextEl = $('#next');
for (let i = 0; i < 4; i++) { const d = el('div', 'cd'); d.onpointerdown = e => { e.preventDefault(); if (!S) return; sel = sel === i ? -1 : i; markSel(); }; handEl.append(d); handEls.push(d); }
const markSel = () => handEls.forEach((d, i) => d.classList.toggle('sel', i === sel));
const land = () => matchMedia('(min-aspect-ratio:11/10) and (min-width:760px)').matches;
function layout() {
  if (!inGame) return; const stage = $('#stage'); let w, h;
  if (land()) { h = innerHeight - 24; w = h * W / H; if (w > innerWidth * .46) { w = innerWidth * .46; h = w * H / W; } stage.style.width = w + 'px'; stage.style.height = h + 'px'; }
  else { stage.style.width = stage.style.height = ''; const cw = stage.clientWidth, ch = stage.clientHeight; w = Math.min(cw, ch * W / H); h = w * H / W; }
  w = Math.floor(w); h = Math.floor(h); if (w < 50) return; dpr = Math.min({ low: 1, mid: 1.5, high: 2 }[P.set.q] || 2, window.devicePixelRatio || 1);
  cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = w * dpr; cv.height = h * dpr; T = w / W; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); bg = null;
}
addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 200)); document.addEventListener('fullscreenchange', () => setTimeout(layout, 100));
function enter() {
  inGame = true; resultShown = false; sel = -1; S = null; vis.clear(); parts.length = 0; fx.length = 0; shake = 0; acc = 0; bg = null; lastCr = ''; handEls.forEach(d => { d.dataset.k = ''; });
  $('#result').classList.add('hidden'); $('#wait').classList.add('hidden'); show('game'); $('#allyBox').classList.toggle('hidden', nPl !== 4);
  const op = myTeam ? 0 : 2; $('#names').textContent = nPl === 4 ? names[me] + ' & ' + names[me ^ 1] + '  vs  ' + names[op] + ' & ' + names[op + 1] : names[me] + '  vs  ' + names[1 - me];
  requestAnimationFrame(layout); setTimeout(layout, 120);
}

// ---------- arena zemini ----------
function decor(g, x, y, kind, s) {
  g.save(); g.translate(x, y);
  if (kind === 'tree') { g.fillStyle = '#6b4a2a'; g.fillRect(-s * .08, 0, s * .16, s * .35); for (const [dx, dy, r, c] of [[0, -.25, .42, '#2f8a3a'], [-.25, -.05, .32, '#3a9a44'], [.25, -.05, .32, '#3a9a44']]) { g.fillStyle = c; g.beginPath(); g.arc(dx * s, dy * s, r * s, 0, 7); g.fill(); } }
  else if (kind === 'pine') { g.fillStyle = '#5a3a1a'; g.fillRect(-s * .06, s * .1, s * .12, s * .3); for (let i = 0; i < 3; i++) { g.fillStyle = i % 2 ? '#2a7a3a' : '#1f6a30'; g.beginPath(); g.moveTo(0, -s * .55 + i * s * .22); g.lineTo(-s * (.25 + i * .12), s * .05 + i * s * .2); g.lineTo(s * (.25 + i * .12), s * .05 + i * s * .2); g.fill(); } }
  else if (kind === 'ice' || kind === 'crystal') { const c = kind === 'ice' ? ['#bfe9ff', '#7cc8f0'] : ['#d9a0ff', '#8a4bd9']; for (const [dx, h, w] of [[-.18, .5, .14], [0, .7, .17], [.2, .4, .12]]) { g.fillStyle = c[0]; g.strokeStyle = c[1]; g.lineWidth = 2; g.beginPath(); g.moveTo(dx * s, -h * s); g.lineTo((dx - w) * s, .2 * s); g.lineTo((dx + w) * s, .2 * s); g.closePath(); g.fill(); g.stroke(); } }
  else if (kind === 'lava') { g.fillStyle = '#2e2224'; g.beginPath(); g.ellipse(0, 0, s * .4, s * .3, 0, 0, 7); g.fill(); g.strokeStyle = '#ff7a1a'; g.lineWidth = 2; g.beginPath(); g.moveTo(-s * .25, -s * .1); g.lineTo(0, s * .05); g.lineTo(s * .2, -s * .12); g.stroke(); }
  else { g.fillStyle = '#f5d76a'; g.fillRect(-s * .1, -s * .45, s * .2, s * .6); g.fillStyle = '#c99a1a'; g.fillRect(-s * .18, s * .1, s * .36, s * .12); g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(0, -s * .5, s * .13, 0, 7); g.fill(); }
  g.restore();
}
function makeBg() {
  const th = theme(), c = document.createElement('canvas'), zf = Math.ceil(zoom); c.width = cv.width * zf; c.height = cv.height * zf; const g = c.getContext('2d'); g.scale(dpr * zf, dpr * zf);
  let sd = 13; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { g.fillStyle = (x + y) & 1 ? th[2] : th[3]; g.fillRect(x * T, y * T, T + 1, T + 1); }
  for (let i = 0; i < 700; i++) { g.fillStyle = i & 1 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.08)'; g.fillRect(rnd() * W * T, rnd() * H * T, 1.5, T * (.1 + rnd() * .15)); }
  const stone = (x0, y0, x1, y1) => { const px = x0 * T, py = y0 * T, pw = (x1 - x0) * T, ph = (y1 - y0) * T; g.fillStyle = th[6]; g.fillRect(px, py, pw, ph); g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 1;
    for (let r = 0; r * T * .7 < ph; r++) { const yy = py + r * T * .7; g.beginPath(); g.moveTo(px, yy); g.lineTo(px + pw, yy); g.stroke(); for (let q = (r & 1) * T * .5; q < pw; q += T) { g.beginPath(); g.moveTo(px + q, yy); g.lineTo(px + q, yy + T * .7); g.stroke(); } }
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.strokeRect(px, py, pw, ph); };
  for (const b of BR) stone(b - 1.3, 3.5, b + 1.3, H - 3.5);
  for (const y of [KING_Y, H - KING_Y]) stone(3.5, y - .7, 14.5, y + .7);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, (RV - 1.1) * T, W * T, 2.2 * T);
  const rg = g.createLinearGradient(0, (RV - .6) * T, 0, (RV + .6) * T); rg.addColorStop(0, th[4]); rg.addColorStop(.5, th[4] + 'cc'); rg.addColorStop(1, th[4]); g.fillStyle = rg; g.fillRect(0, (RV - .6) * T, W * T, 1.2 * T);
  g.fillStyle = '#6a6e7a'; g.fillRect(0, (RV - .72) * T, W * T, .14 * T); g.fillRect(0, (RV + .58) * T, W * T, .14 * T);
  for (const b of BR) { const x0 = (b - BH) * T, bw = BH * 2 * T, y0 = (RV - .8) * T, bh = 1.6 * T; g.fillStyle = '#a9733f'; g.fillRect(x0, y0, bw, bh);
    g.strokeStyle = '#5e3c1a'; g.lineWidth = 1.5; for (let k = 0; k <= 10; k++) { g.beginPath(); g.moveTo(x0 + k * bw / 10, y0); g.lineTo(x0 + k * bw / 10, y0 + bh); g.stroke(); }
    g.fillStyle = '#7a5028'; g.fillRect(x0 - 3, y0 - 4, bw + 6, 6); g.fillRect(x0 - 3, y0 + bh - 2, bw + 6, 6); for (const px of [x0, x0 + bw]) { g.fillStyle = '#5e3c1a'; g.fillRect(px - 4, y0 - 6, 8, 10); g.fillRect(px - 4, y0 + bh - 4, 8, 10); } }
  g.strokeStyle = '#6b4520'; g.lineWidth = 6; g.strokeRect(3, 3, W * T - 6, H * T - 6); g.fillStyle = '#8a5a2a'; for (let i = 0; i <= W; i += 2) for (const yy of [3, H * T - 3]) { g.beginPath(); g.arc(i * T, yy, 4, 0, 7); g.fill(); }
  for (let i = 0; i < 14; i++) { const x = i & 1 ? 1.1 : W - 1.1, y = 2 + rnd() * (H - 4); if (Math.abs(y - RV) > 2.5) decor(g, x * T, y * T, th[5], T * 1.5); }
  return c;
}
const rubbleAt = [[0, 'princess', 0, 3.5, H - 6.5], [0, 'princess', 1, 14.5, H - 6.5], [0, 'king', 0, 9, H - KING_Y], [1, 'princess', 0, 3.5, 6.5], [1, 'princess', 1, 14.5, 6.5], [1, 'king', 0, 9, KING_Y]];
const colOf = e => e.team !== myTeam ? '#e5413a' : (nPl === 4 && e.own !== me && e.k !== 't' ? '#1fc8b8' : '#2f7bff');

// ---------- efektler ----------
function burst(x, y, r, col, n = 14) { n = Math.round(n * P.set.fxd / 100); for (let i = 0; i < n && parts.length < 6 * P.set.fxd; i++) { const a = Math.random() * 6.283, s = (.5 + Math.random()) * (r + 1) * 1.6; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: .5 + Math.random() * .4, m: .9, c: col, s: .08 + Math.random() * .14 }); } }
function consume(s) {
  for (const v of s.ev) {
    if (v.e === 'spell') { sfx('spell'); const c = SPELLCOL[v.key] || '#fff'; burst(v.x, v.y, v.r, c, 30); fx.push({ k: 'ring', x: v.x, y: v.y, r: v.r, c, l: .45, m: .45 }); shake = Math.max(shake, v.key === 'fireball' || v.key === 'rocket' ? 12 : 6); }
    else if (v.e === 'boom') { burst(v.x, v.y, v.r, v.c === 'freeze' ? '#7fe4ff' : v.c === 'zap' ? '#ffe84a' : '#ffb347', 22); shake = Math.max(shake, 5); fx.push({ k: 'ring', x: v.x, y: v.y, r: v.r, c: '#fff', l: .3, m: .3 }); }
    else if (v.e === 'die') { sfx(v.k === 't' ? 'tower' : 'die'); burst(v.x, v.y, v.k === 't' ? 3 : v.r, v.k === 't' ? '#b8b8c0' : '#f0f0f0', v.k === 't' ? 60 : 9); if (v.k === 't') shake = 20; }
    else if (v.e === 'shot') fx.push({ k: 'shot', x: v.x, y: v.y, x2: v.x2, y2: v.y2, v: v.v, l: .2, m: .2 });
    else if (v.e === 'bolt') fx.push({ k: 'bolt', x: v.x, y: v.y, l: .35, m: .35 });
    else if (v.e === 'hit') burst(v.x, v.y, .3, '#fff', 3);
    else if (v.e === 'dmg') fx.push({ k: 'num', x: v.x + (Math.random() - .5), y: v.y, v: v.v, l: .9, m: .9 });
    else if (v.e === 'play') { sfx('place'); fx.push({ k: 'ring', x: v.x, y: v.y, r: 1, c: v.team === myTeam ? '#3fa7ff' : '#ff4a4a', l: .5, m: .5 }); }
    else if (v.e === 'ot') toast('UZATMA! İlk kule yıkan kazanır', 2800);
  }
}
const fmt = s => { s = Math.max(0, Math.ceil(s)); return (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); };
const crowns = n => Array.from({ length: 3 }, (_, i) => '<span class="' + (i < n ? '' : 'off') + '">' + CROWN + '</span>').join('');
function onSnap() {
  const s = S; consume(s); $('#time').textContent = fmt(s.ph === 'ot' ? 300 - s.t : 180 - s.t); $('#mode').textContent = s.ph === 'ot' ? 'UZATMA' : s.t >= 120 ? '2x İKSİR' : '';
  const ck = s.cr.join(); if (ck !== lastCr) { lastCr = ck; $('#cMe').innerHTML = crowns(s.cr[myTeam]); $('#cOp').innerHTML = crowns(s.cr[1 - myTeam]); }
  $('#elFill').style.width = s.el * 10 + '%'; $('#elNum').textContent = Math.floor(s.el);
  for (let i = 0; i < 4; i++) { const k = s.hand[i], d = handEls[i]; if (d.dataset.k !== k) fillCard(d, k, { kb: i + 1 }); d.classList.toggle('dis', CARDS[k].c > s.el); d.classList.toggle('sel', sel === i); }
  const nx = s.hand[4]; if (nextEl.dataset.k !== nx) fillCard(nextEl, nx);
  if (s.ally) { $('#allyN').textContent = names[s.ally.pi] + (s.ally.last ? ' · ' + CARDS[s.ally.last].n : ''); $('#allyFill').style.width = s.ally.el * 10 + '%'; }
  if (s.over && !resultShown) result(s);
}
function result(s) {
  resultShown = true; sel = -1; const w = s.win === myTeam, d = s.win < 0, online = mode === 'online', four = nPl === 4;
  const delta = (d || !online || testMatch) ? 0 : w ? (four ? 20 : 30) : -(four ? 15 : 25);
  sfx(w ? 'win' : d ? 'ui' : 'lose');
  sessionStorage.removeItem('cfTok'); $('#result .box').classList.toggle('lose', !w && !d);
  $('#rTitle').textContent = d ? 'BERABERLİK' : w ? 'ZAFER!' : 'MAĞLUBİYET'; $('#rSub').textContent = s.cr[myTeam] + ' taç  -  ' + s.cr[1 - myTeam] + ' taç';
  $('#rTr').textContent = !online ? 'Bot/eğitim maçı: kupa ve ödül etkilenmez' : testMatch ? 'Yönetici test maçı: kayıt yok' : (delta >= 0 ? '+' : '') + delta + ' kupa'; $('#rCrowns').innerHTML = Array.from({ length: 3 }, (_, i) => CROWN.replace('<svg', '<svg class="' + (i < s.cr[myTeam] ? 'won' : 'lost') + '" style="--d:' + (.5 + i * .4) + 's"')).join('');
  $('#rClan').classList.toggle('hidden', ret !== 'clan'); setTimeout(() => { $('#result').classList.remove('hidden'); if (w) startConfetti(); }, 1000);
}
const toMenu = tab => { inGame = false; mode = 'menu'; sim = null; S = null; $('#result').classList.add('hidden'); stopConfetti(); if (tab) openSocial(tab); else show('menu'); };
$('#rBtn').onclick = () => toMenu(); $('#rClan').onclick = () => toMenu('clan');
$('#leave').onclick = () => { if (!confirm('Teslim olmak istiyor musun?')) return; if (mode === 'solo') sim.finish(1 - myTeam); else if (sock) { sock.emit('leave'); if (nPl === 4) toMenu(); } };

// ---------- çizim ----------
function bar(x, y, w, f, mine) { ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(x - w / 2 - 1, y - 1, w + 2, 7, 3); ctx.fill(); ctx.fillStyle = mine ? '#41e06a' : '#ff5a4a'; ctx.beginPath(); ctx.roundRect(x - w / 2, y, Math.max(2, w * f), 5, 2); ctx.fill(); }
function drawEnt(e, x, y, t) {
  const col = colOf(e), mine = e.team === myTeam, R = e.r * T;
  if (e.k === 't') { const s = e.r * 2 * T * 1.1, top = y - s * .95; Sprites.tower(ctx, x, y, s, col, e.v === 'king', e.act, t); bar(x, top - 8, Math.max(R * 1.8, T * 2), Math.max(0, e.hp / e.mh), mine); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.font = '900 ' + Math.max(10, T * .55 | 0) + 'px sans-serif'; ctx.strokeText(e.hp, x, top - 16); ctx.fillText(e.hp, x, top - 16); return; }
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y + R * .75, R * 1.05, R * .42, 0, 0, 6.283); ctx.fill();
  const lift = e.air ? T * .8 : 0, bob = e.k === 'u' && !e.dep ? Math.abs(Math.sin(t * 9 + e.id)) * -R * .12 : 0, cy = y - lift + bob;
  ctx.save(); if (e.dep) { ctx.globalAlpha = .6; ctx.translate(x, cy); ctx.scale(1 + Math.sin(t * 14) * .05, 1 + Math.sin(t * 14) * .05); ctx.translate(-x, -cy); }
  Sprites.draw(ctx, e.v, x, cy, R * 1.3, { col, t, ak: e.ak, id: e.id }); ctx.restore();
  if (e.fr) { ctx.fillStyle = 'rgba(140,225,255,.55)'; ctx.beginPath(); ctx.arc(x, cy, R * 1.25, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.stroke(); }
  if (e.st) { ctx.fillStyle = '#fff6a0'; for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; ctx.beginPath(); ctx.arc(x + Math.cos(a) * R * .8, cy - R * 1.5 + Math.sin(a) * R * .25, 2.5, 0, 6.283); ctx.fill(); } }
  if (e.sh > 0) { ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, cy, R * 1.3, -2.4, -.7); ctx.stroke(); }
  if (e.hp < e.mh) bar(x, cy - R * 1.9 - 4, Math.max(R * 2, T * .9), e.hp / e.mh, mine);
}
function pj(p, now) { // havadaki büyü
  const f = Math.min(1, p.f + (performance.now() - S.at) / 1000 / p.dur), c = SPELLCOL[p.key] || '#fff';
  if (p.key === 'fireball' || p.key === 'rocket') { const x = p.sx + (p.x - p.sx) * f, y = p.sy + (p.y - p.sy) * f, hh = Math.sin(Math.PI * f) * T * 3; V(p.x, p.y); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(vx, vy, T * .5, T * .25, 0, 0, 6.283); ctx.fill();
    for (let i = 1; i <= 4; i++) { const ff = Math.max(0, f - i * .04); V(p.sx + (p.x - p.sx) * ff, p.sy + (p.y - p.sy) * ff); ctx.globalAlpha = .5 - i * .1; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(vx, vy - Math.sin(Math.PI * ff) * T * 3, T * (.5 - i * .07), 0, 6.283); ctx.fill(); } ctx.globalAlpha = 1; V(x, y); Sprites.spell(ctx, p.key, vx, vy - hh, T * 1.7, now * 8); }
  else if (p.key === 'arrows') { for (let i = 0; i < 16; i++) { const a = i * 2.4, rr = Math.sqrt((i + .5) / 16) * p.r, st = (i % 4) * .08, ff = Math.min(1, Math.max(0, (f - st) / .7)); V(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr); ctx.globalAlpha = Math.min(1, ff * 3); Sprites.proj(ctx, 'arrow', vx, vy - (1 - ff) * T * 12, Math.PI / 2, T * 1.6); } ctx.globalAlpha = 1; }
  else if (p.key === 'zap' || p.key === 'lightning') { V(p.x, p.y); const hgt = T * 14 * (1 - f); ctx.strokeStyle = '#fffbb0'; ctx.lineWidth = p.key === 'zap' ? 3 : 5; ctx.beginPath(); ctx.moveTo(vx, vy - hgt); for (let j = 1; j <= 6; j++) ctx.lineTo(vx + (Math.random() - .5) * T * .8, vy - hgt + j * hgt / 6); ctx.stroke(); ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(vx, vy, p.r * T * f, 0, 6.283); ctx.stroke(); }
  else { V(p.x, p.y); ctx.strokeStyle = c; ctx.globalAlpha = .6; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(vx, vy, p.r * T * (.4 + f * .6), 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; Sprites.spell(ctx, p.key, vx, vy - (1 - f) * T * 10, T * 1.6, now * 6); }
}
const order = [];
function render(dt, now) {
  if (!bg) bg = makeBg(); const cw = cv.width / dpr, ch = cv.height / dpr;
  ctx.save(); if (shake > .3) { ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake); shake *= Math.pow(.02, dt); } else shake = 0;
  if (zoom > 1) { const fy = .5 + (zoom - 1) * .3; ctx.translate(cw / 2, ch * fy); ctx.scale(zoom, zoom); ctx.translate(-cw / 2, -ch * fy); }   // kamera yakınlaştırma: kendi yarı sahaya odaklı
  ctx.drawImage(bg, 0, 0, cw, ch); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.save(); ctx.beginPath(); ctx.rect(0, (RV - .55) * T, cw, 1.1 * T); for (const b of BR) ctx.rect((b - BH) * T, (RV - .8) * T, BH * 2 * T, 1.6 * T); ctx.clip('evenodd'); // akan su (köprüler hariç)
  ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2; for (let i = 0; i < 26; i++) { const x = ((i * 1.3 + now * 1.6) % (W + 2) - 1) * T, y = (RV - .3 + (i % 3) * .3) * T; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + T * .3, y - T * .12, x + T * .6, y); ctx.stroke(); }
  ctx.restore();
  if (!S) { ctx.restore(); return; } frameNo++;
  const alive = new Set(); for (const e of S.ents) if (e.k === 't') alive.add(e.team + e.v + e.lane);
  for (const r of rubbleAt) if (!alive.has(r[0] + r[1] + r[2])) { V(r[3], r[4]); Sprites.rubble(ctx, vx, vy, T * 3); }
  const card = sel >= 0 ? CARDS[S.hand[sel]] : null;
  if (card && card.t !== 'spell' && !card.any) { // kırmızı yasaklı bölge (rakip yarı saha); prenses kulesi yıkılınca o şerit açılır
    ctx.fillStyle = 'rgba(230,40,40,.28)';
    for (const l of [0, 1]) { const dp = Sim.openDepth(myTeam, l, S.ents), x0 = l ? 9 : 0; let y0, y1; if (myTeam === 0) { y0 = 0; y1 = RV - dp; } else { y0 = RV + dp; y1 = H; } if (y1 <= y0) continue; V(x0, y0); const ax = vx, ay = vy; V(x0 + 9, y1); ctx.fillRect(Math.min(ax, vx), Math.min(ay, vy), Math.abs(vx - ax), Math.abs(vy - ay)); }
  }
  for (const z of S.zs) { V(z.x, z.y); const c = SPELLCOL[z.key] || '#fff'; ctx.globalAlpha = .3 * (1 - z.f * .5); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(vx, vy, z.r * T, 0, 6.283); ctx.fill(); ctx.globalAlpha = .85; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
    if (z.key === 'log') Sprites.spell(ctx, 'log', vx, vy, T * 2.6, now); else for (let i = 0; i < 5; i++) { const a = now * 2 + i * 1.26, rr = z.r * T * .6 * ((i % 3 + 1) / 3); Sprites.spell(ctx, z.key, vx + Math.cos(a) * rr, vy + Math.sin(a) * rr * .8, T * .9, now + i); } }
  const k = 1 - Math.exp(-dt * 16); order.length = 0;
  for (const e of S.ents) { let v = vis.get(e.id); if (!v) { v = { x: e.x, y: e.y, s: 0 }; vis.set(e.id, v); } v.x += (e.x - v.x) * k; v.y += (e.y - v.y) * k; v.s = frameNo; v.e = e; order.push(v); }
  if (frameNo % 120 === 0) for (const [id, v] of vis) if (v.s < frameNo - 60) vis.delete(id);
  order.sort((a, b) => myTeam ? b.y - a.y : a.y - b.y);
  for (let pass = 0; pass < 2; pass++) for (const v of order) { if (!!v.e.air !== !!pass) continue; V(v.x, v.y); drawEnt(v.e, vx, vy, now); }
  for (const p of S.pj) pj(p, now);
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.l -= dt; if (p.l <= 0) { parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; V(p.x, p.y); ctx.globalAlpha = Math.min(1, p.l / p.m * 1.5); ctx.fillStyle = p.c; ctx.fillRect(vx, vy, p.s * T, p.s * T); }
  ctx.globalAlpha = 1;
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.l -= dt; if (f.l <= 0) { fx.splice(i, 1); continue; } const a = f.l / f.m; ctx.globalAlpha = a; ctx.lineWidth = 3;
    if (f.k === 'ring') { V(f.x, f.y); ctx.strokeStyle = f.c; ctx.beginPath(); ctx.arc(vx, vy, f.r * T * (1.2 - a * .6), 0, 6.283); ctx.stroke(); }
    else if (f.k === 'shot') { const q = 1 - a; V(f.x + (f.x2 - f.x) * q, f.y + (f.y2 - f.y) * q); const sx = vx, sy = vy - T * .6; V(f.x2, f.y2); Sprites.proj(ctx, f.v, sx, sy, Math.atan2(vy - T * .3 - sy, vx - sx), T * 1.6); }
    else if (f.k === 'bolt') { V(f.x, f.y); ctx.strokeStyle = '#fff56a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(vx, vy - T * 6); for (let j = 1; j <= 6; j++) ctx.lineTo(vx + (Math.random() - .5) * T * .8 * (j < 6), vy - T * 6 + j * T); ctx.stroke(); }
    else if (f.k === 'num') { V(f.x, f.y - (1 - a) * 1.5); ctx.font = '900 ' + Math.max(12, T * .8 | 0) + 'px sans-serif'; ctx.fillStyle = '#ffe36a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(f.v, vx, vy); ctx.fillText(f.v, vx, vy); }
  }
  ctx.globalAlpha = 1;
  if (card && mouse) { // hedef önizleme: etki alanı + hasar
    const ok = Sim.canPlace(myTeam, card, mouse.x, mouse.y, S.ents); V(mouse.x, mouse.y);
    if (card.t === 'spell') { ctx.globalAlpha = .35; ctx.fillStyle = SPELLCOL[card.key] || '#fff'; ctx.beginPath(); ctx.arc(vx, vy, card.r * T, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
      const dmg = card.bolt ? card.dmg + ' x' + card.bolt : card.dmg ? card.dmg : card.dps ? (card.dps * card.dur | 0) + ' / ' + card.dur + 'sn' : ''; if (dmg) { const tx = dmg + ' hasar'; ctx.font = '900 ' + Math.max(12, T * .7 | 0) + 'px sans-serif'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(tx, vx, vy - card.r * T - 10); ctx.fillText(tx, vx, vy - card.r * T - 10); } }
    else { ctx.globalAlpha = .6; Sprites.draw(ctx, card.u[0].v, vx, vy, T * .7, { col: ok ? '#2f7bff' : '#e5413a', t: now }); ctx.globalAlpha = 1; ctx.strokeStyle = ok ? '#6f6' : '#f55'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(vx, vy + T * .4, T * .9, 0, 6.283); ctx.stroke(); }
  }
  ctx.restore();
}

// ---------- giriş (fare, dokunma, klavye) ----------
function toArena(e) {
  const r = cv.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
  let sx = e.clientX - r.left, sy = e.clientY - r.top; if (zoom > 1) { const fy = .5 + (zoom - 1) * .3; sx = (sx - r.width / 2) / zoom + r.width / 2; sy = (sy - r.height * fy) / zoom + r.height * fy; }
  let x = sx / r.width * W, y = sy / r.height * H; if (myTeam) { x = W - x; y = H - y; } return { x, y };
}
function place(a) {
  if (!S || S.over || sel < 0) return false; const c = CARDS[S.hand[sel]];
  if (S.el < c.c) { toast('İksir yetmiyor', 900); return false; }
  if (!Sim.canPlace(myTeam, c, a.x, a.y, S.ents)) { toast('Buraya yerleştirilemez', 900); return false; }
  if (mode === 'solo') sim.play(me, sel, a.x, a.y); else if (sock) sock.emit('play', { i: sel, x: a.x, y: a.y });
  sel = -1; markSel(); return true;
}
addEventListener('pointermove', e => { if (inGame) mouse = toArena(e); });
addEventListener('pointerup', e => { if (!inGame || sel < 0 || e.button !== 0) return; const a = toArena(e); if (a) { mouse = a; place(a); } });
addEventListener('contextmenu', e => { if (inGame) { e.preventDefault(); sel = -1; markSel(); } });
addEventListener('keydown', e => {
  if (!inGame || e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') { sel = -1; markSel(); return; }
  const n = '1234'.indexOf(e.key); if (n < 0 || e.key.length !== 1 || !S) return;
  if (sel === n) { if (mouse) place(mouse); else toast('İmleci arenaya getir', 900); } else { sel = n; markSel(); }
});

// ---------- parçacıklar: menü ve konfeti ----------
const fxc = $('#fx'), fg = fxc.getContext('2d'), sparks = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), s: .5 + Math.random() * 2, v: .02 + Math.random() * .06, p: Math.random() * 6 }));
function menuFx(now, dt) {
  if (fxc.width !== innerWidth || fxc.height !== innerHeight) { fxc.width = innerWidth; fxc.height = innerHeight; } fg.clearRect(0, 0, fxc.width, fxc.height);
  for (const s of sparks) { s.y -= s.v * dt; if (s.y < -.05) { s.y = 1.05; s.x = Math.random(); } const x = (s.x + Math.sin(now + s.p) * .01) * fxc.width, y = s.y * fxc.height; fg.globalAlpha = .5 + .5 * Math.sin(now * 3 + s.p); fg.fillStyle = '#ffd75a'; fg.shadowColor = '#ffb52e'; fg.shadowBlur = 10; fg.beginPath(); fg.arc(x, y, s.s * 1.6, 0, 6.283); fg.fill(); }
  fg.globalAlpha = 1; fg.shadowBlur = 0;
}
const conf = $('#conf'), cg = conf.getContext('2d'); let confetti = [], confOn = false;
function startConfetti() { conf.width = innerWidth; conf.height = innerHeight; confOn = true; confetti = Array.from({ length: 160 }, () => ({ x: Math.random() * conf.width, y: -Math.random() * conf.height * .6, vx: (Math.random() - .5) * 120, vy: 120 + Math.random() * 220, r: Math.random() * 6, vr: (Math.random() - .5) * 10, c: ['#ffd23f', '#ff5a4a', '#3fa7ff', '#4cff6a', '#e56bff'][Math.random() * 5 | 0], w: 6 + Math.random() * 6 })); }
function stopConfetti() { confOn = false; cg.clearRect(0, 0, conf.width, conf.height); }
function confFx(dt) { if (!confOn) return; cg.clearRect(0, 0, conf.width, conf.height); let live = 0; for (const p of confetti) { p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; if (p.y < conf.height + 20) live++; cg.save(); cg.translate(p.x, p.y); cg.rotate(p.r); cg.fillStyle = p.c; cg.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2); cg.restore(); } if (!live) stopConfetti(); }

function frame(ts) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (ts - last) / 1000 || .016); last = ts; const now = ts / 1000;
  if (!inGame) { menuFx(now, dt); return; }
  confFx(dt);
  if (mode === 'solo' && sim) {
    acc += dt; let stepped = false; while (acc >= .05) { acc -= .05; if (!sim.over) { sim.step(.05); stepped = true; } }
    if (stepped || (sim.over && !resultShown)) { S = sim.snap(me); S.at = performance.now(); sim.ev.length = 0; onSnap(); }
  }
  const rd = now - lastR; if (!P.set.fps || rd >= 1 / P.set.fps - .004) { lastR = now; render(Math.min(.1, rd), now); }   // FPS sınırı
}

// ---------- ses efektleri (WebAudio sentezi) ----------
let actx = null, lastSfx = 0;
function sfx(t) {
  const v = P.set.vol; if (!v) return; const now = performance.now(); if (t === 'die' && now - lastSfx < 60) return; lastSfx = now;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const F = { place: [520, .09, 'triangle'], spell: [200, .3, 'sawtooth'], die: [140, .18, 'square'], tower: [70, .7, 'sawtooth'], win: [880, .6, 'triangle'], lose: [180, .7, 'sine'], ui: [660, .06, 'triangle'] }[t]; if (!F) return;
    const o = actx.createOscillator(), g = actx.createGain(), n = actx.currentTime; o.type = F[2]; o.frequency.setValueAtTime(F[0], n); o.frequency.exponentialRampToValueAtTime(Math.max(30, F[0] * (t === 'win' ? 1.6 : .5)), n + F[1]);
    g.gain.setValueAtTime(.22 * v, n); g.gain.exponentialRampToValueAtTime(.001, n + F[1]); o.connect(g); g.connect(actx.destination); o.start(n); o.stop(n + F[1]);
  } catch (e) { /* ses desteklenmiyorsa sessiz */ }
}
// ---------- ayarlar ----------
function openSettings() {
  show('settings'); const b = $('#setBody'); b.replaceChildren();
  const row = (l, c) => { const r = el('div', 'item'); r.append(el('b', '', l), c); b.append(r); };
  const range = (min, max, val, on) => { const i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.value = val; i.style.flex = '1'; i.oninput = () => { on(+i.value); save(); }; return i; };
  const sel = (opts, val, on) => { const x = el('select'); for (const [v, l] of opts) { const o = el('option', '', l); o.value = v; x.append(o); } x.value = val; x.onchange = () => { on(x.value); save(); }; return x; };
  row('Ses efektleri', range(0, 100, P.set.vol * 100, v => { P.set.vol = v / 100; sfx('ui'); }));
  row('Görüntü kalitesi', sel([['low', 'Düşük'], ['mid', 'Orta'], ['high', 'Yüksek']], P.set.q, v => { P.set.q = v; layout(); }));
  row('FPS sınırı', sel([['30', '30'], ['60', '60'], ['0', 'Sınırsız']], String(P.set.fps), v => { P.set.fps = +v; }));
  row('Görsel efekt yoğunluğu', range(0, 100, P.set.fxd, v => { P.set.fxd = v; }));
  row('Kamera yakınlaştırma', range(100, 160, P.set.zoom, v => { P.set.zoom = v; setZoom(v / 100); }));
  const fs = el('button', 'btn', 'Tam Ekran Aç/Kapat'); fs.onclick = fullscreen; row('Tam ekran', fs);
  b.append(el('div', 'msgt', 'Kontroller: 1-4 kart seçer (aynı tuşa tekrar basmak imleç konumuna atar), ESC / sağ tık iptal, fare tekerleği yakınlaştırır. Müzik ve dil seçimi bu sürümde yok.'));
}
$('#bSettings').onclick = openSettings; $('#setBack').onclick = () => show('menu');
function setZoom(z) { const o = Math.ceil(zoom); zoom = Math.min(1.6, Math.max(1, Math.round(z * 100) / 100)); P.set.zoom = Math.round(zoom * 100); if (Math.ceil(zoom) !== o) bg = null; save(); }
$('#zIn').onclick = () => setZoom(zoom + .15); $('#zOut').onclick = () => setZoom(zoom - .15);
cv.addEventListener('wheel', e => { e.preventDefault(); setZoom(zoom + (e.deltaY < 0 ? .1 : -.1)); }, { passive: false });
// ---------- gizli yönetici menüsü: H ile şifre ekranı; her şey sunucuda doğrulanır, buradaki onay kutuları yalnızca istek gönderir ----------
const CHEAT_LABELS = [['infElixir', 'Sınırsız iksir'], ['infCards', 'Sınırsız kart kullanımı'], ['noDmg', 'Birliklere hasar gelmesin'], ['maxDmg', 'Birliklerin hasarını maksimum yap'], ['botStop', 'Botu durdur'], ['killTower', 'Rakip kulesini anında yık'], ['speed', 'Maç hızını artır']];
let admOpen = false, admAuth = false;
function admPanel(st) {
  const a = $('#adm'); a.replaceChildren(); a.classList.toggle('hidden', !admOpen); const boxes = [];
  for (const [k, l] of CHEAT_LABELS) { const lb = el('label'), c = el('input'); c.type = 'checkbox'; c.checked = !!st[k]; c.style.cssText = 'padding:0;width:auto;min-width:0'; c.onchange = () => send('admin:cheat', { key: k, on: c.checked }); lb.append(c, document.createTextNode(l)); a.append(lb); boxes.push(c); }
  const lb = el('label'), off = el('input'); off.type = 'checkbox'; off.style.cssText = 'padding:0;width:auto;min-width:0'; off.onchange = () => { if (off.checked) { send('admin:cheat', { key: 'off' }); boxes.forEach(c => c.checked = false); off.checked = false; } }; lb.append(off, document.createTextNode('Tüm hileleri kapat')); a.append(lb);
  const t = el('button', 'mini', 'Test maçı başlat'); t.onclick = () => send('admin:test', { deck: P.deck, level: botLevel }); a.append(t);
}
addEventListener('keydown', e => {
  if ((e.key !== 'h' && e.key !== 'H') || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
  if (admAuth) { admOpen = !admOpen; $('#adm').classList.toggle('hidden', !admOpen); return; }
  ask({ title: 'Yönetici girişi', fields: [{ ph: 'Şifre', type: 'password', max: 100 }], ok: 'Giriş', onOk: ([pw]) => { if (!pw) return false; send('admin:login', { password: pw }); } });
});
refreshMenu(); show('menu'); connect(); requestAnimationFrame(frame);
})();
