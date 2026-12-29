# Zoo

Zoo runs from a single HTML file. Ask your AI to open it in the app or [download Zoo.html](https://zoo.voce.chat/Zoo.html) once and use it offline. No Zoo account, plugin or background service is required.

只需一个 HTML 文件就能运行 Zoo。让 AI 在当前应用里打开，或[下载 Zoo.html](https://zoo.voce.chat/Zoo.html) 后离线使用。无需注册、安装插件或保持后台服务运行。

![Milo 和 Capybara](docs/screens/home.png)

## Start in chat · 从对话开始

Use **Copy full prompt** on [Zoo](https://zoo.voce.chat/) or paste either prompt below into your AI chat. It asks your assistant to open an interactive app in the first reply. Tap Milo or Capybara to see their details, or drag them around. Keep the original `Zoo.html` and your personal save separately.

在 [Zoo 官网](https://zoo.voce.chat/) 点「复制完整提示词」，或将下面任意一段提示词粘贴到 AI 对话里，让助手第一次回复就展示可玩的 Zoo。点按 Milo 或 Capybara 查看详情，拖动可以调整位置。将官方原文件 `Zoo.html` 和私人存档分开保存。

```text
Make my Zoo playable in this chat.
https://zoo.voce.chat/start

Show Zoo directly in your first reply as a private interactive JavaScript app. In ChatGPT, including on iPhone, skip the HTML attachment viewer. Download https://zoo.voce.chat/Zoo.html and keep an unchanged copy for edits. In coding apps, open it in the built-in preview.

For the in-chat app, use the linked guide’s mobile layout. Load https://zoo.voce.chat/chat.js after <main data-zoo-chat></main>. If external scripts are blocked, inline the full bundle. It includes p5.js. Preserve the official animals, animations, tap and drag. Leave live updates and publishing off.

Restore my latest available Zoo-state.json only in my private preview. If storage is temporary, use session memory and show me how to export before closing. No server, external browser or mockups.
```

```text
帮我搭建 Zoo，让我直接在这里玩。
https://zoo.voce.chat/start

第一次回复就以 JavaScript 互动应用的形式在对话里直接展示可玩的 Zoo。在 ChatGPT（含 iPhone）中跳过 HTML 附件预览。下载 https://zoo.voce.chat/Zoo.html 并保留原文件供日后编辑。在编程工具中用内置预览打开它。

对话内应用按上方指南适配手机屏幕，在 <main data-zoo-chat></main> 后加载 https://zoo.voce.chat/chat.js 中的官方脚本。外部脚本受限时，内嵌已包含 p5.js 的完整脚本。保留原版动物、动画、点按和拖动，关闭在线更新与发布。

仅在我的私人预览里恢复已有的最新 Zoo-state.json。无法持久保存时，用会话内存并告诉我如何在关闭前导出。不要启动服务、打开外部浏览器或仿制动物。
```

On iPhone, play in the interactive app inside ChatGPT. Keep the HTML attachment for editing. The in-chat app uses the official animals and p5.js with live updates and publishing switched off. If the preview uses temporary storage, export your changes before closing.

在 iPhone 上直接使用 ChatGPT 对话里的互动应用，保留 HTML 附件供日后编辑。互动应用使用原版动物和 p5.js，关闭在线更新和发布。若只能临时保存，请在退出预览前导出存档。

## Keep your Zoo · 保留你的动物园

Choose **Settings → Save Zoo → Export Zoo-state.json** before switching chats, devices or versions. Your private save includes your animals, adoptions, positions, preferences, ability settings, memory and recent replies. Keep this file private.

换对话、换设备或更新版本前，点「设置 → 保存动物园 → 导出 Zoo-state.json」。存档里有动物、领养记录、位置、偏好、能力设置、记忆和近期回复，请妥善保管。

If your assistant has access to your latest save, it can restore a fresh private preview. Otherwise, choose **Import Zoo-state.json** under **Save Zoo** and confirm. Export again after changes. If file access is blocked, use **Copy save text** and **Paste save text** before the chat loses its temporary storage.

如果助手能读取最新存档，就可以在新建的私人预览中恢复。也可以在「保存动物园」中点「导入 Zoo-state.json」并确认。改动后请重新导出。如无法读写文件，可在临时数据丢失前用「复制存档文本」和「粘贴存档文本」迁移。

## Make it yours · 设计你的动物

Try “Give Milo a lavender coat.” Your AI can update the animal in your save or a working copy and show the result in chat. To use your current look as the starting point, choose **Settings → My character → Edit → Copy prompt** and paste it into chat. **Choose a starter** lets you try a different animal.

告诉 AI「把 Milo 变成淡紫色」。助手可以修改存档或工作副本里的动物，在对话中展示效果。想从当前造型开始，就在「设置 → 我的动物 → 编辑 → 复制提示词」复制提示词并粘贴到对话中。想换一只就点「选择初始动物」。

For a preview without changing the file, paste the assistant’s JSON into **Paste reply** and choose **Preview** when shown. **Save** keeps this change separately in the current browser profile. Reopen the same file in the same app and profile to see it again. [Older Zoo folders](docs/local.md) can carry over the saved animal and adoptions.

如果只想预览，把助手的 JSON 放进「粘贴回复」，有「预览」按钮时点它。「保存」会在当前浏览器的用户配置中单独存档。下次用同一应用和用户配置打开原文件。[旧版文件夹](docs/local.md)可以迁移原来的动物和领养记录。

Use **Settings → Share Zoo** to copy the starting prompt or [setup guide](https://zoo.voce.chat/start) link for friends. Your animal and saves stay private.

「设置 → 分享 Zoo」可以复制启动提示词或[启动指南](https://zoo.voce.chat/start)链接。分享内容里没有你的动物或存档。

[Local setup · 本地操作](docs/local.md) · [English AI guide](public/zoo-prompt.en.md) · [中文 AI 指南](public/zoo-prompt.md)

## Animals · 领养

Drag an animal to place it. Zoo remembers the layout when you reopen the same file in the same browser profile. A quick tap opens an animal’s details.

拖动动物就能调整位置。用同一浏览器用户配置重新打开原文件时，Zoo 会保留布局。轻点动物可查看详情。

Use the globe at the top of **Settings** to switch languages. Sound is off by default. To hear cats meow and dogs bark, choose the speaker at the top of **Settings** and stroke an animal with the pointer. On a phone, hold for half a second or press firmly on a pressure-sensitive screen. Each species has its own synthesized call that works offline.

点「设置」右上角的地球图标切换语言。点旁边的扬声器图标后，来回轻抚动物，猫会喵喵叫，狗会汪汪叫。手机上长按半秒，支持压力感应的屏幕也可以用力按。每种动物都有自己的合成叫声，离线也能听到。叫声默认关闭。

**Settings → Adopt an animal** adds a published animal to your canvas. Han Su’s Capybara is the only default adoption. Select an animal to see its author and feed. Remove it locally at any time and adopt it again later.

在「设置 → 领养动物」中挑选喜欢的动物。首次只默认领养 Han Su 的 Capybara。点动物查看作者和动态，随时可以从自己的动物园移除或再次领养。只有自己的动物可以编辑和投稿。

Opening **Adopt an animal** immediately checks the latest approved public catalog. Offline, Zoo uses its local copy. **Have something to share?** lets you enter a link and a note. **Copy link note** puts them on your clipboard with your animal’s name.

每次打开「领养动物」，Zoo 都会立即检查最新审核通过的公开目录。离线时使用本地副本。在「有什么想分享的吗？」填写链接和留言。点「复制分享内容」只会把动物名、留言和链接放到剪贴板。

## Animal abilities · 动物能力

After adopting an animal, review what it can do and when it would respond. Choose **Run once** to try it, **Enable** to use your chosen trigger, or **Just adopt** to keep the animal without activating its ability. A changed ability needs your approval again.

领养后，查看动物的能力和触发条件。可以「试用一次」、选好触发条件后「启用」，或选择「仅领养」。能力发生变化时，需要重新确认。

**Return to Zoo** lets Capybara say `capi capi` once and bring back your Zoo if the last reply didn’t already show it. In **Capybara → ••• → Local ability**, choose **Run once** to try it locally. For future greetings, choose **Enable here** (or **Enable** when adopting), then **Copy for chat** and paste the prompt into your Zoo chat. If your app can’t detect a return, say “I’m back in Zoo”. If it can’t see local changes, tell the chat when you turn it off.

「回到 Zoo」会在你回来时让 Capybara 说一次 `capi capi`，同时调出原来的动物园。如果上一条回复已展示可玩的 Zoo，就跳过。在「Capybara → ••• → 本地能力」点「试用一次」即可在本机体验。要持续问候，选「本机启用」（或领养时选「启用」），再点「复制到对话」，粘贴到你的 Zoo 对话。若应用无法检测返回，可以说「我回到 Zoo 了」。若 AI 看不到本机改动，停用时也请告诉它。

Zoo tries the device model first. A [compatible host](docs/agents.md) can generate a short message with your permission. Otherwise, use **Copy for chat** to ask your AI directly. **Copy schedule request** prepares a request for an AI app that supports scheduling. Create or cancel the task in that app.

Zoo 优先使用设备端模型。经你授权后，[支持此功能的应用](docs/agents.md)也能为动物生成简短回复。无法直接调用时，点「复制到对话」后粘贴给 AI。「复制定时任务请求」用于准备请求，请在支持定时任务的应用中创建或取消任务。

## What leaves the device · 哪些内容会离开设备

While open and online, Zoo checks for updates every 10 minutes. It applies verified updates after you finish editing and leaves the downloaded file intact. Offline, it uses the bundled version.

Update checks request public files over HTTPS without sending credentials, identifiers, telemetry, saves or adoptions. Zoo never submits a character in the background. Your AI provider receives anything you share in chat, including files. If you allow a connected host to run an ability, it receives the animal’s name, prompt, fallback line, trigger, language and optional personality. Importing a save clears this permission. Opening an external link contacts its destination.

**Submitting a new character is optional.** Choose **My character → Ready to publish?**, enter a public author name and choose **Review**. Check the character name, species, color and any drawing code, including comments. Only **Submit for review** sends the card to Zoo. A public GitHub pull request can expose the artwork and its history even if declined. A maintainer decides what joins the Library.

Zoo 打开并联网时，每 10 分钟检查一次更新。编辑结束后自动应用已验证的更新，原文件保持不变。离线时使用文件自带的版本。

更新检查只通过 HTTPS 获取公开文件，不上传凭据、用户标识、使用统计、存档或领养记录。Zoo 不会在后台投稿。你在对话里分享的内容和文件会交给 AI 服务处理。授权当前应用调用 AI 后，它会收到动物名、提示词、备用台词、触发条件、语言和可选的个性描述。导入存档后需重新授权。打开外部链接时会访问目标网站。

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
