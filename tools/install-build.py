#!/usr/bin/env python3
"""Install a fresh SmartPaddle-Play.html (from smart-paddle `node tools/make_singlefile.mjs play`) as index.html,
keeping the hand-added parts of the current index.html:
  1. the block between </title> and the first <style> (paddle scripts, version badge, after-race buttons)
  2. the race-record input patch: input = "hardware" when the real paddle was used
  3. boat heading slowly re-centres (window.SP_RECENTER per second, default 0.5) so uneven L/R counts do not drift the boat
Usage: python3 tools/install-build.py path/to/SmartPaddle-Play.html   (then run tools/bump-version.py)"""
import sys, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
cur = (root / 'index.html').read_text(encoding='utf-8')
new = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
s = cur.index('</title>\n') + len('</title>\n'); hdr = cur[s:cur.index('<style>', s)]
assert 'paddle-core.js' in hdr, 'header block not found'
t = new.index('</title>\n') + len('</title>\n'); new = new[:t] + hdr + new[t:]
# Match stable operations rather than bundler-generated local variable names.
new, input_count = re.subn(r'input:([A-Za-z_$][\w$]{0,20})\?"touch":"keyboard"', lambda m: 'input:window.__spPaddle&&window.__spPaddle.used?"hardware":'+m[1]+'?"touch":"keyboard"', new)
assert input_count == 1, f'expected one input-source anchor, got {input_count}'
heading = r'([A-Za-z_$][\w$]{0,20})\.heading\+=\1\.yawRate\*([A-Za-z_$][\w$]{0,20}),\1\.position\.x-=Math\.sin\(\1\.heading\)'
new, heading_count = re.subn(heading, lambda m: f'{m[1]}.heading+={m[1]}.yawRate*{m[2]},{m[1]}.heading*=Math.exp(-(window.SP_RECENTER??.5)*{m[2]}),{m[1]}.position.x-=Math.sin({m[1]}.heading)', new)
assert heading_count == 1, f'expected one heading anchor, got {heading_count}'

(root / 'index.html').write_text(new, encoding='utf-8')
print('index.html updated', len(new))

