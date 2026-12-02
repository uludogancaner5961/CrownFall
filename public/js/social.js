// CrownFall istemci: liderlik tablosu, maç izleme listesi, bildirim merkezi, klan yönetimi + sohbet.
// Tüm yetkiler SUNUCUDA denetlenir; buradaki kontroller yalnızca doğru düğmeleri göstermek içindir.
(function () {
  'use strict';
  let CF, $, el, toast, modal, closeModal, send, sock;
  const St = { clan: null, clans: [], ctab: 'chat', lb: null, cat: 'tr', scope: 'all', notifs: [], unread: 0, spec: { live: [], replays: [] }, stab: 'live', chat: null, emoji: false };
  const RANKS = ['Yeni Üye', 'Üye', 'Kıdemli', 'Eş Lider', 'Lider'];
  const ICON = { 'Lider': '👑', 'Eş Lider': '🛡️', 'Kıdemli': '⭐', 'Üye': '🔹', 'Yeni Üye': '🌱', 'Eski Üye': '👤' };
  const EMOJIS = ['😀', '😂', '😎', '😮', '😭', '😡', '🤔', '👍', '👏', '🙏', '❤️', '🔥', '👑', '⚔️', '💪', '🏆', '🎉', '💀', '🤝', '👀'];
  const NICON = { friend: '👥', friend_online: '🟢', clan: '🏰', clan_invite: '✉️', rolechg: '🎖️', announce: '📢', mention: '💬', invite: '⚔️', rank: '📈', season: '⏳', report: '🚩' };
  const fmtTime = ts => new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const fmtDay = ts => new Date(ts).toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' });
  const ago = ts => { if (!ts) return 'bilinmiyor'; const s = (Date.now() - ts) / 1000; return s < 90 ? 'şimdi' : s < 3600 ? (s / 60 | 0) + ' dk önce' : s < 86400 ? (s / 3600 | 0) + ' sa önce' : (s / 86400 | 0) + ' gün önce'; };
  const avatar = (av, name, cls) => { const d = el('div', 'avt ' + (cls || ''), (name || '?')[0].toUpperCase()); d.style.background = CF.BADGE[(av || 0) % 8]; return d; };
  const rk = r => RANKS.indexOf(r);
  const visible = id => !CF.screens[id].classList.contains('hidden');

  // ================= BAĞLANTI =================
  function attach(s) {
    sock = s; CF = window.CF; ({ $, el, toast, modal, closeModal, send } = CF);
    sock.on('clan', c => { St.clan = c; renderClan(); });
    sock.on('clans', l => { St.clans = l; if (!St.clan) renderClan(); });
    sock.on('clan:members', d => { if (St.clan && St.clan.id === d.id) { St.clan.members = d.members; if (St.ctab === 'members') renderClan(); } });
    sock.on('clan:msg', m => { if (!St.clan) return; St.clan.msgs.push(m); if (St.ctab === 'chat' && St.chat && clanVisible()) addMsg(m, true); });
    sock.on('clan:msg:upd', m => { if (!St.clan) return; const i = St.clan.msgs.findIndex(x => x.id === m.id); if (i >= 0) St.clan.msgs[i] = m; if (St.ctab === 'chat' && clanVisible()) renderClan(); });
    sock.on('clan:history', d => { if (!St.clan) return; St.clan.msgs = d.msgs.concat(St.clan.msgs); St.clan.hasMore = d.hasMore; renderClan(); });
    sock.on('clan:match', d => { for (const c of document.querySelectorAll('.mc[data-code="' + d.code + '"]')) matchCard(c, d.have, d.open); if (St.clan) for (const m of St.clan.msgs) if (m.code === d.code) { m.have = d.have; m.open = d.open; } });
    sock.on('lb', d => { St.lb = d; renderLb(); });
    sock.on('lb:seasons', d => seasonsModal(d));
    sock.on('spec:list', d => { St.spec = d; renderSpecList(); });
    sock.on('notif', n => { St.notifs.unshift(n); toast((NICON[n.type] || '🔔') + ' ' + n.text, 3500); });
    sock.on('notif:count', n => { St.unread = n; const b = $('#nBadge'); b.textContent = n > 99 ? '99+' : n; b.classList.toggle('hidden', !n); if ($('#nModalList')) renderNotifs(); });
    sock.on('notifs', l => { St.notifs = l; if ($('#nModalList')) renderNotifs(); });
  }
  const clanVisible = () => visible('social') && !$('#pClan').classList.contains('hidden');

  // ================= LİDERLİK TABLOSU =================
  const CATS = [['tr', '🏆 Kupa'], ['win', '🥇 Zafer'], ['level', '⭐ Seviye'], ['games', '⚔️ Maç'], ['wr', '📈 Galibiyet %'], ['clans', '🏰 Klanlar']];
  const SCOPES = [['all', 'Tüm Zamanlar'], ['season', 'Bu Sezon'], ['friends', 'Arkadaşlar']];
  function openLb() { CF.show('lb'); if (!sock || !sock.connected) return renderLb(); loadLb(); }
  function loadLb() { if (sock && sock.connected) { St.lb = null; renderLb(); send('lb:get', { cat: St.cat, scope: St.scope }); } }
  const statTxt = (r, cat, scope) => cat === 'tr' ? (r.tr + (scope === 'season' ? ' puan' : ' kupa')) : cat === 'win' ? r.win + ' zafer' : cat === 'level' ? 'Sv ' + r.lvl : cat === 'games' ? r.games + ' maç' : cat === 'wr' ? '%' + r.wr : '';
  function renderLb() {
    const tabs = $('#lbTabs'), sc = $('#lbScope'), body = $('#lbBody'), me = $('#lbMe'); tabs.replaceChildren(); sc.replaceChildren(); body.replaceChildren(); me.replaceChildren();
    for (const [k, n] of CATS) { const b = el('button', St.cat === k ? 'on' : '', n); b.onclick = () => { St.cat = k; if (k === 'clans' && St.scope === 'friends') St.scope = 'all'; loadLb(); }; tabs.append(b); }
    for (const [k, n] of SCOPES) { if (k === 'friends' && St.cat === 'clans') continue; const b = el('button', St.scope === k ? 'on' : '', n); b.onclick = () => { St.scope = k; loadLb(); }; sc.append(b); }
    const hs = el('button', 'mini', '📜 Geçmiş Sezonlar'); hs.onclick = () => send('lb:seasons'); sc.append(hs);
    if (!sock || !sock.connected) return body.append(el('div', 'msgt', 'Liderlik tablosu için sunucuya bağlı olmalısın.'));
    const d = St.lb; if (!d) return body.append(el('div', 'msgt', 'Yükleniyor…'));
    const days = Math.max(0, Math.ceil((d.endsAt - Date.now()) / 864e5)); body.append(el('div', 'lb-season', '⏳ Sezon ' + d.season + ' · bitmesine ' + days + ' gün' + (d.cat === 'clans' ? '' : ' · ' + d.rows.length + ' / ' + (d.total || d.rows.length) + ' oyuncu')));
    if (!d.rows.length) body.append(el('div', 'msgt', d.scope === 'friends' ? 'Arkadaşın yok ya da henüz sıralama oluşmadı.' : d.cat === 'wr' ? 'Galibiyet oranı için en az 10 maç gerekir; henüz kimse yok.' : 'Henüz veri yok.'));
    for (const r of d.rows) body.append(lbRow(r, d));
    if (d.me) { const row = lbRow(d.me, d, true); me.append(el('div', 'lb-meh', 'Senin sıran'), row); }
    else if (d.needGames) me.append(el('div', 'msgt', 'Bu kategoride sıralanmak için en az ' + d.needGames + ' maç oynamalısın.'));
    else if (d.cat === 'clans') me.append(el('div', 'msgt', 'Bir klanda değilsin.'));
  }
  function lbRow(r, d, mine) {
    const cls = r.rank === 1 ? ' gold' : r.rank === 2 ? ' silver' : r.rank === 3 ? ' bronze' : '', row = el('div', 'lb-row' + cls + (mine || (r.pid && r.pid === (CF.getP().pid)) ? ' me' : ''));
    row.append(el('div', 'lb-rank', r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : '#' + r.rank));
    if (d.cat === 'clans') { const b = el('div', 'avt', r.name[0].toUpperCase()); b.style.background = CF.BADGE[r.badge % 8]; row.append(b);
      const t = el('div', 'lb-name'); t.append(el('b', '', r.name), el('small', '', r.members + ' üye · Sv ' + r.lvl + ' · ' + r.win + ' zafer')); row.append(t, el('div', 'lb-val', r.tr + (d.scope === 'season' ? ' puan' : ' 🏆'))); return row; }
    row.append(avatar(r.av, r.name)); const t = el('div', 'lb-name'); t.append(el('b', '', r.name), el('small', '', 'Sv ' + r.lvl + (r.clan ? ' · 🏰 ' + r.clan : '') + ' · ' + r.win + 'Z ' + r.games + 'M'));
    row.append(t, el('div', 'lb-val', statTxt(r, d.cat, d.scope))); return row;
  }
  function seasonsModal(list) { modal(m => { m.append(el('h3', '', '📜 Geçmiş Sezonlar')); if (!list.length) m.append(el('div', 'msgt', 'Henüz tamamlanmış sezon yok. Sezon bitince sonuçlar burada saklanır.'));
    for (const s of list) { const r = el('div', 'item'); const t = el('div'); t.style.flex = '1'; t.append(el('b', '', 'Sezon ' + s.id), el('div', 'msgt', s.top.map((p, i) => ['🥇', '🥈', '🥉'][i] + ' ' + p.name + ' (' + p.pts + ')').join('  ') + (s.mine ? ' · Senin sıran: #' + s.mine.rank : '')), s.topClan ? el('div', 'msgt', '🏰 En iyi klan: ' + s.topClan.name) : ''); r.append(t); m.append(r); }
    const b = el('button', 'btn dark', 'Kapat'); b.onclick = closeModal; m.append(b); }); }

  // ================= MAÇLARI İZLE =================
  function openSpec() { CF.show('spec'); renderSpecList(); refreshSpec(); clearInterval(openSpec.t); openSpec.t = setInterval(() => { if (!visible('spec')) return clearInterval(openSpec.t); refreshSpec(); }, 4000); }
  function refreshSpec() { if (sock && sock.connected) sock.emit('spec:list'); }
  const mm = t => (t / 60 | 0) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  function renderSpecList() {
    const tb = $('#specTabs'), body = $('#specBody'); tb.replaceChildren(); body.replaceChildren();
    for (const [k, n] of [['live', '🔴 Canlı Maçlar'], ['replays', '🎞️ Tekrarlar']]) { const b = el('button', St.stab === k ? 'on' : '', n); b.onclick = () => { St.stab = k; renderSpecList(); }; tb.append(b); }
    const rf = el('button', 'mini', '🔄 Yenile'); rf.onclick = refreshSpec; tb.append(rf);
    if (!sock || !sock.connected) return body.append(el('div', 'msgt', 'Maç izlemek için sunucuya bağlı olmalısın.'));
    const list = St.stab === 'live' ? St.spec.live : St.spec.replays;
    if (!list.length) body.append(el('div', 'msgt', St.stab === 'live' ? 'Şu an izlenebilir canlı maç yok. Özel odalarda izleme izni kapalıysa burada görünmez.' : 'Henüz kayıtlı tekrar yok. Biten maçlar burada listelenir.'));
    for (const m of list) {
      const c = el('div', 'sp-card'), n = m.names, four = n.length === 4, half = four ? 2 : 1, team = (i) => n.slice(i * half, i * half + half).map((x, k) => x + (m.trs[i * half + k] != null ? ' 🏆' + m.trs[i * half + k] : '')).join(' & ');
      const top = el('div', 'sp-top'); top.append(el('span', 'sp-mode', m.mode), St.stab === 'live' ? el('span', 'sp-time', '⏱ ' + mm(m.t) + (m.ph === 'ot' ? ' · UZATMA' : '')) : el('span', 'sp-time', fmtDay(m.ts) + ' ' + fmtTime(m.ts) + ' · ' + mm(m.dur)), St.stab === 'live' ? el('span', 'sp-view', '👁 ' + m.viewers) : (m.mine ? el('span', 'sp-view', '⭐ Senin maçın') : ''));
      const vs = el('div', 'sp-vs'); const a = el('div', 'sp-side blue'), b = el('div', 'sp-side red'); a.append(el('b', '', team(0)), el('small', '', '👑 ' + m.cr[0])); b.append(el('b', '', team(1)), el('small', '', '👑 ' + m.cr[1]));
      if (St.stab === 'replays') { if (m.w === 0) a.classList.add('win'); else if (m.w === 1) b.classList.add('win'); }
      vs.append(a, el('span', 'sp-x', 'VS'), b); c.append(top, vs);
      if (St.stab === 'live') { const bars = el('div', 'sp-bars'); for (const [i, cl] of [[0, 'blue'], [1, 'red']]) { const w = el('div', 'sp-bar ' + cl); const f = el('i'); f.style.width = Math.max(2, m.hp[i]) + '%'; w.append(f); bars.append(w); } c.append(el('div', 'msgt', 'Kule durumu'), bars); }
      const go = el('button', 'btn ' + (St.stab === 'live' ? 'red' : 'blue'), St.stab === 'live' ? '👁 İzle' : '▶ Tekrarı Oynat'); go.onclick = () => send(St.stab === 'live' ? 'spec:watch' : 'replay:watch', { id: m.id }); c.append(go); body.append(c);
    }
  }

  // ================= BİLDİRİM MERKEZİ =================
  function openNotifs() { if (!sock || !sock.connected) return toast('Bildirimler için sunucuya bağlı olmalısın'); sock.emit('notif:list'); modal(m => { m.classList.add('wide'); m.append(el('h3', '', '🔔 Bildirimler')); const l = el('div', 'nlist'); l.id = 'nModalList'; m.append(l);
    const row = el('div', 'row'), r = el('button', 'btn blue', 'Tümünü okundu say'), c = el('button', 'btn dark', 'Temizle'), x = el('button', 'btn dark', 'Kapat'); r.onclick = () => sock.emit('notif:read', {}); c.onclick = () => sock.emit('notif:clear'); x.onclick = closeModal; row.append(r, c, x); m.append(row); renderNotifs(); }); }
  function renderNotifs() {
    const l = $('#nModalList'); if (!l) return; l.replaceChildren(); if (!St.notifs.length) l.append(el('div', 'msgt', 'Hiç bildirimin yok.'));
    for (const n of St.notifs) { const r = el('div', 'nitem' + (n.read ? '' : ' unread')); r.append(el('span', 'nico', NICON[n.type] || '🔔')); const t = el('div', 'ntext'); t.append(el('div', '', n.text), el('small', '', ago(n.ts))); r.append(t);
      if (n.type === 'clan_invite' && !n.done) { const a = el('button', 'mini', 'Kabul'), d = el('button', 'mini red', 'Reddet'); a.onclick = () => sock.emit('notif:act', { id: n.id, ok: true }); d.onclick = () => sock.emit('notif:act', { id: n.id, ok: false }); r.append(a, d); }
      else if (!n.read) { const k = el('button', 'mini', '✓'); k.title = 'Okundu'; k.onclick = () => sock.emit('notif:read', { id: n.id }); r.append(k); }
      l.append(r); }
  }

  // ================= KLAN =================
  function showClan() { if (sock && sock.connected) { send('clan:get'); if (!St.clan) send('clan:list'); } renderClan(); }
  function renderClan() {
    const p = $('#pClan'); if (!p || !clanVisible()) return; p.classList.add('clanp');
    if (!sock || !sock.connected) { p.replaceChildren(el('div', 'msgt', 'Klan için sunucuya bağlı olmalısın.')); return; }
    if (!St.clan) return renderClanList(p);
    const c = St.clan, perms = c.perms || {}; p.replaceChildren(); St.chat = null;
    // başlık kartı
    const hd = el('div', 'c-head'); const bd = el('div', 'avt big'); bd.textContent = c.name[0].toUpperCase(); bd.style.background = CF.BADGE[c.badge % 8];
    const info = el('div', 'c-info'); info.append(el('h3', '', c.name), el('div', 'msgt', c.desc || 'Açıklama yok'), el('div', 'msgt', (c.policy === 'open' ? '🔓 Herkese açık' : c.policy === 'request' ? '📝 Başvuru ile' : '🔒 Yalnızca davetle') + ' · min ' + c.minTr + ' kupa · Senin rütben: ' + ICON[c.myRole] + ' ' + c.myRole));
    hd.append(bd, info); p.append(hd);
    const stats = el('div', 'c-stats'); for (const [i, v, l] of [['⭐', 'Sv ' + c.lvl, 'Seviye'], ['🏆', c.tr, 'Klan kupası'], ['🥇', c.wins, 'Toplam zafer'], ['👥', c.count + '/30', 'Üye']]) { const s = el('div', 'c-stat'); s.append(el('span', '', i), el('b', '', String(v)), el('small', '', l)); stats.append(s); } p.append(stats);
    const act = (c.ann ? [el('div', 'c-ann', '📢 ' + c.ann.text + '  — ' + c.ann.by)] : []); if (act.length) p.append(act[0]);
    const tabs = el('div', 'tabs c-tabs'); for (const [k, n] of [['chat', '💬 Sohbet'], ['members', '👥 Üyeler'], ['history', '📜 Terfi Geçmişi'], ['manage', '⚙️ Yönetim' + (c.requests && c.requests.length ? ' (' + c.requests.length + ')' : '')]]) { const b = el('button', St.ctab === k ? 'on' : '', n); b.onclick = () => { St.ctab = k; renderClan(); }; tabs.append(b); } p.append(tabs);
    const body = el('div', 'c-body'); p.append(body);
    if (St.ctab === 'chat') chatTab(body, c, perms); else if (St.ctab === 'members') membersTab(body, c); else if (St.ctab === 'history') historyTab(body, c); else manageTab(body, c, perms);
  }
  function renderClanList(p) {
    p.replaceChildren(); const top = el('div', 'row'), mk = el('button', 'btn green', '🏰 Klan Kur'); mk.onclick = createClanModal; top.append(mk); p.append(top, el('div', 'msgt', 'Katılabileceğin klanlar (kupa sırasına göre):'));
    if (!St.clans.length) p.append(el('div', 'msgt', 'Henüz klan yok. İlk klanı sen kur!'));
    for (const c of St.clans) { const r = el('div', 'item'), b = el('div', 'avt', c.name[0].toUpperCase()); b.style.background = CF.BADGE[c.badge % 8]; const t = el('div'); t.style.flex = '1'; t.append(el('b', '', c.name), el('div', 'msgt', c.count + ' üye · Sv ' + c.lvl + ' · 🏆' + c.tr + ' · min ' + c.minTr + (c.policy === 'request' ? ' · 📝 başvuru' : c.policy === 'closed' ? ' · 🔒 davetle' : ''))); r.append(b, t);
      const j = el('button', 'mini', c.policy === 'request' ? 'Başvur' : 'Katıl'); j.disabled = c.policy === 'closed'; j.onclick = () => send('clan:join', { id: c.id }); r.append(j); p.append(r); }
  }
  function createClanModal() { let bi = 0; modal(m => { m.append(el('h3', '', '🏰 Klan Kur')); const n = el('input'), d = el('input'), t = el('input'); n.placeholder = 'Klan adı (3-16)'; n.maxLength = 16; d.placeholder = 'Açıklama'; d.maxLength = 80; t.placeholder = 'Kupa gereksinimi (0)'; t.type = 'number'; t.min = 0;
    const pol = el('select'); for (const [v, l] of [['open', '🔓 Herkese açık'], ['request', '📝 Başvuru ile'], ['closed', '🔒 Yalnızca davetle']]) { const o = el('option', '', l); o.value = v; pol.append(o); } m.append(n, d, t, pol);
    const sw = el('div', 'row'); CF.BADGE.forEach((c, i) => { const b = el('button', 'badge'); b.style.background = c; b.style.opacity = i ? .5 : 1; b.onclick = () => { bi = i;[...sw.children].forEach((x, j) => x.style.opacity = j === i ? 1 : .5); }; sw.append(b); }); m.append(el('div', 'msgt', 'Rozet seç'), sw);
    const row = el('div', 'row'), ok = el('button', 'btn green', 'Kur'), no = el('button', 'btn dark', 'Vazgeç'); no.onclick = closeModal; ok.onclick = () => { if (send('clan:create', { name: n.value, desc: d.value, badge: bi, minTr: +t.value || 0, policy: pol.value })) closeModal(); }; row.append(ok, no); m.append(row); }); }

  // --- sohbet ---
  function chatTab(body, c, perms) {
    if (c.pinned) { const pn = el('div', 'c-pin', '📌 ' + c.pinned.name + ': ' + c.pinned.text); if (c.myRole === 'Lider' || c.myRole === 'Eş Lider') { const u = el('button', 'mini', '✕'); u.onclick = () => send('clan:pin', {}); pn.append(u); } body.append(pn); }
    const box = el('div', 'chat'); St.chat = box; if (c.hasMore) { const mo = el('button', 'mini more', '⬆ Eski mesajlar'); mo.onclick = () => send('clan:history', { before: c.msgs[0] && c.msgs[0].id }); box.append(mo); }
    for (const m of c.msgs) addMsg(m); body.append(box); box.scrollTop = box.scrollHeight;
    if (!perms.chat) { body.append(el('div', 'msgt c-note', '🌱 Yeni Üyeler sohbeti okuyabilir ama yazamaz. Bir Kıdemli seni "Üye" yapınca yazabilirsin.')); }
    else { const ci = el('div', 'chatin'), inp = el('input'), em = el('button', 'btn dark emo', '😀'), sb = el('button', 'btn green', 'Gönder'); inp.placeholder = 'Mesaj yaz…  (@isim ile etiketle)'; inp.maxLength = 200; inp.id = 'chatInp';
      const grid = el('div', 'emogrid hidden'); for (const e of EMOJIS) { const b = el('button', '', e); b.onclick = () => { inp.value += e; inp.focus(); }; grid.append(b); }
      em.onclick = () => grid.classList.toggle('hidden'); const go = () => { if (inp.value.trim()) { send('clan:say', { text: inp.value }); inp.value = ''; } }; sb.onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') go(); }; ci.append(em, inp, sb); body.append(grid, ci); }
    const mr = el('div', 'row c-match'), m1 = el('button', 'btn blue', '⚔️ 1v1 Maç İsteği'), m2 = el('button', 'btn red', '🛡️ 2v2 Maç İsteği'); m1.onclick = () => send('clan:match', CF.info({ mode: '1v1' })); m2.onclick = () => send('clan:match', CF.info({ mode: '2v2' })); mr.append(m1, m2); body.append(mr);
  }
  function addMsg(m, scroll) {
    const box = St.chat; if (!box) return; const c = St.clan, myPid = CF.getP().pid; let d;
    if (m.t === 'sys') d = el('div', 'msg sys', m.text);
    else if (m.t === 'match') { d = el('div', 'mc'); d.dataset.code = m.code; d.dataset.need = m.need; d.dataset.host = m.pid; const b = el('b', ''); b.dataset.base = m.name + (m.mode === '2v2' ? ' · 2v2' : ' · 1v1') + ' Maç İsteği'; d.append(b); const j = el('button', 'btn green', 'Katıl'); j.onclick = () => send('join', CF.info({ code: m.code })); d.append(j); matchCard(d, m.have, m.open); }
    else {
      const mine = m.pid === myPid; d = el('div', 'bub' + (mine ? ' mine' : '') + (m.del ? ' del' : '')); d.dataset.id = m.id; d.append(avatar(m.av, m.name, 'sm'));
      const col = el('div', 'bub-col'), hd = el('div', 'bub-hd'), nm = el('b', '', m.name); nm.onclick = () => { const i = $('#chatInp'); if (i) { i.value += '@' + m.name + ' '; i.focus(); } };
      hd.append(el('span', 'rico', ICON[m.role] || ''), nm, el('span', 'rtxt', m.role), el('small', '', '🏆' + m.tr + ' · ' + fmtTime(m.ts))); col.append(hd);
      const tx = el('div', 'bub-text'); const mention = !m.del && new RegExp('@' + CF.getP().name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(m.text); if (mention) d.classList.add('ment'); tx.textContent = m.text; col.append(tx); d.append(col);
      if (!m.del) { const mo = el('button', 'mini bub-mo', '⋯'); mo.onclick = () => msgMenu(m); d.append(mo); }
    }
    box.append(d); if (scroll) box.scrollTop = box.scrollHeight;
  }
  function matchCard(c, have, open) { const b = c.querySelector('button'), t = c.querySelector('b'); t.textContent = t.dataset.base + ' — ' + have + '/' + c.dataset.need; if (b) { const me = c.dataset.host === CF.getP().pid; b.disabled = !open || me; b.textContent = open ? (me ? 'Bekleniyor' : 'Katıl') : 'Başladı/Kapandı'; } }
  function msgMenu(m) {
    const c = St.clan, A = rk(c.myRole), T = rk(m.role); modal(box => { box.append(el('h3', '', m.name), el('div', 'msgt', m.text));
      const add = (t, cls, f) => { const b = el('button', 'btn ' + cls, t); b.onclick = () => { closeModal(); f(); }; box.append(b); };
      if (m.pid !== CF.getP().pid) { add('💬 Etiketle', 'blue', () => { const i = $('#chatInp'); if (i) { i.value += '@' + m.name + ' '; i.focus(); } }); add('🚩 Rahatsız edici, bildir', 'dark', () => send('clan:report', { id: m.id })); }
      if (A >= 2 && (T < 0 || T <= A)) add('🗑️ Mesajı sil (moderasyon)', 'red', () => send('clan:del', { id: m.id }));
      if (A >= 3) add('📌 Sohbette sabitle', 'gold', () => send('clan:pin', { id: m.id }));
      const x = el('button', 'btn dark', 'Kapat'); x.onclick = closeModal; box.append(x); });
  }
  // --- üyeler ---
  function membersTab(body, c) {
    const A = rk(c.myRole);
    for (const m of c.members) { const r = el('div', 'item mem'); r.append(avatar(m.av, m.name), el('span', 'dot ' + m.st)); const t = el('div', 'mem-i'); t.append(el('b', '', ICON[m.role] + ' ' + m.name), el('small', '', m.role + ' · 🏆' + m.tr + ' · ' + (m.st === 'off' ? 'son aktif: ' + ago(m.seen) : m.st === 'match' ? 'maçta' : 'çevrimiçi'))); r.append(t);
      if (m.pid !== CF.getP().pid && A >= 2) { const b = el('button', 'mini', '⋯ Yönet'); b.onclick = () => memberMenu(m); r.append(b); } body.append(r); }
    const lv = el('button', 'btn dark', '🚪 Klandan Ayrıl'); lv.onclick = () => { if (confirm('Klandan ayrılmak istiyor musun?')) send('clan:leave'); }; body.append(lv);
  }
  function memberMenu(m) {
    const c = St.clan, A = rk(c.myRole), T = rk(m.role);
    const canRole = N => N !== T && (A === 4 ? true : A === 3 ? (T < 3 && N <= 2) : A === 2 ? (T === 0 && N === 1) : false);
    modal(box => { box.append(el('h3', '', ICON[m.role] + ' ' + m.name), el('div', 'msgt', 'Mevcut rütbe: ' + m.role)); let any = false;
      for (let N = 0; N < 4; N++) if (canRole(N)) { any = true; const b = el('button', 'btn ' + (N > T ? 'green' : 'dark'), (N > T ? '⬆ Terfi: ' : '⬇ Düşür: ') + ICON[RANKS[N]] + ' ' + RANKS[N]); b.onclick = () => { closeModal(); send('clan:role', { pid: m.pid, role: RANKS[N] }); }; box.append(b); }
      if (A === 4) { any = true; const b = el('button', 'btn gold', '👑 Liderliği devret'); b.onclick = () => { if (confirm(m.name + ' yeni lider olacak. Emin misin?')) { closeModal(); send('clan:transfer', { pid: m.pid }); } }; box.append(b); }
      if (A === 4 || (A === 3 && T < 3) || (A === 2 && T === 0)) { any = true; const b = el('button', 'btn red', '🚫 Klandan çıkar'); b.onclick = () => { if (confirm(m.name + ' klandan çıkarılsın mı?')) { closeModal(); send('clan:kick', { pid: m.pid }); } }; box.append(b); }
      if (!any) box.append(el('div', 'msgt', 'Bu üye üzerinde yetkin yok.')); const x = el('button', 'btn dark', 'Kapat'); x.onclick = closeModal; box.append(x); });
  }
  // --- geçmiş ---
  function historyTab(body, c) {
    if (!c.history.length) return body.append(el('div', 'msgt', 'Henüz kayıt yok.'));
    const T = { promote: '⬆', demote: '⬇', join: '➕', leave: '🚪', kick: '🚫', transfer: '👑', create: '🏰' };
    for (const h of c.history) { const r = el('div', 'item'); const txt = h.type === 'promote' ? h.target + ': ' + h.from + ' → ' + h.to + ' (terfi, ' + h.actor + ')' : h.type === 'demote' ? h.target + ': ' + h.from + ' → ' + h.to + ' (düşürüldü, ' + h.actor + ')' : h.type === 'join' ? h.target + ' katıldı' : h.type === 'leave' ? h.target + ' ayrıldı' : h.type === 'kick' ? h.target + ' çıkarıldı (' + h.actor + ')' : h.type === 'transfer' ? h.actor + ' → ' + h.target + ': liderlik devri' : h.actor + ' klanı kurdu';
      r.append(el('span', 'nico', T[h.type] || '•'), el('div', 'ntext', txt), el('small', '', fmtDay(h.ts) + ' ' + fmtTime(h.ts))); body.append(r); }
  }
  // --- yönetim ---
  function manageTab(body, c, perms) {
    if (c.requests && c.requests.length) { body.append(el('div', 'lbl', 'Katılma başvuruları'));
      for (const q of c.requests) { const r = el('div', 'item'); r.append(el('b', '', q.name), el('small', '', '🏆' + q.tr)); const a = el('button', 'mini', 'Kabul'), d = el('button', 'mini red', 'Reddet'); a.onclick = () => send('clan:req', { pid: q.pid, ok: true }); d.onclick = () => send('clan:req', { pid: q.pid, ok: false }); r.append(a, d); body.append(r); } }
    if (perms.invite) { body.append(el('div', 'lbl', 'Oyuncu davet et')); const row = el('div', 'row'), i = el('input'), b = el('button', 'btn blue', 'Davet Gönder'); i.placeholder = 'Kullanıcı adı'; i.maxLength = 14; b.onclick = () => { if (i.value.trim()) { send('clan:invite', { name: i.value.trim() }); i.value = ''; } }; row.append(i, b); body.append(row); }
    if (perms.announce) { body.append(el('div', 'lbl', 'Klan duyurusu')); const row = el('div', 'row'), i = el('input'), b = el('button', 'btn gold', '📢 Yayınla'); i.placeholder = 'Duyuru metni'; i.maxLength = 200; i.value = c.ann ? c.ann.text : ''; b.onclick = () => send('clan:announce', { text: i.value }); row.append(i, b); body.append(row); }
    if (perms.desc) { body.append(el('div', 'lbl', 'Klan açıklaması')); const row = el('div', 'row'), i = el('input'), b = el('button', 'btn green', 'Kaydet'); i.maxLength = 80; i.value = c.desc || ''; b.onclick = () => send('clan:settings', { desc: i.value }); row.append(i, b); body.append(row); }
    if (perms.settings) { body.append(el('div', 'lbl', 'Klan ayarları (yalnızca Lider)')); const row = el('div', 'row'), t = el('input'), pol = el('select'), b = el('button', 'btn green', 'Kaydet'); t.type = 'number'; t.min = 0; t.value = c.minTr; t.title = 'Minimum kupa';
      for (const [v, l] of [['open', '🔓 Herkese açık'], ['request', '📝 Başvuru ile'], ['closed', '🔒 Yalnızca davetle']]) { const o = el('option', '', l); o.value = v; pol.append(o); } pol.value = c.policy; b.onclick = () => send('clan:settings', { minTr: +t.value || 0, policy: pol.value }); row.append(t, pol, b); body.append(row); }
    if (perms.disband) { const b = el('button', 'btn red', '🗑️ Klanı Kapat'); b.onclick = () => { if (confirm('Klan kalıcı olarak kapatılacak ve tüm üyeler çıkarılacak. Emin misin?')) send('clan:disband'); }; body.append(b); }
    if (!perms.invite && !perms.announce) body.append(el('div', 'msgt', 'Yönetim araçları için Kıdemli veya üstü rütbe gerekir.'));
  }

  window.CFSocial = { attach, openLb, openSpec, openNotifs, showClan, renderClan, clearSpecTimer: () => clearInterval(openSpec.t) };
})();
