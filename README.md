# CrownFall v3 — Sosyal & Rekabet Güncellemesi

## Çalıştırma (Render uyumlu: `npm start`, `PORT` ortam değişkenini okur)
```
npm install
ADMIN_PASSWORD=sifren npm start        # Windows CMD:  set ADMIN_PASSWORD=sifren   sonra   npm start
```
Tek dosya (çevrimdışı, yalnızca Bot modu): `crownfall_standalone.html`

## Ortam değişkenleri (hiçbiri kaynak koda yazılı değil)
| Değişken | Anlamı |
|---|---|
| `ADMIN_PASSWORD` | Yönetici şifresi (yoksa yönetici girişi kapalı) |
| `DATA_DIR` | `db.json` klasörü. **Render'da kalıcı disk bağlayıp buraya verin**, aksi halde her dağıtımda veri silinir |
| `SPEC_DELAY_TICKS` | İzleyici gecikmesi (varsayılan 30 tick ≈ 1.5 sn) |
| `GRACE_MS` | Kopan oyuncunun geri bağlanma süresi (25 sn) |
| `SOLO_COOLDOWN_MS` | Bot maçı sonucu bildirimleri arası en az süre (60 sn) |

## Yeni sistemler
- **Liderlik**: kupa / zafer / seviye / maç / galibiyet % (≥10 maç) / klanlar; ilk 100, kendi sıran, Tüm zamanlar · Sezon · Arkadaşlar. Aylık sezon: ay dönümünde puanlar sıfırlanır, `db.seasons` altında arşivlenir.
- **Klan rütbeleri**: Lider > Eş Lider > Kıdemli > Üye > Yeni Üye. Yetkiler `server/social.js` içinde sunucuda denetlenir. Terfi geçmişi, duyuru, sabit mesaj, başvuru/davet, rapor, moderasyon, @etiket, küfür/spam filtresi.
- **İzleme**: canlı maç listesi + salt-okunur akış (~1.5 sn gecikmeli), 1v1/2v2. **Tekrar**: maçlar seed'li simülasyon + giriş kaydıyla saklanır, sunucuda birebir yeniden oynatılır (1x/2x/4x).
- **Hızlı mesaj / emoji** (8 mesaj, 10 emoji): sunucuda doğrulanır, 1.5 sn bekleme + spam susturma.
- **Bildirim merkezi**: arkadaş, klan, rütbe, duyuru, etiket, davet, sıralama, sezon.
- **Yönetici**: H → şifre. Hileler yalnızca yetkili hesabın kendi **test odasında** (Menüden "Test 1v1/2v2"), yalnızca o oyuncu/takım için. Herkese açık maçta sunucu reddeder.

## Testler
`npm test` (sim + 61 sunucu testi + migrasyon) · `npm run test:ui` (Playwright ile gerçek arayüz, geliştirme ortamı)
Not: `server-test.js` / `client-test.js` gerçek `socket.io-client`/`jsdom` ister; `features-test.js` aynı sunucu kodunu sahte taşıyıcıyla çalıştırır.
