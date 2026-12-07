// ════════════════════════════════════════════════
//  MAIN GAME LOGIC
// ════════════════════════════════════════════════
(()=>{
'use strict';
const $=s=>document.querySelector(s);
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e;};
const {W,H,RV,BR,BH,KING_Y}=ARENA;
const KEYS=Object.keys(CARDS);
const HERO_KEYS=KEYS.filter(k=>CARDS[k].t==='hero');
const EVO_KEYS=KEYS.filter(k=>CARDS[k].t==='evolution');
const NORMAL_KEYS=KEYS.filter(k=>CARDS[k].t!=='hero'&&CARDS[k].t!=='evolution');
// Arena themes
const THEMES=[[0,'Başlangıç Arenası','#6bbf4f','#63b448','#3d8fd1','tree','#c9b78f'],[300,'Orman Arenası','#3f9a4a','#388c42','#2f84b8','pine','#b4a47c'],[600,'Buz Arenası','#d3ecf7','#c6e2f2','#6fb7e8','ice','#a9c8dc'],[1000,'Volkan Arenası','#6a4540','#5f3c38','#e8532a','lava','#8a6a5a'],[1500,'Ejderha Arenası','#5a4c80','#514474','#3aa6a0','crystal','#9a90b8'],[2000,'Efsanevi Arena','#d2ad42','#c8a23a','#7a5cd6','gold','#f0dca0']];
const SPELLCOL={fireball:'#ff7a2a',rocket:'#ff5a2a',meteor:'#ff3030',zap:'#ffe84a',lightning:'#ffe84a',arrows:'#b58a55',freeze:'#7fe4ff',poison:'#6fe03a',darkRitual:'#9a30e0',tornado:'#c8d0d8',quake:'#8a6a40',graveyard:'#b070ff',log:'#a0703a',boulderRush:'#9a9a9a'};
const BADGE=['#e0392f','#2f7bff','#3fc93a','#f0a020','#a04bd9','#1fc8b8','#e0609a','#8a93a8'];
const CROWN='<svg viewBox="0 0 64 48"><use href="#crown"/></svg>';
const hex=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(b=>b.toString(16).padStart(2,'0')).join('');
// Admin cheats (only in test mode)
const cheats={elixir:false,gold:false,cards:false,maxcards:false,invincible:false,maxdmg:false,stopbot:false,instantwin:false,fastmatch:false,freexp:false};
let adminEnabled=false,adminAttempts=0,adminLocked=false;
// Hileler: SUNUCU yetkiyi + maç türünü doğrular (yalnızca yetkili hesabın kendi test maçı). Bot maçında yerel motor da güncellenir.
const SRVKEY={elixir:'elixir',invincible:'invincible',maxdmg:'maxdmg',stopbot:'stopbot',fastmatch:'fastmatch',instantwin:'instantwin',gold:'gold',freexp:'xp'};
const CHKID={elixir:'chkElixir',gold:'chkGold',invincible:'chkInvincible',maxdmg:'chkMaxDmg',stopbot:'chkStopBot',instantwin:'chkInstantWin',fastmatch:'chkFastMatch',freexp:'chkFreeXP'};
const applyLocalCheats=()=>{if(mode==='solo'&&sim){for(const k of['elixir','invincible','maxdmg','stopbot','fastmatch'])sim.cheats[k]=cheats[k];}};
window.adminToggle=(k,v)=>{if(!adminEnabled){toast('Yetkisiz erişim!');return;}cheats[k]=v;
  if(SRVKEY[k]&&sock&&sock.connected)sock.emit('admin:cheat',{key:SRVKEY[k],on:v});
  if(mode==='solo'&&sim){applyLocalCheats();if(k==='instantwin'&&v)sim.cheatKill(0);}
  if(k==='gold'&&v){P.gold=999999;save();refreshMenu();}if(k==='freexp'&&v){P.xp=(P.xp||0)+100000;save();refreshMenu();}
  if(k==='instantwin'&&v)setTimeout(()=>{cheats.instantwin=false;const c=$('#chkInstantWin');if(c)c.checked=false;},300);
  toast(v?`${k} aktif`:`${k} kapalı`);};
window.adminDisableAll=()=>{for(const k in cheats){if(cheats[k]&&SRVKEY[k]&&sock&&sock.connected)sock.emit('admin:cheat',{key:SRVKEY[k],on:false});cheats[k]=false;}document.querySelectorAll('#adminMenu input[type=checkbox]').forEach(c=>c.checked=false);applyLocalCheats();toast('Tüm hileler kapatıldı');};
window.adminTest=md=>{if(!adminEnabled)return toast('Yetkisiz erişim!');if(inGame)return toast('Önce mevcut maçtan çık');send('admin:test',info({mode:md,diff:'medium'}));};
// H key for admin menu
let hKeySeq=0;
document.addEventListener('keydown',e=>{
  if((e.key==='H'||e.key==='h')&&!e.ctrlKey&&!e.altKey&&e.target.tagName!=='INPUT'){
    if(!adminEnabled){
      if(!sock||!sock.connected){toast('Yönetici girişi için sunucuya bağlı olmalısın');return;}
      const pw=prompt('Yönetici şifresi:');if(!pw)return;sock.emit('admin:login',{pw});
    }else{$('#adminMenu').classList.toggle('hidden');}
  }
});
// Player data
let P=JSON.parse(localStorage.getItem('cf')||'null')||{};
P=Object.assign({name:'Oyuncu'+(100+Math.random()*900|0),tr:0,win:0,games:0,gold:1200,xp:0,deck:Sim.DEFAULT.slice(),evoDeck:null,heroDeck:null,jokerDeck:null,id:hex(16),changed:false,chests:[],quests:[]},P);
if(!Array.isArray(P.deck)||P.deck.length!==8||P.deck.some(k=>!CARDS[k]||CARDS[k].t==='hero'||CARDS[k].t==='evolution'))P.deck=Sim.DEFAULT.slice();
const save=()=>localStorage.setItem('cf',JSON.stringify(P));
const theme=()=>{let t=THEMES[0];for(const x of THEMES)if(P.tr>=x[0])t=x;return t;};
const toast=(m,ms=2200)=>{const t=$('#toast');t.textContent=m;t.classList.remove('hidden');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.add('hidden'),ms);};
// Evolution tracking
const evoProgress={};
function getPlayDeck(){
  const base=P.deck.slice();
  if(P.evoDeck&&CARDS[P.evoDeck])base.push(P.evoDeck);
  if(P.heroDeck&&CARDS[P.heroDeck])base.push(P.heroDeck);
  if(P.jokerDeck&&CARDS[P.jokerDeck]&&P.jokerDeck!==P.evoDeck&&P.jokerDeck!==P.heroDeck)base.push(P.jokerDeck);
  return base;
}
// Screens
const screens={menu:$('#menu'),cards:$('#cards'),social:$('#social'),game:$('#game'),chests:$('#chestScreen'),lb:$('#lbScreen'),spec:$('#specScreen'),draft:$('#draftScreen'),admin:$('#adminPanel')};
let inGame=false;
function show(id){for(const k in screens)screens[k].classList.toggle('hidden',k!==id);$('#fx').style.display=id==='game'?'none':'block';$('#fx').style.opacity=id==='menu'?1:.3;if(id==='menu')refreshMenu();}
const fullscreen=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{});};
$('#bFull').onclick=$('#gFull').onclick=fullscreen;
// Modal
const closeModal=()=>$('#modal').classList.add('hidden');
function modal(build){const m=$('#mbox');m.innerHTML='';build(m);$('#modal').classList.remove('hidden');}
function ask(o){modal(m=>{m.append(el('h3','',o.title));if(o.msg)m.append(el('div','msgt',o.msg));const ins=o.fields.map(f=>{const i=el('input');i.placeholder=f.ph;i.maxLength=f.max||20;if(f.val)i.value=f.val;if(f.type)i.type=f.type;m.append(i);return i;});const er=el('div','err'),row=el('div','row'),ok=el('button','btn green',o.ok||'Tamam'),no=el('button','btn dark','Vazgeç');m.append(er);row.append(ok,no);m.append(row);no.onclick=closeModal;const go=()=>{if(o.onOk(ins.map(i=>i.value.trim()),er)!==false)closeModal();};ok.onclick=go;ins.forEach(i=>i.onkeydown=e=>{if(e.key==='Enter')go();});if(ins[0])ins[0].focus();});}
// Network
let sock=null,friends=[],clan=null,clans=[],roomMode='1v1',mode='menu',me=0,myTeam=0,nPl=2,names=[],ret=null,S=null,sim=null;
const send=(ev,d)=>{if(!sock||!sock.connected){toast('Sunucuya bağlı değilsin (çevrimdışı)');return false;}sock.emit(ev,d);return true;};
const info=d=>Object.assign({deck:getPlayDeck()},d);
function connect(){
  if(typeof io==='undefined'){$('#conn-st').textContent='🔴 Sunucu yok — sadece Bot Modu çalışır';return;}
  sock=io();
  sock.on('connect',()=>{$('#conn-st').textContent='🟢 Sunucu: Bağlı';$('#conn').classList.add('hidden');sock.emit('hello',{id:P.id,name:P.name,tr:P.tr,win:P.win,games:P.games});const tk=sessionStorage.getItem('cfTok');if(tk&&inGame&&mode==='online'&&!(S&&S.over))sock.emit('rejoin',{token:tk});});
  sock.on('disconnect',()=>{adminEnabled=false;$('#adminMenu').classList.add('hidden');if(!$('#banScreen').classList.contains('hidden')){$('#conn').classList.add('hidden');if(sock.connect)setTimeout(()=>sock.connect(),400);return;}$('#conn-st').textContent='🔴 Sunucu: Bağlantı yok';if(inGame&&mode==='online'&&!(S&&S.over))$('#conn').classList.remove('hidden');});
  sock.on('me',d=>{Object.assign(P,{pid:d.pid,name:d.name,changed:d.changed,tr:d.tr,win:d.win,games:d.games,hasPw:d.pw,muted:d.muted});save();refreshMenu();});
  sock.on('friends',d=>{friends=d;renderFriends();$('#fcount').textContent=friends.filter(f=>f.st!=='off').length||'';});
  sock.on('admin:ok',()=>{adminEnabled=true;$('#adminMenu').classList.remove('hidden');toast('Yönetici erişimi verildi');});sock.on('admin:fail',m=>toast(m,3500));sock.on('err',m=>toast(m));sock.on('info',m=>toast(m));
  sock.on('invite',d=>{const b=$('#invite');b.innerHTML='';b.append(el('span','',d.from+' seni '+d.mode+' maça davet ediyor'));const a=el('button','btn green','Kabul'),r=el('button','btn dark','Reddet');a.onclick=()=>{b.classList.add('hidden');send('join',info({code:d.code}));};r.onclick=()=>b.classList.add('hidden');b.append(a,r);b.classList.remove('hidden');clearTimeout(b.h);b.h=setTimeout(()=>b.classList.add('hidden'),60000);});
  sock.on('lobby',l=>renderWait(l));
  sock.on('start',d=>{me=d.pi;myTeam=d.team;nPl=d.n;names=d.names;ret=d.ret;mode='online';sessionStorage.setItem('cfTok',d.token);$('#invite').classList.add('hidden');if(!inGame)enter();});
  sock.on('snap',s=>{S=s;S.at=performance.now();onSnap();});
  CFSocial.attach(sock);CFAdmin.attach(sock);
  sock.on('draft:start',startDraft);sock.on('draft:turn',onDraftTurn);sock.on('draft:pick',onDraftPick);sock.on('draft:end',()=>{if(dr){dr.ended=true;$('#dfTurn').textContent='⚔️ Maç başlıyor…';$('#dfTurn').className='';$('#dfPick').disabled=true;}});sock.on('draft:abort',d=>{if(!dr)return;toast('Draft iptal edildi: '+d.reason,4000);endDraft();});
  sock.on('unbanned',()=>{toast('✅ Banın kaldırıldı! Oyun yenileniyor…',2000);setTimeout(()=>location.reload(),900);});sock.on('banned',showBan);sock.on('appeal:ok',showBan);sock.on('warn',showWarn);sock.on('adm:note',n=>toast('🛡️ '+n.text,3500));
  sock.on('account:ok',d=>{const cur=JSON.parse(localStorage.getItem('cf')||'{}');cur.id=d.id;cur.name=d.name;localStorage.setItem('cf',JSON.stringify(cur));toast('Giriş başarılı, yenileniyor…',1500);setTimeout(()=>location.reload(),600);});sock.on('account:fail',m=>toast(m,3500));
  sock.on('spec:start',startSpec);sock.on('spec:snap',f=>{if(mode!=='spec')return;S=f;S.at=performance.now();onSpecSnap();});sock.on('spec:end',specEnd);
  sock.on('emote',addBubble);
  sock.on('admin:cheats',st=>{for(const k of Object.keys(CHKID)){const sk=SRVKEY[k];if(sk in st){cheats[k]=!!st[sk];const c=$('#'+CHKID[k]);if(c)c.checked=!!st[sk];}}});
}
function renderWait(l){const w=$('#wait');if(!l)return w.classList.add('hidden');w.classList.remove('hidden');w.innerHTML='';
  w.append(el('div','',l.test?'🧪 TEST ODASI · Kod: '+l.code:l.code?'🏠 Oda kodu: '+l.code:((l.mode==='draft'?'Draft':l.mode)+' rakip aranıyor…')),el('div','msgt',l.have+' / '+l.need+' oyuncu'+(l.code?' · arkadaşların bu kodla katılabilir':'')+(l.code&&l.spec===false?' · 🚫 izleme kapalı':'')));
  if(l.test&&l.host){const s=el('button','btn gold','▶ Eksikleri Botla Doldur ve Başlat');s.onclick=()=>sock&&sock.emit('lobby:start');w.append(s);}
  const b=el('button','btn dark','❌ İptal');b.onclick=()=>{if(sock)sock.emit('cancel');w.classList.add('hidden');};w.append(b);}
