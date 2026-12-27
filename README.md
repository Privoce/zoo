# Zoo

**[Open Zoo · 打开动物园](https://zoo.voce.chat/start)**

Your Zoo opens right away. On your first visit, you’ll see Milo the cat and Capybara. Return in the same browser to see your saved Zoo. No Zoo account, plugin or AI subscription required.

第一次打开就能看到小猫 Milo 和水豚 Capybara。用同一个浏览器回来，就能看到自己保存的动物园。无需注册、安装插件或订阅 AI 服务。

![Milo 和 Capybara](docs/screens/home.png)

## Start in chat · 从对话开始

If you prefer to start in your AI chat, paste one of these messages. 也可以直接复制下面任意一段到当前 AI 对话。

```text
Open this link in my browser now. If you can’t, reply with just a clickable “Open my Zoo” link.
https://zoo.voce.chat/start
```

```text
请直接在我的浏览器里打开下面的链接。如果无法打开，只回复一个可以点击的「打开我的 Zoo」链接。
https://zoo.voce.chat/start
```

## Make it yours · 设计你的动物

1. Open **Settings → My character**. Use **Edit → Copy prompt** to edit your animal, or **Choose a starter** to try another one. On a starter, choose **Use as is** or **Copy to edit this look**.
2. Paste the prompt into your current AI chat and describe a change. Try “Give Bean a lavender coat.”
3. Paste the reply back into Zoo for a starter or the single-file edition. For an existing web character, open the preview link in the same browser. Keep refining the design in chat. Choose **Save** when you like it.

在「设置 → 我的动物」里，点「编辑」复制提示词。想换一只就点「选择初始动物」，然后点「直接使用」或「复制提示词，修改造型」。粘贴到当前 AI 对话，说「把我的动物变成淡紫色」。新建动物或使用单文件版时，把回复粘回 Zoo 预览。修改已有网页动物时，在同一浏览器打开预览链接，满意再保存。手机和电脑浏览器都可以这样做。

**Settings → Share Zoo → Copy link** copies [the start link](https://zoo.voce.chat/start). **Copy prompt** gives friends a short setup message. Neither includes your character or saved data.

点「设置 → 分享 Zoo → 复制链接」把入口发给朋友，也可复制简短的设置提示词。朋友会打开自己的动物园。

## Play offline · 离线使用

- [**Zoo.html**](https://zoo.voce.chat/Zoo.html) — Download this one file on a computer. Open it in a browser and keep it in the same place. 双击打开，离线即可使用。下次用相同浏览器打开原文件。
- [**Codex / Claude Code**](https://zoo.voce.chat/capi/capi.zip) — Extract the folder, open it in your AI app and run `node run.mjs --offline` with Node.js 24. The starter prompt lets your local AI update the live canvas. 解压后用 AI 打开文件夹，运行上述命令。将初始动物的提示词粘贴到对话，AI 可直接更新本机预览。无需安装依赖。

The web, single-file and folder editions have separate saves. Clearing browser data can erase browser saves. 网页、单文件和文件夹各自保存。清除浏览器数据可能会丢失存档。

[Local setup · 本地操作](docs/local.md) · [English AI guide](public/zoo-prompt.en.md) · [中文 AI 指南](public/zoo-prompt.md)

## Animals · 领养

**Settings → Adopt an animal** adds a published animal to your canvas. Han Su’s Capybara is the only default adoption. Select an animal to see its author and feed. Remove it locally at any time and adopt it again later.

在「设置 → 领养动物」中挑选喜欢的动物。首次只默认领养 Han Su 的 Capybara。点动物查看作者和动态，随时可以从自己的动物园移除或再次领养。只有自己的动物可以编辑和投稿。

Whenever you open **Adopt an animal**, Zoo checks the latest approved public catalog, even from a downloaded copy. Everyone requests the same file over HTTPS, without credentials or personal data. Offline, Zoo uses its local copy. Feeds come from the bundled snapshot. **Have something to share?** lets you enter a link and a note. **Copy link note** puts them on your clipboard with your animal’s name.

每次打开「领养动物」，包括在下载版中，Zoo 都会通过 HTTPS 获取最新审核通过的公开目录。所有用户请求相同的文件，不附带凭据或个人数据。离线时使用本地副本。动态来自随版本提供的快照。在「有什么想分享的吗？」填写链接和留言。点「复制分享内容」只会把动物名、留言和链接放到剪贴板。

## What leaves the device · 哪些内容会离开设备

Zoo keeps your saves, edits and adoptions on your device. Opening the website or downloading a release requests public files. When you paste a prompt into an AI service or open an external link, that service receives what you share with it.

**Submitting a new character is optional.** Choose **My character → Ready to publish?**, enter a public author name and choose **Review**. Check the character name, species, color and any drawing code, including comments. Only **Submit for review** sends the card to Zoo. A public GitHub pull request can expose the artwork and its history even if declined. A maintainer decides what joins the Library.

存档、修改和领养都保存在本机。打开网页或下载时会请求公开文件。粘贴给 AI 的内容和主动访问的外部链接由相应服务处理。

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
