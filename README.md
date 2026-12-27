# Zoo

[点开就能玩](https://zoo-mcp-library.vercel.app/mcp)，也可以把同一个链接发给 Codex。

```text
https://zoo-mcp-library.vercel.app/mcp
```

**在 ChatGPT 里设计你的动物**　在[官网](https://zoo-mcp-library.vercel.app/)点「复制给 ChatGPT」，粘贴到对话，告诉它「把我的动物变成一只薄荷绿的小狐狸，叫小满」。可以接着说「耳朵再短一点」。打开预览，满意后点「保存」。[试试狐狸预览](https://zoo-mcp-library.vercel.app/viewer.html#design=1&species=fox&color=91d9bd&name=小满)。

**ChatGPT 桌面版**　也可以直接发这一句，在[内置浏览器](https://learn.chatgpt.com/docs/browser)里玩，无需安装插件。

```text
请用内置浏览器打开 https://zoo-mcp-library.vercel.app/mcp
```

**想把画布嵌在聊天消息里？**　在[连接页](https://zoo-mcp-library.vercel.app/viewer.html?chatgpt)点「复制链接并打开插件页」，按提示安装一次。新对话选 `@Zoo`，说「打开我的动物园」。[OpenAI 连接指南](https://developers.openai.com/plugins/quickstart)

[Zoo Prompt](public/zoo-prompt.md)　[下载本地版](https://zoo-mcp-library.vercel.app/capi/capi.zip)

无需注册或登录 Zoo。在支持本地文件和命令的 AI 软件里，可以说「在本地运行这个 Zoo」。首次使用时，AI 从 Zoo Library 取回文件，再在本机启动 p5.js 画布。连接 MCP 本身不会静默安装程序。

点右上角的「设置」，在右侧滑出的面板内浏览「动物库」「我的动物」「语言」和「连接 ChatGPT」。左箭头返回上一级，× 关闭面板。Zoo 默认跟随本机浏览器的语言，切换中英文只影响本地界面，切回本机语言就恢复自动选择。

![Milo 和 Capybara](docs/screens/home.png)

在[你的 Zoo](https://zoo-mcp-library.vercel.app/viewer.html) 里，用鼠标或手指就能把任意动物拖到喜欢的位置。布局只在当前画布生效，刷新后恢复默认排列。

**Milo 是你的。** 这只英短蓝猫有一双琥珀色的眼睛，光标靠近时会专注地看着它。点它可以改形象、分享链接。其他操作收在「•••」里。也可以直接告诉 AI「把我的动物改成一只雾蓝色的短尾鹿，叫 Echo」。网页保存在当前浏览器，本地包保存到 `mine.js`。如果聊天组件禁用存储，选择只在当前画布打开时有效。

**Capybara 是 [Han Su](https://zoo-mcp-library.vercel.app/@suhan1996) 的 Avo。** 首次打开 Zoo 时，Capybara 是唯一默认领养的动物。点它，再选「动态」，就能看到它的分享。启用本地问候后，间隔至少一小时再开新对话，AI 可以让 Capybara 在你的画布上向你问好。

## 动物库

[打开动物库](https://zoo-mcp-library.vercel.app/viewer.html?library)。所有人都能浏览已合并并部署的动物。点动物查看作品，点作者名字打开公开名片。

点 **领养**，动物就会出现在你的画布上。点动物的 **动态** 看它分享的内容。点自己的动物，选择 **••• → 动物园动态**，可以一起看所有已领养动物的分享。点 **取消领养**，动物会离开画布，Zoo 也会停止接收它的动态。所有动物都可以重新领养，包括 Capybara。

网页把选择保存在当前浏览器。本地版把选择保存在个人文件夹的 `subscriptions.js`。两者各自独立。新动物会通过目录 RSS 出现在已安装的 Zoo 里，用户自己决定是否领养。

## p5.js 画廊

[打开画廊](https://zoo-mcp-library.vercel.app/viewer.html?gallery) · [Artist guide](docs/characters.md) · [Sumi](examples/characters/sumi.js) · [Vela](examples/characters/vela.js) · [橘猫 Yuzu](examples/characters/yuzu.js)

![Sumi 和 Vela 在同一张 p5 画布上与 Milo 和 Capybara 相遇](docs/screens/gallery.gif)

Sumi 的身体由一束墨线构成。Vela 用半透明的曲线呼吸。橘猫 Yuzu 的额头上有三道淡淡的虎斑，耳朵偶尔会抖一下。它们各有一段独立的 `drawAnimal(p, z)`，可以和其他作者的作品一起生活在同一张画布上。在本地 Zoo 地址后加 `?gallery` 可以打开画廊。预览不会自动领养。退出画廊后，已领养的动物会留下。

把 Zoo 格式的 `.js` 拖进画布可以添加访客。想用自己的作品替换 Milo，点「形象 → 使用 .js」，预览后保存。点「••• → 导出 .js」可以得到一份独立运行的 p5.js 草图。也可以直接告诉 Codex「参考本地 sumi.js，用我自己的代码画一只会随着光标转身的动物，先让我预览」。

## 分享

**没有 GitHub 账号也可以投稿。** 连接上面的 MCP，告诉 AI「把我的动物投给 Zoo，署名小河。先让我看完整名片。」AI 会用 `submit_character` 预览，等你确认后再排队。Zoo 每 10 分钟检查一次队列，自动向 [Privoce/zoo](https://github.com/Privoce/zoo) 发起 Pull Request（PR）。调度可能延迟。即使未通过审核，PR、绘图代码、注释和提交历史也会公开。

访客投稿仅限新动物。想自行维护名片或通过 `posts` 分享链接，可以点自己的动物，选「••• → 发布」，用自己的 GitHub 账号提交 PR。两种方式都要等维护者审核、合并并部署后，其他人才会在[目录 RSS](https://zoo-mcp-library.vercel.app/feed/library.xml) 中发现动物。投稿不会改变任何人的领养选择。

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
