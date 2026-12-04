# SmartPaddle handover to Codex (2026-12-03, live version 22:10)

Live site: https://lester47.github.io/smartpaddle-play/ (repo `lester47/smartpaddle-play`, main = gh-pages = `5c8af64`).
The live `index.html` is a **single-file Vite build of the source repo plus add-on scripts and two string patches**. Some features are already in source; others live only as add-ons in the pages repo. Rebuilding from source alone loses the second group.

## 1. Where the source is

- Git bundle: `/mnt/project-files/smartpaddle-dual/source/smart-paddle-claude-course.bundle`, branch `claude/atmosphere`, HEAD `dc2f159` (newest; older bundles in the same folder are superseded).
- `git clone smart-paddle-claude-course.bundle smart-paddle && git checkout claude/atmosphere`
- Build: `npx vite build && node tools/make_singlefile.mjs play` → `dist-single/SmartPaddle-Play.html`.

## 2. Already in source (`claude/atmosphere`; nothing to port)

| Feature | Commit(s) | Files |
|---|---|---|
| Distance signs every 20 m | 5e285ba | `World` (buildDistanceSigns) |
| Course length 100/200/300/400 m (`?course=`, localStorage `smartpaddle.course`, switch = save + reload) | b03ad96 | `src/core/course.ts` (new), mockCore `COURSE_LENGTH`, boat.ts `COURSE_M`, World, DualHud, TouchControls, DualDirector, GameMenu |
| 換玩法 menu: numbered sections with coloured bands, see-through frame, white frosted section boxes | 43484d2, a581c50, 4d5e341 | `GameMenu.tsx`, `dual.css` |
| Scene cards: title only + landmark thumbnails | a9bb781 | `previews/index.ts`, renderer `artifacts/qa/claude/theme_landmarks.cjs` |
| Compact two-column menu, no small text (details are `title` tooltips), "第一次玩？看說明" link to `guide/` | dc2f159 | `GameMenu.tsx`, `dual.css` |

## 3. Only in the pages repo (`smartpaddle-play`), must be carried over

All are plain JS loaded by `<script>` tags placed right after `</title>` in `index.html` and talking to the game through `window.__dual` (`sim.state.players`, `gameMode`, `setGameMode`, `playStartPause`, `setMenu`, `menuOpen`, `computer.level`).

| Feature | Where |
|---|---|
| Real paddle via USB receiver (Web Serial): L/R judgment v3.1 (tilt from a moving centre line, early fire at peak 500), one-click calibration, auto-reconnect after reload | `paddle/paddle-core.js` (detector), `paddle/usb-paddle.js` (serial, keys P1 A/D, P2 J/L) |
| Countdown synced to paddle (marks `PC<id>,<n>`: 3/2/1/0 start, 255 stop), P2 joins dual mode, P2 follows P1's countdown (`cd.owner`) | `paddle/usb-paddle.js` `startFromPaddle`, `syncCountdown` |
| Stroke force → speed: `strength(F)` 0.35–1.0 (FORCE lo 500 / mid 1300 / hi 2300), adds `0.45*(k-0.65)` on each counted stroke; off with `?force=0` | `paddle/usb-paddle.js` `onStrokeEnd` |
| After-race 再玩一次 / 升級 wait for paddle A ("按槳上的 A") | `extras/finish-actions.js`, `usb-paddle.js` `askA()` |
| Dashboard: rank, then 3 round gauges (船速, 槳頻, 力度), other numbers below; 3 styles A/B/C (button or K, localStorage `smartpaddle.dashStyle`); auto-scale to fit 768 px | `extras/dash-style.js` |
| Race records say `input:"hardware"` when the paddle was used | string patch in `tools/install-build.py` |
| Heading auto-straightens (drift fix) | string patch in `tools/install-build.py`: `n.heading*=Math.exp(-(window.SP_RECENTER??.5)*e)` after the yaw update |
| Version badge (date + note, must increase) | header block in `index.html`; `tools/bump-version.py` (also cache-busts `?v=` on the scripts) |
| First-time guide page | `guide/index.html` (static; has a 100–400 m times table, update if levels change) |
| Sensor analysis page | `sensor/index.html` |

micro:bit programs (not in any repo): `/mnt/project-files/smartpaddle-sensor/game-paddle/槳端-paddle.js` (one program for P1/P2, B toggles, P2 follows P1 radio marks; radio group 89). The new P2-follow part has not been tested on hardware.

## 4. How to rebuild without losing anything

Today's safe path (keeps everything above):

1. Build source → `dist-single/SmartPaddle-Play.html`.
2. In `smartpaddle-play`: `python3 tools/install-build.py <path>/SmartPaddle-Play.html`. It copies the header block (script tags + badge) from the current `index.html` and applies both string patches; it **asserts** if a minified anchor changed. Then fix the anchors.
3. `python3 tools/bump-version.py "YYYY-MM-DD HH:MM" "note"`.
4. Test (local `python3 -m http.server`), then push to main + gh-pages only after Lester approves.

Recommended proper port for the menu redesign (so anchors stop breaking):

- **Heading recentre** → move into source physics (boat.ts / sim yaw step): `heading *= exp(-k*dt)` with `k` from config (default 0.5).
- **Hardware input flag** → add `input: 'hardware'` to the record type in contracts and set it from an input-source flag instead of the string patch.
- **Force → speed** → add an optional `intensity` (0.35–1.0) to the stroke input contract; core already uses `0.35 + 0.45×intensity`. Then remove the speed add-on in `usb-paddle.js` and pass intensity instead.
- **Dashboard / finish actions / countdown sync** → either keep as add-ons (they only need the `window.__dual` API to stay stable), or port into the React HUD/menu. If the menu redesign renames or removes any of `setGameMode`, `playStartPause`, `setMenu`, `menuOpen`, `gameMode`, `computer.level`, `sim.state.players[].{speed,heading,strokeCount}`, the add-ons break, so keep those names or update the add-ons too.
- Keep the guide link target `guide/` and the menu's course/level/theme choices, because the guide page describes them.

## 5. Update 22:45 (Lester): course options are now 50 / 100 / 200 / 400 m

Patched directly in the built `index.html` (not in source): `COURSES` became `[50,100,200,400]` and the tooltip map gained `50:"極短示範"` (300 removed). **Codex: make the same change in `src/core/course.ts` and the GameMenu course tooltip map in your source branch**, or the next rebuild brings 300 m back. `guide/index.html` table updated to match. A saved 300 falls back to the default 200.

## 6. Update 2026-12-04 08:50 (Lester: 選單太小、字看不清楚): bigger pre-race menu

The built CSS shrank the menu with `@media (min-width:901px){.d-menu-bg .d-menu{transform:scale(.7)}}`. New add-on `extras/menu-fit.js` (5th script tag in the header block, so `install-build.py` keeps it; `bump-version.py` bumps its `?v=`) overrides that on screens wider than 900px: the menu is scaled to fill up to 92% of the window width / 94% of the height (max 1.6×), recomputed on resize and when the menu's content changes. Measured: 1920×969 → 1.26×, 1280×720 → 1.02×, 1366×657 → 0.93×. Phones (≤900px) unchanged. While the menu is open the floating version badge is hidden and the same text is shown inside the menu, bottom right (the badge used to cover the 音效 button).

**Codex: port this into source** — remove the `scale(.7)` rule in the menu CSS and size the menu to the window (e.g. the same fit logic in GameMenu, or `zoom`/`transform` from a measured fit), keep the version label visible while the menu is open; then delete `extras/menu-fit.js` and its script tag (and its line in `bump-version.py`). Until then, keep the add-on.
