// ════════════════════════════════════════════════
//  SIMULATION ENGINE
// ════════════════════════════════════════════════
(function(root,isNode){
'use strict';
const C=isNode?require('./cards.js'):root.CARDS;const CARDS=C;
const W=18,H=32,RV=16,BR=[3.5,14.5],BH=1.6,TF=.35,AGGRO=5.5,KING_Y=4.6;
let RNG=Math.random;const mulberry=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const hyp=Math.hypot,clamp=(v,a,b)=>v<a?a:v>b?b:v;
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=RNG()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]];}return a;};
const TW={princess:{hp:1400,dmg:90,hit:.8,rng:7.5,r:1.4},king:{hp:2400,dmg:100,hit:1,rng:7,r:1.9}};
class Sim{
constructor(decks,seed,opts){
  this.opts=opts||{};this.towerHp=this.opts.towerHp|0;this.seed=seed;this.rnd=seed==null?Math.random:mulberry(seed>>>0);RNG=this.rnd;this.tickN=0;
  this.n=decks.length;this.t=0;this.nid=1;this.ents=[];this.zones=[];this.pend=[];this.ev=[];
  this.over=false;this.winner=-1;this.phase='reg';this.crowns=[0,0];
  this.bots=decks.map(()=>false);this.bt=decks.map(()=>2);
  this.p=decks.map(d=>({el:5,q:shuffle(d),last:null}));
  this.cheats={elixir:false,invincible:false,maxdmg:false,stopbot:false,fastmatch:false};this.cpi=new Set([0]);this.cteams=new Set([0]);
  for(const tm of[0,1]){const ky=tm?KING_Y:H-KING_Y,py=tm?6.5:H-6.5;this.tower(tm,'king',9,ky,0);this.tower(tm,'princess',3.5,py,0);this.tower(tm,'princess',14.5,py,1);}
}
tm(pi){return this.n===2?pi:pi>>1;}
tower(team,key,x,y,lane){const s=TW[key],th=this.towerHp||s.hp;this.ents.push(Object.assign({},s,{id:this.nid++,team,own:-1,k:'t',key,v:key,x,y,lane,hp:th,mh:th,cd:1,act:key!=='king',ha:1,st:0,fr:0,sl:0,dep:0,sh:0,tg:0,rt:0}));}
mk(team,s,x,y,dep,own){const e=Object.assign({rng:.25,r:.5,mass:1,hit:1,dmg:0},s,{id:this.nid++,team,own,k:s.life?'b':'u',x,y,mh:s.hp,sh:s.shield||0,cd:(s.hit||1)*.5,dep,st:0,fr:0,sl:0,tg:0,rt:0,run:0,sc:s.spawn?s.spawn.every:0,gt:0,lm:s.life||0});this.ents.push(e);return e;}
static openDepth(team,lane,ents){const al=ents.some(e=>e.k==='t'&&e.team!==team&&e.key==='princess'&&e.lane===lane);const other=ents.some(e=>e.k==='t'&&e.team!==team&&e.key==='princess'&&e.lane!==lane);return al?0:other?8:13;}
static canPlace(team,c,x,y,ents){if(!(x>=.5&&x<=W-.5&&y>=.5&&y<=H-.5))return false;if(c.t==='spell')return true;for(const e of ents)if(e.k==='t'&&hyp(e.x-x,e.y-y)<e.r*.75+.5)return false;if(Math.abs(y-RV)<.9)return false;if(team===0?y>RV:y<RV)return true;if(c.any)return true;return Math.abs(y-RV)<=Sim.openDepth(team,x<9?0:1,ents);}
play(pi,i,x,y){
  RNG=this.rnd;if(this.over||!(pi>=0&&pi<this.n)||!Number.isInteger(i)||i<0||i>3)return false;
  x=+x;y=+y;if(!isFinite(x)||!isFinite(y))return false;
  const p=this.p[pi],team=this.tm(pi),key=p.q[i],c=C[key];
  if(!c)return false;
  const cost=(this.cheats.elixir&&this.cpi.has(pi))?0:c.c;
  if(p.el<cost||!Sim.canPlace(team,c,x,y,this.ents))return false;
  p.el-=cost;p.q[i]=p.q[4];p.q.splice(4,1);p.q.push(key);p.last=key;
  this.deploy(team,key,c,x,y,pi);this.ev.push({e:'play',team,own:pi,key,x,y});return true;
}
deploy(team,key,c,x,y,own){if(c.t==='spell')return this.cast(team,key,c,x,y,own);for(const s of c.u){const n=s.n||1;for(let i=0;i<n;i++){const a=i/n*6.283+RNG(),rr=n>1?.9:0;const ent=this.mk(team,s,clamp(x+Math.cos(a)*rr,.5,W-.5),clamp(y+Math.sin(a)*rr,.5,H-.5),1,own);ent.key=key;}if(s.land){this.aoe(team,x,y,s.land.r,s.land.dmg,{air:false});this.ev.push({e:'boom',x,y,r:s.land.r});}}}
cast(team,key,d,x,y,own){if(d.log)return this.land(team,key,d,x,y,own);let sx=x,sy=team===0?H:0,dur=.5;const src=this.ents.filter(e=>e.k==='t'&&e.team===team).sort((a,b)=>hyp(a.x-x,a.y-y)-hyp(b.x-x,b.y-y))[0];if(src){sx=src.x;sy=src.y;}if(key==='fireball'||key==='rocket')dur=clamp(hyp(sx-x,sy-y)/(key==='rocket'?13:16),.35,1.4);else if(key==='arrows'){dur=.8;sx=x;sy=y-12;}else if(d.bolt){dur=.35;sx=x;sy=y-14;}else if(d.fr)dur=.3;else if(d.dmg)dur=.25;this.pend.push({t:0,dur,team,key,d,x,y,own,sx,sy});}
land(team,key,d,x,y,own){if(d.log)this.zones.push({team,key,x,y,r:d.r,t:0,dur:d.dur,vy:team===0?-d.vy:d.vy,gr:1,once:d.dmg,kb:d.kb,hit:new Set(),own});else if(d.bolt){const c=this.ents.filter(e=>e.team!==team&&hyp(e.x-x,e.y-y)-e.r<=d.r).sort((a,b)=>b.hp-a.hp).slice(0,d.bolt);for(const e of c){this.ev.push({e:'bolt',x:e.x,y:e.y});this.hurt(e,d.dmg,true);if(e.hp>0)e.st=Math.max(e.st,d.st||0);}}else if(d.zone)this.zones.push({team,key,x,y,r:d.r,t:0,dur:d.dur,dps:d.dps,pull:d.pull,bld:d.bld,slow:d.slow,spawn:d.spawn,sc:0,own});else this.aoe(team,x,y,d.r,d.dmg,{air:!!d.air,spell:true,kb:d.kb,st:d.st,fr:d.fr});this.ev.push({e:'spell',key,x,y,r:d.r});}
hurt(t,d,spell){if(t.hp<=0||t.dead)return;if(this.cheats.invincible&&this.cteams.has(t.team))return;
if(spell&&t.k==='t')d*=TF;if(spell===true&&d>=1)this.ev.push({e:'dmg',x:t.x,y:t.y,v:Math.round(d)});if(t.sh>0){const a=Math.min(t.sh,d);t.sh-=a;d-=a;}t.hp-=d;if(t.k==='t'&&t.key==='king')t.act=true;if(t.hp<=0)this.die(t);}
die(e){if(e.dead)return;e.dead=true;e.hp=0;this.ev.push({e:'die',x:e.x,y:e.y,k:e.k,r:e.r,team:e.team,v:e.v||e.key});if(e.ds)for(let i=0;i<e.ds.n;i++){const a=i/e.ds.n*6.283;this.mk(e.team,e.ds.spec,e.x+Math.cos(a)*.7,e.y+Math.sin(a)*.7,.3,e.own).key=e.key;}if(e.dsl)this.aoe(e.team,e.x,e.y,e.dsl.r,0,{air:false,sl:e.dsl.sl});if(e.bomb){this.aoe(e.team,e.x,e.y,e.bomb.r,e.bomb.dmg,{air:false});this.ev.push({e:'boom',x:e.x,y:e.y,r:e.bomb.r});}if(e.k==='t')this.towerDown(e);}
towerDown(e){const o=1-e.team;if(e.key==='king'){this.crowns[o]=3;return this.finish(o);}this.crowns[o]++;const k=this.ents.find(x=>x.team===e.team&&x.key==='king');if(k)k.act=true;if(this.phase==='ot')this.finish(o);}
finish(w){if(this.over)return;this.over=true;this.winner=w;this.ev.push({e:'end',w});}
cheatKill(team){RNG=this.rnd;const o=this.ents.filter(e=>e.k==='t'&&e.team!==team&&e.hp>0&&!e.dead);const t=o.find(e=>e.key==='princess')||o.find(e=>e.key==='king');if(t)this.hurt(t,99999,false);return !!t;}
byHp(){const s=[0,0];for(const e of this.ents)if(e.k==='t'&&e.hp>0)s[e.team]+=e.hp/e.mh/3;return Math.abs(s[0]-s[1])<1e-6?-1:s[0]>s[1]?0:1;}
aoe(team,x,y,r,dmg,o){for(const e of this.ents.slice()){if(e.team===team||e.hp<=0||e.dead||(e.air&&!o.air))continue;const d=hyp(e.x-x,e.y-y);if(d-e.r>r)continue;if(dmg)this.hurt(e,dmg,o.spell);if(e.hp<=0)continue;if(o.st)e.st=Math.max(e.st,o.st);if(o.fr)e.fr=Math.max(e.fr,o.fr);if(o.sl)e.sl=Math.max(e.sl,o.sl);if(o.kb&&e.k==='u'){const dd=d||1;e.x=clamp(e.x+(e.x-x)/dd*o.kb,.5,W-.5);e.y=clamp(e.y+(e.y-y)/dd*o.kb,.5,H-.5);}}}
step(dt){
  if(this.over)return;RNG=this.rnd;this.tickN++;
  if(this.cheats.fastmatch)dt*=3;
  this.t+=dt;
  if(this.phase==='reg'&&this.t>=180){if(this.crowns[0]!==this.crowns[1])return this.finish(this.crowns[0]>this.crowns[1]?0:1);this.phase='ot';this.ev.push({e:'ot'});}
  if(this.phase==='ot'&&this.t>=300)return this.finish(this.byHp());
  const m=this.t>=180?3:this.t>=120?2:1;
  for(let i=0;i<this.n;i++){const p=this.p[i];p.el=(this.cheats.elixir&&this.cpi.has(i))?10:Math.min(10,p.el+dt*m/2.8);}
  for(let i=0;i<this.n;i++)if(this.bots[i]&&!this.cheats.stopbot)this.bot(i);
  for(let i=this.pend.length-1;i>=0;i--){const s=this.pend[i];s.t+=dt;if(s.t>=s.dur){this.pend.splice(i,1);this.land(s.team,s.key,s.d,s.x,s.y,s.own);}}
  for(const e of this.ents.slice())if(e.hp>0&&!e.dead)this.tick(e,dt);
  this.separate();this.zoneStep(dt);
  this.ents=this.ents.filter(e=>e.hp>0&&!e.dead);
}
tick(e,dt){if(e.lm){e.hp-=e.mh/e.lm*dt;if(e.hp<=0)return this.die(e);}if(e.dep>0){e.dep-=dt;return;}if(e.fr>0){e.fr-=dt;return;}if(e.st>0){e.st-=dt;return;}if(e.sl>0)e.sl-=dt;if(e.hs>0)e.hs-=dt;e.cd-=dt*(e.hs>0?1+(e.hm||0):1);if(e.k==='t'&&!e.act)return;if(e.gen){e.gt+=dt;if(e.gt>=e.gen){e.gt=0;const p=this.p[e.own];if(p)p.el=Math.min(10,p.el+1);}}if(e.heal){for(const o of this.ents)if(o.team===e.team&&o.k==='u'&&o.hp>0&&!o.dead&&o.hp<o.mh&&hyp(o.x-e.x,o.y-e.y)<=(e.healR||2.5))o.hp=Math.min(o.mh,o.hp+e.heal*dt);}
  if(e.haste){for(const o of this.ents)if(o.team===e.team&&o!==e&&(o.k==='u'||o.k==='b')&&o.hp>0&&!o.dead&&hyp(o.x-e.x,o.y-e.y)<=e.haste.r){o.hs=.15;o.hm=Math.max(o.hm||0,e.haste.m);}}
  if(e.spawn){e.sc-=dt;if(e.sc<=0){e.sc=e.spawn.every;this.mk(e.team,e.spawn.spec,e.x+RNG()-.5,e.y+(e.team?1.2:-1.2),.2,e.own).key=e.key;}}if(!(e.dmg>0))return;const t=this.target(e);if(!t){e.tg=0;return;}if(t.id!==e.tg){e.tg=t.id;e.rt=0;}const d=hyp(t.x-e.x,t.y-e.y)-t.r-e.r;if(d<=e.rng){e.rt+=dt;if(e.cd<=0)this.attack(e,t);}else if(e.k==='u')this.move(e,t,dt);}
target(e){let b=null,bd=1e9;for(const o of this.ents){if(o.team===e.team||o.hp<=0||o.dead)continue;if((o.air&&!e.ha)||(e.bo&&o.k==='u'))continue;const d=hyp(o.x-e.x,o.y-e.y)-o.r-e.r;if(e.minRng&&d<e.minRng)continue;if(e.k!=='u'&&d>e.rng)continue;if(e.k==='u'&&o.k==='u'&&d>(e.aggro||AGGRO))continue;if(d<bd){bd=d;b=o;}}return b;}
attack(e,t){let d=e.dmg;if(e.ramp)d=e.ramp[Math.min(e.ramp.length-1,e.rt/1.8|0)];if(this.cheats.maxdmg&&e.own>=0&&this.cpi.has(e.own))d*=5;if(e.charged){d*=2;e.charged=false;}e.run=0;e.cd=e.hit;if(e.kami){this.aoe(e.team,e.x,e.y,e.kami.r,e.kami.dmg,{air:true,st:e.kami.st,fr:e.kami.fr});this.ev.push({e:'boom',x:e.x,y:e.y,r:e.kami.r,c:e.kami.fr?'freeze':'zap'});return this.die(e);}if(e.sp)this.aoe(e.team,t.x,t.y,e.sp,d,{air:!!e.ha,sl:e.slowHit});else{this.hurt(t,d,false);if(e.hitSlow&&t.hp>0)t.sl=Math.max(t.sl,1.5);if(e.leech&&e.hp>0)e.hp=Math.min(e.mh,e.hp+d*e.leech);if(t.thorns&&e.rng<=1.6&&e.hp>0&&!e.dead)this.hurt(e,d*t.thorns,'thorns');if(e.chain)this.chainHit(e,t,d);}if(e.rng>1.5)this.ev.push({e:'shot',x:e.x,y:e.y,x2:t.x,y2:t.y,v:e.v||e.key,air:!!e.air});else this.ev.push({e:'hit',x:t.x,y:t.y});}
chainHit(e,t,d){let from=t;const hit=new Set([t.id]);for(let c=1;c<e.chain;c++){let b=null,bd=2.8;for(const o of this.ents){if(o.team===e.team||o.hp<=0||o.dead||hit.has(o.id)||(o.air&&!e.ha))continue;const dd=hyp(o.x-from.x,o.y-from.y)-o.r;if(dd<bd){bd=dd;b=o;}}if(!b)break;hit.add(b.id);this.hurt(b,d*.6,false);this.ev.push({e:'chain',x:from.x,y:from.y,x2:b.x,y2:b.y});from=b;}}
move(e,t,dt){let sp=e.spd*(e.sl>0?.6:1);if(e.charge){if(e.run>=3)e.charged=true;if(e.charged)sp*=2;}let tx=t.x,ty=t.y;if(!e.air){const su=e.y<RV?0:1,st=ty<RV?0:1;if(su!==st){if(e.br===undefined)e.br=Math.abs(e.x-BR[0])+Math.abs(BR[0]-tx)<=Math.abs(e.x-BR[1])+Math.abs(BR[1]-tx)?0:1;const bx=BR[e.br],inCor=Math.abs(e.x-bx)<=.5&&Math.abs(e.y-RV)<=2.2,sg=su?1:-1;tx=bx;ty=inCor?RV-sg*2.5:RV+sg*2.2;}else e.br=undefined;}const dx=tx-e.x,dy=ty-e.y,d=hyp(dx,dy)||1,s=Math.min(sp*dt,d);e.x+=dx/d*s;e.y+=dy/d*s;e.run+=s;this.bank(e);}
bank(e){if(!e.air&&Math.abs(e.y-RV)<.55&&!(Math.abs(e.x-BR[0])<=BH||Math.abs(e.x-BR[1])<=BH))e.y=e.y<RV?RV-.55:RV+.55;}
separate(){const us=[],st=[];for(const e of this.ents){if(e.hp<=0||e.dead)continue;(e.k==='u'?us:st).push(e);}for(let i=0;i<us.length;i++){const a=us[i];for(let j=i+1;j<us.length;j++){const b=us[j];if(a.air!==b.air)continue;let dx=b.x-a.x,dy=b.y-a.y,d=hyp(dx,dy);const m=a.r+b.r;if(d>=m)continue;if(d<1e-3){dx=RNG()-.5;dy=RNG()-.5;d=hyp(dx,dy)||1;}const o=m-d,wa=b.mass/(a.mass+b.mass),wb=1-wa;a.x-=dx/d*o*wa;a.y-=dy/d*o*wa;b.x+=dx/d*o*wb;b.y+=dy/d*o*wb;}if(!a.air)for(const s of st){const dx=a.x-s.x,dy=a.y-s.y,d=hyp(dx,dy),m=a.r+s.r*.9;if(d<m&&d>1e-3){a.x+=dx/d*(m-d);a.y+=dy/d*(m-d);}}a.x=clamp(a.x,.5,W-.5);a.y=clamp(a.y,.5,H-.5);this.bank(a);}}
zoneStep(dt){for(const z of this.zones){z.t+=dt;if(z.vy)z.y+=z.vy*dt;for(const o of this.ents){if(o.team===z.team||o.hp<=0||o.dead||(z.gr&&o.air))continue;const d=hyp(o.x-z.x,o.y-z.y);if(d-o.r>z.r)continue;if(z.dps)this.hurt(o,z.dps*dt*(o.k!=='u'&&z.bld?z.bld:1),'zone');if(z.pull&&o.k==='u'&&d>.2){const s=Math.min(d,3*dt);o.x-=(o.x-z.x)/d*s;o.y-=(o.y-z.y)/d*s;}if(z.slow&&o.hp>0)o.sl=Math.max(o.sl,.3);if(z.once&&!z.hit.has(o.id)){z.hit.add(o.id);this.hurt(o,z.once,true);if(z.kb&&o.k==='u'&&o.hp>0)o.y=clamp(o.y+(z.vy<0?-1:1)*z.kb,.5,H-.5);}}if(z.spawn){z.sc-=dt;if(z.sc<=0){z.sc=z.spawn.every;const a=RNG()*6.283,rr=RNG()*z.r;this.mk(z.team,z.spawn.spec,clamp(z.x+Math.cos(a)*rr,.5,W-.5),clamp(z.y+Math.sin(a)*rr,.5,H-.5),.2,z.own).key=z.key;}}}this.zones=this.zones.filter(z=>z.t<z.dur);}
bot(i){
  const diff=this.botDiff||'medium';
  if(this.t<this.bt[i])return;
  const delay=diff==='easy'?2.5+RNG()*3:diff==='hard'?.6+RNG()*.8:1.2+RNG()*2.2;
  this.bt[i]=this.t+delay;
  const tm=this.tm(i),p=this.p[i],hand=p.q.slice(0,4).map((k,ix)=>({k,ix,c:CARDS[k]})).filter(h=>h.c&&h.c.c<=p.el);
  if(!hand.length)return;
  const my=tm===0?H-KING_Y:KING_Y;
  const th=this.ents.filter(e=>e.k==='u'&&e.team!==tm&&(tm===0?e.y>RV:e.y<RV)).sort((a,b)=>Math.abs(a.y-my)-Math.abs(b.y-my));
  if(!th.length&&p.el<(diff==='hard'?5:7)&&this.t<150)return;
  const h=hand[RNG()*hand.length|0],c=h.c;let x,y;
  const back=tm===0?RV+4:RV-4;
  if(c.t==='spell'){const tg=th[0]||this.ents.find(e=>e.team!==tm&&e.key==='princess');if(!tg)return;x=tg.x;y=tg.y;}
  else if(c.any){x=RNG()<.5?3.5:14.5;y=tm===0?9:H-9;}
  else if(c.t==='building'){x=th[0]?th[0].x:9+(RNG()-.5)*4;y=back;}
  else if(th[0]){x=th[0].x+(RNG()-.5)*2;y=back;}
  else{x=RNG()<.5?3.5:14.5;y=tm===0?H-8:8;}
  this.play(i,h.ix,x,y);
}
snap(pi){const p=this.p[pi],ally=this.n===4?this.p[pi^1]:null;return{t:this.t,ph:this.phase,over:this.over,win:this.winner,cr:this.crowns.slice(),el:p.el,hand:p.q.slice(0,5),ally:ally?{pi:pi^1,el:ally.el,last:ally.last}:null,ents:this.ents.map(e=>({id:e.id,team:e.team,own:e.own,k:e.k,v:e.v||e.key,x:+e.x.toFixed(2),y:+e.y.toFixed(2),hp:Math.ceil(e.hp),mh:e.mh,sh:Math.ceil(e.sh),r:e.r,air:!!e.air,st:e.st>0?1:0,fr:e.fr>0?1:0,dep:e.dep>0?1:0,ak:e.dmg>0&&e.cd>e.hit-.15?1:0,act:e.act?1:0,lane:e.lane})),zs:this.zones.map(z=>({key:z.key,x:z.x,y:z.y,r:z.r,f:z.t/z.dur,vy:z.vy||0})),pj:this.pend.map(s=>({key:s.key,sx:s.sx,sy:s.sy,x:s.x,y:s.y,f:s.t/s.dur,dur:s.dur,r:s.d.r,team:s.team})),ev:this.ev.slice()};}
}
Sim.DEFAULT=['hog','giant','musketeer','wizard','minions','skarmy','fireball','zap'];
if(isNode)module.exports={Sim,CARDS:C,W,H};else{root.Sim=Sim;root.ARENA={W,H,RV,BR,BH,KING_Y};}
})(typeof window!=='undefined'?window:global,typeof module!=='undefined');