// Menu
function refreshMenu(){$('#pname').textContent=P.name;$('#plvl').textContent='⚔️ Seviye '+(1+Math.floor((P.games||0)/4));$('#ptr').textContent='🏆 '+P.tr+' kupa';$('#pwin').textContent='🥇 '+(P.win||0)+' zafer';$('#pgold').textContent='💰 '+(P.gold||0)+' altın';$('#parena').textContent=theme()[1];
const pct=Math.min(100,((P.xp||0)%500)/5);$('#seasonFill').style.width=pct+'%';$('#seasonLvl').textContent='Seviye '+(1+Math.floor((P.xp||0)/500));
const b=$('#bRename');b.disabled=!!P.changed;b.textContent=P.changed?'İsim hakkı kullanıldı':'✏️ Yeniden Adlandır';}
$('#bRename').onclick=()=>{if(P.changed)return toast('İsim değiştirme hakkı kullanıldı');if(!sock||!sock.connected)return toast('İsmini değiştirmek için sunucuya bağlı olmalısın');ask({title:'Kullanıcı Adını Değiştir',msg:'DİKKAT: Bu hak yalnızca 1 kez kullanılabilir.',fields:[{ph:'Yeni kullanıcı adı (3-14)',max:14,val:P.name}],ok:'Onayla',onOk:([n],er)=>{if(!/^[\p{L}\p{N}_ -]{3,14}$/u.test(n)){er.textContent='İsim 3-14 karakter olmalı';return false;}send('rename',{name:n});}});};
const setMode=m=>{roomMode=m;$('#m1').classList.toggle('on',m==='1v1');$('#m2').classList.toggle('on',m==='2v2');};
$('#m1').onclick=()=>setMode('1v1');$('#m2').onclick=()=>setMode('2v2');
$('#bPlay').onclick=()=>send('queue',info({mode:'1v1'}));
$('#b2v2').onclick=()=>send('queue',info({mode:'2v2'}));
$('#bDraft').onclick=()=>send('queue',info({mode:'draft'}));
$('#bCreate').onclick=()=>send('create',info({mode:roomMode,spec:$('#roomSpec').checked}));
$('#bJoin').onclick=()=>{const c=$('#code').value.trim();if(c.length<4)return toast('4 haneli oda kodunu yaz');send('join',info({code:c}));};
$('#bBot').onclick=()=>{
  modal(m=>{m.append(el('h3','','🤖 Bot Zorluğu Seç'));const row=el('div','row');for(const[d,label,col]of[['easy','😊 Kolay','green'],['medium','⚔️ Orta','btn'],['hard','💀 Zor','red']]){const b=el('button','btn '+col,label);b.onclick=()=>{closeModal();startBot(d);};row.append(b);}m.append(row);const nb=el('button','btn dark','Vazgeç');nb.onclick=closeModal;m.append(nb);});
};
function startBot(diff){const bd=[];while(bd.length<8){const k=NORMAL_KEYS[Math.random()*NORMAL_KEYS.length|0];if(!bd.includes(k))bd.push(k);}const myDeck=getPlayDeck();sim=new Sim([myDeck,bd]);sim.bots=[false,true];sim.botDiff=diff;me=0;myTeam=0;nPl=2;names=[P.name,'Bot ('+{easy:'Kolay',medium:'Orta',hard:'Zor'}[diff]+')'];ret=null;mode='solo';// Apply cheats to solo sim
sim.cheats=sim.cheats||{};sim.cheats.elixir=cheats.elixir;sim.cheats.invincible=cheats.invincible;sim.cheats.maxdmg=cheats.maxdmg;sim.cheats.stopbot=cheats.stopbot;sim.cheats.fastmatch=cheats.fastmatch;
// Init evo tracking
for(const k of HERO_KEYS)evoProgress[k]=0;for(const k of EVO_KEYS)evoProgress[k]=0;enter();}
const addFriendModal=()=>ask({title:'Arkadaş Ekle',msg:'Eklemek istediğin oyuncunun kullanıcı adını yaz.',fields:[{ph:'Kullanıcı adı',max:14}],ok:'Ekle',onOk:([n],er)=>{if(!n){er.textContent='Kullanıcı adı gir';return false;}if(!send('friend:add',{name:n}))return false;}});
$('#bAddFriend').onclick=$('#fAdd').onclick=addFriendModal;
$('#bFriends').onclick=()=>openSocial('friends');$('#bClan').onclick=()=>openSocial('clan');
$('#tFriends').onclick=()=>openSocial('friends');$('#tClan').onclick=()=>openSocial('clan');$('#sBack').onclick=()=>show('menu');
$('#bChests').onclick=()=>openChests();
// Card screens
const statOf=k=>{const c=CARDS[k];if(c.t==='spell')return c.dmg?c.dmg+' hasar':c.dps?(c.dps*c.dur|0)+' hasar':'etki';if(c.t==='hero')return c.u[0].hp+' can ★';if(c.t==='evolution')return c.u[0].hp+' can ⚡';const u=c.u[0],n=c.u.reduce((a,s)=>a+(s.n||1),0);return u.hp+' can'+(n>1?' ×'+n:'');};
function fillCard(d,key,opt){opt=opt||{};const c=CARDS[key];const isHero=c.t==='hero',isEvo=c.t==='evolution';const rarClass=isHero?'r-legendary':isEvo?'r-epic':'r-'+c.rar;const extraClass=isHero?'hero-card':isEvo?'evo-card':'';d.className='cd '+rarClass+(extraClass?' '+extraClass:'')+(opt.cls?' '+opt.cls:'');d.dataset.k=key;d.replaceChildren();const cv=el('canvas');cv.width=cv.height=96;Sprites.card(cv,key);d.append(cv,el('div','nm',c.n));const dp=el('div','dp');dp.innerHTML='<svg viewBox="0 0 24 30"><use href="#drop"/></svg>';dp.append(el('span','',c.c));d.append(dp);if(opt.kb)d.append(el('div','kb','['+opt.kb+']'));if(opt.stat)d.append(el('div','st',statOf(key)));if(isHero){const badge=el('div','hero-badge','👑');d.append(badge);}if(isEvo){const badge=el('div','evo-badge','⚡');d.append(badge);}return d;}
// Special slots (evo/hero/joker)
let specialSlotTarget=null;
window.openSpecialSlot=(type)=>{specialSlotTarget=type;const f=$('#filters');f.replaceChildren();const btn=el('button','on','← Deste\'ye Dön');btn.onclick=()=>{specialSlotTarget=null;drawCards();};f.append(btn);const g=$('#grid');g.replaceChildren();let keys;if(type==='evo')keys=EVO_KEYS;else if(type==='hero')keys=HERO_KEYS;else keys=[...EVO_KEYS,...HERO_KEYS];// joker accepts both
for(const k of keys){const c=CARDS[k];const d=fillCard(el('div'),k,{stat:1});const isSelected=(type==='evo'&&P.evoDeck===k)||(type==='hero'&&P.heroDeck===k)||(type==='joker'&&P.jokerDeck===k);if(isSelected)d.classList.add('in');d.onclick=()=>{if(type==='evo'){P.evoDeck=P.evoDeck===k?null:k;}else if(type==='hero'){P.heroDeck=P.heroDeck===k?null:k;}else{if(P.jokerDeck===k)P.jokerDeck=null;else{if(P.evoDeck===k){toast('Bu kart zaten Evrim yuvasında!');return;}if(P.heroDeck===k){toast('Bu kart zaten Kahraman yuvasında!');return;}P.jokerDeck=k;}}updateSpecialSlotUI();window.openSpecialSlot(type);};g.append(d);}};
function updateSpecialSlotUI(){const evoS=$('#evoSlot'),heroS=$('#heroSlot'),jokerS=$('#jokerSlot');if(P.evoDeck){const c=CARDS[P.evoDeck];const cv=el('canvas');cv.width=cv.height=64;Sprites.card(cv,P.evoDeck);evoS.replaceChildren(cv,el('div','',c.n));evoS.style.border='.18rem solid #c060ff';}else{evoS.innerHTML='<div style="font-size:1.5rem">⚡</div><div>Evrim Yuvası</div><div style="font-size:.58rem;opacity:.7">Sadece Evrim kartı</div>';evoS.style.border=''}
if(P.heroDeck){const c=CARDS[P.heroDeck];const cv=el('canvas');cv.width=cv.height=64;Sprites.card(cv,P.heroDeck);heroS.replaceChildren(cv,el('div','',c.n));heroS.style.border='.18rem solid #ffd23f';}else{heroS.innerHTML='<div style="font-size:1.5rem">👑</div><div>Kahraman Yuvası</div><div style="font-size:.58rem;opacity:.7">Sadece Kahraman kartı</div>';heroS.style.border=''}
if(P.jokerDeck){const c=CARDS[P.jokerDeck];const cv=el('canvas');cv.width=cv.height=64;Sprites.card(cv,P.jokerDeck);jokerS.replaceChildren(cv,el('div','',c.n));jokerS.style.border='.18rem solid #3fe8e8';}else{jokerS.innerHTML='<div style="font-size:1.5rem">🃏</div><div>Joker Yuvası</div><div style="font-size:.58rem;opacity:.7">Evrim veya Kahraman</div>';jokerS.style.border=''}
}
let editMode=false,cat='Tümü',draft=[];
function openCards(edit){editMode=edit;draft=P.deck.slice();cat='Tümü';specialSlotTarget=null;show('cards');$('#cTitle').textContent=edit?'Deste Düzenle (8 kart)':'Kart Koleksiyonu ('+KEYS.length+' kart)';for(const id of['#deckBar','#avg','#cSave','#specialSlots'])$(id).classList.toggle('hidden',!edit);if(edit)updateSpecialSlotUI();drawCards();}
function drawCards(){if(specialSlotTarget)return;// Don't redraw while in special slot view
  const normalCards=NORMAL_KEYS;const cats=['Tümü',...new Set(normalCards.map(k=>CARDS[k].cat))];const f=$('#filters');f.replaceChildren();for(const c of cats){const b=el('button',c===cat?'on':'',c);b.onclick=()=>{cat=c;drawCards();};f.append(b);}
  const g=$('#grid');g.replaceChildren();
  for(const k of normalCards.filter(k=>cat==='Tümü'||CARDS[k].cat===cat).sort((a,b)=>CARDS[a].c-CARDS[b].c)){
    const d=fillCard(el('div'),k,{stat:1,cls:editMode&&draft.includes(k)?'in':''});
    d.onclick=()=>{if(!editMode){const c=CARDS[k];return toast(c.n+' · '+c.cat+' · '+{common:'Sıradan',rare:'Nadir',epic:'Destansı',legendary:'Efsanevi'}[c.rar]+' · '+statOf(k)+(c.desc?' — '+c.desc:''),c.desc?5000:2200);};
      const i=draft.indexOf(k);if(i>=0)draft.splice(i,1);else if(draft.length<8)draft.push(k);else return toast('Deste dolu: önce bir kartı çıkar');drawCards();};
    g.append(d);}
  if(editMode){
    const nCols=Math.min(8,draft.length||1);const bar=$('#deckBar');bar.style.gridTemplateColumns='repeat('+Math.max(8,draft.length)+',1fr)';bar.replaceChildren();
    for(let i=0;i<8;i++){const d=el('div');if(draft[i]){fillCard(d,draft[i]);d.onclick=()=>{draft.splice(i,1);drawCards();};}else d.className='cd';bar.append(d);}
    $('#avg').textContent='Ortalama iksir: '+(draft.length?(draft.reduce((a,k)=>a+CARDS[k].c,0)/draft.length).toFixed(1):'-')+'  ·  '+draft.length+'/8';}
}
$('#cSave').onclick=()=>{if(draft.length!==8)return toast('Destede 8 kart olmalı');P.deck=draft.slice();save();toast('✅ Deste kaydedildi');show('menu');};
$('#cBack').onclick=()=>show('menu');$('#bColl').onclick=()=>openCards(false);$('#bDeck').onclick=()=>openCards(true);
// Chests
function openChests(){show('chests');renderChests();}
$('#chestBack').onclick=()=>show('menu');
const CHEST_TYPES=[{id:'wooden',name:'Ahşap Sandık',color:'#8B4513',gems:0,cards:2,gold:50},{id:'silver',name:'Gümüş Sandık',color:'#C0C0C0',gems:0,cards:5,gold:120},{id:'golden',name:'Altın Sandık',color:'#FFD700',gems:1,cards:10,gold:280},{id:'magical',name:'Sihirli Sandık',color:'#9B59B6',gems:3,cards:20,gold:500},{id:'legendary',name:'Efsanevi Sandık',color:'#F39C12',gems:8,cards:40,gold:1000}];
function renderChests(){const g=$('#chestGrid');g.replaceChildren();if(!P.chests||!P.chests.length){P.chests=[{type:'wooden',opened:false},{type:'silver',opened:false},{type:'golden',opened:false}];save();}for(const ch of P.chests){const ct=CHEST_TYPES.find(t=>t.id===ch.type)||CHEST_TYPES[0];const d=el('div','');d.style.cssText='text-align:center;cursor:pointer;padding:.8rem;background:linear-gradient(160deg,#1a2a60,#0d1540);border:.12rem solid '+ct.color+';border-radius:.85rem;transition:transform .15s';d.innerHTML='<div style="font-size:3rem;margin-bottom:.5rem">'+(ch.opened?'📭':'📦')+'</div><div style="font-weight:800;color:'+ct.color+'">'+ct.name+'</div><div style="font-size:.7rem;opacity:.8;margin-top:.3rem">'+ct.cards+' kart · '+ct.gold+' altın</div>';d.addEventListener('mouseenter',()=>d.style.transform='scale(1.05)');d.addEventListener('mouseleave',()=>d.style.transform='');if(!ch.opened){d.onclick=()=>openChest(ch,ct);}g.append(d);}const addBtn=el('button','btn gold','+ Yeni Sandık Al');addBtn.style.cssText='grid-column:1/-1;padding:1rem';addBtn.onclick=()=>{if(P.gold>=100){P.gold-=100;P.chests.push({type:['wooden','silver','golden'][Math.floor(Math.random()*3)],opened:false});save();renderChests();toast('Yeni sandık eklendi!')}else toast('Yeterli altın yok! (100 altın gerekli)');};g.append(addBtn);}
function openChest(ch,ct){ch.opened=true;const cards=[];for(let i=0;i<ct.cards;i++){const k=NORMAL_KEYS[Math.floor(Math.random()*NORMAL_KEYS.length)];cards.push(k);}const gold=ct.gold+(Math.random()*ct.gold*.5|0);P.gold=Math.min(99999,(P.gold||0)+gold);P.xp=(P.xp||0)+ct.cards*10;save();renderChests();modal(m=>{m.append(el('h3','','🎉 Sandık Açıldı!'));m.append(el('div','msgt',ct.name+' açıldı!'));m.append(el('div','',`+${gold} 💰 altın`));const cg=el('div','');cg.style.cssText='display:grid;grid-template-columns:repeat(5,1fr);gap:.4rem;max-height:12rem;overflow:auto;margin:.5rem 0';for(const k of cards.slice(0,10)){const d=el('div');d.style.cssText='text-align:center;font-size:.6rem';const cv=el('canvas');cv.width=cv.height=56;Sprites.card(cv,k);d.append(cv,el('div','',CARDS[k].n.substring(0,8)));cg.append(d);}m.append(cg);if(cards.length>10)m.append(el('div','msgt','... ve '+( cards.length-10)+' kart daha'));const btn=el('button','btn gold','Harika!');btn.onclick=closeModal;m.append(btn);});}
// Social
function openSocial(tab){show('social');$('#tFriends').classList.toggle('on',tab==='friends');$('#tClan').classList.toggle('on',tab==='clan');$('#pFriends').classList.toggle('hidden',tab!=='friends');$('#pClan').classList.toggle('hidden',tab!=='clan');if(tab==='friends')renderFriends();else CFSocial.showClan();}
const STL={on:'Çevrimiçi',off:'Çevrimdışı',match:'Maçta'};
function renderFriends(){const l=$('#flist');if(!l)return;l.replaceChildren();if(!sock||!sock.connected)return l.append(el('div','msgt','Arkadaş listesi için sunucuya bağlı olmalısın.'));if(!friends.length)l.append(el('div','msgt','Henüz arkadaşın yok. "Arkadaş Ekle" ile ekleyebilirsin.'));for(const f of[...friends].sort((a,b)=>(b.st!=='off')-(a.st!=='off')||a.name.localeCompare(b.name))){const r=el('div','item');r.append(el('span','dot '+f.st),el('b','',f.name),el('small','',STL[f.st]+' · '+f.tr+' kupa'));for(const m of['1v1','2v2']){const b=el('button','mini',m+' Davet');b.disabled=f.st!=='on';b.onclick=()=>send('friend:invite',info({pid:f.pid,mode:m}));r.append(b);}const rm=el('button','mini red','Çıkar');rm.onclick=()=>{if(confirm(f.name+' arkadaş listenden çıkarılsın mı?'))send('friend:remove',{pid:f.pid});};r.append(rm);l.append(r);}}
// Game state
const cv=$('#cv'),ctx=cv.getContext('2d');
let T=20,dpr=1,bg=null,shake=0,sel=-1,mouse=null,resultShown=false,last=0,acc=0,frameNo=0,lastCr='';
const vis=new Map(),parts=[],fx=[],handEls=[];
let vx=0,vy=0;
const V=(x,y)=>{vx=myTeam?(W-x)*T:x*T;vy=myTeam?(H-y)*T:y*T;};
const handEl=$('#hand'),nextEl=$('#next');
for(let i=0;i<4;i++){const d=el('div','cd');d.onpointerdown=e=>{e.preventDefault();if(!S)return;sel=sel===i?-1:i;markSel();};handEl.append(d);handEls.push(d);}
const markSel=()=>handEls.forEach((d,i)=>d.classList.toggle('sel',i===sel));
// Düzen: arena + üst çubuk + kart destesi tek ekrana sığar. Arena genişliği (--aw) ve kart genişliği (--cw) buradan hesaplanır.
function layout(){if(!inGame)return;const g=$('#game');if(g.classList.contains('hidden'))return;
  const vw=document.documentElement.clientWidth||innerWidth,vh=document.documentElement.clientHeight||innerHeight;
  const wide=vw>=760&&vw/vh>=1.05;g.classList.toggle('wide',wide);
  const GAP=8,PAD=16,set=aw=>{g.style.setProperty('--aw',aw+'px');g.style.setProperty('--cw',Math.max(40,(aw-PAD-4*GAP)/4.7)+'px');};
  const maxW=wide?Math.min(vw*.5,vh):vw-8;let aw=Math.max(108,Math.min(maxW,(vh-260)*W/H));aw=Math.floor(aw/W)*W;set(aw);
  for(let i=0;i<3;i++){// deste/üst çubuk/şerit gerçek yüksekliklerini ölç, kalan alana arenayı sığdır
    const cs=getComputedStyle(g),pad=parseFloat(cs.paddingTop)+parseFloat(cs.paddingBottom),rg=parseFloat(cs.rowGap)||0;
    const rows=[$('#topbar'),$('#hudR')];if(!wide&&$('#strip').offsetHeight>0)rows.push($('#strip'));
    const other=rows.reduce((s,e)=>s+e.offsetHeight,0)+rg*rows.length+pad;
    let n=Math.max(108,Math.min(maxW,(vh-other)*W/H));n=Math.floor(n/W)*W;if(n===aw)break;aw=n;set(aw);}
  const w=aw,h=aw*H/W;dpr=Math.min(2,window.devicePixelRatio||1);cv.style.width=w+'px';cv.style.height=h+'px';cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);T=w/W;ctx.setTransform(dpr,0,0,dpr,0,0);bg=null;}
