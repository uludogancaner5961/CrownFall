// ════════════════════════════════════════════════
//  CARDS DATA — 80+ kartı tanımla
// ════════════════════════════════════════════════
(function(root,isNode){
'use strict';
const SK={hp:32,dmg:32,hit:1,spd:1.9,r:.35,v:'skeleton'};
const T=(n,c,rar,cat,u,x)=>Object.assign({n,c,t:'troop',rar,cat,u:[].concat(u)},x);
const B=(n,c,rar,u)=>({n,c,t:'building',rar,cat:'Bina',u:[u]});
const S=(n,c,rar,x)=>Object.assign({n,c,t:'spell',rar,cat:'Büyü'},x);
const H=(n,c,u,ab)=>({n,c,t:'hero',rar:'legendary',cat:'Kahraman',u:[u],ability:ab});
const E=(n,c,u,ef)=>({n,c,t:'evolution',rar:'epic',cat:'Evrim',u:[u],evolveFrom:ef.from,evolveCount:ef.count,evolveBonus:ef.bonus});
const C={
// BÜYÜLER (10)
fireball:S('Alev Topu',4,'rare',{r:2.5,dmg:325,kb:1.2,air:1}),
zap:S('Çarpma',2,'common',{r:2.5,dmg:100,st:.5,air:1}),
log:S('Tomruk',2,'legendary',{log:1,r:1.3,dmg:240,kb:1.8,dur:2.4,vy:4.5}),
poison:S('Zehir',4,'epic',{r:3.5,dur:8,dps:55,air:1,zone:1}),
rocket:S('Roket',6,'rare',{r:2,dmg:700,kb:.8,air:1}),
tornado:S('Kasırga',3,'epic',{r:4,dur:2.5,dps:25,pull:1,air:1,zone:1}),
lightning:S('Yıldırım',6,'epic',{r:3.5,bolt:3,dmg:400,st:.5,air:1}),
arrows:S('Oklar',3,'common',{r:4,dmg:120,air:1}),
quake:S('Deprem',3,'rare',{r:3.5,dur:3,dps:40,bld:3,slow:1,zone:1}),
freeze:S('Buz Büyüsü',4,'epic',{r:3,dmg:30,fr:4,air:1}),
meteor:S('Meteor',5,'epic',{r:2.8,dmg:500,kb:.8,air:1}),
boulderRush:S('Kaya Seli',4,'rare',{log:1,r:1.5,dmg:280,kb:2,dur:2.8,vy:4}),
// HÜCUM (10)
hog:T('Domuz Binicisi',4,'rare','Hücum',{hp:800,dmg:140,hit:1.4,spd:2.6,bo:1,r:.55,mass:2,v:'hog'}),
ramrider:T('Koç Binicisi',5,'legendary','Hücum',{hp:1400,dmg:150,hit:1.2,spd:2.2,bo:1,r:.65,mass:5,hitSlow:1,v:'ramrider'}),
miner:T('Madenci',3,'legendary','Hücum',{hp:950,dmg:160,hit:1.2,spd:1.8,r:.5,v:'miner'},{any:1}),
balloon:T('Balon',5,'epic','Hücum',{hp:1100,dmg:400,hit:3,spd:1.2,air:1,bo:1,r:.6,bomb:{r:2,dmg:150},v:'balloon'}),
giant:T('Dev',5,'rare','Hücum',{hp:2100,dmg:130,hit:1.5,spd:.9,bo:1,r:.75,mass:8,v:'giant'}),
golem:T('Golem',8,'epic','Hücum',{hp:3600,dmg:200,hit:2.5,spd:.8,bo:1,r:.9,mass:12,v:'golem',ds:{n:2,spec:{hp:550,dmg:60,hit:2.5,spd:.9,bo:1,r:.6,mass:4,v:'golemite'}}}),
lavahound:T('Lav Tazısı',7,'legendary','Hücum',{hp:3200,dmg:45,hit:1.3,spd:.9,air:1,bo:1,r:.8,mass:6,v:'lavahound',ds:{n:6,spec:{hp:170,dmg:45,hit:1.3,spd:1.8,air:1,ha:1,r:.35,v:'pup'}}}),
graveyard:S('Mezarlık',5,'legendary',{cat:'Hücum',r:3.5,dur:10,zone:1,spawn:{spec:SK,every:.5}}),
wolfRider:T('Kurt Binici',5,'rare','Hücum',{hp:1800,dmg:180,hit:1.5,spd:2,bo:1,r:.65,mass:4,v:'hog'}),
royalGiant:T('Kral Dev',6,'common','Hücum',{hp:2800,dmg:120,hit:1.5,rng:5,spd:.9,bo:1,r:.8,mass:10,v:'giant'}),
// SAVUNMA / TANK (8)
minipekka:T('Mini P.E.K.K.A',4,'rare','Savunma',{hp:760,dmg:340,hit:1.6,spd:1.8,r:.5,mass:3,v:'minipekka'}),
pekka:T('P.E.K.K.A',7,'epic','Savunma',{hp:3200,dmg:640,hit:1.8,spd:.9,r:.75,mass:8,v:'pekka'}),
ghost:T('Kral Hayaleti',3,'legendary','Savunma',{hp:1000,dmg:100,sp:1.2,hit:1.8,spd:1.8,r:.5,v:'ghost'}),
darkprince:T('Kara Prens',4,'epic','Savunma',{hp:900,shield:230,dmg:180,sp:1.4,hit:1.3,spd:1.7,r:.55,mass:3,v:'darkprince'}),
prince:T('Prens',5,'epic','Savunma',{hp:1200,dmg:260,hit:1.4,spd:1.2,charge:1,r:.6,mass:4,v:'prince'}),
megaknight:T('Mega Şövalye',7,'legendary','Savunma',{hp:2200,dmg:220,sp:1.6,hit:1.7,spd:1.2,r:.7,mass:8,land:{r:2.5,dmg:200},v:'megaknight'}),
knight:T('Şövalye',3,'common','Savunma',{hp:1400,dmg:130,hit:1.1,spd:1.5,r:.55,mass:4,v:'goldenknight'}),
goblinKing:T('Goblin Kral',6,'epic','Savunma',{hp:2200,dmg:170,hit:1.4,spd:1.1,r:.7,mass:6,v:'skeletonking'}),
// MENZİLLİ / DESTEK (12)
musketeer:T('Silahşor',4,'rare','Destek',{hp:340,dmg:105,hit:1,spd:1.2,rng:5.5,ha:1,r:.45,v:'musketeer'}),
wizard:T('Büyücü',5,'rare','Destek',{hp:340,dmg:135,hit:1.4,spd:1.2,rng:5,ha:1,sp:1.5,r:.45,v:'wizard'}),
executioner:T('Cellat',5,'epic','Destek',{hp:900,dmg:100,sp:1.3,hit:2.4,rng:4.5,ha:1,spd:1.2,r:.55,mass:3,v:'executioner'}),
hunter:T('Avcı',4,'epic','Destek',{hp:700,dmg:170,hit:1.8,rng:3.5,ha:1,sp:.8,spd:1.2,r:.55,v:'hunter'}),
flyingmachine:T('Uçan Makine',4,'rare','Destek',{hp:290,dmg:90,hit:1.1,rng:4.5,ha:1,air:1,spd:1.8,r:.5,v:'flyingmachine'}),
firecracker:T('Ateş Okçusu',3,'rare','Destek',{hp:150,dmg:65,hit:2.5,rng:6,ha:1,sp:1,spd:1.2,r:.45,v:'firecracker'}),
royalArcher:T('Kral Okçusu',3,'rare','Destek',{hp:380,dmg:140,hit:1,rng:7.5,ha:1,spd:1.2,r:.45,v:'littleprince'}),
threetwoone:T('Üç Silahşor',7,'rare','Destek',[{n:3,hp:420,dmg:135,hit:.9,rng:6,ha:1,spd:1.2,r:.45,v:'musketeer'}]),
infernodragon:T('İnferno Ejderhası',4,'legendary','Destek',{hp:950,dmg:14,ramp:[14,30,70],hit:.4,rng:3.2,spd:1.8,air:1,ha:1,r:.55,v:'infernodragon'}),
littleprince:T('Küçük Prens',3,'legendary','Destek',{hp:700,dmg:90,hit:.9,rng:5,ha:1,spd:1.2,r:.5,v:'littleprince'}),
darkWitch:T('Karanlık Cadı',5,'epic','Destek',{hp:380,dmg:135,sp:1.8,hit:1.4,rng:5,ha:1,spd:1.2,r:.5,v:'wizard'}),
phoenix:T('Anka Kuşu',4,'legendary','Destek',{hp:800,dmg:90,hit:1,rng:4,ha:1,spd:2,air:1,r:.5,v:'flyingmachine'}),
// KÜÇÜK BİRLİKLER (8)
skarmy:T('İskelet Ordusu',3,'epic','Küçük',Object.assign({n:12},SK)),
guards:T('Muhafızlar',3,'epic','Küçük',{n:3,hp:110,shield:100,dmg:65,hit:1.1,spd:1.2,rng:1.5,r:.4,v:'skeleton'}),
goblins:T('Goblin Çetesi',3,'common','Küçük',[{n:3,hp:90,dmg:55,hit:.9,spd:2.4,r:.38,v:'goblin'},{n:3,hp:70,dmg:45,hit:1.1,spd:1.5,rng:4.5,ha:1,r:.36,v:'spear'}]),
minions:T('Minyonlar',3,'common','Küçük',{n:3,hp:100,dmg:42,hit:1,spd:1.8,air:1,ha:1,r:.38,v:'minions'}),
electrospirit:T('Elektro Ruh',1,'common','Küçük',{hp:200,dmg:1,hit:1,spd:2.2,r:.4,kami:{r:1.6,dmg:60,st:.5},v:'electrospirit'}),
icespirit:T('Buz Ruhu',1,'common','Küçük',{hp:200,dmg:1,hit:1,spd:2.2,r:.4,kami:{r:1.6,dmg:45,fr:1.2},v:'icespirit'}),
skeletons:T('İskeletler',1,'common','Küçük',Object.assign({n:3},SK)),
barbarians:T('Barbarlar',5,'common','Küçük',{n:5,hp:600,dmg:110,hit:1,spd:1.5,r:.45,mass:2,v:'mightyminer'}),
// BİNALAR (8)
tesla:B('Tesla',4,'common',{hp:700,dmg:95,hit:.9,rng:5.5,ha:1,life:30,r:.9,v:'tesla'}),
cannon:B('Top',3,'common',{hp:650,dmg:85,hit:.8,rng:5.5,life:30,r:.9,v:'cannon'}),
infernotower:B('Cehennem Kulesi',5,'rare',{hp:800,dmg:18,ramp:[18,40,90],hit:.4,rng:6.5,ha:1,life:30,r:.9,v:'infernotower'}),
tombstone:B('Mezar Taşı',3,'rare',{hp:500,life:30,spawn:{spec:SK,every:3.5},r:.9,v:'tombstone'}),
collector:B('İksir Toplayıcısı',6,'rare',{hp:700,life:70,gen:9,r:.9,v:'collector'}),
mortar:B('Havan',4,'common',{hp:700,dmg:120,sp:1.5,hit:4,rng:11,minRng:3.5,life:30,r:.9,v:'mortar'}),
xbow:B('X-Yayı',6,'epic',{hp:800,dmg:28,hit:.3,rng:11,life:30,r:.9,v:'xbow'}),
bombTower:B('Bomba Kulesi',6,'rare',{hp:950,dmg:180,sp:2,hit:2.5,rng:7,life:30,r:.9,v:'infernotower'}),
dragonNest:B('Ejderha Yuvası',5,'epic',{hp:900,life:30,spawn:{spec:{hp:300,dmg:70,hit:1,rng:4,ha:1,air:1,spd:1.8,r:.4,v:'flyingmachine'},every:5},r:.9,v:'collector'}),
// EK KARTLAR (80+ icin)
archer:T('Okçu',3,'common','Destek',{n:2,hp:200,dmg:100,hit:1,rng:5,ha:1,spd:1.2,r:.38,v:'musketeer'}),
bomber:T('Bombacı',3,'common','Destek',{hp:200,dmg:100,sp:1.8,hit:1.6,rng:4.5,spd:1.2,r:.4,v:'hunter'}),
spearGoblin:T('Mızrak Goblinleri',2,'common','Küçük',{n:3,hp:70,dmg:45,hit:1.1,rng:4.5,ha:1,spd:1.5,r:.36,v:'spear'}),
goblinMachine:T('Goblin Makinesi',5,'epic','Hücum',{hp:1400,dmg:80,hit:.4,rng:5,spd:1.5,air:1,ha:1,r:.6,v:'flyingmachine'}),
stoneGolem:T('Taş Golem',9,'legendary','Hücum',{hp:4800,dmg:250,hit:2.5,spd:.7,bo:1,r:1,mass:16,v:'golem'}),
sniperTower:B('Keskin Nişancı Kulesi',5,'epic',{hp:750,dmg:220,hit:1.8,rng:9,ha:1,life:30,r:.9,v:'cannon'}),
arcaneShrine:B('Mistik Sunak',4,'rare',{hp:600,life:30,gen:12,r:.9,v:'collector'}),
healWave:S('Şifa Dalgası',3,'rare',{r:3.5,dur:3,dps:20,air:1,zone:1}),
// YENİ 10 KART (v5) — her biri farklı oyun tarzı
frostmage:T('Buz Büyücüsü',4,'rare','Destek',{hp:310,dmg:95,hit:1.3,rng:5,sp:1.2,slowHit:1.6,ha:1,spd:1.2,r:.45,v:'frostmage'},{desc:'Alan hasarı verir ve vurduğu birlikleri yavaşlatır.'}),
bloodknight:T('Kan Şövalyesi',4,'epic','Savunma',{hp:1050,dmg:150,hit:1.2,spd:1.6,leech:.45,r:.55,mass:3,v:'bloodknight'},{desc:'Verdiği hasarın %45\'ini canına çevirir; uzun savaşlarda güçlenir.'}),
bulwark:T('Dikenli Kalkan',3,'common','Savunma',{hp:850,shield:400,dmg:70,hit:1.3,spd:1.1,thorns:.35,r:.55,mass:5,v:'bulwark'},{desc:'Kalkanlı tank; yakın dövüşle vuranlara hasarın %35\'ini geri yansıtır.'}),
stormcaller:T('Fırtına Çağıran',5,'epic','Destek',{hp:440,dmg:130,hit:1.5,rng:5,ha:1,chain:3,spd:1.2,r:.5,v:'stormcaller'},{desc:'Şimşeği 3 hedef arasında zincirler (ardıl hedeflere %60 hasar). Kalabalığa karşı etkili.'}),
powderCart:T('Barut Arabası',4,'rare','Hücum',{hp:650,dmg:1,hit:1,spd:2.4,bo:1,kami:{r:2,dmg:480,st:.3},r:.55,mass:3,v:'powdercart'},{desc:'Hızlıca yalnızca binalara koşar ve çarpınca patlayıp 480 alan hasarı verir.'}),
necro:T('Ruh Çağıran',5,'legendary','Destek',{hp:720,dmg:60,hit:1.2,rng:5,ha:1,spd:1,spawn:{spec:SK,every:3.2},r:.55,mass:2,v:'necro'},{desc:'Hayatta kaldıkça 3.2 saniyede bir iskelet çağırır; korunması gerekir.'}),
cleric:T('Şifacı Rahibe',3,'rare','Destek',{hp:480,dmg:45,hit:1.2,rng:4,ha:1,spd:1.2,heal:55,healR:2.6,r:.45,v:'cleric'},{desc:'Yakınındaki dost birlikleri saniyede 55 can iyileştirir.'}),
rageTotem:Object.assign(B('Hız Totemi',3,'rare',{hp:600,life:28,haste:{r:3.6,m:.4},r:.8,v:'totem'}),{desc:'Yakınındaki dost birliklerin ve binaların saldırı hızını %40 artırır.'}),
marksman:T('Keskin Gözcü',4,'epic','Destek',{hp:280,dmg:230,hit:2.2,rng:9,aggro:9,ha:1,spd:1.1,r:.45,v:'marksman'},{desc:'Çok uzun menzil (9) ve yüksek tek hedef hasarı; yavaş atar, çok kırılgandır.'}),
skyBomber:T('Gök Bombacısı',4,'rare','Hücum',{hp:420,dmg:120,sp:1.3,hit:1.7,rng:1.2,spd:2,air:1,r:.5,v:'skybomber'},{desc:'Hava birliği: yalnızca yer hedeflerine alan hasarlı bomba atar.'}),
// ÖZEL / KAHRAMANLAR (4)
goldenknight:T('Altın Şövalye',4,'legendary','Özel',{hp:1100,dmg:150,hit:1.1,spd:1.8,r:.55,mass:3,v:'goldenknight'}),
skeletonking:T('İskelet Kral',4,'legendary','Özel',{hp:2000,dmg:150,hit:1.6,sp:1.2,spd:1.2,r:.7,mass:5,v:'skeletonking'}),
mightyminer:T('Güçlü Madenci',4,'legendary','Özel',{hp:1500,dmg:80,ramp:[80,160,300],hit:1,spd:1.5,r:.6,mass:4,v:'mightyminer'}),
icePrincess:T('Buz Prenses',3,'legendary','Özel',{hp:280,dmg:60,hit:.6,rng:7.5,ha:1,spd:1.2,r:.45,v:'littleprince'}),
// KAHRAMANLAR (4)
hero_thorak:H('Thorak Demir Yumruk',5,{hp:3200,dmg:280,hit:1.4,spd:1.5,r:.7,mass:8,v:'megaknight'},{name:'Deprem Darbesi',cd:12,r:3.5,dmg:450,desc:'Çevresindeki düşmanlara güçlü alan hasarı verir'}),
hero_seraphina:H('Seraphina Işık Kılıcı',4,{hp:1800,dmg:160,hit:.9,rng:5,ha:1,spd:1.4,r:.5,v:'goldenknight'},{name:'Kutsal Işın',cd:10,r:2,dmg:300,desc:'Düşmanlara hasar, kule saldırısı güçlendir'}),
hero_zephyros:H('Zephyros Fırtına Efendisi',5,{hp:2000,dmg:120,sp:1.8,hit:1.2,rng:5.5,ha:1,spd:1.3,r:.6,v:'wizard'},{name:'Kasırga Çağırma',cd:14,r:4.5,dmg:200,pull:1,desc:'Büyük kasırga oluşturur ve düşmanları çeker'}),
hero_malachar:H('Malachar Karanlık Prens',6,{hp:2800,dmg:220,hit:1.6,spd:1.1,r:.7,mass:6,v:'pekka'},{name:'Gölge Dalgası',cd:11,r:3,dmg:350,desc:'Ruh emip düşmanları zayıflatır'}),
// EVRİMLER (5)
evo_hog:E('Demir Domuz ⚡',5,{hp:1200,dmg:200,hit:1.2,spd:3,bo:1,r:.6,mass:3,v:'hog'},{from:'hog',count:3,bonus:'Hız ve hasar artışı, zırhla birlikte hücum'}),
evo_giant:E('Titan Dev ⚡',7,{hp:3500,dmg:200,hit:1.3,spd:1.1,bo:1,r:.85,mass:12,sp:1.8,v:'giant'},{from:'giant',count:2,bonus:'Alan hasarı ekler, çok daha dayanıklı'}),
evo_musketeer:E('Elit Silahşor ⚡',5,{spd:1.2,hp:500,dmg:160,sp:1.2,hit:.8,rng:6.5,ha:1,r:.5,v:'musketeer'},{from:'musketeer',count:3,bonus:'İkili atış ve genişlemiş menzil'}),
evo_skarmy:E('Undead Ordusu ⚡',4,{n:16,hp:48,dmg:48,hit:1,spd:2.6,r:.35,v:'skeleton'},{from:'skarmy',count:2,bonus:'Daha fazla iskelet, yenilenme yeteneği'}),
evo_wizard:E('Arkanist Büyücü ⚡',6,{spd:1.2,hp:500,dmg:200,sp:2.5,hit:1.2,rng:6,ha:1,r:.5,v:'wizard'},{from:'wizard',count:3,bonus:'Çok daha geniş alan ve yüksek hasar'}),
// EK BÜYÜLER (2)
darkRitual:S('Karanlık Ritüel',4,'epic',{r:3,dur:6,dps:45,air:1,zone:1}),
};
// Normalize
for(const k in C){const c=C[k];c.key=k;if(c.u)for(const s of c.u){if(!s.v)s.v=k;if(s.n===undefined)s.n=1;}}
// heroes and evolutions maps
if(isNode)module.exports=C;else root.CARDS=C;
})(typeof window!=='undefined'?window:global,typeof module!=='undefined');
