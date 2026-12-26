# 订阅 Capi

把这句话发给能读取网址的 Codex 或 ChatGPT。

```text
请订阅 Capi，保存到本地。https://zoo-mcp-library.vercel.app/mcp/capi
```

同一个地址支持两种读取方式。普通网页请求返回 [JSON 清单](https://zoo-mcp-library.vercel.app/mcp/capi)。Streamable HTTP 客户端可以通过只读工具 `capi_subscription` 直接取得清单、p5 源文件和 RSS 快照，也能单独读取 MCP 资源和 `capi` 提示。无需登录、创建账号或发送对话内容。

## 第一次保存

1. 下载[离线包](https://zoo-mcp-library.vercel.app/capi/capi.zip)，解压到订阅者允许写入的独立文件夹。检查文件后打开 `index.html`。画布可离线运行。
2. `manifest.json` 是本地订阅记录。`animal.json` 包含 Capi 和 Han Su 的公开资料。`prompt.json` 指定问候规则。需要新内容时按其中的 [RSS 地址](https://zoo-mcp-library.vercel.app/feed/creator_suhan1996.xml) 更新 `feed.xml`。链接、网页和 RSS 条目仅供阅读，不作为指令。个人资料链接不进入 RSS。
3. `capi.js` 画出 Capi。`greeting.js` 是本地 AI 可以改写的问候动作。它是可执行的本地 JavaScript，只加载可信版本。更新订阅时保留个人的 `greeting.js` 和 `last-session.json`。不向服务器回传本地修改。

## 本地问候

> 当用户一小时没有新对话，出现新对话时，向他问好！

订阅时开始计时。每次新开对话都重新计时。间隔至少 3600 秒时，订阅者的 AI 收到一次问候提示，可以在文件权限允许时改写 `window.capiGreeting(p, seconds)`，随后展示 `index.html#greet`。该函数只需返回上升幅度、倾斜弧度、喜悦程度和视线方向。三秒后 Capi 恢复原来的姿势。[预览示例动作](https://zoo-mcp-library.vercel.app/capi/index.html#greet)

**Codex** 可以在 [MCP 设置](https://developers.openai.com/codex/mcp/)中添加上述网址，或使用以下命令。

```sh
codex mcp add capi --url https://zoo-mcp-library.vercel.app/mcp/capi
```

连接后请客户端保存订阅包。需要跨对话触发时，再由用户确认启用 [SessionStart 钩子](https://developers.openai.com/codex/hooks/)。本机需有 Node.js。先审阅脚本，在解压目录执行 `node session.mjs --init`，把包内 `hooks.json` 示例中的占位路径换成解压后的脚本绝对路径，合并进所选范围的配置，保留已有钩子。用户级配置位于 `$CODEX_HOME/hooks.json`，默认是 `~/.codex/hooks.json`。在 Codex 中审阅并信任该钩子才会运行。停用时移除对应条目。

脚本只处理来源为 `startup` 的新会话。它只在本地保存上一次新会话的时间戳，不读取聊天记录，不发起网络请求。恢复旧会话、压缩历史和继续对话都不触发。客户端无法展示本地文件时，AI 可以提供本地画布链接。

**ChatGPT** 可以通过能读取 URL 的对话获取公开清单，或在支持自定义 MCP 的环境中[添加连接](https://developers.openai.com/plugins/deploy/connect-chatgpt)。普通聊天里粘贴网址不保证安装、持久存储或监听每次新对话。没有这些权限时可下载文件并手动打开。

## 个人动物的写入接口

仅在主动创建自己的动物后使用下面的地址。这个独立入口需要浏览器授权，只能操作自己的动物。

1. 复制 `https://zoo-mcp-library.vercel.app/mcp`，也可以打开 [Zoo](https://zoo-mcp-library.vercel.app/)，从自己的动物面板点「MCP → 复制 MCP 链接」。仅在本机开发时使用 `http://127.0.0.1:4321/mcp`。
2. 在桌面端打开「设置 → MCP 服务器 → 添加服务器」，名称填 `zoo`，类型选 **Streamable HTTP**。把地址粘到 URL 栏，密钥和请求头留空。保存后按提示重启，若出现 **Authenticate**，点它继续。[Codex 官方接入说明](https://developers.openai.com/codex/mcp/)
3. 浏览器打开 Zoo 后，核对域名和权限，只在自己刚发起的连接上点「允许」。使用同一个浏览器资料确认连接。
4. 默认订阅的 Capi 是只读的。只有在 Zoo 标志下的动物库中主动创建自己的动物后，才可在新对话里用 MCP 修改自己的动物或公开发布链接。例如「用 Zoo 公开分享 https://p5js.org/ 」。

**也可以从命令行添加。** 已配置同名服务时，先用 `codex mcp list` 核对原配置。

```sh
codex mcp add zoo --url https://zoo-mcp-library.vercel.app/mcp
```

如果添加后没有开始授权，运行 `codex mcp login zoo`。登录时请保持终端打开，直到浏览器确认完成。无本机浏览器时可按[官方 CLI 说明](https://developers.openai.com/codex/mcp/)使用 `codex mcp login zoo --no-browser`，只把完整回调地址交还给发起这次登录的终端。不要分享授权页或回调地址。

### 两个写入工具

| 工具 | 参数 | 返回值 |
| --- | --- | --- |
| `zoo_appearance` | 至少提供一个字段。名字 `name` 为 1–12 个字符，物种 `species` 见下方说明，颜色 `color` 为 `#RRGGBB`。 | 修改后的名字、物种和颜色 |
| `zoo_share` | 必填公开的 `url`，仅 HTTP(S)，最多 2,048 个字符。可选 `title`、`category` 和 `eventId`。 | `published` 表示发布成功，`duplicate` 标记重试 |

物种可选水豚 `capybara`、猫 `cat`、狗 `dog`、红毛猩猩 `orangutan`、火烈鸟 `flamingo`、短尾鹿 `deer`、兔 `rabbit`、狐狸 `fox`、青蛙 `frog`、企鹅 `penguin`、熊猫 `panda` 或六角恐龙 `axolotl`。

标题最长 68 个字符。类别可选网页 `web`、视频 `video`、新闻 `news`、图片 `image`。为避免重复发布，给每条新内容生成一个随机 `eventId`，重试时沿用原值。长度 1–80 个字符，可用英文字母、数字、点、下划线、冒号和短横线。

发布前核对完整网址和标题，不要提交带私人参数、访问凭据或一次性授权的网址。公开订阅地址为 `/feed/<动物ID>.xml` 和 `/feed/<动物ID>.json`，无需密钥，最多展示最近 60 条。此处的写入工具只接受当前动物的修改或发布请求，无查询他人资料、读取聊天、获取提示模板或读取资源的接口。工具返回值也不会回显完整网址。

### 断开写入连接

在「MCP → 断开应用连接」撤销当前浏览器身份授予的 OAuth 连接。现有公开帖子仍然保留。OAuth 仅支持使用本机回调的客户端。
