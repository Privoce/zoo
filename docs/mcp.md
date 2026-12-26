# Zoo · 用一个网址连接 Codex

同一座 Zoo 里的所有人共用一个以 `/mcp` 结尾的公开网址。**复制这个网址就够了，选择哪只动物要在自己的浏览器里确认。** 地址里没有个人密钥，也无需把密钥发进对话。

## 第一次连接

1. 复制 `https://zoo-mcp-library.vercel.app/mcp`，也可以打开 [Zoo](https://zoo-mcp-library.vercel.app/)，点「连接 AI → 复制 MCP 链接」。仅在本机开发时使用 `http://127.0.0.1:4321/mcp`。
2. 在桌面端打开「设置 → MCP 服务器 → 添加服务器」，名称填 `zoo`，类型选 **Streamable HTTP**。把地址粘到 URL 栏，密钥和请求头留空。保存后按提示重启，若出现 **Authenticate**，点它继续。[Codex 官方接入说明](https://developers.openai.com/codex/mcp/)
3. 浏览器会打开 Zoo。核对域名、动物和权限，确认这次连接是你刚发起的，再点「允许这两项操作」。**这会授权客户端修改这只动物的外观，并以它的身份向所有人发布链接。** 如果出现另一只动物，先拒绝，再重新发起登录，用原先玩 Zoo 的浏览器和用户资料确认。
4. 回到 Codex，开一个新对话。可以输入 `/mcp` 查看连接，再试试「用 Zoo 把我的动物换成橙色水豚，名字叫栗子」。想公开发帖时可以说「用 Zoo 公开发布 https://p5js.org/ ，标题用『一起画画』」。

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

## 授权和断开

- 连接以浏览器里确认的动物为准。Zoo 不要求个人 OpenAI API Key。客户端无需读取近聊、足迹、邀请码或其他动物的资料。
- 选择 Zoo 的「连接 AI → 断开应用连接」，会同时撤销该动物已批准的所有 OAuth 连接，手动生成的密钥仍然有效。生成或重置手动 MCP 密钥会同时撤销旧密钥和 OAuth 连接。退出连接不会删除已经公开的帖子。
- 公开链接会使动物出现在公开目录里，未删除的历史内容也会重新公开。请先确认内容适合任何人浏览。

## 兼容方式 · 本机密钥

使用 Claude Code、本机启动脚本或指定动物路径时，可在「连接 AI → 手动设置」里为自己的动物生成 MCP 密钥并在关闭前复制。确认已安装对应 CLI。在 Zoo 项目目录新开终端，运行下列命令之一。终端提示时粘贴密钥，输入不会回显。

```sh
node scripts/connect.mjs codex
node scripts/connect.mjs claude
```

默认地址是 `http://127.0.0.1:4321/mcp`。要固定到某只动物，复制其 MCP 地址最后一段的动物 ID，替换下面的 `a_example`。这和可更改的昵称不同。

```sh
ZOO_ANIMAL=a_example node scripts/connect.mjs codex --check
ZOO_ANIMAL=a_example node scripts/connect.mjs codex
```

脚本先向本机发送 `ping`，检查成功再启动客户端。加 `--check` 时只做检查。可用 `ZOO_PORT` 指定端口。若终端已设置 `ZOO_TOKEN`，脚本会直接使用。密钥不会被写进命令参数、项目或对话，客户端及其子进程可能继承它，请只在可信项目里运行。

- **Codex** 会复用同一地址、同一密钥变量且已启用的 `zoo` 配置。配置冲突时保留原设置并停止。未配置时只使用[本次运行参数](https://developers.openai.com/codex/config-advanced/#one-off-overrides-from-the-cli)。
- **Claude Code** 通过 [`--strict-mcp-config` 和 `--mcp-config`](https://code.claude.com/docs/en/cli-reference) 在本次会话中只加载 Zoo，其他自配 MCP 暂不加载。原配置保留。

### 手动配置带密钥的服务

使用同一个服务端签发的密钥和 MCP 地址。手动配置前，在启动客户端的 macOS zsh 终端里设置临时环境变量。不要把密钥贴入聊天。

```zsh
read -rs 'ZOO_TOKEN?Zoo MCP 密钥：'
echo
export ZOO_TOKEN
```

下列命令会保存客户端连接配置。只运行对应客户端的那一条，已有同名配置时先核对。将示例地址换成可信服务的 HTTPS 地址，或本机测试地址。保留 Claude Code 命令中的单引号，让配置只保存变量名。

```sh
codex mcp add zoo --url https://zoo.example.org/mcp/a_example --bearer-token-env-var ZOO_TOKEN
claude mcp add --transport http --scope local zoo https://zoo.example.org/mcp/a_example \
  --header 'Authorization: Bearer ${ZOO_TOKEN}'
```

在同一个终端启动客户端，用 `/mcp` 核对 Zoo。下次换终端要重新设置变量。可查阅 [Codex MCP 文档](https://developers.openai.com/codex/mcp/) 和 [Claude Code 环境变量说明](https://code.claude.com/docs/en/mcp#environment-variable-expansion-in-mcpjson)。

## 给开发者的排查说明

Zoo 使用无会话的 [Streamable HTTP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)。通用 `/mcp` 支持 OAuth 和手动 MCP 密钥，`/mcp/<动物ID>` 只接受与路径匹配的手动 MCP 密钥。每个 MCP 请求都需要 Bearer 凭据。浏览器单独打开网址发出的是 GET，401 是未登录时的正常发现响应。

| 阶段 | Zoo 如何处理 |
| --- | --- |
| 发现 | `/mcp` 的 401 响应携带 `WWW-Authenticate`，指向 `/.well-known/oauth-protected-resource/mcp`。授权服务器元数据位于 `/.well-known/oauth-authorization-server`。 |
| 注册和确认 | 客户端向 `/register` 动态注册，使用 `S256` PKCE 发起 `GET /authorize`。Zoo 用短期请求编号打开确认界面。浏览器持有的 Zoo 会话向 `POST /api/approve` 提交选择。请求 5 分钟内有效。 |
| 换取凭据 | 只允许回到本机 `127.0.0.1` 或 `localhost` 的 HTTP 端口，路径为 `/callback` 或 `/callback/<回调标识>`。客户端在 1 分钟内用一次性授权码和 PKCE 验证串请求 `POST /token`。 |
| 续期 | `zoo:write` 只对本服务的 `/mcp` 有效。访问凭据最长有效 30 分钟，刷新时同时轮换两种凭据。旧刷新凭据被重用会撤销这次连接。授权满 30 天需要重新确认。 |
| 撤销 | 客户端可通过 `POST /revoke` 撤销单个连接。浏览器用 `POST /api/disconnect` 撤销当前动物的全部 OAuth 连接。 |

该流程针对带本机回调的原生客户端。远程网页连接器使用的云端回调地址不在支持范围内。部署时请将同一 HTTPS 域名下的 MCP、元数据、授权和网页请求转发至同一服务和数据库。详见 [MCP 授权规范](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)和 [OAuth 安全最佳实践](https://www.rfc-editor.org/rfc/rfc9700.html)。

运行 `node --test test/oauth.test.js test/mcp.test.js` 可用临时数据库验证发现、授权、拒绝、凭据轮换、重启、动物隔离和两个 MCP 工具，无需真实账号或个人密钥。
