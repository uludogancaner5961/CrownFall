# CrownFall

Kuş bakışı, gerçek zamanlı kart savaşı: 1v1, 2v2, arkadaş/klan sistemi. Canvas 2D + Node.js/Express/Socket.IO.

## Çalıştırma
```bash
npm install
npm start          # http://localhost:3000   (PORT ortam değişkeni ile değişir)
npm test           # motor, sprite, istemci duman ve sunucu mantığı testleri (ağ gerekmez)
```
İnternetten oynamak için Node destekleyen bir barındırıcıya (Render, Railway, Fly.io, VPS) yükleyin; WebSocket açık olmalı.
Hesap/arkadaş/klan verisi `data/db.json` dosyasına yazılır (`DATA_DIR` ile değiştirilir). Barındırıcıda kalıcı disk bağlayın.

## Dosyalar
```
server/server.js   hesaplar, arkadaşlar, klan+sohbet, lobiler (1v1/2v2), 20 Hz yetkili simülasyon, yeniden bağlanma
shared/cards.js    50 kart verisi
shared/sim.js      oyun motoru (sunucu + bota karşı modda istemci)
public/            index.html, style.css, js/main.js (arayüz+çizim), js/sprites.js (vektör çizimleri)
test/              sim-test, sprites-test, client-test, server-test
```
Kısayollar: 1-4 kart seç (aynı tuşa tekrar: imleç konumuna at), ESC / sağ tık iptal.

## Yönetici (gizli test) menüsü
Şifre kaynak kodda YOKTUR; yalnızca sunucu ortam değişkeninden okunur:
```bash
CROWNFALL_ADMIN_PASSWORD='uzun-bir-sifre' npm start
# isteğe bağlı: yalnızca belirli hesapların deneme yapmasına izin ver
CROWNFALL_ADMIN_PIDS='pid1,pid2' CROWNFALL_ADMIN_PASSWORD='...' npm start
```
Değişken tanımlı değilse yönetici girişi tamamen kapalıdır. Oyunda **H** tuşu şifre penceresini açar (ekranda düğme yoktur).
Şifre scrypt ile doğrulanır; aynı IP'den 5 yanlış denemede 15 dk kilit; tüm girişler `data/admin-log.jsonl` dosyasına yazılır (şifre yazılmaz).
Hileler yalnızca yönetici "Test maçı"nda çalışır; normal/dereceli maçlarda sunucu hile isteklerini yok sayar.
