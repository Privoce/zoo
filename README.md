# Zoo

Zoo is one editable HTML file. Ask your AI to open it in the app or [download Zoo.html](https://zoo.voce.chat/Zoo.html) once and use it offline. No Zoo account, plugin or background service is required.

Zoo 是一个可编辑的 HTML 文件。让 AI 在当前应用里打开，或[下载 Zoo.html](https://zoo.voce.chat/Zoo.html) 后离线使用。无需注册、安装插件或保持后台服务运行。

![Milo 和 Capybara](docs/screens/home.png)

## Start in chat · 从对话开始

Paste either prompt into your AI chat. An assistant with access to your files can reopen the same `Zoo.html` and edit it directly. In ChatGPT on iPhone, Android or desktop, a chat with file tools can return the complete file as an attachment. Keep the latest copy.

将下面任意一段提示词粘贴到 AI 对话里。能访问本机文件的助手可以直接打开并编辑同一个 `Zoo.html`。在 iPhone、Android 或桌面版 ChatGPT 中，具备文件工具的对话可以返回完整的 HTML 附件。请保留最新副本。

```text
Preview my local Zoo.html in this app now. If missing, save https://zoo.voce.chat/Zoo.html first. No server or external browser. If both links fail, make a temporary HTML preview of Milo the blue cat and a tan capybara.
Guide https://zoo.voce.chat/start
```

```text
请立即在当前应用内预览本地 Zoo.html。没有就先保存 https://zoo.voce.chat/Zoo.html 。不要启动服务或外部浏览器。若两个链接都无法读取，请用临时 HTML 在这里预览蓝猫 Milo 和棕色水豚。
指南 https://zoo.voce.chat/start
```

Choose **Preview** if the app needs a tap. If the file can’t run, the chat can show a temporary preview or a picture of the starter animals. A preview labeled **Starter preview** shows Milo and Capybara even when scripts are blocked. Only the full interactive `Zoo.html` can show your saved changes, drawing tools and adoptions.

如需点按，请选择「预览」。如果应用无法运行文件，可以显示临时预览或初始动物的图片。即使应用禁止脚本，标有「Starter preview」的预览仍能展示 Milo 和 Capybara。要看到自己的存档、绘图工具和领养记录，需要运行完整的 `Zoo.html`。

## Make it yours · 设计你的动物

Try “Give Milo a lavender coat.” Your AI can edit the animal in `Zoo.html` and reload the same preview or return the revised file. To use your current look as the starting point, choose **Settings → My character → Edit → Copy prompt** and paste it into chat. **Choose a starter** lets you try a different animal.

告诉 AI「把 Milo 变成淡紫色」。助手可以直接修改 `Zoo.html` 里的动物，刷新原预览或返回修改后的附件。想从当前造型开始，就在「设置 → 我的动物 → 编辑 → 复制提示词」复制提示词并粘贴到对话中。想换一只就点「选择初始动物」。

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

## What leaves the device · 哪些内容会离开设备

While open and online, Zoo checks for updates every 10 minutes. It applies verified updates after you finish editing and leaves the downloaded file intact. Offline, it uses the bundled version.

Update checks request public files over HTTPS without sending credentials, identifiers, telemetry, saves or adoptions. Zoo never submits a character in the background. Your AI provider receives anything you share in chat, including files. Opening an external link contacts its destination.

**Submitting a new character is optional.** Choose **My character → Ready to publish?**, enter a public author name and choose **Review**. Check the character name, species, color and any drawing code, including comments. Only **Submit for review** sends the card to Zoo. A public GitHub pull request can expose the artwork and its history even if declined. A maintainer decides what joins the Library.

Zoo 打开并联网时，每 10 分钟检查一次更新。编辑结束后自动应用已验证的更新，原文件保持不变。离线时使用文件自带的版本。

更新检查只通过 HTTPS 获取公开文件，不上传凭据、用户标识、使用统计、存档或领养记录。Zoo 不会在后台投稿。你在对话里分享的内容和文件会交给 AI 服务处理。打开外部链接时会访问目标网站。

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
