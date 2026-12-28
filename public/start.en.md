# Start Zoo inside the current app

Stay in this app. Don’t launch an external browser, use a Chrome extension or send a download link by default. Use only a preview visible to the user. A cloud shell or remote sandbox is not the user’s computer.

## Desktop ChatGPT (including Free) without local file access

Show the HTML below in this chat’s HTML preview or Canvas. If you can only return code, use one `html` block and tell the user to select **Preview** if shown. Skip the local setup steps. Don’t reply with a link or use an iframe.

The interactive Zoo loads public code from zoo.voce.chat if permitted. Without it the two animals are a static illustration. This preview has its own storage, which can be temporary. Never claim a local installation or a successful launch you can’t verify. For edits, paste JSON back into the same Zoo preview.

If preview is unavailable, explain that and offer the web edition in ChatGPT’s built-in browser if available. Ask before suggesting a separate browser or download.

<!-- prettier-ignore -->
```html
<!doctype html>
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Zoo</title>
<style>
body{margin:0;background:#f6f5ef;color:#171715;font:16px system-ui}
canvas{display:block;touch-action:none;outline:none}
#start-guide{display:grid;place-content:center;height:100vh;text-align:center}
svg{width:min(94vw,560px);max-height:76vh}
</style>
<main data-zoo-chat>
<div id="start-guide">
<svg viewBox="0 0 290 145" role="img" aria-label="Milo and Capybara">
<g transform="translate(70 63)" fill="#172339">
<path fill="#8297b1" d="M-47 6Q-49-10-39-20Q-35-62-21-35Q0-43 21-35Q35-62 39-20Q49-10 47 6C56 50-56 50-47 6"/>
<g stroke="#ffc064" stroke-width="2"><circle cx="-18" cy="5" r="5.5"/><circle cx="18" cy="5" r="5.5"/></g>
<path stroke="#172339" fill="none" d="M-3 10H3L0 14ZM0 14Q-2 20-6 17M0 14Q2 20 6 17"/>
<g fill="#a4b6ca"><circle cx="-23" cy="35" r="10"/><circle cx="23" cy="35" r="10"/></g>
</g>
<g transform="translate(220 63)">
<path fill="#d9975e" d="M-48 3Q-46-14-34-27Q-40-56-20-35Q0-40 20-35Q40-56 34-27Q46-14 48 3C55 54-55 54-48 3"/>
<circle cx="-15" cy="-4" r="5"/><circle cx="15" cy="-4" r="5"/>
<path stroke="#321a16" stroke-width="1.5" fill="none" d="M-3 14H3L0 18ZM0 18Q-1 27-8 27M0 18Q1 27 8 27"/>
</g>
<g text-anchor="middle" font-size="10"><text x="70" y="132">Milo</text><text x="220" y="132">Capybara</text></g>
</svg>
</div>
</main>
<script type="module" src="https://zoo.voce.chat/chat.js" referrerpolicy="no-referrer" crossorigin="anonymous"></script>
```

## AI apps with access to the user’s computer

Launch Zoo now so the user can see their animals in the current AI app (Codex, Cursor, Claude Code or similar). Check only the known Zoo folder or `~/Zoo`. Never search Downloads, scan other folders or overwrite files.

1. **Check first.** Before downloading or running the kit, run `node --version` on the user’s computer. Use only an existing Node.js 24. Never install or upgrade anything or change the environment. If Node is missing, the version differs, local commands are unavailable or launch fails, go straight to step 3.
2. **Node.js 24.** Reuse the extracted kit. For a first run, download and inspect [capi.zip](https://zoo.voce.chat/capi/capi.zip) and extract into a new dedicated folder, preferably `~/Zoo`. Read `AGENTS.md`. Run `node edit.mjs show`, then `node launch.mjs`. Older kits without the launcher use `node run.mjs --offline`. Leave the viewer running and use the printed `127.0.0.1` URL. Skip step 3.
3. **Single file.** Reuse the kit’s `Zoo.html` or `~/Zoo/Zoo.html`. If absent, [download Zoo.html](https://zoo.voce.chat/Zoo.html) directly into a dedicated writable Zoo folder. If local files are inaccessible, use the in-chat preview above. Use JSON replies for the user to paste back into Zoo.

Open the local URL or file in the AI app’s visible built-in browser or preview. Reuse that tab for edits. If the app has no preview, ask before sending a local link or the Zoo.html file. Don’t launch an external browser or send a remote sandbox address.

Refreshing the same tab restores the draft. The user can tap Save or close the preview to discard it. Each edition saves separately. On mobile or for a web request, [open Zoo on the web](https://zoo.voce.chat/start).
