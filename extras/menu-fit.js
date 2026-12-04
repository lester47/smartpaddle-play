/* SmartPaddle game: bigger pre-race menu (調整比賽) on computer screens (Lester 2026-12-04: 選單太小、字看不清楚).
   The built menu shrinks itself with transform:scale(.7) on screens wider than 900px.
   Here the menu is scaled to fill most of the window instead (up to 1.6×, never cut off), recomputed on resize.
   Phones / narrow windows (≤900px) are left as they were. Options and game logic are untouched. */
(function(){
'use strict';
if(window.__spMenuFit) return; window.__spMenuFit=true;
const MAXS=1.6, FILL_W=0.92, FILL_H=0.94;
const css=`@media (min-width:901px){
.d-menu-bg:has(.menu-layout){padding:0!important;overflow:hidden}
.d-menu-bg .d-menu{position:relative;max-height:none!important;transform:scale(var(--sp-menu-s,.7))!important;transform-origin:center center!important;flex:none}
}
.d-menu .sp-menu-ver{position:absolute;right:24px;bottom:10px;font:600 13px/1.3 system-ui,sans-serif;color:#9fc2cf;pointer-events:none}
@media (max-width:900px){.d-menu .sp-menu-ver{position:static;display:block;margin:4px 0 8px;text-align:right}}
body.sp-menu-open .sp-ver-float{display:none!important}`;
const st=document.createElement('style'); st.id='spMenuFitCss'; st.textContent=css;
(document.head||document.documentElement).appendChild(st);
let raf=0;
function fit(){
  raf=0;
  const m=document.querySelector('.d-menu-bg .d-menu');
  if(!m || !m.querySelector('.menu-layout')) return;
  if(innerWidth<=900){ m.style.removeProperty('--sp-menu-s'); return; }
  const w=m.offsetWidth, h=m.offsetHeight;          // layout size, not affected by transform
  if(!w || !h) return;
  let s=Math.min(innerWidth*FILL_W/w, innerHeight*FILL_H/h, MAXS);
  s=Math.max(.5, Math.floor(s*100)/100);
  m.style.setProperty('--sp-menu-s', String(s));
}
function req(){ if(!raf) raf=requestAnimationFrame(fit); }
addEventListener('resize', req);
let cur=null;
const ro=('ResizeObserver' in window)? new ResizeObserver(req) : null;   // menu content changes (e.g. level row appears)
// The version label floats top-right and would cover the menu's buttons: while the menu is open it is shown inside the menu instead.
function verLabel(){
  for(const d of document.body.children) if(d.tagName==='DIV' && /^版本 \d{4}-/.test(d.textContent||'')){ d.classList.add('sp-ver-float'); return d.textContent; }
  const f=document.querySelector('.sp-ver-float'); return f? f.textContent : (window.SP_VERSION? '版本 '+window.SP_VERSION : '');
}
function watch(){
  const m=document.querySelector('.d-menu-bg .d-menu');
  document.body.classList.toggle('sp-menu-open', !!m);
  if(m && !m.querySelector(':scope>.sp-menu-ver')){ const t=verLabel(); if(t){ const v=document.createElement('div'); v.className='sp-menu-ver'; v.textContent=t; m.appendChild(v); } }
  if(m===cur) return;
  if(ro && cur) ro.unobserve(cur);
  cur=m; if(m){ if(ro) ro.observe(m); req(); }
}
function start(){
  new MutationObserver(watch).observe(document.body,{childList:true,subtree:true});
  watch();
}
if(document.body) start(); else document.addEventListener('DOMContentLoaded', start);
window.__spMenuFitNow=fit;
})();
