# Zoo Library

```text
https://zoo.voce.chat/mcp
```

在浏览器里点开链接，会直接进入画布。作者专属链接打开对应的动物名片。程序用 GET 读取同一地址会收到 JSON 清单，MCP 客户端使用 Streamable HTTP。Zoo 不需要登录、密钥或 OAuth。

手机用户可以用浏览器[打开 Zoo](https://zoo.voce.chat/viewer.html)，从「设置 → 我的动物 → 编辑」复制提示词，粘贴到 ChatGPT。请用同一浏览器打开返回的预览链接并保存。手机上的 ChatGPT [无法直接读取电脑里的文件夹](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt)。要修改电脑上的动物，请在那台电脑上用 Codex 打开对应的 Zoo 文件夹，选择「我的动物 → 编辑 → 复制电脑版提示词」。

浏览器里的动物和领养记录保存在各自的网站下。以前用 [Vercel 网址](https://zoo-mcp-library.vercel.app/viewer.html) 的用户可以继续在那里打开原来的动物，已有 MCP 连接仍可使用。

## English and 中文

Use the same endpoint for English and Chinese. Ask “Show me my Zoo” or “打开我的动物园”. Names, credits and shared titles keep their original spelling. [English Zoo Prompt](../public/zoo-prompt.en.md) · [中文 Zoo Prompt](../public/zoo-prompt.md)

`zoo`、`capi` 提示词和 `show_zoo`、`design_animal`、`submit_character`、`share_link` 工具接受可选的 `language`，值为 `en` 或 `zh`。没有明确选择时，每次请求按客户端语言标记、HTTP `Accept-Language` 的顺序选择，缺省使用英语。只读订阅仍然无需参数。语言不会写进投稿或修改动物的身份。画布跟随设备语言或用户在「设置」里的选择。

## 在 ChatGPT 里打开

[ChatGPT 免费版指南](https://zoo.voce.chat/viewer.html?chatgpt)提供普通对话提示词。把提示词粘贴到 ChatGPT，说出想要的动物、名字和颜色，用原浏览器打开生成的链接，预览后自己点保存。

从模板开始时，点「我的动物 → 选择初始动物 → 复制提示词，修改造型」。普通对话把每次回复粘贴回 Zoo 即可更新预览。本地文件夹的提示词会附带 `node edit.mjs live http://127.0.0.1:PORT/ UUID`。AI 按提示传入完整动物 JSON，当前预览只从本机读取更新。草稿在本机内存中暂存两分钟，退出预览就停止读取。只有用户确认后才写入存档。

电脑上也可直接[下载 Zoo.html](https://zoo.voce.chat/Zoo.html)（`manifest.personal.standalone`）。这个单文件自带 p5.js、动物库和动态快照，离线运行，不轮询 RSS。点「设置 → 我的动物 → 编辑」，复制提示词到 ChatGPT，按提示把回复粘贴回 Zoo。Zoo 只解析允许的形象字段，点「预览」不会保存。存档由浏览器管理，在同一浏览器、原文件位置重新打开。浏览器清理数据或阻止本地存储时可能无法保留。聊天需要联网，粘贴的内容会发给聊天服务。投稿和分享动态仍需连接 Zoo。

点「我的动物 → 编辑 → 复制提示词」，粘贴到 AI 对话里。在 ChatGPT 组件里可以直接点「在对话中继续」。提示词最后一行只包含你自己的动物资料，包括名字、物种和颜色。自绘动物还会带上去掉注释的绘图代码。你只需说想改哪里。

比如先说「把毛色改成雾蓝色」，再说「叫它小满」。第二次预览会保留刚改的毛色。网页版和本地版请用原浏览器打开 AI 给出的预览链接。本地版的地址和端口应与原来一致。满意后点「保存」。预览不会自动保存或发布。拖入 `.js` 文件只会添加访客。

只想打开画布时，可以说「请用内置浏览器打开 https://zoo.voce.chat/mcp 」。支持[内置浏览器](https://learn.chatgpt.com/docs/browser)时，可以和 ChatGPT 一起看画布。其他客户端可以直接点链接玩。

## 邀请朋友

打开[设置 → 分享 Zoo](https://zoo.voce.chat/viewer.html?invite)。支持系统分享的浏览器可以点「分享…」选择发送方式，也可以点「复制提示词」后发给朋友。提示词使用当前界面语言和 Zoo 的公开链接，不含个人形象、领养记录、私密回执或本机地址。朋友把提示词粘贴到自己的 AI 对话中即可开始。想在 ChatGPT 消息中直接操作画布，还需要连接 Zoo。

## 把 Zoo 嵌入聊天消息

要在消息里嵌入画布，需要在有[自定义 MCP 权限的工作区](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)使用 ChatGPT 网页版。从[连接指南](https://zoo.voce.chat/viewer.html?chatgpt)点「通过 MCP 连接」。

1. 在 [ChatGPT 网页版的 Plugins](https://chatgpt.com/plugins) 选择 **+ → Add custom MCP server**。名称填 Zoo，地址填上面的 `/mcp`，身份验证选 **No authentication**。查看权限后选择 **Create as a plugin**，再打开插件并点 **+** 安装。已有连接可以刷新工具列表。
2. 新建对话。如果有 Chat 和 Work 两种选择，选 Work。输入 `@` 选中 Zoo，说「打开 Zoo」「展示动物库」或「打开 p5.js 画廊」。工具 `show_zoo` 直接显示 p5 画布。只看画布不会提交作品，也不用下载 ZIP。
3. 拖动动物，或点「设置 → 领养动物」浏览可领养的动物。选择保存在当前组件可用的浏览器存储中，与网页版和本地目录各自独立。若宿主禁用存储，选择仅在当前组件打开期间有效。组件会读取公开目录和已领养动物的动态，不会把领养列表发到对话中。

插件能否添加取决于账号和工作区权限。参见 [OpenAI 连接指南](https://developers.openai.com/plugins/quickstart)和[权限说明](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)。没有插件入口时，可以[在浏览器里打开](https://zoo.voce.chat/viewer.html)。

## 在 Codex 里打开

首次使用时把 [ZIP](https://zoo.voce.chat/capi/capi.zip) 解压到独立目录。用 Codex 或 Claude Code 打开这个文件夹，说「把我的动物改成淡紫色，先让我预览」。AI 可按包内的 `AGENTS.md` 或 `CLAUDE.md` 操作。需要 Node.js 24，无需安装依赖、连接 MCP 或上传设计到 Zoo。AI 客户端使用云端模型时，对话仍可能联网。

1. `node edit.mjs show` 只把当前 `mine.js` 当作数据读取并校验，不执行文件。
2. 在同一目录运行 `node run.mjs --offline`，保持进程运行，或复用该目录已启动的本机服务。需要 RSS 更新时可用 `node run.mjs`。
3. 把所有尚未保存的改动合成一个 JSON 对象，从标准输入传给 `node edit.mjs preview`。例如先改颜色再改名，第二轮保留两项改动。以下示例中的端口请换成实际输出的端口。

```sh
printf '%s\n' '{"color":"#b7a4df","name":"小满"}' | node edit.mjs preview http://127.0.0.1:4328/
```

打开命令返回的完整预览链接，保留原地址、端口和 `?offline=1`。只有你点「保存」才会更新本地动物。保存后，AI 再用 `node edit.mjs show` 核对结果。没有 Node.js 时可以打开 `index.html` 离线查看。

更新本地包时保留已有的 `mine.js`、`subscriptions.js`、`greeting.js`、`hooks.json` 和 `last-session.json`。若旧版还没有 `subscriptions.js`，第一次更新后请在原浏览器和原端口打开同一只动物。这样可以保留此前在浏览器里移除 Capybara 的选择。若预览期间文件发生变化，请重新读取当前动物并生成预览。

也可按 [Codex MCP 文档](https://developers.openai.com/codex/mcp/)添加长期连接。

```sh
codex mcp add zoo --url https://zoo.voce.chat/mcp
```

仅在聊天中粘贴 URL 不保证客户端自动安装、保存文件或监听新对话。[ChatGPT 的 MCP 连接方式](https://developers.openai.com/plugins/deploy/connect-chatgpt)取决于可用功能。缺少本地运行权限时可以取得清单和下载包。

## 浏览和领养

点本机画布右上角的「设置 → 领养动物」，也可直接打开[网页版领养页面](https://zoo.voce.chat/viewer.html?library)。两者使用同一份公开目录。网页版的选择只保存在当前浏览器，本地版在当前文件夹内保存。Zoo 服务器不接收领养名单，也不统计领养次数。读取公开的目录和动物 RSS 时不会附带领养状态。通过 MCP 可以读 `manifest.directory` 或 `creators.json` 资源，使用 `manifest.personal.library` 打开网页版。

新动物上线后，已有用户通过目录 RSS 收到新条目。点「领养」，动物就会加入你的 p5 画布，你也会通过 RSS 收到它的动态。点「从我的动物园移除」，动物会离开画布，Zoo 也会停止接收它的动态。Capybara 是唯一默认领养的动物，同样可以取消领养或重新领养。

本地版把最新的公开目录缓存在 `directory.js`，把个人选择保存在 `subscriptions.js`。每只已领养的动物都使用 `"adopt"`，包括 `creator_suhan1996`（Capybara）。旧版的 `"follow"` 也视为已领养。取消领养时删除对应条目，空对象表示没有领养任何动物。

离线打开 `index.html` 能看到已领养的动物。需要更改选择时请运行 `node run.mjs`。旧版本可以通过 RSS 发现新名片，更新本地包即可获得新版领养界面和离线预览。

## MCP 提供什么

- Zoo Library 的 `show_zoo` 只接受可选参数 `view`，取值为 `zoo`、`library` 或 `gallery`。兼容 MCP Apps 的宿主根据 `_meta.ui.resourceUri` 加载画布，其他客户端可用返回的网页链接。
- `design_animal` 用最新草稿的完整设计生成预览，方便在新画布里保留改动。自绘动物连同 `sketch` 一起传入，明确切换到模板时才移除。没有完整设计且只改名字或颜色时，可单独传 `name` 或 `color`。服务器不保存草稿。链接中 # 后的设计数据对收到链接的人可见，打开链接时浏览器不会将这些字段发给网站。

- `prompts/get` 中的 `zoo` 和初始化说明都来自 Zoo Prompt。它也随本地包提供。
- `capi_subscription` 是无需参数的只读工具。它返回清单、个人模板、p5 源文件和 Capybara 的 RSS 地址。客户端还可以单独读取资源。
- 正式版 Zoo Library 的 `/mcp` 提供 `submit_character` 和 `share_link`，可以[投稿新动物和分享链接](../animals/README.md)。客户端需要支持调用 MCP 工具。
- `/mcp/capi` 和 `/mcp/creator_<handle>` 只提供公开数据，领养操作在本地完成。动物库里只显示已上线的名片。
- 联网模式下，本地浏览器约每五分钟按需拉取目录和已领养动物的 RSS。领养清单跟随本地文件夹，换端口或浏览器重开依然有效。已缓存的帖子和个人能力保存在浏览器里，可能随端口变化。链接预览由用户在本地发起。

## 在对话里发布动物和分享链接

网页版和本地版都从「我的动物」进入。选「想发布你的动物吗？」或「有什么想分享的吗？」，看完说明后点「复制提示词」，再粘贴到已连接 Zoo 的 AI 对话里。复制不会提交。聊天组件中可点「在对话中继续」，或照画布上的提示直接说。自绘动物的提示词带有绘图源码和注释，发送前请检查隐私。

- **发布动物**时，AI 只询问公开署名。它用 `author.name` 和当前动物的资料调用 `submit_character`。若对话里已确定形象，或 Codex 能读取本地 `mine.js`，可以直接说「把我的动物投稿到 Zoo，署名小河」。
- **查询进度**时，在原对话里说「查一下我的动物上线了吗」。AI 用投稿编号调用只读工具 `submission_status`，无需重复投稿、重新发送画作或提供密钥。审核时间无法预估。
- **分享链接**时，在原对话里发一个公开网址。AI 整理标题和类别，用 `share_link` 预览。尚未发布动物也能预览。提交分享需要作者权限，不能借用领养的动物。

发布动物和分享链接时，AI 都会先用 `confirmPublic=false` 预览，Zoo 不保存草稿。即使未通过审核，投稿内容、绘图源码、注释和提交历史也会公开。你核对内容并明确同意公开后，AI 才用同一份资料和 `confirmPublic=true` 提交到 Zoo 的 Vercel 队列。收到提交确认后，无需再操作。审核通过并上线后，动物进入目录，链接进入这只动物的动态。

新动物首次成功排队时，正式版只返回一次私密的 `feedKey`。AI 应在原对话中私下保留，或使用本机网站目录外的安全凭据存储。重复投稿无法取回。AI 只在确认提交这只已上线动物的链接时，将它与原 `handle` 一起发给 Zoo。不要粘贴密钥或把它写进预览、文件、日志或公开内容。没有匹配的回执时只能预览链接。

[投稿队列运维说明](submissions.md)

## 可选的本地问候

> 当用户一小时没有新对话，出现新对话时，向他问好！

在 Codex 中启用需用户审阅和信任 [SessionStart 钩子](https://developers.openai.com/codex/hooks/)。先检查 `session.mjs`，在解压目录运行 `node session.mjs --init`，再将 `hooks.json` 的示例路径换成该脚本绝对路径，合并到所需范围的配置。保留已有钩子。用户配置默认位于 `~/.codex/hooks.json`。可在 Codex 中停用该条目。

取消领养 Capybara 后，离线预览中不再显示它，新对话也不会触发它的问候。只有 `startup` 事件会参与计时。第一次只在本机写时间戳，以后每次新对话都重置时间。间隔达到 3600 秒时，钩子向 AI 提供一次本地动作提示。AI 可以在本地调整 `greeting.js`，再用 `#greet` 打开画布。脚本不读取聊天记录或连接网络。Capybara 的名字、颜色和物种不变。
