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
#spPadHelp.show{display:block}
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
左邊入水＝左槳、右邊入水＝右槳。如果左右剛好相反，按這裡：<button id="spPadSwap" style="font:inherit;cursor:pointer">⇄ 左右對調</button> <span id="spPadSwapSt"></span><br>鍵盤 A／D 一樣可以用。`;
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
const stream=new C.Stream({P,
  onStroke(ev){
    const k=KEYS[ev.id]; if(!k) return;
    const [code,key]=k[ev.side]; press(code,key);
    state.used=true; state.strokes[ev.side]++; lastSide=ev.side; sideT=performance.now();
  },
  onMark(m){
    if(m.id!==1) return;
    if(m.n>=1&&m.n<=9) showBig(String(m.n),900);
    else if(m.n===0){ showBig('開始划！',900); const ph=phase(); if(ph==='IDLE'||ph==='FINISHED'){ const d=window.__dual; if(d&&!d.menuOpen) d.playStartPause(); } }
    else if(m.n===255) showBig('槳已停止',1200);
  }});
function swapLabel(){ const e=document.getElementById('spPadSwapSt'); if(e) e.textContent=swapped?'（目前：已對調）':'（目前：預設）'; }
help.addEventListener('click',e=>{ if(e.target.id!=='spPadSwap') return; e.target.blur(); swapped=!swapped;
  try{ localStorage.setItem('smartpaddle.paddleSwap2',swapped?'1':'0'); }catch(_){}
  for(const id in stream.p) stream.p[id].det.P.Flip=swapped; swapLabel(); });
setTimeout(swapLabel,0);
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
  state.connected=false; alive=false; render();
}
async function disconnect(){ alive=false; try{ await reader.cancel(); }catch(e){} }
box.querySelector('#spPadBtn').onclick=e=>{ e.currentTarget.blur(); connect(); };
box.querySelector('#spPadQ').addEventListener('click',e=>e.currentTarget.blur());
if(qs.get('paddle')==='1' && !hasSerial){ state.connected=true; }   // test hook
})();
