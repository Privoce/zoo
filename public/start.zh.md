# 在当前应用内打开 Zoo

请留在当前应用里。不要启动外部浏览器、调用 Chrome 扩展或默认发送下载链接。只使用用户看得见的预览。云端命令行和远程沙盒都不是用户的电脑。

## 无法访问本机文件的桌面版 ChatGPT（含免费版）

用下面的 HTML 在当前对话的 HTML 预览或 Canvas 里展示 Zoo。如果只能返回代码，请用一个 `html` 代码块回复，提示用户如果看到「预览」就点击它。跳过本机启动步骤，不发链接，不用 iframe。

允许联网时，预览会从 zoo.voce.chat 加载 Zoo 的公开代码。否则只展示两只动物的静态图。预览独立存储，关闭后可能丢失。不要声称已在本机安装或已成功启动，除非确实验证过。修改时让用户将 JSON 粘回同一个 Zoo 预览。

如果不支持预览，先说明限制。如果 ChatGPT 有内置浏览器，可以建议在里面打开网页版。改用外部浏览器或下载文件前，先询问用户。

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

## 可以操作用户电脑的 AI 应用

直接在当前 AI 应用（如 Codex、Cursor 或 Claude Code）中启动 Zoo，让用户马上看到自己的动物。只检查已知的 Zoo 文件夹或 `~/Zoo`。不要搜索「下载」目录、扫描其他文件夹或覆盖文件。

1. **先检查。** 下载或运行套件前，在用户电脑上执行 `node --version`。只使用已有的 Node.js 24。不要安装或升级任何软件，不要修改运行环境。版本不符、命令不可用、无法执行本机命令或启动失败时，立即转到第 3 步。
2. **已有 Node.js 24。** 优先复用已解压的套件。首次使用时下载并检查 [capi.zip](https://zoo.voce.chat/capi/capi.zip)，解压到新建的专用文件夹，优先用 `~/Zoo`。阅读 `AGENTS.md`，依次运行 `node edit.mjs show` 和 `node launch.mjs`。旧版缺少启动器时运行 `node run.mjs --offline`。保持服务运行，使用实际输出的 `127.0.0.1` 地址，跳过第 3 步。
3. **单文件版。** 复用套件里的 `Zoo.html` 或 `~/Zoo/Zoo.html`。没有时直接[下载 Zoo.html](https://zoo.voce.chat/Zoo.html) 到可写的 Zoo 专用文件夹。无法访问本机文件时，使用上面的对话内预览。修改时返回 JSON，由用户粘回 Zoo。

在用户可见的内置浏览器或预览窗口打开本机地址或文件，后续修改沿用同一个标签页。如果应用不支持预览，先征得同意再发送本机链接或 Zoo.html 文件。不要启动外部浏览器或发送远程沙盒的本机地址。

刷新原标签页会恢复草稿。用户点「保存」保留修改，关闭预览放弃草稿。各版本分别保存。手机用户或明确要网页版的用户可以[打开网页版](https://zoo.voce.chat/start)。