addEventListener('resize',layout);addEventListener('orientationchange',()=>setTimeout(layout,200));document.addEventListener('fullscreenchange',()=>setTimeout(layout,100));
// Hero ability system
let heroAbilityKey=null,heroCooldown=0,heroMaxCd=12;
window.useHeroAbility=()=>{if(!inGame||!sim||!S||heroCooldown>0)return;if(!heroAbilityKey)return;const c=CARDS[heroAbilityKey];if(!c||!c.ability)return;const ab=c.ability;if(S.el<2){toast('İksir yetmiyor');return;}// Apply ability
const hand=sim.p[me];hand.el=Math.max(0,hand.el-2);// Cost 2 elixir
if(ab.r&&ab.dmg){const tgt=sim.ents.find(e=>e.team!==myTeam&&e.k==='t'&&e.key==='princess');if(tgt)sim.aoe(myTeam,tgt.x,tgt.y,ab.r,ab.dmg,{air:true,spell:true});}heroCooldown=ab.cd||12;heroMaxCd=ab.cd||12;toast('⚡ '+ab.name+' kullanıldı!');};
function updateHeroUI(){const btn=$('#heroAbilityBtn');if(!heroAbilityKey||!inGame){btn.classList.add('hidden');return;}btn.classList.remove('hidden');const ab=CARDS[heroAbilityKey]?.ability;if(!ab)return;$('#heroAbilityName').textContent=ab.name;if(heroCooldown>0){btn.classList.remove('ready');btn.classList.add('cooldown');$('#heroAbilityCd').textContent=Math.ceil(heroCooldown)+'sn';heroCooldown-=.05;}else{btn.classList.add('ready');btn.classList.remove('cooldown');$('#heroAbilityCd').textContent='Hazır!';}}
// Evolution tracking UI
let lastEvoN=-1;function updateEvoUI(){const container=$('#evoBadges');container.replaceChildren();if(!inGame||!S)return;const deck=P.deck.concat(P.evoDeck||[],P.heroDeck||[],P.jokerDeck||[]).filter(Boolean);for(const k of deck){const c=CARDS[k];if(c&&c.t==='evolution'){const prog=evoProgress[k]||0;const need=c.evolveCount||3;const pct=Math.min(100,prog/need*100);const d=el('div','evo-prog');const bar=el('div','evo-bar');const fill=el('div','evo-bar-fill');fill.style.width=pct+'%';bar.append(fill);d.append(el('span','',c.n.replace(' ⚡','')),bar,el('span','',prog+'/'+need));container.append(d);}}if(container.children.length!==lastEvoN){lastEvoN=container.children.length;setTimeout(layout,0);}}
function enter(){if(dr)endDraft(true);inGame=true;resultShown=false;sel=-1;S=null;vis.clear();parts.length=0;fx.length=0;shake=0;acc=0;bg=null;lastCr='';handEls.forEach(d=>{d.dataset.k='';});$('#result').classList.add('hidden');$('#wait').classList.add('hidden');show('game');const sp=mode==='spec';$('#game').classList.toggle('spec',sp);$('#allyBox').classList.toggle('hidden',sp||nPl!==4);$('#rBtn').textContent=sp?'👁 Maç Listesi':'🏠 Ana Menü';$('#leave').textContent=sp?'✖':'🏳';$('#leave').title=sp?'İzlemeyi bırak':'Pes Et';bubbles.length=0;closeEmote();
if(sp){const t=i=>names.slice(i*(nPl/2),(i+1)*(nPl/2)).join(' & ');$('#names').textContent='👁 '+t(0)+'  vs  '+t(1);}else{const op=myTeam?0:2;$('#names').textContent=nPl===4?names[me]+' & '+names[me^1]+'  vs  '+names[op]+' & '+names[op+1]:names[me]+'  vs  '+names[1-me];}// Setup hero
const myFullDeck=getPlayDeck();heroAbilityKey=mode==='spec'?null:(myFullDeck.find(k=>CARDS[k]&&CARDS[k].t==='hero')||null);heroCooldown=0;lastEvoN=-1;// Init evo progress
for(const k of EVO_KEYS)evoProgress[k]=0;requestAnimationFrame(layout);setTimeout(layout,120);}
// Arena background
function decor(g,x,y,kind,s){g.save();g.translate(x,y);if(kind==='tree'){g.fillStyle='#6b4a2a';g.fillRect(-s*.08,0,s*.16,s*.35);for(const[dx,dy,r,c]of[[0,-.25,.42,'#2f8a3a'],[-.25,-.05,.32,'#3a9a44'],[.25,-.05,.32,'#3a9a44']]){g.fillStyle=c;g.beginPath();g.arc(dx*s,dy*s,r*s,0,7);g.fill();}}else if(kind==='pine'){g.fillStyle='#5a3a1a';g.fillRect(-s*.06,s*.1,s*.12,s*.3);for(let i=0;i<3;i++){g.fillStyle=i%2?'#2a7a3a':'#1f6a30';g.beginPath();g.moveTo(0,-s*.55+i*s*.22);g.lineTo(-s*(.25+i*.12),s*.05+i*s*.2);g.lineTo(s*(.25+i*.12),s*.05+i*s*.2);g.fill();}}else if(kind==='ice'||kind==='crystal'){const c=kind==='ice'?['#bfe9ff','#7cc8f0']:['#d9a0ff','#8a4bd9'];for(const[dx,h,w]of[[-.18,.5,.14],[0,.7,.17],[.2,.4,.12]]){g.fillStyle=c[0];g.strokeStyle=c[1];g.lineWidth=2;g.beginPath();g.moveTo(dx*s,-h*s);g.lineTo((dx-w)*s,.2*s);g.lineTo((dx+w)*s,.2*s);g.closePath();g.fill();g.stroke();}}else if(kind==='lava'){g.fillStyle='#2e2224';g.beginPath();g.ellipse(0,0,s*.4,s*.3,0,0,7);g.fill();g.strokeStyle='#ff7a1a';g.lineWidth=2;g.beginPath();g.moveTo(-s*.25,-s*.1);g.lineTo(0,s*.05);g.lineTo(s*.2,-s*.12);g.stroke();}else{g.fillStyle='#f5d76a';g.fillRect(-s*.1,-s*.45,s*.2,s*.6);g.fillStyle='#c99a1a';g.fillRect(-s*.18,s*.1,s*.36,s*.12);g.fillStyle='#ffe9a0';g.beginPath();g.arc(0,-s*.5,s*.13,0,7);g.fill();}g.restore();}
function makeBg(){const th=theme(),c=document.createElement('canvas');c.width=cv.width;c.height=cv.height;const g=c.getContext('2d');g.scale(dpr,dpr);let sd=13;const rnd=()=>(sd=sd*16807%2147483647)/2147483647;
// Checkerboard base
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const dark=(x+y)&1;g.fillStyle=dark?th[2]:th[3];g.fillRect(x*T,y*T,T+1,T+1);}
// Grass texture lines
for(let i=0;i<800;i++){g.fillStyle=i&1?'rgba(255,255,255,.06)':'rgba(0,0,0,.07)';g.fillRect(rnd()*W*T,rnd()*H*T,1.5,T*(.1+rnd()*.15));}
function stone(x0,y0,x1,y1){const px=x0*T,py=y0*T,pw=(x1-x0)*T,ph=(y1-y0)*T;g.fillStyle=th[6];g.fillRect(px,py,pw,ph);g.strokeStyle='rgba(0,0,0,.2)';g.lineWidth=1;for(let r=0;r*T*.7<ph;r++){const yy=py+r*T*.7;g.beginPath();g.moveTo(px,yy);g.lineTo(px+pw,yy);g.stroke();for(let q=(r&1)*T*.5;q<pw;q+=T){g.beginPath();g.moveTo(px+q,yy);g.lineTo(px+q,yy+T*.7);g.stroke();}}g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=2;g.strokeRect(px,py,pw,ph);}
// Paths / stone roads
for(const b of BR)stone(b-1.3,3.5,b+1.3,H-3.5);
for(const y of[KING_Y,H-KING_Y])stone(3.5,y-.7,14.5,y+.7);
// Shadow under river
g.fillStyle='rgba(0,0,0,.18)';g.fillRect(0,(RV-1.1)*T,W*T,2.2*T);
// River
const rg=g.createLinearGradient(0,(RV-.6)*T,0,(RV+.6)*T);rg.addColorStop(0,th[4]);rg.addColorStop(.5,th[4]+'cc');rg.addColorStop(1,th[4]);g.fillStyle=rg;g.fillRect(0,(RV-.6)*T,W*T,1.2*T);
// River banks
g.fillStyle='#6a6e7a';g.fillRect(0,(RV-.72)*T,W*T,.14*T);g.fillRect(0,(RV+.58)*T,W*T,.14*T);
// Bridges
for(const b of BR){const x0=(b-BH)*T,bw=BH*2*T,y0=(RV-.8)*T,bh=1.6*T;
  // Bridge gradient
  const bg2=g.createLinearGradient(x0,y0,x0+bw,y0+bh);bg2.addColorStop(0,'#c2854a');bg2.addColorStop(1,'#a07038');g.fillStyle=bg2;g.fillRect(x0,y0,bw,bh);
  // Bridge planks
  g.strokeStyle='#5e3c1a';g.lineWidth=1.5;for(let k=0;k<=12;k++){g.beginPath();g.moveTo(x0+k*bw/12,y0);g.lineTo(x0+k*bw/12,y0+bh);g.stroke();}
  // Rails
  g.fillStyle='#7a5028';g.fillRect(x0-3,y0-4,bw+6,6);g.fillRect(x0-3,y0+bh-2,bw+6,6);
  // Posts
  for(const px of[x0,x0+bw]){g.fillStyle='#5e3c1a';g.fillRect(px-5,y0-7,10,12);g.fillRect(px-5,y0+bh-5,10,12);}}
