# Start Zoo on the user’s computer

In Codex, Cursor, Claude Code or another AI app, launch Zoo now. Check only the known Zoo folder or `~/Zoo`. Never search Downloads, scan other folders or overwrite files.

1. **Check first.** Before downloading or running the kit, run `node --version` on the user’s computer. Use only an existing Node.js 24. Never install or upgrade anything or change the environment. If Node.js 24 is missing, you can’t run commands locally, or launch fails, go straight to step 3.
2. **Node.js 24.** Reuse the extracted kit. For a first run, download and inspect [capi.zip](https://zoo.voce.chat/capi/capi.zip) and extract into a new dedicated folder, preferably `~/Zoo`. Read `AGENTS.md`. Run `node edit.mjs show`, then `node launch.mjs`. Older kits without the launcher use `node run.mjs --offline`. Leave the viewer running and use the printed `127.0.0.1` URL. Skip step 3.
3. **Single file.** Reuse the kit’s `Zoo.html` or `~/Zoo/Zoo.html`. If absent, [download Zoo.html](https://zoo.voce.chat/Zoo.html) directly into a dedicated writable Zoo folder. If local files are inaccessible, send the download link. Use JSON replies for the user to paste back into Zoo.

Open the local URL or file in the AI app’s visible built-in browser or preview if supported. Reuse that tab for edits. Otherwise send a clickable local link. Don’t launch an external browser or send a remote sandbox address.

Refreshing the same tab restores the draft. The user can tap Save or close the preview to discard it. Each edition saves separately. On mobile or for a web request, [open Zoo on the web](https://zoo.voce.chat/start).
