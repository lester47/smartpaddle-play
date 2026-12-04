# usage: python3 tools-bump.py "2026-12-03 16:35" "槳判斷 v3"
import sys,re
ver,note=sys.argv[1],sys.argv[2]
tag=ver.replace('-','').replace(' ','-').replace(':','')
p='index.html'; s=open(p,encoding='utf-8').read()
s=re.sub(r'<script src="paddle/paddle-core.js(\?v=[^"]*)?"></script>',f'<script src="paddle/paddle-core.js?v={tag}"></script>',s)
s=re.sub(r'<script src="paddle/usb-paddle.js(\?v=[^"]*)?" defer></script>',f'<script src="paddle/usb-paddle.js?v={tag}" defer></script>',s)
s=re.sub(r'<script src="extras/finish-actions.js(\?v=[^"]*)?" defer></script>',f'<script src="extras/finish-actions.js?v={tag}" defer></script>',s)
s=re.sub(r'<script src="extras/dash-style.js(\?v=[^"]*)?" defer></script>',f'<script src="extras/dash-style.js?v={tag}" defer></script>',s)
s=re.sub(r'<script src="extras/menu-fit.js(\?v=[^"]*)?" defer></script>',f'<script src="extras/menu-fit.js?v={tag}" defer></script>',s)
badge=f'<script id="spVersion">window.SP_VERSION="{ver}";document.addEventListener("DOMContentLoaded",function(){{var d=document.createElement("div");d.textContent="版本 {ver}・{note}";d.style.cssText="position:fixed;z-index:57;top:44px;right:16px;font:600 11px/1.3 system-ui,sans-serif;color:#cfe;background:rgba(10,20,26,.7);padding:2px 7px;border-radius:6px;pointer-events:none";document.body.appendChild(d);}});</script>'
if '<script id="spVersion">' in s: s=re.sub(r'<script id="spVersion">.*?</script>',badge,s,count=1,flags=re.S)
else: s=s.replace('<script src="extras/finish-actions.js',badge+'\n<script src="extras/finish-actions.js',1)
open(p,'w',encoding='utf-8').write(s)
p='sensor/index.html'; s=open(p,encoding='utf-8').read()
v=f'<span id="spVersion" style="font-size:13px;font-weight:600;opacity:.7;margin-left:10px">版本 {ver}</span>'
if 'id="spVersion"' in s: s=re.sub(r'<span id="spVersion"[^>]*>[^<]*</span>',v,s,count=1)
else: s=s.replace('<h1>划槳感測分析 · micro:bit 三軸加速度</h1>','<h1>划槳感測分析 · micro:bit 三軸加速度'+v+'</h1>',1)
open(p,'w',encoding='utf-8').write(s)
