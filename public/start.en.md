# Start Zoo on the user’s computer

In Codex, Cursor, Claude Code or another AI app with local command access, launch the user’s personal Zoo now. Skip setup questions.

1. Reuse the user’s extracted Zoo folder. For a first run, download and inspect [capi.zip](https://zoo.voce.chat/capi/capi.zip), then extract it into a new `~/Zoo` folder. If that path is occupied by something else, use a new folder. Never overwrite files.
2. In the folder, read `AGENTS.md`. With Node.js 24, run `node edit.mjs show` to identify the animal, then `node launch.mjs`. This reuses or starts the local viewer. In older kits without the launcher, run `node run.mjs --offline` and keep it running.
3. Open the exact printed `127.0.0.1` URL in the AI app’s visible built-in browser or preview. Reuse that tab for edits. If unavailable, send the exact clickable local link. Don’t launch an external browser.

For edits, follow `AGENTS.md` and preview only in this Zoo. Refreshing the same tab restores the draft. The user can tap Save or close the preview to discard it.

If you can’t run commands on the user’s computer, offer [Download Zoo.html](https://zoo.voce.chat/Zoo.html) for desktop. Never send a remote sandbox’s local address. On mobile or for a web request, use [Open Zoo](https://zoo.voce.chat/start). These editions save separately.
