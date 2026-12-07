# CrownFall v5 — Draft, Yönetici Paneli, Kupa Yönetimi, 10 Yeni Kart, MongoDB

## Hızlı başlangıç
```
npm install
cp .env.example .env      # Windows: copy .env.example .env   → içini doldurun
npm start                 # http://localhost:3000
```
Tek dosya (çevrimdışı, yalnızca Bot modu): `crownfall_standalone.html` — Draft/yönetici/sosyal özellikler sunucu gerektirir.

## MongoDB kurulumu
1. **Atlas (önerilen, Render ile):** mongodb.com/atlas → ücretsiz küme → *Database Access*'te kullanıcı oluştur → *Network Access*'te Render'ın IP'sine izin ver (kolayı: `0.0.0.0/0`, güçlü şifre şart) → *Connect → Drivers* bağlantı dizesini kopyala.
2. **Yerel:** MongoDB Community kur ve `mongod` çalıştır → `MONGODB_URI=mongodb://127.0.0.1:27017/crownfall`.
3. `.env` (yerel) veya Render → *Environment*'a `MONGODB_URI` ve `ADMIN_PASSWORD` ekle. **Bağlantı bilgisi yalnızca sunucuda durur**, istemci dosyalarında yoktur; `.env` `.gitignore`'dadır.
4. Başlatınca log: `[db] MongoDB bağlı` ve `depo: mongo`. Bağlantı kurulamazsa sunucu **anlaşılır bir hata verip kapanır** (şifre mesajda maskelenir). `/health` → `{"ok":true,"db":"mongo"}`.
- `MONGODB_URI` boşsa eski davranış sürer: `data/db.json` (Render'da kalıcı disk gerekir). Mongo kullanıyorsanız disk gerekmez.

### Mevcut verinin taşınması (kupa, hesap, deste, klan kaybolmaz)
- **Otomatik:** MongoDB'ye ilk bağlanışta veritabanı **boşsa** ve `data/db.json` varsa, tek seferlik içe aktarılır (tekrar açılışta mükerrer oluşmaz).
- **Elle / tekrar çalıştırılabilir:** `MONGODB_URI=... npm run migrate:mongo [data/db.json]` — Mongo'da zaten olan kayıtlar atlanır, üzerine yazılmaz.
- Eski kayıtlar açılışta otomatik şema yükseltmesinden geçer (rütbe, sezon, bildirim alanları).

## Koleksiyonlar (Mongoose modelleri: `server/store/models.js`)
Users · Bans · ModerationLogs · TrophyTransactions · Cards (91 kart, açılışta eşitlenir) · Decks · Matches · DraftMatches · Notifications; ayrıca Clans, Seasons, Replays, Reports, Appeals, Meta.
Mimari: oyun mantığı bellekteki çalışma kümesi üzerinde çalışır (hız ve mevcut kodun korunması için); **her değişiklik belge bazında MongoDB'ye yazılır** (`~0.4 sn` içinde; ban/kupa işlemleri anında ve beklenerek). Açılışta her şey MongoDB'den yüklenir. Loglar (moderasyon, kupa, maç, draft) doğrudan MongoDB'ye eklenir.
> Ölçek notu: tüm kullanıcılar açılışta belleğe yüklenir; on binlerce oyuncuya kadar uygundur. Tek sunucu örneği varsayılır (birden çok örnek aynı veriyi birbirinden habersiz yazar).

## Draft modu
Menü → 🎯 Draft Maçı (ya da özel odada `draft`). Her maçta 82 normal karttan rastgele **40 farklı kart** (iki oyuncuda aynı); sırayla **16 seçim (8+8)**, her seçim **15 sn**, süre dolunca **sunucu rastgele seçer**; seçilen kart rakibe kapanır. Maç **4500 canlı kulelerle** başlar (normal modlar değişmedi). Kupa etkisi 1v1 ile aynıdır (+30/−25). Kopma: süre içinde dönen kaldığı yerden devam eder; dönmezse draft iptal edilir (kupa değişmez).

## Yönetici paneli (H → şifre → "🛡️ Panel")
Genel Bakış · Oyuncu Yönetimi (ad/ID arama, profil, son maçlar) · Banlılar · Kupa Yönetimi (ekle/sil/ayarla) · Moderasyon Geçmişi · Uyarılar · Yönetici İşlemleri · İtirazlar. Ban (10 dk/1 sa/24 sa/7 gün/30 gün/kalıcı, sebep + onay ekranı), ban kaldırma (sebep zorunlu), süresi dolan ban otomatik kalkar, banlı oyuncu atılır ve giremez, ban itirazı gönderebilir.
- Yetki **sunucuda** doğrulanır (şifre → oturum, 4 saat); istemciden gelen yetki bilgisine güvenilmez. Kayıtlar yalnızca eklenir, silme API'si yoktur.
- Test maçı hileleri (Test 1v1/2v2) önceki gibi yalnızca yetkilinin kendi test odasında çalışır.
- Susturma (Mute) = klan sohbeti + maç içi mesaj kapanır; süreli seçenekler "sohbeti geçici kapatma" işlevini de görür.

## 10 yeni kart
Buz Büyücüsü (alan+yavaşlatma) · Kan Şövalyesi (can çalma) · Dikenli Kalkan (diken) · Fırtına Çağıran (zincir şimşek) · Barut Arabası (bina patlatıcı) · Ruh Çağıran (iskelet çağırır) · Şifacı Rahibe (iyileştirme aurası) · Hız Totemi (saldırı hızı aurası) · Keskin Gözcü (menzil 9) · Gök Bombacısı (hava, yalnız yer hedefi). Koleksiyonda, deste düzenlemede, Draft havuzunda ve botlarda kullanılır.

## Hesap parolası (isteğe bağlı)
Menü → 🔐 Hesap: parola belirlenir (scrypt ile hash'lenir, düz metin saklanmaz); başka cihazdan kullanıcı adı + parola ile girilir (5 hatada 5 dk kilit).

## Ortam değişkenleri
Bkz. `.env.example` (`MONGODB_URI`, `ADMIN_PASSWORD`, `PORT`, `DATA_DIR`, `DRAFT_SECONDS`, …).

## Testler
`npm test` (sim, 16 kart, 61 sunucu, 35 yönetici, 20 draft, 17 Mongo depo, 10 Mongo-sunucu, migrasyon) · `npm run test:ui` (Playwright, 41 arayüz testi; yalnızca geliştirme ortamı).
**Önemli:** Mongo testleri gerçek MongoDB'ye değil, Mongoose API'sini taklit eden `test/fake-mongoose.js`'e karşı çalışır (şema alanlarını ve unique indeksleri uygular). Gerçek Atlas/yerel bağlantı sizin ortamınızda ilk açılışta doğrulanmalıdır. Sunucu testleri de sahte Socket.IO taşıyıcısı kullanır (olay işleyicileri gerçek koddur).
