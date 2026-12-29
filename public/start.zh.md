# 在当前应用内打开 Zoo

给用户一份可编辑的 `Zoo.html`。全程留在当前应用内。不要启动外部浏览器、发送网站链接或让用户获取或粘贴 Markdown。不要安装或升级任何软件，不检查运行环境，不启动服务。云端命令行和远程沙盒无法访问用户的本机文件。

## 按顺序选择第一个可用的方式

1. **能操作用户设备。** 使用 Codex、Cursor、Claude Code 等应用时，复用已知 Zoo 文件夹里的 `Zoo.html` 或 `~/Zoo/Zoo.html`。不要搜索「下载」目录、扫描其他文件夹或覆盖文件。仅在文件不存在时，从 `https://zoo.voce.chat/Zoo.html` 获取完整文件并直接存入该文件夹。需要时创建 `~/Zoo`。首次打开新文件前先看下方旧版迁移说明。优先使用当前应用的 HTML 文件预览。仅在内置浏览器支持本机文件时才用它打开，后续修改沿用同一个标签页。无法预览时，在编辑器里保留文件并说明限制。
2. **能生成文件但无法操作用户设备。** 在 iPhone、Android 或桌面版 ChatGPT（含免费版）等应用中，用可用的文件工具获取上述完整 HTML 文件，以独立的 `Zoo.html` 附件交给用户。支持时直接在当前对话里预览附件，后续继续编辑同一份文件。不要声称已经安装或保存到用户设备。
3. **无法取得完整文件。** 如果当前对话支持 HTML 预览或画布，用下面的代码块在对话里展示 Zoo。必要时只回复一个 `html` 代码块，提示用户点「预览」。说明这是可离线运行的临时预览，只能修改 JSON 中猫的名字和颜色，功能与完整文件不同。
4. **既不能提供文件，也不能交互预览。** 简短说明当前对话的限制。不要发链接、残缺的文件或简化的仿制版本。只有核实后才能说已打开或已修改。

## 旧版文件夹

启动时保留已有的 `Zoo.html`。如果看不到旧版动物，把 `mine.js` 中 `window.zooPet =` 后面的动物 JSON 放入「我的动物 → 编辑 → 粘贴回复」，预览后由用户点「保存」。

仅当新下载的文件旁有 `mine.js` 和 `subscriptions.js`，才读取 `window.zooPet =` 和 `window.zooSubscriptions =` 后面的 JSON。不要执行文件。首次打开前，将这两个值分别写入下方所述 JSON 数据块的 `pet` 和 `subscriptions`。保管好这个私人文件。布局和草稿留在原应用的用户配置中。

## 修改动物

用户要求修改造型时，以提示词或文件中的最新动物为准。在文件开头附近找到 `<script type="application/json" id="zoo-data">`，只修改其中 JSON 的 `pet`。把 JSON 中所有的 `<` 转义为 `\u003c`。保留 `subscriptions`、其他字段和代码，不要代替用户投稿。在同一预览中刷新原文件，或返回改好的附件。用户只想预览或无法操作文件时，把 JSON 改动放入「粘贴回复」。存储可用时，刷新原标签页会恢复草稿。「保存」会在当前应用的浏览器用户配置里单独存档。刷新原文件即可读取文件里的新改动。

## 临时 HTML 预览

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
