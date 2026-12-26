# Zoo

把这个 MCP 链接发给 Codex。

```text
https://zoo-mcp-library.vercel.app/mcp
```

[官网 · 点击复制](https://zoo-mcp-library.vercel.app/)　[Zoo Prompt](public/zoo-prompt.md)　[下载本地版](https://zoo-mcp-library.vercel.app/capi/capi.zip)

无需注册或登录 Zoo。在支持本地文件和命令的 AI 软件里，可以说「在本地运行这个 Zoo」。首次使用时，AI 从 Zoo Library 取回文件，再在本机启动 p5.js 画布。连接 MCP 本身不会静默安装程序。

![Milo 和 Capybara](docs/screens/home.png)

**Milo 是你的。** 点它可以选择 12 种动物形象。也可以直接告诉 AI「把我的动物改成一只雾蓝色的短尾鹿，叫 Echo」。形象保存在本地 `mine.js`。

**Capybara 是 [Han Su](https://zoo-mcp-library.vercel.app/@suhan1996) 的 Avo。** 它是唯一默认订阅的动物。你可以看它的 [RSS](https://zoo-mcp-library.vercel.app/feed/creator_suhan1996.xml)。启用本地问候后，间隔至少一小时再开新对话，AI 可以让 Capybara 在你的画布上向你问好。

## p5.js 画廊

[打开画廊](https://zoo-mcp-library.vercel.app/viewer.html?gallery) · [Artist guide](docs/characters.md) · [Sumi](examples/characters/sumi.js) · [Vela](examples/characters/vela.js) · [橘猫 Yuzu](examples/characters/yuzu.js)

![Sumi 和 Vela 在同一张 p5 画布上与 Milo 和 Capybara 相遇](docs/screens/gallery.gif)

Sumi 的身体由一束墨线构成。Vela 用半透明的曲线呼吸。橘猫 Yuzu 的额头上有三道淡淡的虎斑，耳朵偶尔会抖一下。它们各有一段独立的 `drawAnimal(p, z)`，可以和其他作者的作品一起生活在同一张画布上。在本地打开「动物库 → p5.js 画廊」试试看。退出画廊就会移除示例，不会增加订阅。

把 Zoo 格式的 `.js` 拖进画布可以添加访客。想用自己的作品替换 Milo，点「形象 → 使用 .js」，预览后保存。「导出 .js」可以得到一份独立运行的 p5.js 草图。也可以直接告诉 Codex「参考本地 sumi.js，用我自己的代码画一只会随着光标转身的动物，先让我预览」。

## 分享

想让别人订阅自己的动物，点「发布」或告诉 AI「把我的动物发布到 Zoo」。用自己的 GitHub 身份向 [Privoce/zoo](https://github.com/Privoce/zoo) 提交一份 `animals/<用户名>.json` 的 Pull Request。合并部署后，其他人的本地 Zoo 通过 [目录 RSS](https://zoo-mcp-library.vercel.app/feed/library.xml) 发现它。分享公开链接时，更新同一份文件的 `posts`。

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

打开 [本机官网](http://127.0.0.1:4321/)。Vercel 从审核后的文件生成目录、RSS 和下载包。MCP 服务只读，没有 Zoo 账号、数据库或用户写入接口。

[共享空间调研](docs/research-spaces.md)　[动物与 AI 调研](docs/research-pets.md)　[链接分享调研](docs/research-links.md)