// Border
g.strokeStyle='#6b4520';g.lineWidth=7;g.strokeRect(3,3,W*T-6,H*T-6);
g.fillStyle='#8a5a2a';for(let i=0;i<=W;i+=2)for(const yy of[3,H*T-3]){g.beginPath();g.arc(i*T,yy,5,0,7);g.fill();}
// Decorations
for(let i=0;i<16;i++){const x=i&1?1.1:W-1.1,y=2+rnd()*(H-4);if(Math.abs(y-RV)>2.5)decor(g,x*T,y*T,th[5],T*1.5);}
// Team zones (subtle tint)
const blueZone=g.createLinearGradient(0,(RV+1)*T,0,H*T);blueZone.addColorStop(0,'rgba(30,80,255,0)');blueZone.addColorStop(1,'rgba(30,80,255,.08)');g.fillStyle=blueZone;g.fillRect(0,(RV+1)*T,W*T,H*T-(RV+1)*T);
const redZone=g.createLinearGradient(0,0,0,(RV-1)*T);redZone.addColorStop(0,'rgba(255,30,30,.08)');redZone.addColorStop(1,'rgba(255,30,30,0)');g.fillStyle=redZone;g.fillRect(0,0,W*T,(RV-1)*T);
return c;}
const colOf=e=>{if(e.k==='t')return e.team===myTeam?'#2a60d8':'#c0302a';return e.team===myTeam?'#2f7bff':'#e0392f';};
const rubbleAt=[];
function consume(s){for(const ev of s.ev){if(ev.e==='die'&&ev.k==='t')rubbleAt.push([ev.team,ev.v,ev.lane,ev.x,ev.y]);if(ev.e==='die'&&ev.k!=='t'){for(let i=0;i<6;i++)parts.push({x:ev.x+Math.random()-.5,y:ev.y+Math.random()-.5,vx:(Math.random()-.5)*3,vy:-(1+Math.random()*2),c:colOf({team:ev.team,k:'u'}),s:.18+Math.random()*.18,l:.6+Math.random()*.5,m:.8});}if(ev.e==='boom'){fx.push({k:'ring',x:ev.x,y:ev.y,r:1.2,c:SPELLCOL[ev.c||'fireball']||'#ff7a2a',l:.6,m:.6});shake=Math.max(shake,8);for(let i=0;i<12;i++)parts.push({x:ev.x,y:ev.y,vx:(Math.random()-.5)*5,vy:-(1+Math.random()*4),c:i%2?'#ff9a1a':'#ffe36a',s:.2+Math.random()*.2,l:.8+Math.random()*.5,m:1.1});}if(ev.e==='spell'){fx.push({k:'ring',x:ev.x,y:ev.y,r:ev.r||1,c:SPELLCOL[ev.key]||'#fff',l:.5,m:.5});}if(ev.e==='hit'){fx.push({k:'ring',x:ev.x,y:ev.y,r:.5,c:'#ffea00',l:.3,m:.3});}if(ev.e==='bolt'){fx.push({k:'bolt',x:ev.x,y:ev.y,l:.4,m:.4});}if(ev.e==='chain'){fx.push({k:'arc',x:ev.x,y:ev.y,x2:ev.x2,y2:ev.y2,l:.3,m:.3});}if(ev.e==='shot'){fx.push({k:'shot',x:ev.x,y:ev.y,x2:ev.x2,y2:ev.y2,v:ev.v,l:.4,m:.4});}if(ev.e==='dmg'){fx.push({k:'num',x:ev.x,y:ev.y-1,v:ev.v,l:.8,m:.8});}if(ev.e==='ot'){toast('⏰ UZATMA! 2x İksir!',3000);}if(ev.e==='play'){// Track evolution usage
const c=CARDS[ev.key];if(c&&ev.team===myTeam&&mode!=='spec'){// Track play count for base card
for(const ek of EVO_KEYS){const ec=CARDS[ek];if(ec&&ec.evolveFrom===ev.key){evoProgress[ek]=(evoProgress[ek]||0)+1;}}}}}}
const fmt=s=>{s=Math.max(0,Math.ceil(s));return(s/60|0)+':'+String(s%60).padStart(2,'0');};
const crowns=n=>Array.from({length:3},(_,i)=>'<span class="'+(i<n?'':'off')+'">'+CROWN+'</span>').join('');
function onSnap(){const s=S;consume(s);$('#time').textContent=fmt(s.ph==='ot'?300-s.t:180-s.t);$('#mode').textContent=s.ph==='ot'?'🔥 UZATMA':s.t>=120?'⚡ 2x İKSİR':'';const ck=s.cr.join();if(ck!==lastCr){lastCr=ck;$('#cMe').innerHTML=crowns(s.cr[myTeam]);$('#cOp').innerHTML=crowns(s.cr[1-myTeam]);}$('#elFill').style.width=s.el*10+'%';$('#elNum').textContent=Math.floor(s.el);for(let i=0;i<4;i++){const k=s.hand[i],d=handEls[i];if(d.dataset.k!==k)fillCard(d,k,{kb:i+1});d.classList.toggle('dis',CARDS[k].c>s.el);d.classList.toggle('sel',sel===i);}const nx=s.hand[4];if(nextEl.dataset.k!==nx)fillCard(nextEl,nx);if(s.ally){$('#allyN').textContent=names[s.ally.pi]+(s.ally.last?' · '+CARDS[s.ally.last].n:'');$('#allyFill').style.width=s.ally.el*10+'%';}updateEvoUI();if(s.over&&!resultShown)result(s);}
function result(s){resultShown=true;sel=-1;const w=s.win===myTeam,d=s.win<0,isOnline=mode==='online',four=nPl===4;const delta=d?0:w?(isOnline?(four?20:30):15):-(isOnline?(four?15:25):10);const goldEarned=w?(50+Math.random()*30|0):(10+Math.random()*20|0);const xpEarned=w?80:30;if(mode==='solo'){P.games++;if(w)P.win++;P.tr=Math.max(0,P.tr+delta);P.gold=Math.min(99999,(P.gold||0)+goldEarned);P.xp=(P.xp||0)+xpEarned;save();if(sock&&sock.connected)sock.emit('solo',{w:d?undefined:w});}sessionStorage.removeItem('cfTok');$('#result .box').classList.toggle('lose',!w&&!d);$('#rTitle').textContent=d?'⚔️ BERABERLİK':w?'🏆 ZAFER!':'💀 MAĞLUBİYET';$('#rSub').textContent=s.cr[myTeam]+' taç  —  '+s.cr[1-myTeam]+' taç';$('#rTr').textContent=(delta>=0?'+':'')+delta+' kupa';$('#rStats').innerHTML='💰 +'+goldEarned+' altın  &nbsp; ⭐ +'+xpEarned+' XP';$('#rCrowns').innerHTML=Array.from({length:3},(_,i)=>CROWN.replace('<svg',`<svg class="${i<s.cr[myTeam]?'won':'lost'}" style="--d:${.5+i*.4}s"`)).join('');$('#rClan').classList.toggle('hidden',ret!=='clan');setTimeout(()=>{$('#result').classList.remove('hidden');if(w)startConfetti();},800);}
const toMenu=tab=>{const wasSpec=mode==='spec';if(wasSpec&&sock)sock.emit('spec:leave');$('#game').classList.remove('spec');inGame=false;mode='menu';spec=null;sim=null;S=null;$('#result').classList.add('hidden');stopConfetti();heroAbilityKey=null;heroCooldown=0;if(wasSpec)CFSocial.openSpec();else if(tab)openSocial(tab);else show('menu');};
$('#rBtn').onclick=()=>toMenu();$('#rClan').onclick=()=>toMenu('clan');
$('#leave').onclick=()=>{if(mode==='spec'){toMenu();return;}if(!confirm('Teslim olmak istiyor musun?'))return;if(mode==='solo')sim.finish(1-myTeam);else if(sock){sock.emit('leave');if(nPl===4)toMenu();}};
// Canvas drawing
function bar(x,y,w,f,mine){ctx.fillStyle='#000b';ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x-w/2-1,y-1,w+2,8,3);else ctx.rect(x-w/2-1,y-1,w+2,8);ctx.fill();ctx.fillStyle=mine?'#41e06a':'#ff5a4a';ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x-w/2,y,Math.max(2,w*f),6,2);else ctx.rect(x-w/2,y,Math.max(2,w*f),6);ctx.fill();}
function drawEnt(e,x,y,t){const col=colOf(e),mine=e.team===myTeam,R=e.r*T;
if(e.k==='t'){const s=e.r*2*T*1.1,top=y-s*.95;Sprites.tower(ctx,x,y,s,col,e.v==='king',e.act,t);const by=Math.max(top-9,T*.9),ty=Math.max(top-18,T*.45);bar(x,by,Math.max(R*1.8,T*2),Math.max(0,e.hp/e.mh),mine);ctx.fillStyle='#fff';ctx.strokeStyle='#000';ctx.lineWidth=3;ctx.font='900 '+Math.max(10,T*.55|0)+'px sans-serif';ctx.textAlign='center';ctx.strokeText(e.hp,x,by-T*.3);ctx.fillText(e.hp,x,by-T*.3);return;}
ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(x,y+R*.75,R*1.05,R*.42,0,0,Math.PI*2);ctx.fill();
const lift=e.air?T*.8:0,bob=e.k==='u'&&!e.dep?Math.abs(Math.sin(t*9+e.id))*-R*.12:0,cy=y-lift+bob;
ctx.save();if(e.dep){ctx.globalAlpha=.6;ctx.translate(x,cy);ctx.scale(1+Math.sin(t*14)*.05,1+Math.sin(t*14)*.05);ctx.translate(-x,-cy);}
Sprites.draw(ctx,e.v,x,cy,R*1.3,{col,t,ak:e.ak,id:e.id});ctx.restore();
if(e.fr){ctx.fillStyle='rgba(140,225,255,.55)';ctx.beginPath();ctx.arc(x,cy,R*1.25,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#8fe3ff';ctx.lineWidth=2;ctx.stroke();}
if(e.st){ctx.fillStyle='#fff6a0';for(let i=0;i<3;i++){const a=t*6+i*2.1;ctx.beginPath();ctx.arc(x+Math.cos(a)*R*.8,cy-R*1.5+Math.sin(a)*R*.25,3,0,Math.PI*2);ctx.fill();}}
if(e.sh>0){ctx.strokeStyle='#ffe14a';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(x,cy,R*1.3,-2.4,-.7);ctx.stroke();}
if(e.hp<e.mh)bar(x,cy-R*1.9-5,Math.max(R*2,T*.9),e.hp/e.mh,mine);}
function pj(p,now){const f=Math.min(1,p.f+(performance.now()-S.at)/1000/p.dur),c=SPELLCOL[p.key]||'#fff';
if(p.key==='fireball'||p.key==='rocket'||p.key==='meteor'){const x=p.sx+(p.x-p.sx)*f,y=p.sy+(p.y-p.sy)*f,hh=Math.sin(Math.PI*f)*T*3;V(p.x,p.y);ctx.fillStyle='rgba(0,0,0,.22)';ctx.beginPath();ctx.ellipse(vx,vy,T*.5,T*.25,0,0,Math.PI*2);ctx.fill();for(let i=1;i<=4;i++){const ff=Math.max(0,f-i*.04);V(p.sx+(p.x-p.sx)*ff,p.sy+(p.y-p.sy)*ff);ctx.globalAlpha=.5-i*.1;ctx.fillStyle=c;ctx.beginPath();ctx.arc(vx,vy-Math.sin(Math.PI*ff)*T*3,T*(.5-i*.07),0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;V(x,y);Sprites.spell(ctx,p.key,vx,vy-hh,T*1.7,now*8);}
else if(p.key==='arrows'){for(let i=0;i<16;i++){const a=i*2.4,rr=Math.sqrt((i+.5)/16)*p.r,st=(i%4)*.08,ff=Math.min(1,Math.max(0,(f-st)/.7));V(p.x+Math.cos(a)*rr,p.y+Math.sin(a)*rr);ctx.globalAlpha=Math.min(1,ff*3);Sprites.proj(ctx,'arrow',vx,vy-(1-ff)*T*12,Math.PI/2,T*1.6);}ctx.globalAlpha=1;}
else if(p.key==='zap'||p.key==='lightning'){V(p.x,p.y);const hgt=T*14*(1-f);ctx.strokeStyle='#fffbb0';ctx.lineWidth=p.key==='zap'?3:5;ctx.beginPath();ctx.moveTo(vx,vy-hgt);for(let j=1;j<=6;j++)ctx.lineTo(vx+(Math.random()-.5)*T*.8,vy-hgt+j*hgt/6);ctx.stroke();ctx.strokeStyle=c;ctx.beginPath();ctx.arc(vx,vy,p.r*T*f,0,Math.PI*2);ctx.stroke();}
else{V(p.x,p.y);ctx.strokeStyle=c;ctx.globalAlpha=.6;ctx.lineWidth=2;ctx.beginPath();ctx.arc(vx,vy,p.r*T*(.4+f*.6),0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;Sprites.spell(ctx,p.key,vx,vy-(1-f)*T*10,T*1.6,now*6);}}
const order=[];
function render(dt,now){if(!bg)bg=makeBg();const cw=cv.width/dpr,ch=cv.height/dpr;ctx.save();if(shake>.3){ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);shake*=Math.pow(.02,dt);}else shake=0;ctx.drawImage(bg,0,0,cw,ch);ctx.textAlign='center';ctx.textBaseline='middle';
// River animation
ctx.save();ctx.beginPath();ctx.rect(0,(RV-.55)*T,cw,1.1*T);for(const b of BR)ctx.rect((b-BH)*T,(RV-.8)*T,BH*2*T,1.6*T);ctx.clip('evenodd');ctx.strokeStyle='rgba(255,255,255,.38)';ctx.lineWidth=2;for(let i=0;i<28;i++){const x=((i*1.3+now*1.6)%(W+2)-1)*T,y=(RV-.3+(i%3)*.3)*T;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+T*.3,y-T*.12,x+T*.6,y);ctx.stroke();}ctx.restore();
if(!S){ctx.restore();return;}frameNo++;
// Rubble
const alive=new Set();for(const e of S.ents)if(e.k==='t')alive.add(e.team+e.v+e.lane);for(const r of rubbleAt)if(!alive.has(r[0]+r[1]+r[2])){V(r[3],r[4]);Sprites.rubble(ctx,vx,vy,T*3);}
// Placement preview
const card=sel>=0?CARDS[S.hand[sel]]:null;
if(card&&card.t!=='spell'&&!card.any){ctx.fillStyle='rgba(220,36,36,.26)';for(const l of[0,1]){const dp=Sim.openDepth(myTeam,l,S.ents),x0=l?9:0;let y0,y1;if(myTeam===0){y0=0;y1=RV-dp;}else{y0=RV+dp;y1=H;}if(y1<=y0)continue;V(x0,y0);const ax=vx,ay=vy;V(x0+9,y1);ctx.fillRect(Math.min(ax,vx),Math.min(ay,vy),Math.abs(vx-ax),Math.abs(vy-ay));}}
// Zone effects
for(const z of S.zs){V(z.x,z.y);const c=SPELLCOL[z.key]||'#fff';ctx.globalAlpha=.3*(1-z.f*.5);ctx.fillStyle=c;ctx.beginPath();ctx.arc(vx,vy,z.r*T,0,Math.PI*2);ctx.fill();ctx.globalAlpha=.85;ctx.strokeStyle=c;ctx.lineWidth=2;ctx.stroke();ctx.globalAlpha=1;if(z.key==='log'||z.key==='boulderRush')Sprites.spell(ctx,z.key,vx,vy,T*2.6,now);else for(let i=0;i<5;i++){const a=now*2+i*1.26,rr2=z.r*T*.6*((i%3+1)/3);Sprites.spell(ctx,z.key,vx+Math.cos(a)*rr2,vy+Math.sin(a)*rr2*.8,T*.9,now+i);}}
// Entities
const k=1-Math.exp(-dt*16);order.length=0;
for(const e of S.ents){let v=vis.get(e.id);if(!v){v={x:e.x,y:e.y,s:0};vis.set(e.id,v);}v.x+=(e.x-v.x)*k;v.y+=(e.y-v.y)*k;v.s=frameNo;v.e=e;order.push(v);}
if(frameNo%120===0)for(const[id,v]of vis)if(v.s<frameNo-60)vis.delete(id);
order.sort((a,b)=>myTeam?b.y-a.y:a.y-b.y);
for(let pass=0;pass<2;pass++)for(const v of order){if(!!v.e.air!==!!pass)continue;V(v.x,v.y);drawEnt(v.e,vx,vy,now);}
// Projectiles
for(const p of S.pj)pj(p,now);
// Particles
for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.l-=dt;if(p.l<=0){parts.splice(i,1);continue;}p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=5*dt;// gravity
V(p.x,p.y);ctx.globalAlpha=Math.min(1,p.l/p.m*1.5);ctx.fillStyle=p.c;ctx.fillRect(vx,vy,p.s*T,p.s*T);}ctx.globalAlpha=1;
// FX
for(let i=fx.length-1;i>=0;i--){const f=fx[i];f.l-=dt;if(f.l<=0){fx.splice(i,1);continue;}const a=f.l/f.m;ctx.globalAlpha=a;ctx.lineWidth=3;if(f.k==='ring'){V(f.x,f.y);ctx.strokeStyle=f.c;ctx.shadowColor=f.c;ctx.shadowBlur=8;ctx.beginPath();ctx.arc(vx,vy,f.r*T*(1.2-a*.6),0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;}else if(f.k==='shot'){const q=1-a;V(f.x+(f.x2-f.x)*q,f.y+(f.y2-f.y)*q);const sx=vx,sy=vy-T*.6;V(f.x2,f.y2);Sprites.proj(ctx,f.v,sx,sy,Math.atan2(vy-T*.3-sy,vx-sx),T*1.6);}else if(f.k==='arc'){V(f.x,f.y);const ax=vx,ay=vy-T*.4;V(f.x2,f.y2);ctx.strokeStyle='#fff56a';ctx.shadowColor='#7ab8ff';ctx.shadowBlur=10;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(ax,ay);for(let j=1;j<5;j++)ctx.lineTo(ax+(vx-ax)*j/5+(Math.random()-.5)*T*.5,ay+(vy-T*.4-ay)*j/5+(Math.random()-.5)*T*.5);ctx.lineTo(vx,vy-T*.4);ctx.stroke();ctx.shadowBlur=0;}else if(f.k==='bolt'){V(f.x,f.y);ctx.strokeStyle='#fff56a';ctx.shadowColor='#ffe840';ctx.shadowBlur=12;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(vx,vy-T*6);for(let j=1;j<=6;j++)ctx.lineTo(vx+(Math.random()-.5)*T*.8*(j<6),vy-T*6+j*T);ctx.stroke();ctx.shadowBlur=0;}else if(f.k==='num'){V(f.x,f.y-(1-a)*1.5);ctx.font='900 '+Math.max(12,T*.8|0)+'px sans-serif';ctx.fillStyle='#ffe36a';ctx.strokeStyle='#000';ctx.lineWidth=4;ctx.strokeText(f.v,vx,vy);ctx.fillText(f.v,vx,vy);}}ctx.globalAlpha=1;
// Card placement preview
if(card&&mouse){const ok=Sim.canPlace(myTeam,card,mouse.x,mouse.y,S.ents);V(mouse.x,mouse.y);if(card.t==='spell'){ctx.globalAlpha=.35;ctx.fillStyle=SPELLCOL[card.key]||'#fff';ctx.shadowColor=SPELLCOL[card.key]||'#fff';ctx.shadowBlur=15;ctx.beginPath();ctx.arc(vx,vy,card.r*T,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;ctx.shadowBlur=0;ctx.strokeStyle=ok?'#fff':'#f55';ctx.setLineDash([6,4]);ctx.lineWidth=2;ctx.stroke();ctx.setLineDash([]);}else{ctx.globalAlpha=.65;Sprites.draw(ctx,card.u[0].v||card.key,vx,vy,T*.7,{col:ok?'#2f7bff':'#e5413a',t:now});ctx.globalAlpha=1;ctx.strokeStyle=ok?'#6f6':'#f55';ctx.lineWidth=3;ctx.shadowColor=ok?'#4f4':'#f44';ctx.shadowBlur=8;ctx.beginPath();ctx.arc(vx,vy+T*.4,T*.9,0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;}}ctx.restore();
drawBubbles(now);
// Hero ability cooldown update
updateHeroUI();}
// Input
function toArena(e){const r=cv.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return null;let x=(e.clientX-r.left)/r.width*W,y=(e.clientY-r.top)/r.height*H;if(myTeam){x=W-x;y=H-y;}return{x,y};}
function place(a){if(!S||S.over||sel<0)return false;const c=CARDS[S.hand[sel]];if(S.el<c.c&&!cheats.elixir){toast('İksir yetmiyor',900);return false;}if(!Sim.canPlace(myTeam,c,a.x,a.y,S.ents)){toast('Buraya yerleştirilemez',900);return false;}if(mode==='solo')sim.play(me,sel,a.x,a.y);else if(sock)sock.emit('play',{i:sel,x:a.x,y:a.y});// Track evolution progress
const key=S.hand[sel];for(const ek of EVO_KEYS){const ec=CARDS[ek];if(ec&&ec.evolveFrom===key)evoProgress[ek]=(evoProgress[ek]||0)+1;}sel=-1;markSel();return true;}
addEventListener('pointermove',e=>{if(inGame)mouse=toArena(e);});
addEventListener('pointerup',e=>{if(!inGame||sel<0||e.button!==0)return;if(e.target.closest&&e.target.closest('#emoteBtn,#emotePanel'))return;const a=toArena(e);if(a){mouse=a;place(a);}});
addEventListener('contextmenu',e=>{if(inGame){e.preventDefault();sel=-1;markSel();}});
addEventListener('keydown',e=>{if(!inGame||e.target.tagName==='INPUT')return;if(e.key==='Escape'){sel=-1;markSel();return;}if(e.key==='q'||e.key==='Q'){useHeroAbility();return;}const n='1234'.indexOf(e.key);if(n<0||e.key.length!==1||!S)return;if(sel===n){if(mouse)place(mouse);else toast('İmleci arenaya getir',900);}else{sel=n;markSel();}});
// Particles & confetti
const fxc=$('#fx'),fg=fxc.getContext('2d');
const sparks=Array.from({length:80},()=>({x:Math.random(),y:Math.random(),s:.5+Math.random()*2.5,v:.015+Math.random()*.055,p:Math.random()*6,c:Math.random()<.3?'#ffd23f':Math.random()<.5?'#4a90ff':'#c060ff'}));
function menuFx(now,dt){if(fxc.width!==innerWidth||fxc.height!==innerHeight){fxc.width=innerWidth;fxc.height=innerHeight;}fg.clearRect(0,0,fxc.width,fxc.height);for(const s of sparks){s.y-=s.v*dt;if(s.y<-.05){s.y=1.05;s.x=Math.random();}const x=(s.x+Math.sin(now+s.p)*.012)*fxc.width,y=s.y*fxc.height;fg.globalAlpha=.4+.6*Math.sin(now*3+s.p);fg.fillStyle=s.c;fg.shadowColor=s.c;fg.shadowBlur=14;fg.beginPath();fg.arc(x,y,s.s*1.8,0,Math.PI*2);fg.fill();}fg.globalAlpha=1;fg.shadowBlur=0;}
const conf=$('#conf'),cg=conf.getContext('2d');let confetti=[],confOn=false;
function startConfetti(){conf.width=innerWidth;conf.height=innerHeight;confOn=true;confetti=Array.from({length:200},()=>({x:Math.random()*conf.width,y:-Math.random()*conf.height*.6,vx:(Math.random()-.5)*130,vy:110+Math.random()*240,r:Math.random()*7,vr:(Math.random()-.5)*12,c:['#ffd23f','#ff5a4a','#3fa7ff','#4cff6a','#e56bff','#ffffff'][Math.random()*6|0],w:5+Math.random()*8}));}
function stopConfetti(){confOn=false;cg.clearRect(0,0,conf.width,conf.height);}
function confFx(dt){if(!confOn)return;cg.clearRect(0,0,conf.width,conf.height);let live=0;for(const p of confetti){p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=p.vr*dt;if(p.y<conf.height+20)live++;cg.save();cg.translate(p.x,p.y);cg.rotate(p.r);cg.fillStyle=p.c;cg.shadowColor=p.c;cg.shadowBlur=4;cg.fillRect(-p.w/2,-p.w/4,p.w,p.w/2);cg.restore();}cg.shadowBlur=0;if(!live)stopConfetti();}
function frame(ts){requestAnimationFrame(frame);const dt=Math.min(.1,(ts-last)/1000||.016);last=ts;const now=ts/1000;if(!inGame){menuFx(now,dt);return;}confFx(dt);if(mode==='solo'&&sim){acc+=dt;let stepped=false;while(acc>=.05){acc-=.05;if(!sim.over){sim.step(.05);stepped=true;}}if(stepped||(sim.over&&!resultShown)){S=sim.snap(me);S.at=performance.now();sim.ev.length=0;onSnap();}}render(dt,now);}
// ================= DRAFT MODU =================
let dr=null,drT=0;
const SPDL=s=>s<=.9?'Yavaş':s<=1.4?'Orta':s<=2?'Hızlı':'Çok hızlı',RARL={common:'Yaygın',rare:'Nadir',epic:'Destansı',legendary:'Efsanevi'};
function cardInfo(k){const c=CARDS[k],rows=[['İksir',c.c],['Nadirlik',RARL[c.rar]||c.rar],['Tür',c.t==='spell'?'Büyü':c.t==='building'?'Bina':'Birlik · '+c.cat]],tags=[];
  if(c.t==='spell'){if(c.dmg)rows.push(['Hasar',c.dmg]);if(c.dps)rows.push(['Hasar',c.dps+'/sn × '+c.dur+' sn']);rows.push(['Etki alanı',c.r]);if(c.kb)tags.push('Geri itme');if(c.st)tags.push('Sersemletir');if(c.fr)tags.push('Dondurur');if(c.pull)tags.push('Çeker');if(c.bolt)tags.push(c.bolt+' hedef');if(c.log)tags.push('Yuvarlanır');if(c.zone)tags.push('Süreli alan');if(c.spawn)tags.push('İskelet çıkarır');return{rows,tags,desc:c.desc};}
  const u=c.u[0],n=c.u.reduce((a,s)=>a+(s.n||1),0);rows.push(['Can',u.hp+(u.shield?' + '+u.shield+' kalkan':'')+(n>1?' ×'+n:'')]);
  if(u.dmg>1||c.t==='building'&&u.dmg)rows.push(['Hasar',(u.ramp?u.ramp[0]+'→'+u.ramp[2]:u.dmg)+(n>1?' ×'+n:'')+(u.sp?' (alan)':'')]);if(u.kami)rows.push(['Patlama',u.kami.dmg+' alan hasarı']);
  if(u.hit&&u.dmg>1)rows.push(['Saldırı hızı',u.hit+' sn']);if(c.t!=='building'){rows.push(['Hareket',SPDL(u.spd||1)]);}if(u.dmg>0)rows.push(['Menzil',u.rng?u.rng:'Yakın']);if(c.t==='building')rows.push(['Ömür',(u.life||30)+' sn']);
  rows.push(['Hedef',u.kami||u.bo?'Yalnızca bina':u.ha||c.t==='building'&&u.ha?'Yer + Hava':u.dmg>0?'Yalnızca yer':'—']);
  if(u.air)tags.push('Hava');if(u.sp)tags.push('Alan hasarı');if(u.shield)tags.push('Kalkan');if(u.charge)tags.push('Hücum');if(u.ramp)tags.push('Isınır');if(u.leech)tags.push('Can çalar');if(u.thorns)tags.push('Diken');if(u.chain)tags.push('Zincir');if(u.heal)tags.push('İyileştirir');if(u.haste)tags.push('Hız aurası');if(u.spawn)tags.push('Birlik çağırır');if(u.slowHit)tags.push('Yavaşlatır');if(u.ds)tags.push('Ölünce bölünür');if(u.gen)tags.push('İksir üretir');
  return{rows,tags,desc:c.desc};}
function startDraft(d){if(inGame&&mode!=='spec')return;dr=Object.assign({},d,{picks:[[],[]],taken:new Map(),sel:null,sent:false,endLocal:0,turn:d.order[d.n],built:false});for(const h of d.history){dr.picks[h.pi].push(h.key);dr.taken.set(h.key,h.pi);}dr.endLocal=performance.now()+Math.max(0,(d.ends-Date.now()));show('draft');buildDraft();clearInterval(drT);drT=setInterval(tickDraft,80);renderDraft();}
function endDraft(quiet){clearInterval(drT);dr=null;if(!quiet&&!inGame)show('menu');}
function buildDraft(){const pool=$('#dfPool');pool.replaceChildren();const nm=dr.names,me_=dr.you,op=1-me_;$('#dfNames').innerHTML='<span class="me">🔵 '+nm[me_]+' (🏆'+dr.trs[me_]+')</span><span class="opp">'+nm[op]+' (🏆'+dr.trs[op]+') 🔴</span>';$('#dfMineL').textContent='Senin destenin';$('#dfOppL').textContent=nm[op]+' destesi';
  for(const k of dr.pool){const d=fillCard(el('div'),k,{stat:1});d.dataset.k=k;d.onclick=()=>{if(!dr||dr.taken.has(k))return;dr.sel=k;renderDraft();};pool.append(d);}
  for(const id of['dfMine','dfOpp']){const s=$('#'+id);s.replaceChildren();for(let i=0;i<8;i++)s.append(el('div','dfslot'+(id==='dfOpp'?' opp':'')));}dr.built=true;}
function renderDraft(){if(!dr)return;const mine=dr.turn===dr.you&&!dr.ended&&dr.n<16;
  for(const d of $('#dfPool').children){const k=d.dataset.k,tk=dr.taken.get(k);d.classList.toggle('tk-me',tk===dr.you);d.classList.toggle('tk-opp',tk!==undefined&&tk!==dr.you);d.classList.toggle('sel',dr.sel===k);let o=d.querySelector('.own');if(tk!==undefined){if(!o){o=el('div','own');d.append(o);}o.textContent=tk===dr.you?'✓':'✕';o.style.color=tk===dr.you?'#7fd0ff':'#ff8a7a';}else if(o)o.remove();}
  [[dr.you,'dfMine'],[1-dr.you,'dfOpp']].forEach(([pi,id])=>{const sl=$('#'+id).children;dr.picks[pi].forEach((k,i)=>{if(sl[i]&&sl[i].dataset.k!==k){sl[i].replaceChildren();const cv=el('canvas');cv.width=cv.height=64;Sprites.card(cv,k);sl[i].append(cv);sl[i].dataset.k=k;sl[i].title=CARDS[k].n;sl[i].classList.add('fill');}});});
  const t=$('#dfTurn');t.className=mine?'me':'opp';t.textContent=dr.ended||dr.n>=16?'⚔️ Maç başlıyor…':mine?'🟡 SIRA SENDE! Bir kart seç':'⏳ '+dr.names[dr.turn]+' seçiyor…';$('#dfCount').textContent='Seçim '+Math.min(16,dr.n+1)+' / 16';
  const info=dr.sel&&dr.taken.get(dr.sel)===undefined?dr.sel:null,dt=$('#dfDetail');dt.replaceChildren();
  if(!info)dt.append(el('div','msgt',mine?'Bir karta dokun, ayrıntılarını gör ve "SEÇ" ile onayla.':'Rakip seçerken kartları inceleyebilirsin.'));
  else{const c=CARDS[info],ci=cardInfo(info);dt.append(el('h3','',c.n));for(const[l,v]of ci.rows){const r=el('div','dfrow');r.append(el('span','',l),el('b','',String(v)));dt.append(r);}if(ci.tags.length){const tg=el('div','dftags');ci.tags.forEach(x=>tg.append(el('span','dftag',x)));dt.append(tg);}if(ci.desc)dt.append(el('div','dfdesc',ci.desc));}
  const pb=$('#dfPick');pb.disabled=!(mine&&info&&!dr.sent);pb.textContent=info?'SEÇ: '+CARDS[info].n:'SEÇ';}
function tickDraft(){if(!dr)return;const rem=Math.max(0,(dr.endLocal-performance.now())/1000),mine=dr.turn===dr.you;$('#dfSec').textContent=dr.n>=16?'—':Math.ceil(rem);$('#dfSec').classList.toggle('low',mine&&rem<=5&&dr.n<16);$('#dfFill').style.transform='scaleX('+(dr.n>=16?0:Math.min(1,rem/dr.secs))+')';}
function onDraftTurn(t){if(!dr||t.id!==dr.id)return;dr.n=t.n;dr.turn=t.pi;dr.sent=false;dr.secs=t.secs;dr.endLocal=performance.now()+Math.max(0,t.ends-t.now);renderDraft();}
function onDraftPick(p){if(!dr||p.id!==dr.id)return;if(dr.taken.has(p.key))return;dr.picks[p.pi].push(p.key);dr.taken.set(p.key,p.pi);dr.n=p.n+1;if(dr.sel===p.key)dr.sel=null;dr.sent=false;renderDraft();const t=$('#dfPool').querySelector('[data-k="'+p.key+'"]');if(t){t.classList.add('just');setTimeout(()=>t.classList.remove('just'),600);}if(p.auto&&p.pi===dr.you)toast('⏱ Süre doldu: rastgele '+CARDS[p.key].n+' seçildi',2200);}
$('#dfPick').onclick=()=>{if(!dr||!dr.sel||dr.turn!==dr.you||dr.sent)return;dr.sent=true;$('#dfPick').disabled=true;sock.emit('draft:pick',{id:dr.id,key:dr.sel});};
$('#dfLeave').onclick=()=>{if(confirm('Draftı terk etmek istiyor musun? (Maç iptal olur)'))send('draft:leave');};
addEventListener('keydown',e=>{if(dr&&e.key==='Enter'&&e.target.tagName!=='INPUT')$('#dfPick').click();});
// ================= BAN / UYARI / HESAP =================
function showBan(b){inGame=false;mode='menu';sim=null;S=null;dr&&endDraft(true);for(const id of['#conn','#wait','#modal','#adminMenu','#result'])$(id).classList.add('hidden');const box=$('#banBox');const prevTxt=(box.querySelector('textarea')||{}).value||'';box.replaceChildren();box.append(el('h3','','⛔ Hesabın kısıtlandı'));box.append(el('div','msgt','Sebep: '+b.reason));
  const left=b.until?Math.max(0,b.until-Date.now()):0;box.append(el('div','msgt',b.type==='permanent'?'Ban türü: KALICI':'Ban bitişi: '+new Date(b.until).toLocaleString('tr-TR')+' (yaklaşık '+(left>=36e5?Math.ceil(left/36e5)+' saat':Math.ceil(left/6e4)+' dakika')+' kaldı)'));
  if(b.appeal){const a=b.appeal;box.append(el('div','msgt',a.status==='open'?'📨 İtirazın alındı, yönetici incelemesini bekliyor.':a.status==='rejected'?'❌ İtirazın reddedildi'+(a.note?': '+a.note:'.'):'✅ İtirazın kabul edildi.'));}
  if(b.canAppeal){const ta=el('textarea');ta.placeholder='Neden haksız olduğunu düşünüyorsun? (en az 10 karakter)';ta.maxLength=500;ta.value=prevTxt;const sb=el('button','btn gold','İtiraz Gönder');sb.onclick=()=>{if(ta.value.trim().length<10)return toast('En az 10 karakter yaz');if(sock&&sock.connected)sock.emit('appeal:submit',{text:ta.value});else toast('Bağlantı yok, sayfayı yenile');};box.append(ta,sb);}
  const rl=el('button','btn dark','Yeniden Dene');rl.onclick=()=>location.reload();box.append(rl);$('#banScreen').classList.remove('hidden');if(sock&&!sock.connected&&sock.connect)setTimeout(()=>sock.connect(),400);}
function showWarn(w){modal(m=>{m.append(el('h3','','⚠️ Yönetici Uyarısı'));m.append(el('div','msgt',w.text));const b=el('button','btn gold','Anladım');b.onclick=closeModal;m.append(b);});}
$('#bAccount').onclick=()=>modal(m=>{m.append(el('h3','','🔐 Hesap'));m.append(el('div','msgt',P.hasPw?'Hesabın şifreyle korunuyor. Şifreni değiştirebilirsin.':'Hesabını bir şifreyle koru; böylece başka cihazdan da girebilirsin.'));
  const old=el('input');old.type='password';old.placeholder='Mevcut şifre';old.maxLength=64;const n1=el('input');n1.type='password';n1.placeholder='Yeni şifre (en az 6 karakter)';n1.maxLength=64;if(P.hasPw)m.append(old);m.append(n1);
  const sv=el('button','btn green',P.hasPw?'Şifreyi Değiştir':'Şifre Belirle');sv.onclick=()=>{if(n1.value.length<6)return toast('Şifre en az 6 karakter olmalı');if(send('account:setpw',{pw:n1.value,old:old.value}))closeModal();};m.append(sv);
  m.append(el('div','lbl','Başka cihazdan giriş'));const un=el('input'),pw=el('input');un.placeholder='Kullanıcı adı';un.maxLength=14;pw.type='password';pw.placeholder='Şifre';pw.maxLength=64;m.append(un,pw);const lg=el('button','btn blue','Bu Hesaba Gir');lg.onclick=()=>{if(!un.value.trim()||!pw.value)return toast('Kullanıcı adı ve şifre gir');send('account:login',{name:un.value,pw:pw.value});};m.append(lg);const x=el('button','btn dark','Kapat');x.onclick=closeModal;m.append(x);});
// ================= İZLEYİCİ MODU =================
let spec=null,specUsed=[];
function startSpec(d){if(inGame&&mode!=='spec')return;spec=d;mode='spec';me=-1;myTeam=0;nPl=d.n;names=d.names;ret=null;sim=null;S=null;specUsed=d.names.map(()=>0);buildSpecInfo(d);enter();}
function buildSpecInfo(d){const rows=$('#specRows');rows.replaceChildren();d.names.forEach((n,i)=>{const r=el('div','spr '+(i<d.n/2?'blue':'red'));r.dataset.i=i;const hd=el('div','sprh');hd.append(el('b','',n),el('small','',d.trs[i]==null?'Bot':'🏆'+d.trs[i]));const eb=el('div','eb');const f=el('i');f.id='spEl'+i;eb.append(f);hd.append(eb);const u=el('div','spu');u.id='spUsed'+i;r.append(hd,u);rows.append(r);});
  $('#specRp').classList.toggle('hidden',!d.replay);$('#specView').textContent=d.replay?'🎞️ Tekrar':'👁 İzleyici: 1';}
function onSpecSnap(){const s=S;consume(s);$('#time').textContent=fmt(s.ph==='ot'?300-s.t:180-s.t);$('#mode').textContent=(spec&&spec.replay?'🎞️ TEKRAR · ':'')+(s.ph==='ot'?'🔥 UZATMA':s.t>=120?'⚡ 2x İKSİR':'');
  const ck=s.cr.join();if(ck!==lastCr){lastCr=ck;$('#cMe').innerHTML=crowns(s.cr[0]);$('#cOp').innerHTML=crowns(s.cr[1]);}
  s.els.forEach((v,i)=>{const f=$('#spEl'+i);if(f)f.style.width=v*10+'%';const u=$('#spUsed'+i);if(u&&s.used[i]&&specUsed[i]!==s.used[i].length){for(let k=specUsed[i];k<s.used[i].length;k++){const cv=el('canvas');cv.width=cv.height=40;cv.title=CARDS[s.used[i][k]].n;Sprites.card(cv,s.used[i][k]);u.append(cv);}while(u.children.length>10)u.firstChild.remove();specUsed[i]=s.used[i].length;}});
  if(!(spec&&spec.replay))$('#specView').textContent='👁 İzleyici: '+s.v;else if(s.rp)$('#specView').textContent='🎞️ Tekrar · '+s.rp.speed+'x · '+Math.min(100,Math.round(s.rp.t/Math.max(1,s.rp.dur)*100))+'%';}
function specEnd(d){if(mode!=='spec'||resultShown)return;resultShown=true;const w=d.win,n=d.names,half=n.length/2,tn=t=>n.slice(t*half,(t+1)*half).join(' & ');
  $('#result .box').classList.remove('lose');$('#rTitle').textContent=w<0?'⚔️ BERABERLİK':'🏆 '+tn(w)+' KAZANDI';$('#rSub').textContent=d.cr[0]+' taç  —  '+d.cr[1]+' taç';$('#rTr').textContent=(d.replay?'Tekrar bitti':'Maç bitti')+' · '+fmt(d.t);
  $('#rStats').textContent='Kullanılan kart: '+d.used.map((u,i)=>n[i]+' '+u.length).join(' · ');$('#rCrowns').innerHTML='';$('#rClan').classList.add('hidden');setTimeout(()=>$('#result').classList.remove('hidden'),700);}
document.querySelectorAll('#specRp button').forEach(b=>b.onclick=()=>{if(sock)sock.emit('replay:speed',{s:+b.dataset.s});});
// ================= MAÇ İÇİ HIZLI MESAJ =================
const QMSG=['İyi oyun!','Merhaba!','Teşekkürler!','Harika!','Şanslıydın!','Tekrar deneyelim!','Güzel hamle!','Birlikte oynayalım!'],QEMO=['😂','😎','😮','😭','👑','🔥','👍','❤️','⚔️','💪'];
let bubbles=[],lastEmo=0;
function closeEmote(){$('#emotePanel').classList.add('hidden');}
(function(){const p=$('#emotePanel'),mg=el('div','emg');QMSG.forEach((t,i)=>{const b=el('button','emsg',t);b.onclick=()=>sendEmote('m',i);mg.append(b);});const eg=el('div','eme');QEMO.forEach((t,i)=>{const b=el('button','',t);b.onclick=()=>sendEmote('e',i);eg.append(b);});p.append(mg,eg);
  $('#emoteBtn').onclick=e=>{e.stopPropagation();p.classList.toggle('hidden');};document.addEventListener('pointerdown',e=>{if(!p.classList.contains('hidden')&&!e.target.closest('#emotePanel,#emoteBtn'))closeEmote();});})();
function sendEmote(k,id){const now=Date.now();if(now-lastEmo<1500){toast('Biraz bekle…',700);return;}lastEmo=now;closeEmote();const b=$('#emoteBtn');b.disabled=true;setTimeout(()=>b.disabled=false,1500);
  if(mode==='solo')addBubble({pi:me,team:myTeam,k,id});else if(mode==='online'&&sock)sock.emit('emote',{k,id});}
function addBubble(d){if(!inGame)return;bubbles=bubbles.filter(b=>b.pi!==d.pi||b.k!==d.k);bubbles.push({pi:d.pi,team:d.team,k:d.k,id:d.id,t:performance.now()});}
function drawBubbles(now){const tn=performance.now();bubbles=bubbles.filter(b=>tn-b.t<3400);const cw=cv.width/dpr;
  for(const b of bubbles){const a=(tn-b.t)/1000,al=a>2.8?Math.max(0,1-(a-2.8)/.6):1,pop=a<.3?1+Math.sin(a/.3*Math.PI)*.18:1,sc=a<.12?a/.12:pop;const ax=9+(nPl===4?((b.pi%2)?2.3:-2.3):0),ay=b.team===0?H-KING_Y-3.6:KING_Y+3.6;V(ax,ay);
    ctx.save();ctx.globalAlpha=al;ctx.textAlign='center';ctx.textBaseline='middle';const fs=Math.max(11,T*.62|0);
    if(b.k==='m'){ctx.font='800 '+fs+'px sans-serif';const tx=QMSG[b.id],w=ctx.measureText(tx).width+T*.9,h=fs*1.9;let x=Math.min(cw-w/2-3,Math.max(w/2+3,vx));ctx.translate(x,vy);ctx.scale(sc,sc);
      ctx.fillStyle='#fff';ctx.strokeStyle=b.team===myTeam||mode==='spec'&&b.team===0?'#2f7bff':'#e0392f';ctx.lineWidth=2.5;ctx.beginPath();if(ctx.roundRect)ctx.roundRect(-w/2,-h/2,w,h,h/2.4);else ctx.rect(-w/2,-h/2,w,h);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.moveTo(-T*.25,h/2-1);ctx.lineTo(0,h/2+T*.4);ctx.lineTo(T*.25,h/2-1);ctx.closePath();ctx.fillStyle='#fff';ctx.fill();ctx.fillStyle='#0b1f66';ctx.fillText(tx,0,1);}
    else{const r=T*1.15;let x=Math.min(cw-r-3,Math.max(r+3,vx));ctx.translate(x,vy-Math.sin(a*5)*T*.12);ctx.scale(sc,sc);ctx.fillStyle='rgba(255,255,255,.96)';ctx.strokeStyle=b.team===myTeam||mode==='spec'&&b.team===0?'#2f7bff':'#e0392f';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(0,0,r,0,7);ctx.fill();ctx.stroke();ctx.font=(r*1.35|0)+'px sans-serif';ctx.fillText(QEMO[b.id],0,r*.08);}
    ctx.restore();}}
// ================= DIŞA AÇILAN API (social.js için) =================
window.CF={$,el,toast,modal,closeModal,show,send,info,BADGE,screens,openSocial,getP:()=>P,ask,getSock:()=>sock};window.openAdminPanel=()=>{if(!adminEnabled)return toast('Yetkisiz erişim!');$('#adminMenu').classList.add('hidden');CFAdmin.open();};
$('#bLb').onclick=()=>CFSocial.openLb();$('#bSpec').onclick=()=>CFSocial.openSpec();$('#bNotif').onclick=()=>CFSocial.openNotifs();$('#lbBack').onclick=$('#specBack').onclick=()=>show('menu');
refreshMenu();show('menu');connect();requestAnimationFrame(frame);
})();
