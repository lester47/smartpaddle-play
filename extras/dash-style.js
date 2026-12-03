/* SmartPaddle game: dashboard layout + 3 styles (Lester 2026-12-03).
   Desktop vertical dashboard (.d-panel.vert): rank, then three round gauges top to bottom
   (虛擬船速 → 划槳頻率 → 力度) with big labels, other numbers below.
   Styles: A 經典 / B 大字運動錶 / C 簡潔透明 — button under the version badge, or key K; saved per computer.
   The 力度 gauge is filled here for every player: real paddle = its last stroke (window.__spPaddle.force),
   keyboard/touch = 65 (the strength the game uses for a key press), computer = its level's strength.
   Phone mini dashboards are left alone. */
(function(){
'use strict';
if(window.__spDash) return;
const KEY='smartpaddle.dashStyle', STYLES=['a','b','c'], NAME={a:'A 經典',b:'B 大字運動錶',c:'C 簡潔透明'};
const COMP={easy:45,normal:55,hard:64,pro:70,boss:98};          // middle of each computer level's strength range
const CIRC=2*Math.PI*30, ARC=CIRC*0.75;
let style='a'; try{ const v=localStorage.getItem(KEY); if(STYLES.includes(v)) style=v; }catch(e){}
const V='.d-panel.vert';
const css=`
html:not(.sp-touch) ${V}{transform:scale(var(--dk,1));transform-origin:top right}
html:not(.sp-touch) ${V}.left{transform-origin:top left}
${V} .d-rank{order:0}
${V} .d-gauge.spd{order:1}${V} .d-gauge.spm{order:2}${V} .d-gauge.d-force{order:3}
${V} .d-m:not(.d-gauge){order:5}${V} .d-src{order:6}
${V} .d-gauge{margin-bottom:18px}
${V} .d-gauge s{font-size:16px!important;font-weight:700;color:#eef5f7;bottom:-19px}
.d-gauge.d-force .vl{stroke:#4fd1b5;transition:stroke-dasharray .2s}
.d-gauge.d-force.hi .vl{stroke:#ff9a4a}.d-gauge.d-force.hi b{color:#ffb27a}
.d-gauge.d-force.lo .vl{stroke:#7d8f99}.d-gauge.d-force.lo b{color:#9fb2bf}
.d-gauge.d-force.old{opacity:.5}
/* B 大字運動錶 */
html[data-dash=b] ${V}{background:rgba(0,0,0,.88);width:156px}
html[data-dash=b] ${V} .d-gauge{width:116px;height:116px}
html[data-dash=b] ${V} .d-gauge b{top:31px;font-size:30px!important}
html[data-dash=b] ${V} .d-gauge i{top:67px;font-size:12px}
html[data-dash=b] ${V} .d-gauge circle{stroke-width:9}
html[data-dash=b] ${V} .d-gauge s{font-size:18px!important;color:#fff;bottom:-21px}
html[data-dash=b] ${V} .d-m:not(.d-gauge) b{font-size:22px!important}
html[data-dash=b] ${V} .d-m:not(.d-gauge) s{font-size:13px!important;color:#cfdde3}
/* C 簡潔透明 */
html[data-dash=c] ${V}{background:rgba(6,10,14,.3)}
html[data-dash=c] ${V} .d-gauge circle{stroke-width:4}
html[data-dash=c] ${V} .d-gauge .tr{stroke:#ffffff30}
html[data-dash=c] ${V} .d-gauge b,html[data-dash=c] ${V} .d-gauge s{text-shadow:0 1px 4px rgba(0,0,0,.8)}
html[data-dash=c] ${V} .d-m:not(.d-gauge) b{font-size:15px!important;text-shadow:0 1px 4px rgba(0,0,0,.8)}
html[data-dash=c] ${V} .d-m:not(.d-gauge):not(.d-prog):not(.d-pending) s{display:none}
html[data-dash=c] ${V} .d-src{display:none}
#spDashBtn{position:fixed;z-index:57;top:68px;right:16px;font:600 13px/1.2 system-ui,"PingFang TC","Microsoft JhengHei",sans-serif;
  color:#e8f1f4;background:rgba(14,32,40,.85);border:1px solid #4fd1b5;border-radius:8px;padding:4px 10px;cursor:pointer}
html.sp-touch #spDashBtn{display:none}
`;
const st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);
const btn=document.createElement('button'); btn.id='spDashBtn'; btn.title='換儀表板風格（K）';
function apply(){ document.documentElement.dataset.dash=style; btn.textContent='儀表板：'+NAME[style]; }
function next(){ style=STYLES[(STYLES.indexOf(style)+1)%STYLES.length]; try{ localStorage.setItem(KEY,style); }catch(e){} apply(); }
btn.onclick=e=>{ e.currentTarget.blur(); next(); };
window.addEventListener('keydown',e=>{ if(e.code==='KeyK' && !e.repeat && !/INPUT|TEXTAREA|SELECT/.test((e.target&&e.target.tagName)||'')) next(); });
function mount(){ document.body.appendChild(btn); apply(); }
if(document.body) mount(); else document.addEventListener('DOMContentLoaded',mount);

function forceValue(id){
  const d=window.__dual, pad=window.__spPaddle;
  if(id===2 && d && d.gameMode==='solo') return {v:COMP[d.computer&&d.computer.level]??null,old:false};
  if(pad && pad.connected && pad.stream && pad.stream.p[id]){
    const v=pad.force&&pad.force[id], p=pad.stream.p[id];
    return {v:v??null, old:v!=null && performance.now()-p.lastAt>3000};
  }
  const pl=d&&d.sim&&d.sim.state.players.find(x=>x.id==='p'+id);
  const sc=pl&&pl.strokeCount, n=typeof sc==='number'?sc:sc?(sc.left||0)+(sc.right||0):0;
  return {v:n>0?65:null,old:false};
}
// The taller layout must still fit above the bottom bar on a 768-px-high laptop: shrink the panel if needed.
function fit(pn){
  if(document.documentElement.classList.contains('sp-touch')) return;
  const view=pn.parentElement; if(!view) return;
  const h=pn.offsetHeight, room=view.getBoundingClientRect().bottom-8-(pn.getBoundingClientRect().top);
  const k=h>0? Math.max(0.6,Math.min(1,room/h)) : 1, cur=+pn.style.getPropertyValue('--dk')||1;
  if(Math.abs(k-cur)>0.01) pn.style.setProperty('--dk',k.toFixed(3));
}
function tick(){
  for(const id of [1,2]){
    const pn=document.querySelector('.d-panel.vert.p'+id); if(!pn) continue;
    let el=pn.querySelector('.d-force');
    if(!el){ el=document.createElement('div'); el.className='d-m d-gauge d-force';
      el.innerHTML=`<svg viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="30" class="tr" stroke-dasharray="${ARC} ${CIRC}" transform="rotate(135 38 38)"></circle>`+
        `<circle cx="38" cy="38" r="30" class="vl" stroke-dasharray="0 ${CIRC}" transform="rotate(135 38 38)"></circle></svg><b>--</b><i>/ 100</i><s>力度</s>`;
      const before=pn.querySelector('.d-pending'); if(before) pn.insertBefore(el,before); else pn.appendChild(el); }
    const {v,old}=forceValue(id), has=v!=null;
    const txt=has?String(v):'--', b=el.querySelector('b'); if(b.textContent!==txt) b.textContent=txt;
    el.querySelector('.vl').setAttribute('stroke-dasharray',`${(has?Math.min(100,v)/100:0)*ARC} ${CIRC}`);
    el.classList.toggle('hi',has&&v>=80); el.classList.toggle('lo',has&&v<50); el.classList.toggle('old',old);
    fit(pn);
  }
}
setInterval(tick,200);
window.__spDash={get style(){ return style; }, set:s=>{ if(STYLES.includes(s)){ style=s; apply(); } }, forceValue};
})();
