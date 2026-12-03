#!/usr/bin/env python3
"""Install a fresh SmartPaddle-Play.html (from smart-paddle `node tools/make_singlefile.mjs play`) as index.html,
keeping the hand-added parts of the current index.html:
  1. the block between </title> and the first <style> (paddle scripts, version badge, after-race buttons)
  2. the race-record input patch: input = "hardware" when the real paddle was used
  3. boat heading slowly re-centres (window.SP_RECENTER per second, default 0.5) so uneven L/R counts do not drift the boat
Usage: python3 tools/install-build.py path/to/SmartPaddle-Play.html   (then run tools/bump-version.py)"""
import sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
cur = (root / 'index.html').read_text(encoding='utf-8')
new = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
s = cur.index('</title>\n') + len('</title>\n'); hdr = cur[s:cur.index('<style>', s)]
assert 'paddle-core.js' in hdr, 'header block not found'
t = new.index('</title>\n') + len('</title>\n'); new = new[:t] + hdr + new[t:]
old_in = 'input:e?"touch":"keyboard"'
assert new.count(old_in) == 1, 'input patch anchor not found (minified name changed?)'
new = new.replace(old_in, 'input:window.__spPaddle&&window.__spPaddle.used?"hardware":e?"touch":"keyboard"')
old_hd = 'n.heading+=n.yawRate*e,n.position.x-=Math.sin(n.heading)'
assert new.count(old_hd) == 1, 'heading recentre anchor not found (minified name changed?)'
new = new.replace(old_hd, 'n.heading+=n.yawRate*e,n.heading*=Math.exp(-(window.SP_RECENTER??.5)*e),n.position.x-=Math.sin(n.heading)')
(root / 'index.html').write_text(new, encoding='utf-8')
print('index.html updated', len(new))
