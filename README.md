# Zoo

[打开 Zoo · Open Zoo](https://zoo.voce.chat/mcp)　手机和电脑均可直接打开。Zoo 支持中文和英文。

```text
https://zoo.voce.chat/mcp
```

**ChatGPT Free**　[在浏览器开始 · Start in your browser](https://zoo.voce.chat/viewer.html?chatgpt)　[下载桌面单文件版 · Download Zoo.html](https://zoo.voce.chat/Zoo.html)

- **手机或网页**　点「复制提示词」，在 ChatGPT 里描述动物，用同一浏览器打开预览链接并保存。无需安装插件。
- **电脑离线版**　双击 `Zoo.html`，点「设置 → 我的动物 → 编辑」。把提示词粘贴到 ChatGPT，再把回复粘贴回 Zoo，点「预览 → 保存」。无需 Node.js 或 Zoo 账号。请用同一浏览器在原位置打开文件。动物库和动态是下载时的快照。
- **Desktop**　Open `Zoo.html` in a browser. Go to **Settings → My character → Edit**. Paste the prompt into ChatGPT Free, describe the changes, then paste the reply into Zoo. Choose **Preview → Save**. Reopen the same file in the same browser. The download works offline. ChatGPT needs an internet connection and sees what you paste.

网页版、单文件版和 Codex 文件夹各自保存。清除浏览器数据可能会删除浏览器里的存档。

**发给电脑上的 Codex · Send to Codex on your computer**

> 请用 https://zoo.voce.chat/mcp 在本机安装并打开 Zoo。用中文带我选一只动物，修改后先给我预览，由我决定是否保存。

> Set up Zoo locally from https://zoo.voce.chat/mcp and open it. Help me choose an animal, then show me a preview of my edits. Let me decide when to save.

**在 AI 对话里设计你的动物**　点「我的动物 → 编辑 → 复制提示词」，或在[官网](https://zoo.voce.chat/)点「复制给 ChatGPT」。将提示词粘贴到 AI 对话，说「把我的动物变成一只薄荷绿的小狐狸，叫小满」。在 ChatGPT 组件里可以点「在对话中继续」，也可以直接在原对话里说。看过预览后，可以接着说「耳朵再短一点」，满意后点「保存」。[试试狐狸预览](https://zoo.voce.chat/viewer.html#design=1&species=fox&color=91d9bd&name=小满)。

**ChatGPT 桌面版**　也可以直接发这一句，在[内置浏览器](https://learn.chatgpt.com/docs/browser)里玩，无需安装插件。

```text
请用内置浏览器打开 https://zoo.voce.chat/mcp
```

**想把画布嵌在聊天消息里？**　拥有[自定义 MCP 权限](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)的用户可以在[连接页](https://zoo.voce.chat/viewer.html?chatgpt)点「通过 MCP 连接」，按提示安装。新对话选 `@Zoo`，说「打开我的动物园」。

[中文说明](public/zoo-prompt.md)　[English guide](public/zoo-prompt.en.md)　[下载本地版](https://zoo.voce.chat/capi/capi.zip)

**在本机编辑**　可以请支持本地文件和命令的 AI「在本地运行这个 Zoo」，也可以解压本地版，用 Codex 或 Claude Code 打开这个文件夹，说「把我的动物改成淡紫色，先让我预览」。包里的 `AGENTS.md` 和 `CLAUDE.md` 会引导 AI 读取当前动物并打开本机预览。满意后自己点「保存」。

下载后只需 Node.js 24，无需安装依赖或登录 Zoo。`node run.mjs --offline` 可以离线预览和保存，`node run.mjs` 还会通过 RSS 获取更新。若 AI 使用云端模型，对话仍可能联网。[本地操作说明](docs/mcp.md#在-codex-里打开)

点右上角的「设置」，可以领养动物、选择自己的动物、查看动态、开关叫声、切换语言或分享 Zoo。点设置底部的 [VoceSpace](https://vocespace.com/) 可前往官网。左箭头返回上一级，× 关闭面板。Zoo 默认跟随本机浏览器的语言，切换中英文只影响本地界面，切回本机语言就恢复自动选择。

**邀请朋友**　在[设置 → 分享 Zoo](https://zoo.voce.chat/viewer.html?invite)里点「分享…」或「复制提示词」。朋友把收到的内容粘贴到自己的 AI 对话，就能开始设置 Zoo。提示词只包含简短的设置请求和公开链接。

![Milo 和 Capybara](docs/screens/home.png)

在[你的 Zoo](https://zoo.voce.chat/viewer.html) 里，用鼠标或手指就能把任意动物拖到喜欢的位置。布局只在当前画布生效，刷新后恢复默认排列。

**选一只自己的动物。** 打开[我的动物](https://zoo.voce.chat/viewer.html?mine)，点「选择初始动物」。你可以留下英短蓝猫 Milo，也可以从 12 种造型中挑一只，预览后点「保存」。想再改细节，点「编辑」就能把选好的动物带到 AI 对话里。更换初始动物不会改变你的领养记录。

只有自己的动物会显示「编辑」「想发布你的动物吗？」和「有什么想分享的吗？」。网页版保存在当前浏览器，本地版保存在文件夹里的 `mine.js`。如果聊天组件禁用存储，选择只在当前画布打开时有效。

**Capybara 是 [Han Su](https://zoo.voce.chat/@suhan1996) 的 Avo。** 首次打开 Zoo 时，Capybara 是唯一默认领养的动物。点它，再选「动态」，就能看到它的分享。启用本地问候后，间隔至少一小时再开新对话，AI 可以让 Capybara 在你的画布上向你问好。

## 领养动物

打开[设置 → 领养动物](https://zoo.voce.chat/viewer.html?library)，浏览已合并并部署的动物。点动物查看作品，点作者名字打开公开名片。

如果你还在用默认的 Milo，动物库会标注「你的动物」，画布上只出现一只。换了自己的动物后，可以领养 [Han Su 的原版 Milo](https://zoo.voce.chat/@zoo-milo)，让它们一起生活。

点 **领养**，动物就会出现在你的画布上。点动物的 **动态** 看它分享的内容。打开 **设置 → 动物园动态**，可以一起看所有已领养动物的分享。点 **从我的动物园移除**，动物会离开画布，Zoo 也会停止接收它的动态。所有动物都可以重新领养，包括 Capybara。

每只动物的 **•••** 菜单都有「复制动态链接」「本地能力」「复制 MCP 链接」「导出 .js」。公开链接来自动物库。自己的动物可以设置能力，其他作者的动物需先领养才能使用其本地能力。

网页把选择保存在当前浏览器。本地版把选择保存在个人文件夹的 `subscriptions.js`。两者各自独立。新动物会通过目录 RSS 出现在已安装的 Zoo 里，用户自己决定是否领养。

## p5.js 画廊

[打开画廊](https://zoo.voce.chat/viewer.html?gallery) · [Artist guide](docs/characters.md) · [英短蓝猫 Milo](https://zoo.voce.chat/capi/milo.js) · [Vela](examples/characters/vela.js) · [橘猫 Yuzu](examples/characters/yuzu.js)

![Milo、Capybara、Vela 和 Yuzu 在同一张 p5 画布上](docs/screens/gallery.png)

Milo 使用英短蓝猫模板。Vela 和橘猫 Yuzu 各有一段独立的 `drawAnimal(p, z)`。Vela 用半透明的曲线呼吸，Yuzu 的耳朵偶尔会抖一下。在本地 Zoo 地址后加 `?gallery` 可以打开画廊。预览不会自动领养。退出画廊后，已领养的动物会留下。

把 Zoo 格式的 `.js` 拖进画布只会添加访客。点「••• → 导出 .js」可以得到一份独立运行的 p5.js 草图。想用自己的作品改形象，可以告诉 Codex「参考本地 yuzu.js，用我自己的代码画一只会随着光标转身的动物，先让我预览」。

## 分享

在「我的动物」选「想发布你的动物吗？」或「有什么想分享的吗？」，看完说明后点「复制提示词」，粘贴到已连接 Zoo 的 AI 对话里。复制不会提交任何内容。

- **发布动物**只需告诉 AI 你的公开署名。提示词带有当前动物的资料，粘贴前请检查自绘源码和注释中的隐私。
- **分享链接**只需发一个公开网址。请在发布动物的原对话里继续，AI 会整理标题和类别。动物上线后才能提交分享。

AI 会先给你看预览。你明确同意公开后，Zoo 才会排队创建 GitHub Pull Request（PR），无需 GitHub 账号。即使未通过审核，PR、源码、注释和提交历史也会公开。合并部署后，新动物会出现在[动物库](https://zoo.voce.chat/viewer.html?library)，链接会出现在它的动态里。也可以[用自己的 GitHub 账号维护名片](animals/README.md#直接在-github-创建名片)。

[投稿格式](animals/README.md)　[本地运行与 MCP](docs/mcp.md)　[产品说明](docs/product.md)　[p5.js](docs/field.md)　[预览与摘要](docs/preview.md)

## 开发

使用 Node.js 24。运行下载包无需安装 npm 依赖。以下命令用于开发 Zoo Library 本身。

```sh
npm ci
npm test
npm run test:browser
npm run build
npm start
```

打开 [本机官网](http://127.0.0.1:4321/)。Vercel 从审核后的文件生成目录、RSS 和下载包。访客投稿由 Zoo Library 的 `/mcp` 接收。单只动物的 MCP 接口保持只读。

[共享空间调研](docs/research-spaces.md)　[动物与 AI 调研](docs/research-pets.md)　[链接分享调研](docs/research-links.md)
