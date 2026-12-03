/* SmartPaddle game: real micro:bit paddles → P1 / P2 strokes (desktop Chrome/Edge, Web Serial).
   Receiver = method D radio logger (group 89). Each detected left/right stroke presses A / D for P1, J / L for P2
   (one paddle program for both: button B on the paddle switches its number 1 ↔ 2),
   exactly like the keyboard and the touch buttons. Needs paddle-core.js first. */
(function(){
'use strict';
if(window.__spPaddle) return;
const C=window.SPPaddle;
const state=window.__spPaddle={connected:false,used:false,strokes:{L:0,R:0},strokes2:{L:0,R:0},hz:0,hz2:0,lost:0,bad:0,feed:null};
const KEYS={1:{L:['KeyA','a'],R:['KeyD','d']},2:{L:['KeyJ','j'],R:['KeyL','l']}};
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
.d-gauge.d-force .vl{stroke:#4fd1b5;transition:stroke-dasharray .2s}
.d-gauge.d-force.hi .vl{stroke:#ff9a4a}.d-gauge.d-force.hi b{color:#ffb27a}
.d-gauge.d-force.lo .vl{stroke:#7d8f99}.d-gauge.d-force.lo b{color:#9fb2bf}
.d-gauge.d-force.old{opacity:.5}
#spPadBig.ask{top:24%;font:800 34px/1.35 system-ui,"PingFang TC","Microsoft JhengHei",sans-serif;text-align:center;white-space:nowrap}
`;
const st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);
const box=document.createElement('div'); box.id='spPad';
box.innerHTML=`<button id="spPadBtn" title="接收端 micro:bit 插電腦 USB">🛶 連接 USB 槳</button><button id="spPadQ" title="怎麼用">?</button><span class="st" id="spPadSt" style="display:none"></span>`;
const help=document.createElement('div'); help.id='spPadHelp';
help.innerHTML=`<b>用真的槳划船（P1 左邊、P2 右邊）</b>
<ol>
<li>槳上的 micro:bit 燒「方法 D 槳端」，插電腦的 micro:bit 燒「方法 D 接收端」（程式在 <a href="sensor/#code" target="_blank" rel="noopener">感測分析頁</a>）。</li>
<li>接收端插 USB，按「🛶 連接 USB 槳」，選 micro:bit 的序列埠。（MakeCode 網頁或感測頁如果正連著它，要先關掉。）</li>
<li>兩支槳燒同一個槳端程式。開機顯示 1＝P1；按槳上的 <b>B</b> 換成 2＝P2（再按一次回 1）。只有停止傳送時才能換。<b>雙人比賽只要 P1 按 A</b>：P2 的槳會自動跟著倒數、一起開始，遊戲也會自動換成雙人對戰。</li>
<li>按槳上的 <b>A</b>：遊戲跟著倒數 3、2、1 就開始比賽，不用按空白鍵。比賽結束後，槳按 A 停止、再按一次 A，就會再比一場。</li>
<li>槳往左邊壓下去划＝左槳（A），往右邊划＝右槳（D）。左右交替船才會直直往前。</li>
<li>划得越用力，船加速越多：一般力道（力 65）跟鍵盤一樣，最用力到力 100，太輕最少力 35。狀態列會顯示上一下的「力」。</li>
<li>划完按槳上的 <b>A</b> 停止傳送。</li>
</ol>
左邊入水＝左槳、右邊入水＝右槳。如果左右剛好相反，按這裡：<button id="spPadSwap" style="font:inherit;cursor:pointer">⇄ 左右對調</button> <span id="spPadSwapSt"></span><br>鍵盤 A／D（P1）、J／L（P2）一樣可以用。
<div style="margin-top:10px;border-top:1px solid #35535c;padding-top:8px"><b>⚡ 一鍵校正</b>：用你最近 3 場的槳資料，自動找出最適合你的判斷門檻（那幾場要左右交替划、每場至少 40 下）。只有明顯變好才會改。<br>
<button id="spCalGo" style="font:inherit;cursor:pointer">⚡ 一鍵校正</button> <button id="spCalClr" style="font:inherit;cursor:pointer">還原預設</button>
<div id="spCalSt" style="margin-top:4px;color:#bfe9df"></div></div>
<div style="margin-top:10px;border-top:1px solid #35535c;padding-top:8px"><b>槳資料紀錄</b>（存在這台電腦，最近 30 段）
<div id="spRecList" style="max-height:180px;overflow:auto;margin-top:4px;font-size:13px"></div></div>`;
const big=document.createElement('div'); big.id='spPadBig';
function mount(){ document.body.appendChild(box); document.body.appendChild(help); document.body.appendChild(big); }
if(document.body) mount(); else document.addEventListener('DOMContentLoaded',mount);
const $=id=>document.getElementById(id);
let bigT=0;
function showBig(txt,ms){ big.classList.remove('ask'); big.textContent=txt; big.classList.add('show'); clearTimeout(bigT); bigT=setTimeout(()=>big.classList.remove('show'),ms||700); }
box.querySelector('#spPadQ').onclick=()=>help.classList.toggle('show');

let lastSide={1:'',2:''}, sideT={1:0,2:0}, port=null, reader=null, alive=false;
function render(){
  const s=$('spPadSt'); if(!s) return;
  if(!state.connected){ s.style.display='none'; box.className=''; $('spPadBtn').textContent='🛶 連接 USB 槳'; return; }
  s.style.display='';
  $('spPadBtn').textContent='中斷';
  const now=performance.now(), p=stream.p[1], p2=stream.p[2];
  const fresh=p && now-p.lastAt<600, fresh2=p2 && now-p2.lastAt<600;
  box.className=(fresh||fresh2)?'on':'warn';
  const one=(id,pp,f,hz,st)=>{ const side=(now-sideT[id]<450)?lastSide[id]:'';
    return (f? `P${id} 槳 ${hz} 筆/秒` : `P${id} 沒有在傳・按槳上的 A`)+`<span class="side ${side}">${side==='L'?'左槳':side==='R'?'右槳':'左 '+st.L+'・右 '+st.R}</span>`+(FORCE.on&&state.force[id]!=null?`<span title="上一下的力度（65＝跟鍵盤一樣）"> 力 ${state.force[id]}</span>`:''); };
  const parts=[]; if(p) parts.push(one(1,p,fresh,state.hz,state.strokes)); if(p2) parts.push(one(2,p2,fresh2,state.hz2,state.strokes2));
  s.innerHTML=`<span class="dot"></span>`+(parts.length? parts.join('　') : '已連接・按槳上的 A 開始');
}
setInterval(()=>{ for(const id of [1,2]){ const p=stream.p[id]; if(!p) continue; const hz=Math.round((p.got-(p._g||0))*2); p._g=p.got;
  if(id===1){ state.hz=hz; state.lost=p.lost; } else { state.hz2=hz; state.lost2=p.lost; } } state.bad=stream.bad; },500);
setInterval(render,100);
// After-race buttons (再玩一次／升級) with a paddle connected: the race waits in IDLE until the paddle's A.
let waitA=false;
state.askA=()=>{ waitA=true; clearTimeout(bigT);
  const p=[1,2].map(i=>stream.p[i]).find(p=>p&&performance.now()-p.lastAt<600);
  big.innerHTML=p? '槳上按 <b>A</b> 停止，<br>再按一次 <b>A</b> 倒數 3、2、1 開始' : '按槳上的 <b>A</b><br>倒數 3、2、1 開始';
  big.classList.add('ask','show'); };
setInterval(()=>{ if(waitA && (phase()!=='IDLE' || !state.connected)){ waitA=false; big.classList.remove('show'); } },200);

/* ---------- 力度 on the in-game dashboard (Lester 2026-12-03) ----------
   One extra cell in each player's dashboard panel, under 划槳頻率: the last real-paddle stroke's strength
   (0–100, 65 = keyboard). Shown only while a USB paddle is connected; re-added if the game redraws the panel. */
const CIRC=2*Math.PI*30, ARC=CIRC*0.75;
function dashForce(){
  for(const id of [1,2]){
    const pn=document.querySelector('.d-panel.p'+id); if(!pn) continue;
    let el=pn.querySelector('.d-force');
    const comp=id===2 && window.__dual && window.__dual.gameMode==='solo';     // computer lane: no paddle
    if(!state.connected||comp){ if(el) el.remove(); continue; }
    if(!el){ el=document.createElement('div'); el.className='d-m d-gauge d-force';      // same round gauge as 船速／划槳頻率
      el.innerHTML=`<svg viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="30" class="tr" stroke-dasharray="${ARC} ${CIRC}" transform="rotate(135 38 38)"></circle>`+
        `<circle cx="38" cy="38" r="30" class="vl" stroke-dasharray="0 ${CIRC}" transform="rotate(135 38 38)"></circle></svg><b>--</b><i>/ 100</i><s>力度</s>`;
      const before=pn.querySelector('.d-pending'); if(before) pn.insertBefore(el,before); else pn.appendChild(el); }
    const v=state.force[id], has=v!=null, stale=has && !(stream.p[id] && performance.now()-stream.p[id].lastAt<3000);
    const txt=has?String(v):'--', b=el.querySelector('b'); if(b.textContent!==txt) b.textContent=txt;
    el.querySelector('.vl').setAttribute('stroke-dasharray',`${(has?v/100:0)*ARC} ${CIRC}`);
    el.classList.toggle('hi',has&&v>=80); el.classList.toggle('lo',has&&v<50); el.classList.toggle('old',stale);
    el.title=id===1||stream.p[2]?'上一下的力度（65＝跟鍵盤一樣，100＝最大）':'';
  }
}
setInterval(dashForce,200);

/* ---------- stream ---------- */
// Default mapping tested by Lester on the real paddle 2026-12-02 (Flip off = left blade in water → 左槳).
// New storage key so an old swap from the first release does not invert the new default.
let swapped=false; try{ swapped=localStorage.getItem('smartpaddle.paddleSwap2')==='1'; }catch(e){}
if(qs.get('flip')==='1') swapped=true;
const P={Flip:swapped};
const CAL_KEY='smartpaddle.paddleCal2';             // v2: one-click auto-tune from a recorded race
const TUNE=['CTh','CenterTau','Peak'];
let cal=null; try{ cal=JSON.parse(localStorage.getItem(CAL_KEY)||'null'); localStorage.removeItem('smartpaddle.paddleCal'); }catch(e){}
function applyCal(c){ for(const k of TUNE) P[k]=c?c[k]:C.DEF[k];
  for(const id in stream.p){ const d=stream.p[id].det; for(const k of TUNE) d.P[k]=P[k]; } }
if(cal) for(const k of TUNE) P[k]=cal[k];
const stream=new C.Stream({P,
  onSample(p,r){ const rc=recs[p.id]; if(!rc) return; if(!p.det.onMiss) p.det.onMiss=m=>rc.mark('x'+m.side); rc.sample(p,r); },
  onStroke(ev){
    const k=KEYS[ev.id]; if(!k) return;
    counted[ev.id]=phase()==='RUNNING';
    recs[ev.id].mark(ev.side);
    const [code,key]=k[ev.side]; press(code,key);
    state.used=true; (ev.id===1?state.strokes:state.strokes2)[ev.side]++; lastSide[ev.id]=ev.side; sideT[ev.id]=performance.now();
  },
  onStrokeEnd(ev){
    if(!KEYS[ev.id]) return;
    const k=strength(ev.peakF); state.force[ev.id]=Math.round(k*100);
    if(!FORCE.on || !counted[ev.id] || phase()!=='RUNNING') return;
    const d=window.__dual, pl=d&&d.sim&&d.sim.state.players.find(x=>x.id==='p'+ev.id); if(!pl) return;
    pl.speed=Math.max(0,Math.min(4,pl.speed+0.45*(k-FORCE.base)));      // same formula as the game's own stroke push
  },
  onMark(m){
    if(!KEYS[m.id]) return;
    const rc=recs[m.id], who=m.id===2?'P2 ':'';
    // The paddle's A starts the race by itself (Lester 2026-12-03: no Space needed): the game's own 3-second countdown
    // starts with the paddle's 3-2-1, so both reach "go" together and the first strokes count.
    if(m.n<=9){ waitA=false; startFromPaddle(m.id); syncCountdown(m.n,m.id); }
    if(m.n>=1&&m.n<=9) showBig(who+m.n,900);
    else if(m.n===0){ rc.start(); state.force[m.id]=null; showBig(who+'開始划！',900); }
    else if(m.n===255){ rc.stop('槳停止'); showBig(who+'槳已停止',1200); }
  }});
/* Stroke strength → boat speed (Lester 2026-12-03). The game adds speed 0.35 + 0.45 × strength per stroke;
   the key press uses the keyboard's fixed 0.65. When the stroke is over, its peak force F (mg, from the paddle)
   gives the real strength and the difference is added: F 500 → 0.35, F 1300 (Lester's typical) → 0.65 (= keyboard),
   F 2300+ → 1.0 (= the boss computer's strength, the cap). ?force=0 or window.SP_FORCE=false turns it off. */
const FORCE={on:qs.get('force')!=='0' && window.SP_FORCE!==false, lo:500, mid:1300, hi:2300, base:0.65};
const counted={1:false,2:false}; state.force={1:null,2:null}; state.strength=F=>strength(F);
function strength(F){ const c=v=>Math.max(0,Math.min(1,v));
  return F<=FORCE.mid? 0.35+0.30*c((F-FORCE.lo)/(FORCE.mid-FORCE.lo)) : 0.65+0.35*c((F-FORCE.mid)/(FORCE.hi-FORCE.mid)); }
function startFromPaddle(id){
  const d=window.__dual; if(!d||!d.sim) return;
  let ph=d.sim.state.phase;
  // Two players: only P1 presses A, P2's paddle copies P1's 3-2-1 a moment later. If P1's mark already started a
  // "vs computer" countdown, P2's first mark switches it to two-player and restarts the same countdown.
  if(id===2 && ph==='COUNTDOWN' && d.gameMode==='solo'){ d.setGameMode('dual'); d.playStartPause(); return; }
  if(ph==='RUNNING'||ph==='COUNTDOWN') return;                               // the other paddle already started this race
  // A P2 paddle means two real players: switch "vs computer" to two-player before starting.
  if(d.menuOpen){ const ok=document.querySelector('[data-act=apply]'); if(ok) ok.click(); else return; }   // menu open: confirm the current choice
  if(id===2 && d.gameMode==='solo') d.setGameMode('dual');
  ph=d.sim.state.phase;
  if(ph==='IDLE'||ph==='FINISHED'||ph==='PAUSED') d.playStartPause();      // FINISHED → new race, PAUSED → continue
}
// The paddle only starts sending at its own "0", and its 3-2-1 is slower than the game's 3 s (LED digits + 0.9 s pauses),
// so the game used to say GO (and the computer started) about a second before the player could paddle.
// Now the game's countdown follows the paddle's marks: it shows the paddle's number, waits for the next mark,
// and switches to RUNNING exactly at the paddle's "0". If marks stop coming, it carries on by itself after 2 s.
// With two paddles the countdown follows the paddle that started it (the other one is ignored until the next race).
const cd={hold:null,at:0,owner:0};
function syncCountdown(n,id){
  const d=window.__dual, sim=d&&d.sim; if(!sim||sim.state.phase!=='COUNTDOWN') return;
  const now=performance.now();
  if(cd.owner && cd.owner!==id && now-cd.at<2000) return;
  cd.owner=id; cd.at=now;
  if(n>=1&&n<=3){ sim.countdown=n; cd.hold=n-1+0.3; }
  else if(n===0){ sim.countdown=1e-9; cd.hold=null; }
}
setInterval(()=>{
  if(cd.hold===null) return;
  const d=window.__dual, sim=d&&d.sim;
  if(!sim||sim.state.phase!=='COUNTDOWN'||performance.now()-cd.at>2000){ cd.hold=null; return; }
  if(sim.countdown<cd.hold) sim.countdown=cd.hold;
},30);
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
let lastTakeId=0;   // two paddles can start in the same millisecond: keep take ids unique
function makeRec(pid){ return {pid,cur:null,
  start(){ this.stop('新的一段'); },
  sample(p,r){
    if(!this.cur) this.cur={id:(lastTakeId=Math.max(Date.now(),lastTakeId+1)),rows:[],L:0,R:0,xL:0,xR:0,t0:null,note:'',params:null};
    const c=this.cur, d=p.det; if(c.t0===null) c.t0=d.lt;
    if(!c.params) c.params={ver:window.SP_VERSION||'',Flip:d.P.Flip,CTh:d.P.CTh,CenterTau:d.P.CenterTau,Peak:d.P.Peak,cal:!!cal};
    c.rows.push([(d.lt-c.t0).toFixed(3),r.x,r.y,r.z,r.seq,d.th.toFixed(1),(d.base??0).toFixed(1),Math.round(d.F),'',PH[phase()]||'']);
    if(c.rows.length>60000) this.stop('太長');            // ~20 min
    if(phase()==='FINISHED' && !c.saved){ c.saved=true; this.save(c,'比賽結束'); }
  },
  mark(lbl){ const c=this.cur; if(!c||!c.rows.length) return; const row=c.rows[c.rows.length-1]; row[8]=row[8]?row[8]+'|'+lbl:lbl;
    if(lbl==='L'||lbl==='R') c[lbl]++; else if(lbl==='xL') c.xL++; else if(lbl==='xR') c.xR++; },
  stop(why){ const c=this.cur; this.cur=null; if(c && c.rows.length>=50) this.save(c,why); },
  save(c,why){ const d=window.__dual, pl=d&&d.lastRace&&d.lastRace.players&&d.lastRace.players.find(x=>x.id==='p'+pid);
    const take={id:c.id,pid,date:new Date(c.id).toISOString(),why,n:c.rows.length,dur:+(c.rows.length*0.02).toFixed(1),L:c.L,R:c.R,xL:c.xL,xR:c.xR,params:c.params,
      game:pl&&pl.strokeCount?{L:pl.strokeCount.left,R:pl.strokeCount.right}:null,
      csv:'Time (seconds),x,y,z,seq,theta,base,F,stroke,phase\n'+c.rows.map(r=>r.join(',')).join('\n')+'\n'};
    if(pid===1||!state.lastTake||Date.now()-state.lastTake.id>20*60000) state.lastTake=take; dbPut(take).then(listTakes); },
}; }
const recs={1:makeRec(1),2:makeRec(2)}, rec=recs[1];
function download(take){
  const ts=take.date.slice(0,19).replace(/[:T]/g,'-');
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([take.csv],{type:'text/csv'}));
  a.download=`paddle-game-${take.pid===2?'P2-':''}${ts}-L${take.L}-R${take.R}${take.params&&take.params.ver?"-v"+take.params.ver.replace(/\D/g,""):""}.csv`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
state.downloadLast=()=>{ if(state.lastTake) download(state.lastTake); };
let takes=[];
async function listTakes(){
  takes=(await dbAll()).sort((a,b)=>b.id-a.id);
  const el=$('spRecList'); if(!el) return;
  el.innerHTML=takes.length? takes.map((t,i)=>`<div style="display:flex;gap:6px;align-items:center;margin:2px 0">`+
    `<button data-dl="${i}" style="font:inherit;cursor:pointer">⬇</button>`+
    `<span>${new Date(t.id).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}・${t.pid===2?'P2・':''}${t.dur} 秒・左 ${t.L} 右 ${t.R}${(t.xL||t.xR)?`・太輕 左${t.xL} 右${t.xR}`:''}</span></div>`).join('')
    : '還沒有紀錄。用真槳玩一場就會自動存。';
}
help.addEventListener('click',e=>{ const b=e.target.closest('[data-dl]'); if(b){ b.blur(); download(takes[+b.dataset.dl]); } });
setTimeout(listTakes,0);

/* ---------- one-click calibration: replay the latest race with a few settings, keep the one that alternates best ---------- */
function parseTake(t){ return t.csv.trim().split('\n').slice(1).map(l=>{ const v=l.split(','); return [+v[0],+v[1],+v[2],+v[3]]; }); }
function replay(rows,cfg){ const ev=[]; const d=new C.Detector(Object.assign({},P,cfg),e=>ev.push(e.side)); for(const r of rows) d.push(r[0],r[1],r[2],r[3]);
  let e=0; for(let i=1;i<ev.length;i++) if(ev[i]===ev[i-1]) e++; return {n:ev.length,errs:e}; }
async function autoTune(){
  const all=(await dbAll()).sort((a,b)=>b.id-a.id);
  const takes=all.filter(t=>t.pid!==2&&t.L+t.R>=40).slice(0,3);   // P1's races (P2 shares the result)                 // last 3 races together: one race alone over-fits
  if(!takes.length) return {ok:false,msg:'還沒有夠長的紀錄：先用真槳左右交替划一場（至少 40 下），再按一鍵校正。'};
  const sets=takes.map(parseTake);
  const sum=cfg=>sets.map(r=>replay(r,cfg)).reduce((a,b)=>({n:a.n+b.n,errs:a.errs+b.errs}),{n:0,errs:0});
  const def={CTh:C.DEF.CTh,CenterTau:C.DEF.CenterTau,Peak:C.DEF.Peak};
  const base=sum(def); let best={cfg:def,...base,dist:0};
  for(const CTh of [7,8,9,10,12]) for(const CenterTau of [2,3]) for(const Peak of [400,500]){   // narrower grid: τ1.5 / force 300 made phantom strokes on same-side runs
    const cfg={CTh,CenterTau,Peak}, r=sum(cfg);
    if(r.n<base.n*0.95 || r.n>base.n*1.1) continue;                 // must not lose strokes or invent many
    const dist=Math.abs(CTh-10)/2+Math.abs(CenterTau-2)+Math.abs(Peak-500)/200;   // prefer settings close to the defaults
    if(r.errs<best.errs || (r.errs===best.errs && dist<best.dist)) best={cfg,...r,dist};
  }
  const worth=best.errs<=base.errs-2 && best.errs<=base.errs*0.7;    // only change when it clearly helps
  cal={...(worth?best.cfg:def),before:{n:base.n,errs:base.errs},after:worth?{n:best.n,errs:best.errs}:{n:base.n,errs:base.errs},
       races:takes.length,from:takes[0].date,kept:!worth,date:new Date().toISOString()};
  try{ localStorage.setItem(CAL_KEY,JSON.stringify(cal)); }catch(e){}
  applyCal(cal); calLabel(); return {ok:true,cal};
}
function calSay(h){ const e=$('spCalSt'); if(e) e.innerHTML=h; }
function calLabel(){ calSay(cal? `已校正（用最近 ${cal.races} 場，${new Date(cal.date).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}）：${cal.kept?'目前設定已經是最適合的，沒有改。':''}門檻 ${cal.CTh}°、中心線 ${cal.CenterTau} 秒、力量 ${cal.Peak}。重算這幾場：左右沒交替 ${cal.before.errs} 次 → ${cal.after.errs} 次（共 ${cal.after.n} 下）`
  : `目前用預設：門檻 ${C.DEF.CTh}°、中心線 ${C.DEF.CenterTau} 秒、力量 ${C.DEF.Peak}。`); }
async function runAutoTune(){ calSay('計算中…'); const r=await autoTune(); if(!r.ok) calSay(r.msg); else showBig('校正完成',1200); return r; }
help.addEventListener('click',e=>{
  if(e.target.id==='spCalGo'){ e.target.blur(); runAutoTune(); }
  else if(e.target.id==='spCalClr'){ e.target.blur(); cal=null; try{ localStorage.removeItem(CAL_KEY); }catch(_){} applyCal(null); calLabel(); }
});
setTimeout(calLabel,0);
state.autoTune=runAutoTune;
state.rec=rec; state.recs=recs; state.listTakes=listTakes;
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
  state.connected=false; alive=false; recs[1].stop('中斷連線'); recs[2].stop('中斷連線'); render();
}
async function disconnect(){ alive=false; try{ await reader.cancel(); }catch(e){} }
box.querySelector('#spPadBtn').onclick=e=>{ e.currentTarget.blur(); connect(); };
box.querySelector('#spPadQ').addEventListener('click',e=>e.currentTarget.blur());
if(qs.get('paddle')==='1' && !hasSerial){ state.connected=true; }   // test hook
})();
