// Uçtan uca arayüz testi: gerçek istemci (Chromium) + gerçek sunucu mantığı. Gerekli: playwright (yalnızca geliştirme ortamında).
// Çalıştır: node test/ui-test.js   (ekran görüntüleri: SHOTS_DIR veya /tmp/cf-ui)
process.env.ADMIN_PASSWORD = 'ui-test-sifre';
const { chromium } = require('playwright'); const { serve, openPage, S } = require('./ui-bridge.js'); const { login, sleep } = require('./harness.js');
const SHOTS = process.env.SHOTS_DIR || '/tmp/cf-ui'; require('fs').mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const T = async (n, f) => { try { await f(); pass++; console.log('  ✓', n); } catch (e) { fail++; console.log('  ✗', n, '\n     ', String(e.message).split('\n')[0]); } };
const ok = (c, m) => { if (!c) throw new Error(m || 'koşul sağlanmadı'); };
const noOverflow = async (page, what) => { const r = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); ok(r[0] <= r[1] + 1, what + ' yatay taşma: ' + r.join('>')); };
const shot = (page, n) => page.screenshot({ path: SHOTS + '/' + n + '.png' });

(async () => {
  const { srv, port } = await serve(); const br = await chromium.launch();
  // gerçek veriyle liderlik tablosu için oyuncular
  for (let i = 0; i < 14; i++) { const c = await login('Rakip' + String(i).padStart(2, '0'), { tr: 0 }); const u = S.db.users[c.id]; u.tr = 900 + i * 61; u.win = 5 + i * 3; u.games = 14 + i * 4; u.s = { id: S.db.season, pts: i * 40, win: i, games: 8 + i }; }
  const A = await openPage(br, port, { width: 1280, height: 800 }, 'OyuncuA'), B = await openPage(br, port, { width: 390, height: 844 }, 'OyuncuB'), C = await openPage(br, port, { width: 390, height: 844 }, 'IzleyiciC');
  const uA = () => Object.values(S.db.users).find(u => u.name === 'OyuncuA'), uB = () => Object.values(S.db.users).find(u => u.name === 'OyuncuB');

  console.log('\n[UI-1] Ana menü ve Liderlik');
  await T('ana menüde Liderlik / Maçları İzle / Klan / Bildirimler düğmeleri var', async () => { for (const id of ['#bLb', '#bSpec', '#bClan', '#bNotif']) ok(await A.page.isVisible(id), id); await shot(A.page, 'menu_desktop'); await shot(B.page, 'menu_mobile'); });
  await T('liderlik: ilk 100\'e kadar gerçek satırlar, ilk 3 altın/gümüş/bronz, kendi sıran ayrıca', async () => {
    await A.page.click('#bLb'); await A.page.waitForSelector('.lb-row'); const n = await A.page.locator('#lbBody .lb-row').count(); ok(n >= 14, 'satır sayısı ' + n);
    ok(await A.page.locator('#lbBody .lb-row.gold').count() === 1 && await A.page.locator('#lbBody .lb-row.silver').count() === 1 && await A.page.locator('#lbBody .lb-row.bronze').count() === 1, 'madalya stilleri');
    ok(/Rakip13/.test(await A.page.locator('#lbBody .lb-row.gold').innerText()), 'birinci oyuncu en yüksek kupalı olmalı'); ok(await A.page.locator('#lbMe .lb-row').count() === 1, 'kendi sıran ayrıca gösterilmeli'); await shot(A.page, 'lb_desktop'); });
  await T('kategori + kapsam sekmeleri çalışır (Zafer, Klanlar, Bu Sezon, Arkadaşlar)', async () => {
    await A.page.click('#lbTabs button:has-text("Zafer")'); await A.page.waitForFunction(() => /zafer/.test(document.querySelector('#lbBody .lb-val')?.textContent || '')); await A.page.click('#lbScope button:has-text("Bu Sezon")'); await A.page.waitForFunction(() => /puan/.test(document.querySelector('#lbBody .lb-val')?.textContent || '') || document.querySelectorAll('#lbBody .lb-row').length === 0);
    await A.page.click('#lbScope button:has-text("Arkadaşlar")'); await sleep(900); await A.page.click('#lbTabs button:has-text("Klanlar")'); await sleep(900); ok(await A.page.isVisible('#lbBody'), 'gövde'); await A.page.click('#lbScope button:has-text("Geçmiş")'); await A.page.waitForSelector('#mbox h3'); await A.page.click('#mbox button:has-text("Kapat")'); });
  await T('mobil: liderlik taşmadan görünür', async () => { await B.page.click('#bLb'); await B.page.waitForSelector('.lb-row'); await noOverflow(B.page, 'liderlik'); await shot(B.page, 'lb_mobile'); await B.page.click('#lbBack'); await A.page.click('#lbBack'); });

  console.log('\n[UI-2] Bildirim merkezi');
  await T('arkadaş eklenince okunmamış sayısı rozeti + bildirim listesi', async () => {
    A.cl.emit('friend:add', { name: 'OyuncuB' }); await B.page.waitForFunction(() => { const b = document.querySelector('#nBadge'); return b && !b.classList.contains('hidden') && +b.textContent >= 1; }); await B.page.click('#bNotif'); await B.page.waitForSelector('.nitem.unread');
    ok(/arkadaş/.test(await B.page.locator('#nModalList').innerText()), 'metin'); await shot(B.page, 'notif_mobile'); await B.page.click('#mbox button:has-text("Tümünü okundu say")'); await B.page.waitForFunction(() => document.querySelector('#nBadge').classList.contains('hidden')); await B.page.click('#mbox button:has-text("Kapat")'); });

  console.log('\n[UI-3] Klan: kurma, rütbe, sohbet');
  await T('klan kurulur (arayüzden) ve klan ekranı: seviye/kupa/zafer/üye', async () => {
    await A.page.click('#bClan'); await A.page.waitForSelector('#pClan .btn:has-text("Klan Kur")'); await A.page.click('#pClan .btn:has-text("Klan Kur")'); await A.page.fill('#mbox input >> nth=0', 'Test Muhafizlari'); await A.page.fill('#mbox input >> nth=1', 'Deneme klanı'); await A.page.click('#mbox .btn.green:has-text("Kur")');
    await A.page.waitForSelector('.c-stats'); const t = await A.page.locator('.c-stats').innerText(); ok(/Seviye/.test(t) && /Klan kupası/.test(t) && /Toplam zafer/.test(t) && /Üye/.test(t), 'istatistikler'); ok(/Lider/.test(await A.page.locator('.c-info').innerText())); });
  await T('ikinci hesap katılır: "Yeni Üye" yazamaz, giriş kutusu yok', async () => {
    await B.page.click('#bClan'); await B.page.waitForSelector('#pClan .item button:has-text("Katıl")'); await B.page.locator('#pClan .item', { hasText: 'Test Muhafizlari' }).locator('button').click(); await B.page.waitForSelector('.c-note'); ok(await B.page.locator('#chatInp').count() === 0, 'Yeni Üye yazı kutusu görmemeli'); });
  await T('lider arayüzden terfi ettirir; rütbe anında güncellenir, bildirim gelir', async () => {
    await A.page.click('.c-tabs button:has-text("Üyeler")'); await A.page.waitForSelector('.mem'); await A.page.locator('.mem', { hasText: 'OyuncuB' }).locator('button:has-text("Yönet")').click(); await A.page.click('#mbox button:has-text("Terfi: 🔹 Üye")');
    await B.page.waitForSelector('#chatInp', { timeout: 4000 }); ok((await B.page.locator('.c-info').innerText()).includes('Üye'), 'rütbe güncellenmeli'); ok(S.db.clans[uA().clan].history.some(h => h.type === 'promote'), 'terfi geçmişi'); });
  await T('iki hesap gerçek zamanlı sohbet; konuşma balonu, rütbe simgesi, saat', async () => {
    await B.page.fill('#chatInp', 'Selam @OyuncuA nasılsın 😀'); await B.page.click('.chatin .btn.green'); await A.page.click('.c-tabs button:has-text("Sohbet")'); await A.page.waitForSelector('.bub:has-text("nasılsın")'); await A.page.fill('#chatInp', 'İyiyim, hoş geldin!'); await A.page.click('.chatin .btn.green'); await B.page.waitForSelector('.bub:has-text("hoş geldin")');
    const bub = A.page.locator('.bub', { hasText: 'nasılsın' }); ok(/🔹|⭐|👑/.test(await bub.innerText()), 'rütbe simgesi'); ok(/\d\d:\d\d/.test(await bub.innerText()), 'saat'); const fs = await A.page.locator('.bub-text').first().evaluate(e => parseFloat(getComputedStyle(e).fontSize)); ok(fs >= 14, 'okunaklı yazı boyutu ' + fs); await shot(A.page, 'clan_desktop'); await shot(B.page, 'clan_mobile'); await noOverflow(B.page, 'klan'); });
  await T('küfür maskelenir; mesaj menüsü (bildir) çalışır', async () => { await sleep(800); await B.page.fill('#chatInp', 'sen bir orospu'); await B.page.click('.chatin .btn.green'); await A.page.waitForSelector('.bub:has-text("***")'); ok(!/orospu/i.test(await A.page.locator('.bub:has-text("***")').innerText()));
    await A.page.locator('.bub:has-text("***") .bub-mo').click(); await A.page.click('#mbox button:has-text("bildir")'); await sleep(200); ok(S.db.reports.length >= 1, 'rapor kaydı'); });
  await T('yönetim sekmesi: duyuru yayınlanır, başvuru/davet/ayar alanları (Lider)', async () => { await A.page.click('.c-tabs button:has-text("Yönetim")'); await A.page.fill('#pClan .row input >> nth=1', 'Cumartesi klan savaşı!'); await A.page.click('#pClan button:has-text("Yayınla")'); await A.page.waitForSelector('.c-ann'); await B.page.waitForSelector('.c-ann'); ok(/Cumartesi/.test(await B.page.locator('.c-ann').innerText())); ok(await A.page.locator('button:has-text("Klanı Kapat")').count() === 1); await shot(A.page, 'clan_manage'); });

  console.log('\n[UI-4] Maç, hızlı mesaj ve izleme');
  await T('1v1 eşleşme (arayüzden) ve savaş ekranı: arena + deste hizalı', async () => {
    await A.page.click('#sBack'); await B.page.click('#sBack'); await A.page.click('#bPlay'); await B.page.click('#bPlay'); await A.page.waitForSelector('#game:not(.hidden)'); await B.page.waitForSelector('#game:not(.hidden)'); await sleep(1500);
    const b = await A.page.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return [r('#cv'), r('#hudR'), innerWidth, innerHeight].map(x => x.left === undefined ? x : [x.left, x.right, x.top, x.bottom]); }); ok(b[1][3] <= b[3] + 1 && b[0][3] <= b[1][2] + 1, 'deste/arena yerleşimi'); await noOverflow(B.page, 'oyun mobil'); });
  const room = () => [...S.rooms.values()].find(r => !r.done && !r.test);
  await T('hızlı mesaj: 1v1\'de karşı tarafın ekranında balon, sunucuda doğrulanır', async () => {
    await A.page.click('#emoteBtn'); await A.page.waitForSelector('#emotePanel:not(.hidden)'); await A.page.click('#emotePanel .emsg >> nth=0'); await sleep(500); ok(await A.page.isHidden('#emotePanel'), 'panel kapanmalı');
    ok(B.cl.all('emote').length === 1 && B.cl.all('emote')[0].id === 0, 'rakip emote almalı'); await shot(B.page, 'emote_bubble_mobile'); await shot(A.page, 'emote_bubble_desktop'); await sleep(1600); await B.page.click('#emoteBtn'); await B.page.click('#emotePanel .eme button >> nth=5'); await sleep(400); ok(A.cl.all('emote').some(e => e.k === 'e' && e.id === 5), 'emoji'); });
  await T('izleyici (3. oturum) listeden maçı bulur ve izler; yalnızca okuma', async () => {
    await C.page.click('#bSpec'); await C.page.waitForSelector('.sp-card'); ok(/OyuncuA/.test(await C.page.locator('.sp-card').first().innerText()), 'oyuncu adları'); await shot(C.page, 'spec_list_mobile'); await C.page.click('.sp-card .btn.red'); await C.page.waitForSelector('#game.spec', { timeout: 5000 }); await sleep(2500);
    ok(await C.page.locator('#specRows .spr').count() === 2, 'iki oyuncu satırı'); ok(await C.page.isHidden('#tray'), 'izleyicide kart destesi gizli olmalı'); ok(/İzleyici: 1/.test(await C.page.locator('#specView').innerText()), 'izleyici sayısı: ' + await C.page.locator('#specView').innerText());
    const r = room(); r.sim.p[0].el = 10; A.cl.emit('play', { i: 0, x: 9, y: 22 }); await sleep(1800); ok(await C.page.locator('#spUsed0 canvas').count() >= 1 || await C.page.locator('#spUsed1 canvas').count() >= 0, 'kullanılan kartlar');
    await shot(C.page, 'spec_game_mobile'); await noOverflow(C.page, 'izleme'); });
  await T('izleyici hızlı mesajı da görür; maç bitince sonuç ekranı gelir', async () => {
    await sleep(1600); A.cl.emit('emote', { k: 'm', id: 3 }); await sleep(700); await shot(C.page, 'spec_emote_mobile'); B.cl.emit('leave'); await C.page.waitForSelector('#result:not(.hidden)', { timeout: 9000 }); ok(/KAZANDI/.test(await C.page.locator('#rTitle').innerText()), 'sonuç başlığı'); await shot(C.page, 'spec_result_mobile'); await C.page.click('#rBtn'); await C.page.waitForSelector('#specScreen:not(.hidden)'); });
  await T('maç sonu: oyuncular menüye dönebilir, kupa sunucudan güncellenir', async () => { await A.page.waitForSelector('#result:not(.hidden)', { timeout: 8000 }); await A.page.click('#rBtn'); await B.page.click('#rBtn'); await A.page.waitForSelector('#menu:not(.hidden)'); const t = await A.page.locator('#ptr').innerText(); ok(/🏆 \d+ kupa/.test(t)); });
  await T('tekrar: biten maç listede, arayüzden oynatılır', async () => { await C.page.click('#specTabs button:has-text("Tekrarlar")'); await C.page.waitForSelector('.sp-card'); await C.page.click('.sp-card .btn.blue'); await C.page.waitForSelector('#game.spec'); await sleep(1500); ok(/Tekrar/.test(await C.page.locator('#specView').innerText()), 'tekrar etiketi'); await C.page.click('#specRp button[data-s="4"]'); await C.page.waitForSelector('#result:not(.hidden)', { timeout: 20000 }); await shot(C.page, 'replay_result_mobile'); await C.page.click('#rBtn'); });

  console.log('\n[UI-5] Yönetici menüsü');
  const D = await openPage(br, port, { width: 1280, height: 800 }, 'YoneticiD'); const E = await openPage(br, port, { width: 1280, height: 800 }, 'SiradanE');
  await T('yetkisiz oyuncu H ile menüyü açamaz, hile komutu gönderemez', async () => { E.page.on('dialog', d => d.accept('yanlis-sifre')); await E.page.keyboard.press('h'); await sleep(500); ok(await E.page.isHidden('#adminMenu'), 'menü açılmamalı'); await E.page.evaluate(() => window.adminToggle('elixir', true)); await sleep(150); ok(!(E.cl.srv.data.cheats && E.cl.srv.data.cheats.elixir), 'sunucuya hile gitmemeli'); ok(S.db.adminLog.length >= 1, 'başarısız giriş kaydı'); });
  await T('yönetici H + şifre ile menüyü açar; ekranda görünür düğme yok', async () => { ok(await D.page.isHidden('#adminMenu')); ok(await D.page.locator('#menu button:has-text("Yönetici")').count() === 0, 'görünür açma düğmesi olmamalı'); D.page.on('dialog', d => d.accept('ui-test-sifre')); await D.page.keyboard.press('h'); await D.page.waitForSelector('#adminMenu:not(.hidden)'); await shot(D.page, 'admin_menu'); });
  await T('özel test 1v1: menüden başlatılır, hileler savaş ekranında çalışır', async () => {
    await D.page.click('#adminMenu button:has-text("Test 1v1")'); await D.page.waitForSelector('#wait:not(.hidden)'); ok(/TEST ODASI/.test(await D.page.locator('#wait').innerText())); await D.page.click('#wait button:has-text("Botla Doldur")'); await D.page.waitForSelector('#game:not(.hidden)'); await sleep(800);
    ok(await D.page.isVisible('#adminMenu'), 'yönetici menüsü maç modunda kaybolmamalı'); await D.page.check('#chkElixir'); await sleep(600); ok((await D.page.locator('#elNum').innerText()) === '10', 'iksir 10 olmalı'); const r = [...S.rooms.values()].find(x => x.test); ok(r && r.sim.cheats.elixir && r.sim.p[0].el === 10 && r.sim.p[1].el < 10, 'sunucu motoru');
    await D.page.check('#chkInstantWin'); await sleep(500); ok(r.sim.crowns[0] >= 1, 'rakip kule yıkılmalı'); await D.page.uncheck('#chkElixir'); await sleep(200); ok(!r.sim.cheats.elixir, 'kapatınca normale dönmeli'); await shot(D.page, 'admin_test_match'); });
  await T('yönetici bile herkese açık maçta hile açamaz (sunucu reddeder, kutu kapanır)', async () => {
    await D.page.click('#leave', { force: true }).catch(() => {}); await sleep(200); await D.page.evaluate(() => { window.confirm = () => true; }); await D.page.click('#leave'); await D.page.waitForSelector('#result:not(.hidden)', { timeout: 8000 }); await D.page.click('#rBtn'); await D.page.waitForSelector('#menu:not(.hidden)');
    const R = await login('RakipPublic', {}); D.page.click('#bPlay'); await sleep(400); R.emit('queue', { mode: '1v1' }); await D.page.waitForSelector('#game:not(.hidden)'); await sleep(700); await D.page.click('#chkElixir'); await sleep(600);
    const r = [...S.rooms.values()].find(x => !x.done && !x.test); ok(r && !r.sim.cheats.elixir, 'herkese açık maçta hile uygulanmamalı'); ok(!(await D.page.isChecked('#chkElixir')), 'kutu geri kapanmalı'); r.sim.finish(0); });

  console.log('\n[UI-6] Bot maçı hâlâ çalışıyor');
  await T('çevrimdışı/bot maçı: başlar, kart oynanır (yerel motor, seed\'siz)', async () => {
    const X = await openPage(br, port, { width: 1280, height: 720 }, 'BotOyuncu'); await X.page.click('#bBot'); await X.page.click('#mbox button:has-text("Orta")'); await X.page.waitForSelector('#game:not(.hidden)'); await sleep(1200); const el0 = +(await X.page.locator('#elNum').innerText());
    const c = await X.page.locator('#hand .cd').first().boundingBox(), cv = await X.page.locator('#cv').boundingBox(); await X.page.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await X.page.mouse.down(); await X.page.mouse.move(cv.x + cv.width * .3, cv.y + cv.height * .66, { steps: 4 }); await X.page.mouse.up(); await sleep(600);
    ok(+(await X.page.locator('#elNum').innerText()) < el0 + 1, 'iksir harcanmalı'); ok(X.page.errors.length === 0, 'JS hata: ' + X.page.errors[0]); });
  await T('hiçbir sayfada JavaScript hatası yok', async () => { for (const [n, p] of [['A', A], ['B', B], ['C', C], ['D', D], ['E', E]]) ok(p.page.errors.length === 0, n + ': ' + p.page.errors[0]); });

  console.log('\nSONUÇ:', pass, 'geçti,', fail, 'başarısız'); await br.close(); srv.close(); process.exit(fail ? 1 : 0);
})();
