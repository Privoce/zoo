# Zoo

运营方维护 **Zoo Library MCP**，提供公开订阅和新动物投稿。p5 画布、动物形象、问候、订阅、链接预览与摘要都在用户本地运行。无需登录或注册。没有中央玩家列表、实时房间、私信服务器或 webhook 收件箱。

[下载包](https://zoo-mcp-library.vercel.app/capi/capi.zip)自带 p5.js、默认造型、Zoo Prompt、问候规则、初始目录和 Capybara 的 RSS 快照。首次下载后，即使暂时离线也能运行本地画布。打开网页预览与运行本地包是不同的本地存储环境，旧版服务器中的未发布数据不会自动迁入。

- **自己的动物**默认是 Milo。点它可改形象和分享链接。进入「形象」可以改名、挑选造型。点「••• → 能力」可以编辑本地能力。也可以请 AI 修改自己的 `mine.js`。只有在使用本人 GitHub 账号发布时主动选择，才会把本地能力加入公开草稿。
- **Capybara** 属于 [Han Su](https://zoo-mcp-library.vercel.app/@suhan1996)。唯一默认订阅，可退订，无法改名、换装或代发。问候由本地 AI 修改单独的 `greeting.js` 实现。
- **[投稿新动物](../animals/README.md)** 无需 GitHub 账号。请 AI 通过 MCP 预览名片，确认后 Zoo 代为创建公开 PR。名片和绘图代码会公开。审核、合并并部署后，动物才会进入目录。订阅可以读取它的动态，领养可以让它出现在自己的画布上。
- **分享链接**时，用自己的 GitHub 账号将公开内容写入本人名片的 `posts`，通过 PR 更新。第一次分享时可以同时填写自己的公开名片。RSS 依照条目 ID 去重。作者资料链接不会自动变成新闻。网站可以拒绝本地浏览器[加载预览](preview.md)。

[运行说明](mcp.md) · [Zoo Prompt](../public/zoo-prompt.md)
