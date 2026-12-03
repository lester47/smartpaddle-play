/* SmartPaddle game: real micro:bit paddle → P1 strokes (desktop Chrome/Edge, Web Serial).
   Receiver = method D radio logger (group 89). Each detected left/right stroke presses A / D for P1,
   exactly like the keyboard and the touch buttons. Needs paddle-core.js first. */
(function(){
'use strict';
if(window.__spPaddle) return;
const C=window.SPPaddle;
const state=window.__spPaddle={connected:false,used:false,strokes:{L:0,R:0},hz:0,lost:0,bad:0,feed:null};
const KEYS={1:{L:['KeyA','a'],R:['KeyD','d']}};          // P2 (J/L) comes later
const qs=new URLSearchParams(location.search);
const hasSerial='serial' in navigator;
if(!hasSerial && qs.get('paddle')!=='1') return;           // phones / Safari / Firefox: no USB paddle

function press(code,key){
  window.dispatchEvent(new KeyboardEvent('keydown',{key,code,bubbles:true,cancelable:true}));
  setTimeout(()=>window.dispatchEvent(new KeyboardEvent('keyup',{key,code,bubbles:true,cancelable:true})),60);
}
function phase(){ const d=window.__dual; return d&&d.lastPhase; }

/* ---------- UI ---------- */
const css=`
#spPad{position:fixed;z-index:60;top:96px;left:16px;display:flex;align-items:center;gap:6px;font:600 13px/1.2 system-ui,"PingFang TC","Microsoft JhengHei",sans-serif;color:#e8f1f4;pointer-events:auto}
#spPad button{font:inherit;cursor:pointer;border:1px solid #4fd1b5;background:rgba(14,32,40,.88);color:#e8f1f4;border-radius:8px;padding:5px 10px}
#spPad button:hover{background:rgba(30,70,80,.95)}
#spPad .st{background:rgba(14,32,40,.85);border-radius:8px;padding:5px 9px;white-space:nowrap}
#spPad .dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#888;margin-right:6px;vertical-align:1px}
#spPad.on .dot{background:#3ddc84}
#spPad.warn .dot{background:#f2b84b}
#spPad .side{display:inline-block;min-width:3.2em;text-align:center;border-radius:6px;padding:1px 4px;margin-left:6px;background:#22343b;transition:background .15s}
#spPad .side.L{background:#f08a3c}#spPad .side.R{background:#3cb6f0}
#spPadHelp{position:fixed;z-index:61;top:134px;left:16px;width:min(420px,46vw);background:rgba(10,24,30,.96);color:#e8f1f4;border:1px solid #35535c;border-radius:10px;padding:12px 14px;font:14px/1.55 system-ui,"PingFang TC","Microsoft JhengHei",sans-serif;display:none}
#spPadHelp.show{display:block;max-height:calc(100vh - 150px);overflow:auto}
#spPadHelp b{color:#7fe3cc}#spPadHelp a{color:#8fd3ff}
#spPadHelp ol{margin:6px 0;padding-left:20px}
#spPadBig{position:fixed;z-index:59;left:25%;top:40%;transform:translate(-50%,-50%);font:800 64px/1 system-ui,sans-serif;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.6);pointer-events:none;opacity:0;transition:opacity .25s}
#spPadBig.show{opacity:1}
`;
const st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);
const box=document.createElement('div'); box.id='spPad';
box.innerHTML=`<button id="spPadBtn" title="接收端 micro:bit 插電腦 USB">🛶 連接 USB 槳</button><button id="spPadQ" title="怎麼用">?</button><span class="st" id="spPadSt" style="display:none"></span>`;
const help=document.createElement('div'); help.id='spPadHelp';
help.innerHTML=`<b>用真的槳划左邊的船（P1）</b>
<ol>
<li>槳上的 micro:bit 燒「方法 D 槳端」，插電腦的 micro:bit 燒「方法 D 接收端」（程式在 <a href="sensor/#code" target="_blank" rel="noopener">感測分析頁</a>）。</li>
<li>接收端插 USB，按「🛶 連接 USB 槳」，選 micro:bit 的序列埠。（MakeCode 網頁或感測頁如果正連著它，要先關掉。）</li>
<li>按槳上的 <b>A</b>：倒數 3、2、1 後開始傳，遊戲也會自動開始。比賽結束後，槳按 A 停止、再按一次 A 倒數，就會再玩一次。</li>
<li>槳往左邊壓下去划＝左槳（A），往右邊划＝右槳（D）。左右交替船才會直直往前。</li>
<li>划完按槳上的 <b>A</b> 停止傳送。</li>
</ol>
左邊入水＝左槳、右邊入水＝右槳。如果左右剛好相反，按這裡：<button id="spPadSwap" style="font:inherit;cursor:pointer">⇄ 左右對調</button> <span id="spPadSwapSt"></span><br>鍵盤 A／D 一樣可以用。
<div style="margin-top:10px;border-top:1px solid #35535c;padding-top:8px"><b>🎯 左右校正</b>：量你這支槳左右各傾斜幾度、放平時偏幾度，自動調整左右門檻。<br>
<button id="spCalGo" style="font:inherit;cursor:pointer">開始校正</button> <button id="spCalClr" style="font:inherit;cursor:pointer">清除校正</button>
<div id="spCalSt" style="margin-top:4px;color:#bfe9df"></div></div>
<div style="margin-top:10px;border-top:1px solid #35535c;padding-top:8px"><b>槳資料紀錄</b>（存在這台電腦，最近 30 段）
<div id="spRecList" style="max-height:180px;overflow:auto;margin-top:4px;font-size:13px"></div></div>`;
const big=document.createElement('div'); big.id='spPadBig';
function mount(){ document.body.appendChild(box); document.body.appendChild(help); document.body.appendChild(big); }
if(document.body) mount(); else document.addEventListener('DOMContentLoaded',mount);
const $=id=>document.getElementById(id);
let bigT=0;
function showBig(txt,ms){ big.textContent=txt; big.classList.add('show'); clearTimeout(bigT); bigT=setTimeout(()=>big.classList.remove('show'),ms||700); }
box.querySelector('#spPadQ').onclick=()=>help.classList.toggle('show');

let lastSide='', sideT=0, port=null, reader=null, alive=false;
function render(){
  const s=$('spPadSt'); if(!s) return;
  if(!state.connected){ s.style.display='none'; box.className=''; $('spPadBtn').textContent='🛶 連接 USB 槳'; return; }
  s.style.display='';
  $('spPadBtn').textContent='中斷';
  const now=performance.now(), p=stream.p[1];
  const fresh=p && now-p.lastAt<600;
  box.className=fresh?'on':'warn';
  const msg=!p? '已連接・按槳上的 A 開始' : fresh? `P1 槳 ${state.hz} 筆/秒` : '槳沒有在傳・按槳上的 A';
  const side=(now-sideT<450)?lastSide:'';
  s.innerHTML=`<span class="dot"></span>${msg}<span class="side ${side}">${side==='L'?'左槳':side==='R'?'右槳':'左 '+state.strokes.L+'・右 '+state.strokes.R}</span>`;
}
setInterval(()=>{ const p=stream.p[1]; if(p){ state.hz=Math.round((p.got-(p._g||0))*2); p._g=p.got; state.lost=p.lost; } state.bad=stream.bad; },500);
setInterval(render,100);

/* ---------- stream ---------- */
// Default mapping tested by Lester on the real paddle 2026-12-02 (Flip off = left blade in water → 左槳).
// New storage key so an old swap from the first release does not invert the new default.
let swapped=false; try{ swapped=localStorage.getItem('smartpaddle.paddleSwap2')==='1'; }catch(e){}
if(qs.get('flip')==='1') swapped=true;
const P={Flip:swapped};
const CAL_KEY='smartpaddle.paddleCal';
let cal=null; try{ cal=JSON.parse(localStorage.getItem(CAL_KEY)||'null'); }catch(e){}
function applyCal(c){ P.CThL=c?c.CThL:undefined; P.CThR=c?c.CThR:undefined; P.Base0=c?c.base:undefined; P.Peak=c?c.Peak:C.DEF.Peak;
  for(const id in stream.p){ const d=stream.p[id].det; Object.assign(d.P,{CThL:P.CThL,CThR:P.CThR,Base0:P.Base0,Peak:P.Peak}); if(c) d.base=c.base; } }
if(cal){ P.CThL=cal.CThL; P.CThR=cal.CThR; P.Base0=cal.base; P.Peak=cal.Peak; }
const stream=new C.Stream({P,
  onSample(p,r){ if(p.id!==1) return; if(!p.det.onMiss) p.det.onMiss=m=>rec.mark('x'+m.side); rec.sample(p,r); calib.sample(p); },
  onStroke(ev){
    if(ev.id===1) rec.mark(ev.side);
    if(calib.active) return;                       // calibrating: do not paddle the boat
    const k=KEYS[ev.id]; if(!k) return;
    const [code,key]=k[ev.side]; press(code,key);
    state.used=true; state.strokes[ev.side]++; lastSide=ev.side; sideT=performance.now();
  },
  onMark(m){
    if(m.id!==1) return;
    if(m.n>=1&&m.n<=9) showBig(String(m.n),900);
    else if(m.n===0){ rec.start(); showBig('開始划！',900); const ph=phase(); if(ph==='IDLE'||ph==='FINISHED'){ const d=window.__dual; if(d&&!d.menuOpen) d.playStartPause(); } }
    else if(m.n===255){ rec.stop('槳停止'); showBig('槳已停止',1200); }
  }});
function swapLabel(){ const e=document.getElementById('spPadSwapSt'); if(e) e.textContent=swapped?'（目前：已對調）':'（目前：預設）'; }
help.addEventListener('click',e=>{ if(e.target.id!=='spPadSwap') return; e.target.blur(); swapped=!swapped;
  try{ localStorage.setItem('smartpaddle.paddleSwap2',swapped?'1':'0'); }catch(_){}
  for(const id in stream.p) stream.p[id].det.P.Flip=swapped; swapLabel(); });
setTimeout(swapLabel,0);
/* ---------- recording: every paddle take is kept in this browser (IndexedDB), downloadable as CSV ---------- */
const DB_NAME='smartpaddle-paddle', STORE='takes', KEEP=30;
function idb(){ return new Promise((res,rej)=>{ const q=indexedDB.open(DB_NAME,1);
  q.onupgradeneeded=()=>q.result.createObjectStore(STORE,{keyPath:'id'}); q.onsuccess=()=>res(q.result); q.onerror=()=>rej(q.error); }); }
async function dbAll(){ try{ const db=await idb(); return await new Promise(res=>{ const r=db.transaction(STORE).objectStore(STORE).getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>res([]); }); }catch(e){ return []; } }
async function dbPut(t){ try{ const db=await idb(); await new Promise(res=>{ const tx=db.transaction(STORE,'readwrite'); tx.objectStore(STORE).put(t); tx.oncomplete=res; tx.onerror=res; });
  const all=(await dbAll()).sort((a,b)=>a.id-b.id); if(all.length>KEEP){ const tx=db.transaction(STORE,'readwrite'); for(const o of all.slice(0,all.length-KEEP)) tx.objectStore(STORE).delete(o.id); } }catch(e){} }
const PH={IDLE:'I',COUNTDOWN:'C',RUNNING:'R',PAUSED:'P',FINISHED:'F'};
const rec={cur:null,
  start(){ this.stop('新的一段'); },
  sample(p,r){
    if(!this.cur) this.cur={id:Date.now(),rows:[],L:0,R:0,xL:0,xR:0,t0:null,note:'',params:null};
    const c=this.cur, d=p.det; if(c.t0===null) c.t0=d.lt;
    if(!c.params) c.params={ver:window.SP_VERSION||'',Flip:d.P.Flip,CThL:d.P.CThL??d.P.CTh,CThR:d.P.CThR??d.P.CTh,Peak:d.P.Peak,cal:!!cal};
    c.rows.push([(d.lt-c.t0).toFixed(3),r.x,r.y,r.z,r.seq,d.th.toFixed(1),(d.base??0).toFixed(1),Math.round(d.F),'',PH[phase()]||'']);
    if(c.rows.length>60000) this.stop('太長');            // ~20 min
    if(phase()==='FINISHED' && !c.saved){ c.saved=true; this.save(c,'比賽結束'); }
  },
  mark(lbl){ const c=this.cur; if(!c||!c.rows.length) return; const row=c.rows[c.rows.length-1]; row[8]=row[8]?row[8]+'|'+lbl:lbl;
    if(lbl==='L'||lbl==='R') c[lbl]++; else if(lbl==='xL') c.xL++; else if(lbl==='xR') c.xR++; },
  stop(why){ const c=this.cur; this.cur=null; if(c && c.rows.length>=50) this.save(c,why); },
  save(c,why){ const d=window.__dual, pl=d&&d.lastRace&&d.lastRace.players&&d.lastRace.players.find(x=>x.id==='p1');
    const take={id:c.id,date:new Date(c.id).toISOString(),why,n:c.rows.length,dur:+(c.rows.length*0.02).toFixed(1),L:c.L,R:c.R,xL:c.xL,xR:c.xR,params:c.params,
      game:pl&&pl.strokeCount?{L:pl.strokeCount.left,R:pl.strokeCount.right}:null,
      csv:'Time (seconds),x,y,z,seq,theta,base,F,stroke,phase\n'+c.rows.map(r=>r.join(',')).join('\n')+'\n'};
    state.lastTake=take; dbPut(take).then(listTakes); },
};
function download(take){
  const ts=take.date.slice(0,19).replace(/[:T]/g,'-');
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([take.csv],{type:'text/csv'}));
  a.download=`paddle-game-${ts}-L${take.L}-R${take.R}${take.params&&take.params.ver?"-v"+take.params.ver.replace(/\D/g,""):""}.csv`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
state.downloadLast=()=>{ if(state.lastTake) download(state.lastTake); };
let takes=[];
async function listTakes(){
  takes=(await dbAll()).sort((a,b)=>b.id-a.id);
  const el=$('spRecList'); if(!el) return;
  el.innerHTML=takes.length? takes.map((t,i)=>`<div style="display:flex;gap:6px;align-items:center;margin:2px 0">`+
    `<button data-dl="${i}" style="font:inherit;cursor:pointer">⬇</button>`+
    `<span>${new Date(t.id).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}・${t.dur} 秒・左 ${t.L} 右 ${t.R}${(t.xL||t.xR)?`・太輕 左${t.xL} 右${t.xR}`:''}</span></div>`).join('')
    : '還沒有紀錄。用真槳玩一場就會自動存。';
}
help.addEventListener('click',e=>{ const b=e.target.closest('[data-dl]'); if(b){ b.blur(); download(takes[+b.dataset.dl]); } });
setTimeout(listTakes,0);

/* ---------- calibration: hold still, 5 left strokes, 5 right strokes → per-side thresholds ---------- */
const calib={active:false,step:'',t0:0,rest:[],ex:null,peaks:{L:[],R:[]},F:{L:[],R:[]},timer:0,
  begin(){
    const p=stream.p[1]; if(!p || performance.now()-p.lastAt>2000){ this.say('槳沒有在傳：先按槳上的 A，倒數完再按「開始校正」。'); return; }
    Object.assign(this,{active:true,step:'rest',t0:performance.now(),rest:[],ex:null,peaks:{L:[],R:[]},F:{L:[],R:[]}});
    this.say('① 槳拿平、不要動，2 秒…'); showBig('拿穩不動',1500);
    clearTimeout(this.timer); this.timer=setTimeout(()=>{ if(this.active){ this.active=false; this.say('超過 40 秒沒完成，已取消。'); } },40000);
  },
  sample(p){
    if(!this.active) return;
    const d=p.det, raw=d.raw;
    if(this.step==='rest'){
      if(d.F<250) this.rest.push(raw); else if(this.rest.length<50) this.rest=[];
      if(this.rest.length>=100){ this.base=this.rest.reduce((a,b)=>a+b,0)/this.rest.length; this.step='L'; this.say(`② 放平時偏 ${this.base.toFixed(1)}°。現在<b>划左槳 5 下</b>（只划左邊）…`); showBig('划左槳 5 下',1200); }
      return;
    }
    const th=raw-this.base, a=Math.abs(th), side=th>0?'R':'L';
    if(!this.ex){ if(a>=6 && side===this.step) this.ex={pk:a,F:d.F}; return; }
    this.ex.pk=Math.max(this.ex.pk,a); this.ex.F=Math.max(this.ex.F,d.F);
    if(a<=Math.max(3,0.5*this.ex.pk) || side!==this.step){
      this.peaks[this.step].push(this.ex.pk); this.F[this.step].push(this.ex.F); this.ex=null;
      const n=this.peaks[this.step].length;
      showBig((this.step==='L'?'左 ':'右 ')+n,500);
      if(n>=5){ if(this.step==='L'){ this.step='R'; this.say('③ 很好！現在<b>划右槳 5 下</b>（只划右邊）…'); showBig('划右槳 5 下',1200); } else this.finish(); }
    }
  },
  finish(){
    this.active=false; clearTimeout(this.timer);
    const med=a=>{ const b=[...a].sort((x,y)=>x-y); return b[b.length>>1]; }, clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
    const mL=med(this.peaks.L), mR=med(this.peaks.R), fMin=Math.min(med(this.F.L),med(this.F.R));
    cal={base:+this.base.toFixed(1),CThL:+clamp(0.4*mL,6,15).toFixed(1),CThR:+clamp(0.4*mR,6,15).toFixed(1),Peak:Math.round(clamp(0.5*fMin,250,500)),
         tiltL:+mL.toFixed(1),tiltR:+mR.toFixed(1),FL:Math.round(med(this.F.L)),FR:Math.round(med(this.F.R)),date:new Date().toISOString()};
    try{ localStorage.setItem(CAL_KEY,JSON.stringify(cal)); }catch(e){}
    applyCal(cal); calLabel(); showBig('校正完成',1200);
  },
  say(h){ const e=$('spCalSt'); if(e) e.innerHTML=h; },
};
function calLabel(){ calib.say(cal? `已校正（${new Date(cal.date).toLocaleDateString('zh-TW')}）：放平偏 ${cal.base}°；左槳平均斜 ${cal.tiltL}° → 門檻 ${cal.CThL}°；右槳平均斜 ${cal.tiltR}° → 門檻 ${cal.CThR}°；力量門檻 ${cal.Peak}` : '目前沒有校正（左右門檻都是 10°）。'); }
help.addEventListener('click',e=>{
  if(e.target.id==='spCalGo'){ e.target.blur(); calib.begin(); }
  else if(e.target.id==='spCalClr'){ e.target.blur(); cal=null; try{ localStorage.removeItem(CAL_KEY); }catch(_){} applyCal(null); calLabel(); }
});
setTimeout(calLabel,0);
state.calib=calib; state.rec=rec; state.listTakes=listTakes;
state.feed=t=>stream.feed(t);      // for tests: window.__spPaddle.feed("P1,...\n")
state.stream=stream;

async function connect(){
  if(state.connected){ return disconnect(); }
  if(!hasSerial){ showBig('請用電腦版 Chrome／Edge',1500); return; }
  try{ port=await navigator.serial.requestPort(); await port.open({baudRate:115200,bufferSize:65536}); }
  catch(e){ if(e.name!=='NotFoundError') alert('無法開啟序列埠：'+e.message+'\n如果 MakeCode 或感測分析頁正連著 micro:bit，請先關掉。'); return; }
  state.connected=true; alive=true; render();
  const dec=new TextDecoderStream(); const closed=port.readable.pipeTo(dec.writable).catch(()=>{}); reader=dec.readable.getReader();
  try{ while(alive){ const {value,done}=await reader.read(); if(done) break; if(value) stream.feed(value); } }catch(e){}
  try{ reader.releaseLock(); }catch(e){}
  await closed; try{ await port.close(); }catch(e){}
  state.connected=false; alive=false; rec.stop('中斷連線'); render();
}
async function disconnect(){ alive=false; try{ await reader.cancel(); }catch(e){} }
box.querySelector('#spPadBtn').onclick=e=>{ e.currentTarget.blur(); connect(); };
box.querySelector('#spPadQ').addEventListener('click',e=>e.currentTarget.blur());
if(qs.get('paddle')==='1' && !hasSerial){ state.connected=true; }   // test hook
})();
