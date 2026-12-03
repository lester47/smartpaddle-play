# Menu visual update v3

Only pre-race menu presentation changed: compact centered panel, larger type, three original AI concept scene cards labelled as concepts. Existing game, receiver, sensor, guide, dashboard and finish-action scripts retained.

Source: claude/menu-redesign-20261203 based on dc2f159. Build: npm run build, then node tools/make_singlefile.mjs play; deployed with tools/install-build.py. Installer matches bounded local identifiers to preserve the existing hardware record and heading recenter patches after bundler renaming.

Validation: source build passed; original core 27 tests and original e2e 1 test passed (baseline checks). Local rebuilt deployment: initial dialog, apply, reopen, three loaded art images, USB entry and dashboard entry passed. Hardware device not connected during this release check. Full real-time race and long-duration performance not repeated for this CSS change.
