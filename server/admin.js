// Yönetici paneli (sunucu): oyuncu yönetimi, ban/ban kaldırma, kupa yönetimi, susturma, uyarı, itirazlar, kayıtlar.
// Her işlem: (1) sunucuda yetki kontrolü (şifre ile doğrulanmış oturum), (2) girdi doğrulama, (3) kalıcı kayıt (ModerationLogs / TrophyTransactions).
// Kayıt silme API'si YOKTUR: yönetici işlem geçmişi yalnızca eklenir.
module.exports = function createAdmin(ctx) {
  const { db, store, persist, byPid, online, sockOf, rid, soc, status } = ctx;
  const DUR = { '10m': 10 * 60e3, '1h': 3600e3, '24h': 86400e3, '7d': 7 * 86400e3, '30d': 30 * 86400e3, perm: null };
  const DURLABEL = { '10m': '10 dakika', '1h': '1 saat', '24h': '24 saat', '7d': '7 gün', '30d': '30 gün', perm: 'kalıcı' };
  const now = () => Date.now();
  class UE extends Error { } const ue = m => new UE(m);
  const str = (v, min, max, what) => { const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''; if (s.length < min || s.length > max) throw ue(what + ' ' + min + '-' + max + ' karakter olmalı'); return s; };
  const pidOf = v => { if (typeof v !== 'string' || !/^[a-f0-9]{4,24}$/.test(v)) throw ue('Geçersiz oyuncu ID'); const u = byPid(v); if (!u) throw ue('Oyuncu bulunamadı'); return u; };
  const intIn = (v, lo, hi, what) => { const n = typeof v === 'number' ? v : (typeof v === 'string' && /^\d{1,9}$/.test(v.trim()) ? +v : NaN); if (!Number.isInteger(n) || n < lo || n > hi) throw ue(what + ' ' + lo + '-' + hi + ' arasında tam sayı olmalı'); return n; };

  // ---- kayıt ----
  function log(adm, target, action, details, category) {
    return store.append('moderation', { adminId: adm ? adm.pid : 'sistem', adminName: adm ? adm.name : 'Sistem', targetId: target ? target.pid : null, targetName: target ? target.name : null, action, details: String(details || '').slice(0, 300), category: category || 'moderation', createdAt: now() });
  }
  // ---- ban ----
  function expire(b, u) { b.status = 'expired'; if (u && u.banId === b.id) u.banId = null; persist(); log(null, u, 'ban_expired', 'Ban süresi doldu. Sebep: ' + b.reason); if (u) soc.notify(u, 'ban', 'Banın sona erdi. Tekrar oyuna girebilirsin.'); }
  function activeBan(u) { const b = u && u.banId && db.bans[u.banId]; if (!b || b.status !== 'active') return null; if (b.endsAt && b.endsAt <= now()) { expire(b, u); return null; } return b; }
  function expireBans() { let n = 0; for (const b of Object.values(db.bans)) if (b.status === 'active' && b.endsAt && b.endsAt <= now()) { expire(b, byPid(b.pid)); n++; } return n; }
  function bannedPayload(b) { const ap = Object.values(db.appeals).find(a => a.banId === b.id); return { reason: b.reason, type: b.type, until: b.endsAt, startedAt: b.startedAt, appeal: ap ? { status: ap.status, note: ap.note || null } : null, canAppeal: !ap }; }
  function kick(u, ev, data) { const s = sockOf(u); if (!s) return; ctx.releaseSocket(s); s.emit(ev, data); s.disconnect(true); }
  async function ban(adm, t, dur, reason, confirm) {
    if (confirm !== true) throw ue('İşlem onaylanmadı'); if (!(dur in DUR)) throw ue('Geçersiz ban süresi'); reason = str(reason, 3, 200, 'Ban sebebi');
    if (activeBan(t)) throw ue('Oyuncu zaten banlı'); const b = { id: rid(6), pid: t.pid, uid: t.id, name: t.name, reason, type: dur === 'perm' ? 'permanent' : 'temporary', startedAt: now(), endsAt: DUR[dur] ? now() + DUR[dur] : null, by: { pid: adm.pid, name: adm.name }, status: 'active' };
    db.bans[b.id] = b; t.banId = b.id; persist(); log(adm, t, 'ban', DURLABEL[dur] + ' ban. Sebep: ' + reason);
    soc.notify(t, 'ban', 'Hesabın ' + DURLABEL[dur] + ' süreyle banlandı. Sebep: ' + reason); kick(t, 'banned', bannedPayload(b)); await store.flushNow(); return b;
  }
  async function unban(adm, t, reason) { const b = activeBan(t); if (!b) throw ue('Oyuncu banlı değil'); reason = str(reason, 3, 200, 'Ban kaldırma sebebi'); b.status = 'revoked'; b.revokedAt = now(); b.revokedBy = adm.name; b.revokeReason = reason; t.banId = null;
    persist(); log(adm, t, 'unban', 'Ban kaldırıldı. Sebep: ' + reason); soc.notify(t, 'ban', 'Banın kaldırıldı. Tekrar oyuna girebilirsin.'); for (const s of (ctx.bannedSocks && ctx.bannedSocks.get(t.id)) || []) s.emit('unbanned'); await store.flushNow(); return b; }
  // ---- susturma / uyarı ----
  function isMuted(u) { const m = u && u.mute; if (!m) return false; if (m.until && m.until <= now()) { u.mute = null; persist(); return false; } return true; }
  async function mute(adm, t, dur, reason) { if (!(dur in DUR)) throw ue('Geçersiz süre'); reason = str(reason, 3, 200, 'Sebep'); t.mute = { until: DUR[dur] ? now() + DUR[dur] : null, reason, by: adm.name, at: now() }; persist(); log(adm, t, 'mute', DURLABEL[dur] + ' susturma (sohbet/emoji kapalı). Sebep: ' + reason);
    soc.notify(t, 'warn', 'Sohbet erişimin ' + DURLABEL[dur] + ' kapatıldı. Sebep: ' + reason); await store.flushNow(); }
  async function unmute(adm, t, reason) { if (!isMuted(t)) throw ue('Oyuncu susturulmamış'); reason = str(reason, 3, 200, 'Sebep'); t.mute = null; persist(); log(adm, t, 'unmute', 'Susturma kaldırıldı. Sebep: ' + reason); soc.notify(t, 'warn', 'Susturman kaldırıldı.'); await store.flushNow(); }
  async function warn(adm, t, text) { text = str(text, 3, 300, 'Uyarı metni'); t.warnings = t.warnings || []; const w = { id: rid(4), ts: now(), by: adm.name, text }; t.warnings.unshift(w); if (t.warnings.length > 30) t.warnings.length = 30; persist(); log(adm, t, 'warn', text);
    soc.notify(t, 'warn', 'Yönetici uyarısı: ' + text); const s = sockOf(t); if (s) s.emit('warn', { text, ts: w.ts }); await store.flushNow(); return w; }
  // ---- kupa yönetimi ----
  async function trophy(adm, t, mode, amount, reason) {
    if (!['add', 'remove', 'set'].includes(mode)) throw ue('Geçersiz işlem'); reason = str(reason, 3, 200, 'Sebep'); const n = intIn(amount, mode === 'set' ? 0 : 1, 1000000, 'Kupa miktarı'); const before = t.tr; let after;
    after = mode === 'add' ? before + n : mode === 'remove' ? Math.max(0, before - n) : n; if (after > 10000000) throw ue('Kupa üst sınırı aşıldı'); const delta = after - before; t.tr = after; persist();
    store.append('trophy', { userId: t.pid, userName: t.name, before, delta, after, reason, mode, adminId: adm.pid, adminName: adm.name, createdAt: now() });
    log(adm, t, 'trophy_' + mode, before + ' → ' + after + ' (' + (delta >= 0 ? '+' : '') + delta + '). Sebep: ' + reason, 'trophy'); ctx.sendMe(t);
    soc.notify(t, 'admin', 'Kupa sayın bir yönetici tarafından güncellendi: ' + before + ' → ' + after); soc.afterMatch(t); await store.flushNow(); return { before, delta, after }; }
  // ---- itirazlar ----
  function submitAppeal(u, text) { const b = activeBan(u); if (!b) throw ue('Aktif banın yok'); text = str(text, 10, 500, 'İtiraz metni'); if (Object.values(db.appeals).some(a => a.banId === b.id)) throw ue('Bu ban için zaten itiraz gönderdin');
    const a = { id: rid(5), banId: b.id, pid: u.pid, name: u.name, text, ts: now(), status: 'open' }; db.appeals[a.id] = a; persist(); log(null, u, 'appeal', 'Ban itirazı gönderildi: ' + text.slice(0, 120));
    for (const s of online.values()) if (ctx.isAdmin(s)) s.emit('adm:note', { type: 'appeal', text: u.name + ' ban itirazı gönderdi' }); return a; }
  async function decideAppeal(adm, id, accept, note) { const a = db.appeals[String(id)]; if (!a || a.status !== 'open') throw ue('İtiraz bulunamadı veya karara bağlanmış'); note = str(note || (accept ? 'Kabul edildi' : 'Reddedildi'), 3, 200, 'Not'); const t = byPid(a.pid);
    a.status = accept ? 'accepted' : 'rejected'; a.note = note; a.decidedBy = adm.name; a.decidedAt = now(); persist(); log(adm, t, accept ? 'appeal_accept' : 'appeal_reject', note);
    if (accept && t && activeBan(t)) await unban(adm, t, 'İtiraz kabul edildi: ' + note); else await store.flushNow(); if (t && !accept) soc.notify(t, 'ban', 'Ban itirazın reddedildi: ' + note); return a; }

  // ---- görünümler ----
  const row = u => ({ pid: u.pid, name: u.name, tr: u.tr, win: u.win || 0, losses: Math.max(0, (u.games || 0) - (u.win || 0)), games: u.games || 0, seen: u.seen || 0, st: status(u), banned: !!activeBan(u), muted: isMuted(u), clan: u.clan && db.clans[u.clan] ? db.clans[u.clan].name : null, created: u.created || null });
  const banRow = b => ({ id: b.id, pid: b.pid, name: b.name, reason: b.reason, type: b.type, startedAt: b.startedAt, endsAt: b.endsAt, by: b.by.name, status: b.status, revokedAt: b.revokedAt || null, revokedBy: b.revokedBy || null, revokeReason: b.revokeReason || null });
  async function overview() { const users = Object.values(db.users), day = now() - 864e5; let matches = [];
    try { matches = await store.list('matches', {}, 500); } catch (e) { /* kayıt okunamadı */ }
    return { players: users.length, online: online.size, banned: users.filter(u => activeBan(u)).length, muted: users.filter(isMuted).length, newToday: users.filter(u => (u.created || 0) > day).length, matches24h: matches.filter(m => m.createdAt > day).length, rooms: ctx.rooms.size, appealsOpen: Object.values(db.appeals).filter(a => a.status === 'open').length, clans: Object.keys(db.clans).length, storage: store.kind }; }
  async function profile(u) { const [tl, ml, mt] = await Promise.all([store.list('trophy', { userId: u.pid }, 15), store.list('moderation', { targetId: u.pid }, 25), store.list('matches', { playerPids: u.pid }, 10)]);
    const ab = activeBan(u); return Object.assign(row(u), { ban: ab ? banRow(ab) : null, bans: Object.values(db.bans).filter(b => b.pid === u.pid).sort((a, b) => b.startedAt - a.startedAt).map(banRow), mute: isMuted(u) ? { until: u.mute.until, reason: u.mute.reason, by: u.mute.by } : null,
      warnings: (u.warnings || []).slice(0, 10), trophyLog: tl, modLog: ml, matches: mt.map(m => ({ matchId: m.matchId, mode: m.mode, createdAt: m.createdAt, result: m.result, winnerTeam: m.winnerTeam, crowns: m.crowns, players: m.players })), appeals: Object.values(db.appeals).filter(a => a.pid === u.pid).sort((a, b) => b.ts - a.ts), friends: (u.friends || []).length }); }

  function attach(sock) {
    sock.on('adm', async d => {
      const reply = (ok, data) => sock.emit('adm:res', { rid: d && typeof d.rid === 'number' ? d.rid : null, op: d && d.op, ok, [ok ? 'data' : 'error']: data });
      try {
        if (!d || typeof d !== 'object' || typeof d.op !== 'string') return reply(false, 'Geçersiz istek'); if (!ctx.isAdmin(sock)) return reply(false, 'Yetkisiz işlem'); const adm = ctx.me(sock); if (!adm) return reply(false, 'Oturum yok');
        switch (d.op) {
          case 'overview': return reply(true, await overview());
          case 'players': { const q = String(d.q || '').trim().toLowerCase().slice(0, 30), f = d.filter, per = 20; let l = Object.values(db.users); if (q) l = l.filter(u => u.nl.includes(q) || u.pid.startsWith(q));
            if (f === 'online') l = l.filter(u => online.has(u.pid)); else if (f === 'banned') l = l.filter(u => activeBan(u)); else if (f === 'muted') l = l.filter(isMuted); l.sort((a, b) => b.tr - a.tr || a.nl.localeCompare(b.nl)); const page = Math.max(0, d.page | 0);
            return reply(true, { total: l.length, page, per, rows: l.slice(page * per, page * per + per).map(row) }); }
          case 'player': return reply(true, await profile(pidOf(d.pid)));
          case 'ban': { const t = pidOf(d.pid); const b = await ban(adm, t, d.dur, d.reason, d.confirm); return reply(true, banRow(b)); }
          case 'unban': { await unban(adm, pidOf(d.pid), d.reason); return reply(true, {}); }
          case 'banned': return reply(true, { active: Object.values(db.bans).filter(b => b.status === 'active' && (!b.endsAt || b.endsAt > now())).sort((a, b) => b.startedAt - a.startedAt).map(banRow), history: Object.values(db.bans).filter(b => b.status !== 'active').sort((a, b) => (b.revokedAt || b.endsAt || 0) - (a.revokedAt || a.endsAt || 0)).slice(0, 50).map(banRow) });
          case 'trophy': return reply(true, await trophy(adm, pidOf(d.pid), d.mode, d.amount, d.reason));
          case 'trophylog': return reply(true, await store.list('trophy', d.pid ? { userId: pidOf(d.pid).pid } : {}, 100));
          case 'mute': await mute(adm, pidOf(d.pid), d.dur, d.reason); return reply(true, {});
          case 'unmute': await unmute(adm, pidOf(d.pid), d.reason); return reply(true, {});
          case 'warn': return reply(true, await warn(adm, pidOf(d.pid), d.text));
          case 'warnings': return reply(true, await store.list('moderation', { action: 'warn' }, 100));
          case 'logs': { const cat = d.category; const f = {}; if (['moderation', 'trophy', 'admin'].includes(cat)) f.category = cat; if (d.pid) f.targetId = pidOf(d.pid).pid; return reply(true, await store.list('moderation', f, 150)); }
          case 'appeals': return reply(true, Object.values(db.appeals).sort((a, b) => b.ts - a.ts).slice(0, 100));
          case 'appeal': return reply(true, await decideAppeal(adm, d.id, d.accept === true, d.note));
          default: return reply(false, 'Bilinmeyen işlem');
        }
      } catch (e) { if (e instanceof UE) return reply(false, e.message); console.error('[adm]', e); return reply(false, 'Sunucu hatası'); }
    });
    sock.on('appeal:submit', d => { const uid = sock.data.bannedUid, u = uid && db.users[uid]; if (!u) return; if (Date.now() - (sock.data.apT || 0) < 3000) return;
      try { submitAppeal(u, d && d.text); sock.data.apT = Date.now(); sock.emit('appeal:ok', bannedPayload(activeBan(u))); } catch (e) { sock.emit('err', e instanceof UE ? e.message : 'Hata'); } });
  }
  return { attach, log, activeBan, expireBans, isMuted, bannedPayload, ban, unban, overview, trophy, submitAppeal };
};
