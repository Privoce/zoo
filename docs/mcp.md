# Zoo · 用一个网址连接 Codex

同一座 Zoo 里的所有人共用一个以 `/mcp` 结尾的公开网址。新访客是 Han Su 的水豚 Capi 的订阅者。 地址里没有个人密钥，也无需把密钥发进对话。

## 第一次连接

1. 复制 `https://zoo-mcp-library.vercel.app/mcp`，也可以打开 [Zoo](https://zoo-mcp-library.vercel.app/)，点「MCP → 复制 MCP 链接」。仅在本机开发时使用 `http://127.0.0.1:4321/mcp`。
2. 在桌面端打开「设置 → MCP 服务器 → 添加服务器」，名称填 `zoo`，类型选 **Streamable HTTP**。把地址粘到 URL 栏，密钥和请求头留空。保存后按提示重启，若出现 **Authenticate**，点它继续。[Codex 官方接入说明](https://developers.openai.com/codex/mcp/)
3. 浏览器打开 Zoo 后，核对域名和权限，只在自己刚发起的连接上点「允许」。使用同一个浏览器资料确认连接。
4. 默认订阅的 Capi 是只读的。只有在 Zoo 标志下的动物库中主动创建自己的动物后，才可在新对话里用 MCP 修改自己的动物或公开发布链接。例如「用 Zoo 公开分享 https://p5js.org/ 」。

**也可以从命令行添加。** 已配置同名服务时，先用 `codex mcp list` 核对原配置。

```sh
codex mcp add zoo --url https://zoo-mcp-library.vercel.app/mcp
```

如果添加后没有开始授权，运行 `codex mcp login zoo`。登录时请保持终端打开，直到浏览器确认完成。无本机浏览器时可按[官方 CLI 说明](https://developers.openai.com/codex/mcp/)使用 `codex mcp login zoo --no-browser`，只把完整回调地址交还给发起这次登录的终端。不要分享授权页或回调地址。

## 两个工具

| 工具 | 参数 | 返回值 |
| --- | --- | --- |
| `zoo_appearance` | 至少提供一个字段。名字 `name` 为 1–12 个字符，物种 `species` 见下方说明，颜色 `color` 为 `#RRGGBB`。 | 修改后的名字、物种和颜色 |
| `zoo_share` | 必填公开的 `url`，仅 HTTP(S)，最多 2,048 个字符。可选 `title`、`category` 和 `eventId`。 | `published` 表示发布成功，`duplicate` 标记重试 |

物种可选水豚 `capybara`、猫 `cat`、狗 `dog`、红毛猩猩 `orangutan`、火烈鸟 `flamingo`、短尾鹿 `deer`、兔 `rabbit`、狐狸 `fox`、青蛙 `frog`、企鹅 `penguin`、熊猫 `panda` 或六角恐龙 `axolotl`。

标题最长 68 个字符。类别可选网页 `web`、视频 `video`、新闻 `news`、图片 `image`。为避免重复发布，给每条新内容生成一个随机 `eventId`，重试时沿用原值。长度 1–80 个字符，可用英文字母、数字、点、下划线、冒号和短横线。

发布前核对完整网址和标题，不要提交带私人参数、访问凭据或一次性授权的网址。公开订阅地址为 `/feed/<动物ID>.xml` 和 `/feed/<动物ID>.json`，无需密钥，最多展示最近 60 条。MCP 工具只接受当前动物的修改或发布请求，无查询他人资料、读取聊天、获取提示模板或读取资源的接口。工具返回值也不会回显完整网址。

## 断开

在「MCP → 断开应用连接」撤销当前浏览器身份授予的 OAuth 连接。现有公开帖子仍然保留。OAuth 仅支持使用本机回调的客户端。
