# Zoo

Your Zoo runs on your computer. Start it from your AI chat, or [download Zoo.html](https://zoo.voce.chat/Zoo.html) and open the file offline. On a phone, [open Zoo on the web](https://zoo.voce.chat/start). No Zoo account, plugin or AI subscription required.

你的动物园在自己的电脑上运行。可以在 AI 对话里启动，也可以[下载 Zoo.html](https://zoo.voce.chat/Zoo.html) 后离线打开。手机上可以[打开网页版](https://zoo.voce.chat/start)。无需注册、安装插件或订阅 AI 服务。

![Milo 和 Capybara](docs/screens/home.png)

## Start in chat · 从对话开始

Paste either message into Codex, Cursor, Claude Code or another AI chat. The assistant checks for Node.js 24 on your computer first. If it’s missing or the local server won’t start, the assistant opens the single-file Zoo without installing anything. If your app can’t preview Zoo, follow the link it sends.

将下面任意一段粘贴到 Codex、Cursor、Claude Code 或其他 AI 对话中。助手会先检查电脑上是否已有 Node.js 24。没有或本机服务无法启动时，直接打开单文件版，无需安装任何软件。应用不支持内置预览时，点 AI 回复的链接即可。

```text
Run my local Zoo using the guide below. Check for Node.js 24 on my computer first. If missing or unusable, open Zoo.html directly. Don’t install or upgrade anything. Open Zoo in this AI app’s preview and reuse that tab for edits. No preview? Send the link or file. Don’t launch an external browser.
https://zoo.voce.chat/start.en.md
```

```text
请按下面的指南启动我的本地 Zoo。先检查我电脑上是否已有 Node.js 24。没有或不能用时，直接打开 Zoo.html。不要安装或升级任何软件。在当前 AI 应用内预览 Zoo，后续修改复用这个标签页。没有预览就发链接或文件。不要启动外部浏览器。
https://zoo.voce.chat/start.zh.md
```

## Make it yours · 设计你的动物

1. Open **Settings → My character**. Use **Edit → Copy prompt** to edit your animal, or **Choose a starter** to try another one. On a starter, choose **Use as is** or **Copy to edit this look**.
2. Paste the prompt into your current AI chat and describe a change. Try “Give Bean a lavender coat.”
3. Keep the same Zoo tab open for previews. The folder edition can update a starter directly. For a web starter or any edit in Zoo.html, paste the reply back into Zoo. Refreshing the same tab restores your draft. Choose **Save** to keep it or close the preview to discard it.

在「设置 → 我的动物」里，点「编辑」复制提示词。想换一只就点「选择初始动物」，然后点「直接使用」或「复制提示词，修改造型」。粘贴到当前 AI 对话，说「把我的动物变成淡紫色」。在原标签页里预览，刷新后草稿仍在。文件夹版可以直接更新初始动物。网页版新建动物或使用单文件版时，把回复粘回 Zoo。满意就点「保存」，关闭预览则放弃草稿。

**Settings → Share Zoo → Copy link** copies [the start link](https://zoo.voce.chat/start). **Copy prompt** lets friends start their own local Zoo. Neither includes your character or saved data.

点「设置 → 分享 Zoo → 复制链接」把入口发给朋友，也可以复制提示词，让朋友在自己的电脑上启动 Zoo。

## Play offline · 离线使用

- [**Zoo.html**](https://zoo.voce.chat/Zoo.html) — Download this one file on a computer. Open it in a browser and keep it in the same place. 双击打开，离线即可使用。下次用相同浏览器打开原文件。
- [**Codex / Cursor / Claude Code**](https://zoo.voce.chat/capi/capi.zip) — If you already have Node.js 24, open the extracted folder in your AI app and run `node launch.mjs` for live edits. Otherwise open the included `Zoo.html`. Reuse the same folder next time. 已有 Node.js 24 时，解压后用 AI 打开文件夹，运行上述命令即可实时预览修改。否则直接打开包内的 `Zoo.html`。下次继续使用同一个文件夹。

The folder edition keeps saves in your Zoo folder. Web and single-file saves stay in their original browser. Changing browsers or clearing browser data can hide or erase them. 文件夹版把存档保存在自己的 Zoo 文件夹里。网页版和单文件版分别保存在原浏览器里，切换浏览器或清理数据可能导致存档无法读取。

[Local setup · 本地操作](docs/local.md) · [English AI guide](public/zoo-prompt.en.md) · [中文 AI 指南](public/zoo-prompt.md)

## Animals · 领养

Drag an animal to place it. Zoo remembers its position in this browser when you reload or open a profile’s **Meet** link at the same Zoo address. A quick tap opens its details.

拖动动物就能调整位置。在同一浏览器、同一 Zoo 地址中，刷新页面或从作者主页返回 Zoo 都会保留位置。轻点动物可查看详情。

Use the globe at the top of **Settings** to switch languages. Sound is off by default. To hear cats meow and dogs bark, choose the speaker at the top of **Settings** and stroke an animal with the pointer. On a phone, hold for half a second or press firmly on a pressure-sensitive screen. Each species has its own synthesized call that works offline.

点「设置」右上角的地球图标切换语言。点旁边的扬声器图标后，来回轻抚动物，猫会喵喵叫，狗会汪汪叫。手机上长按半秒，支持压力感应的屏幕也可以用力按。每种动物都有自己的合成叫声，离线也能听到。叫声默认关闭。

**Settings → Adopt an animal** adds a published animal to your canvas. Han Su’s Capybara is the only default adoption. Select an animal to see its author and feed. Remove it locally at any time and adopt it again later.

在「设置 → 领养动物」中挑选喜欢的动物。首次只默认领养 Han Su 的 Capybara。点动物查看作者和动态，随时可以从自己的动物园移除或再次领养。只有自己的动物可以编辑和投稿。

Opening **Adopt an animal** immediately checks the latest approved public catalog. Offline, Zoo uses its local copy. **Have something to share?** lets you enter a link and a note. **Copy link note** puts them on your clipboard with your animal’s name.

每次打开「领养动物」，Zoo 都会立即检查最新审核通过的公开目录。离线时使用本地副本。在「有什么想分享的吗？」填写链接和留言。点「复制分享内容」只会把动物名、留言和链接放到剪贴板。

## What leaves the device · 哪些内容会离开设备

While open and online, Zoo checks for a new release every 10 minutes. Zoo applies new versions automatically after you finish editing. The downloaded editions verify and load the latest interface in your browser. Offline, they use the bundled version. All editions validate catalog updates before using them. Updates never overwrite downloaded files.

Everyone requests the same public files over HTTPS. Update checks send no credentials, user identifiers or telemetry. Your saves, edits and adoptions stay on your device. Zoo never submits a character in the background. When you paste a prompt into an AI service or open an external link, that service receives what you share with it.

**Submitting a new character is optional.** Choose **My character → Ready to publish?**, enter a public author name and choose **Review**. Check the character name, species, color and any drawing code, including comments. Only **Submit for review** sends the card to Zoo. A public GitHub pull request can expose the artwork and its history even if declined. A maintainer decides what joins the Library.

Zoo 打开并联网时，每 10 分钟检查一次新版本。发现新版后，Zoo 会在操作结束后自动刷新。本地版会验证并加载新版界面，离线时使用随附版本。各版本都会先验证目录更新再使用，不会覆盖已下载的本地文件。

所有用户通过 HTTPS 请求相同的公开文件。更新检查不会上传凭据、存档、修改、领养记录、用户标识或使用统计。Zoo 不会在后台投稿。粘贴给 AI 的内容和主动访问的外部链接由相应服务处理。

只有主动投稿新动物才会把作品发送给 Zoo。在「我的动物 → 想发布你的动物吗？」填写公开署名，预览名字、物种、颜色和可选绘图代码，确认后再提交审核。GitHub 上的投稿和历史记录可能在审核前就已公开。由维护者决定是否收录。无需 GitHub 账号。

[Submission guide · 投稿指南](animals/README.md) · [Review workflow · 审核流程](docs/submissions.md)

## p5.js

![Milo、Capybara、Vela 和 Yuzu 在同一张 p5 画布上](docs/screens/gallery.png)

[Drawing API · 创作指南](docs/characters.md) · [Capybara](docs/field.md) · [Vela](examples/characters/vela.js) · [Yuzu](examples/characters/yuzu.js)

## Development · 开发

Run the following in the source checkout with Node.js 24. 下载的离线版无需此步骤。

```sh
npm ci
npm test
npm run test:browser
npm run build
npm start
```

[Local site](http://127.0.0.1:4321/) · [Product](docs/product.md) · [Link notes](docs/preview.md) · [Space research](docs/research-spaces.md) · [Animal research](docs/research-pets.md) · [Link research](docs/research-links.md)
