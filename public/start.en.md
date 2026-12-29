# Start Zoo inside the current app

Give the user one editable `Zoo.html`. Keep it in this app. Don’t launch an external browser, send a website link or ask the user to fetch or paste Markdown. Never install or upgrade anything, check runtimes or start a server. A cloud shell or remote sandbox has no access to the user’s device.

## Choose the first available option

1. **Device files.** In Codex, Cursor, Claude Code or any app with access to the user’s computer, reuse `Zoo.html` in the known Zoo folder or `~/Zoo/Zoo.html`. Never search Downloads, scan other folders or overwrite files. Only if missing, fetch the complete bytes of `https://zoo.voce.chat/Zoo.html` directly into that folder. Create `~/Zoo` if needed. Check the older-folder note below before opening a new file. Choose this app’s HTML file preview. Use its built-in browser only if it accepts local files. Reuse that tab for edits. If local previews are blocked, leave the file available in the editor and explain the limit.
2. **File tools without device access.** In ChatGPT on iPhone, Android or desktop (including Free), or another chat app, use an available file tool to fetch those complete HTML bytes and attach the actual standalone `Zoo.html`. Preview the attachment in this chat if supported. Keep the file editable for follow-up requests. Never claim you installed or saved it on the user’s device.
3. **If the full file is unavailable.** If interactive HTML Preview or Canvas is available, show the block below inside the chat. If needed, return it as one `html` block and tell the user to select **Preview**. This smaller offline preview only supports editing the cat’s name and color in its JSON. Call it a temporary preview and explain its limits.
4. **Neither file nor working preview.** Briefly explain what this chat can’t do. Don’t send a link, a partial file or a shortened imitation. Only confirm an opening or edit you verified.

## Older folders

Keep an existing `Zoo.html` intact during setup. If its animal is missing, use **My character → Edit → Paste reply** with the animal JSON after `window.zooPet =` in `mine.js`. Preview it and let the user choose **Save**.

Only for a new download beside `mine.js` and `subscriptions.js`, read the JSON after `window.zooPet =` and `window.zooSubscriptions =`. Never execute either file. Before first opening, put those two values in `pet` and `subscriptions` in the JSON block described below. Keep it private. Layouts and drafts stay in the original profile.

## Edits

On a requested appearance edit, use the latest animal in the user’s prompt or file. Near the top of the file, edit only `pet` in the plain JSON inside `<script type="application/json" id="zoo-data">`. Escape every `<` in the JSON as `\u003c`. Preserve `subscriptions`, all other data and the code. Never publish the animal. Reload that file in the same preview or return the revised attachment. For a preview-only request or no file access, use **Paste reply** with the JSON changes. Refreshing the same tab restores the draft when storage is available. Browser **Save** keeps a separate copy in that app’s profile. Reloading picks up changes to the file.

## Temporary HTML preview

<!-- prettier-ignore -->
```html
<!doctype html>
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Zoo · Preview</title>
<script type="application/json" id="zoo-data">{"pet":{"name":"Milo","species":"cat","color":"#8297b1"},"subscriptions":{"creator_suhan1996":"adopt"}}</script>
<style>
body{margin:0;background:#f6f5ef;display:flex;place-content:center;align-items:center;min-height:100vh;gap:5vw}
button{border:0;background:none;padding:0;color:#171715;font:600 16px system-ui;cursor:pointer;max-width:44vw;overflow-wrap:anywhere}
svg{display:block;width:min(44vw,56vh,270px);margin:auto}
svg>path:first-child{fill:currentColor;stroke:currentColor;stroke-opacity:.13;stroke-width:9}
button:first-of-type circle{fill:color-mix(in srgb,currentColor 72%,white)}
button:active{opacity:.8}
@media(prefers-reduced-motion:no-preference){
g{transform-box:fill-box;transform-origin:center;animation:blink 4s infinite}
button+button g{animation-delay:-1.6s}
@keyframes blink{0%,96%,100%{transform:none}98%{transform:scaleY(.1)}}
}
</style>
<button>
<svg viewBox="-60 -60 120 120" color="#8297b1" fill="#172339">
<path d="M-47 6Q-49-10-39-20Q-35-62-21-35Q0-43 21-35Q35-62 39-20Q49-10 47 6C56 49-56 49-47 6"/>
<path opacity=".35" d="M26-33Q34-47 35-26ZM-26-33Q-34-47-35-26Z"/>
<g>
<path stroke="#ffc064" stroke-width="2" d="M-23 5a5 5 0 1 0 10 0a5 5 0 1 0-10 0M13 5a5 5 0 1 0 10 0a5 5 0 1 0-10 0"/>
<path stroke="white" stroke-width="2" d="M-20 3h2M16 3h2"/>
</g>
<path d="M-3 10H3L0 14Z"/><path stroke="#172339" fill="none" stroke-width="1.4" d="M0 14Q-2 20-6 17M0 14Q2 20 6 17"/>
<circle cx="-23" cy="35" r="10" fill="currentColor"/><circle cx="23" cy="35" r="10" fill="currentColor"/>
</svg>
<span>Milo</span>
</button>
<button>
<svg viewBox="-60 -60 120 120" color="#d9975e">
<path d="M-48 3Q-46-14-34-27Q-40-56-20-35Q0-40 20-35Q40-56 34-27Q46-14 48 3C55 54-55 54-48 3"/>
<g><circle cx="-15" cy="-4" r="5"/><circle cx="15" cy="-4" r="5"/>
<path stroke="white" stroke-width="1.5" d="M-17-6h3M13-6h3"/></g>
<path fill="#321a16" d="M-4 14Q0 12 4 14L0 19Z"/><path stroke="#321a16" stroke-width="1.5" fill="none" d="M0 18Q-1 27-8 27M0 18Q1 27 8 27"/>
</svg>
Capybara
</button>
<script>
const {pet}=JSON.parse(document.querySelector('#zoo-data').textContent)
document.querySelector('span').textContent=pet.name
if(/^#[0-9a-f]{6}$/i.test(pet.color))document.querySelector('svg').style.color=pet.color
for(const b of document.querySelectorAll('button'))b.onclick=()=>{
if(matchMedia('(prefers-reduced-motion:no-preference)').matches)
b.querySelector('svg').animate({transform:['none','translateY(-6%) rotate(6deg)','none']},380)
}
</script>
```
