/* SmartPaddle game: buttons after a race (Lester 2026-12-02: 再玩一次／換玩法／升級).
   Uses the game's own API on window.__dual: playStartPause(), setMenu(), setGameMode(). */
(function(){
'use strict';
if(window.__spFinish) return;
const LEVELS=['easy','normal','hard','pro','boss'];
const NAME={easy:'輕鬆',normal:'普通',hard:'挑戰',pro:'職業選手',boss:'大魔王'};
const css=`
#spFin{position:fixed;z-index:58;left:50%;bottom:72px;transform:translateX(-50%);display:none;gap:10px;flex-wrap:wrap;justify-content:center;
  font:700 17px/1.2 system-ui,"PingFang TC","Microsoft JhengHei",sans-serif;max-width:calc(100vw - 32px)}
#spFin.show{display:flex}
#spFin button{font:inherit;cursor:pointer;border-radius:12px;padding:12px 20px;border:2px solid rgba(255,255,255,.35);color:#fff;
  background:rgba(14,32,40,.9);box-shadow:0 4px 18px rgba(0,0,0,.35);touch-action:manipulation}
#spFin button:hover{filter:brightness(1.15)}
#spFin .again{background:#1f9e7a;border-color:#7fe3cc}
#spFin .up{background:#c9561d;border-color:#ffb27a}
#spFin .up small{display:block;font-size:12px;font-weight:600;opacity:.9;margin-top:2px}
html.sp-touch .sp-again{display:none!important}
`;
const st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);
const box=document.createElement('div'); box.id='spFin';
function mount(){ document.body.appendChild(box); }
if(document.body) mount(); else document.addEventListener('DOMContentLoaded',mount);
const api=window.__spFinish={shown:false};
let key='';
function nextLevel(d){ const i=LEVELS.indexOf(d.computer&&d.computer.level); return i>=0&&i<LEVELS.length-1?LEVELS[i+1]:null; }
function won(d){ try{ const s=d.raceSummary('p1'); return !!s.won; }catch(e){ return false; } }
function render(d){
  const solo=d.gameMode==='solo', nx=solo?nextLevel(d):null, w=solo&&won(d);
  const pad=window.__spPaddle, take=pad&&pad.used&&pad.lastTake&&Date.now()-pad.lastTake.id<20*60000?pad.lastTake:null;
  const k=[solo,nx,w,take&&take.id].join('|'); if(k===key) return; key=k;
  box.innerHTML=`<button class="again" data-a="again">↻ 再玩一次</button>`+
    (nx?`<button class="up" data-a="up">▲ 升級：${NAME[nx]}<small>${w?'你贏了！挑戰更快的電腦':'電腦會划得更快'}</small></button>`:'')+
    `<button data-a="menu">換玩法／場景</button>`+
    (take?`<button data-a="dl" title="這場的槳三軸資料（CSV）">⬇ 槳資料<small style="display:block;font-size:12px;font-weight:600;opacity:.85">左 ${take.L}・右 ${take.R}</small></button>`+
     `<button data-a="tune" title="用這場資料自動調整判斷門檻">⚡ 一鍵校正<small style="display:block;font-size:12px;font-weight:600;opacity:.85">用最近 3 場</small></button>`:'');
}
box.addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b) return; b.blur();
  const d=window.__dual; if(!d) return;
  const a=b.dataset.a;
  if(a==='dl'){ window.__spPaddle&&window.__spPaddle.downloadLast(); return; }
  if(a==='tune'){ const pad=window.__spPaddle; if(!pad||!pad.autoTune) return; b.disabled=true; b.firstChild.textContent='計算中…';
    pad.autoTune().then(r=>{ const sm=b.querySelector('small'); b.firstChild.textContent=r.ok?(r.cal.kept?'✓ 已是最佳':'✓ 已校正'):'⚡ 一鍵校正';
      if(sm) sm.textContent=r.ok?`沒交替 ${r.cal.before.errs}→${r.cal.after.errs} 次`:'這場太短'; }); return; }
  // With a USB paddle connected the race must not start from a click: get it ready and wait for the paddle's A,
  // so the countdown runs together with the paddle's 3-2-1 (Lester 2026-12-03).
  const pad=window.__spPaddle, waitPaddle=!!(pad&&pad.connected&&pad.askA);
  const go=()=>{ if(waitPaddle) pad.askA(); else d.playStartPause(); };
  if(a==='again'){ if(waitPaddle) d.setGameMode(d.gameMode,d.computer.level); go(); }
  else if(a==='menu'){ d.setMenu({initial:false,choice:d.gameMode}); }
  else if(a==='up'){ const nx=nextLevel(d); if(!nx) return;
    try{ localStorage.setItem('smartpaddle.computerLevel',nx); }catch(_){}
    d.setGameMode('solo',nx); go(); }
  box.classList.remove('show'); api.shown=false; key='';
});
setInterval(()=>{
  const d=window.__dual;
  const on=!!(d && d.lastPhase==='FINISHED' && !d.menuOpen);
  if(on) render(d);
  if(on!==api.shown){ api.shown=on; box.classList.toggle('show',on); if(!on) key=''; }
},250);
})();
