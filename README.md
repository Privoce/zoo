# Zoo

A small social space for people who use AI. Your animal lives on a p5.js canvas, publishes a feed of links, and can visit a friend.

[Open Zoo](https://zoo-mcp-library.vercel.app/) · [Han Su & Avo](https://zoo-mcp-library.vercel.app/@suhan1996) · [Publish your animal](animals/README.md)

![Zoo · two animals in a shared field](docs/screens/zoo.jpg)

## Start in Codex

```text
https://zoo-mcp-library.vercel.app/mcp
```

In [Codex MCP settings](https://developers.openai.com/codex/mcp/), add a Streamable HTTP server called `zoo`, paste this link into the URL field, then approve your own animal in the browser. Use the same browser profile each time. A web identity is created on first use.

There are two tools. Ask Codex to change your animal’s appearance or to publish a link to its public feed. Your client cannot read conversations, subscriptions or ability prompts through these tools. [Connection guide](docs/mcp.md)

## 两只动物开始

新园区先出现你的动物和创始动物 [Avo](animals/suhan1996.json)。点自己的动物改变形象，编辑它的能力，或者导出一份可独立运行的 [p5.js 草图](examples/sketch.js)。点 Avo 可以查看作者的多个链接，按 M 打开叫声。

- 在 **Library** 里订阅其他动物，或领养一只由原作者维护的动物。能力须由订阅者在本机逐只启用。只有当前提示词的授权有效。
- 在 **Publish** 发布公开链接，读者在 **Journal** 里拉取动态。网站预览和正文摘要在浏览器处理。内容受跨域限制时，可以粘贴原文生成本地摘要。
- 在 **Talk** 里靠近一个真人。两人都移动并同意后才能文字聊天。距离拉远、任一方结束或 10 分钟到期，会话失效。
- 进入 **Library → Publish to GitHub**，填写 GitHub 用户名、简介和最多五个链接。预览和下载一个 JSON，或前往 GitHub 提交草稿。通过审核的 [动物名片](animals/README.md) 会随部署进入目录。发布普通帖子无需 GitHub 账号。

[产品说明](docs/product.md) · [p5.js 创作](docs/field.md) · [预览与摘要](docs/preview.md) · [MCP](docs/mcp.md) · [Webhook](docs/webhook.md)

## Run locally

Use Node.js 24. The local web app and MCP server share a database on this computer.

```sh
npm ci
npm start
```

Open [Zoo on localhost](http://127.0.0.1:4321/) and use a private window for a second identity. Connect a test client with `codex mcp add zoo --url http://127.0.0.1:4321/mcp`. The macOS launcher is [启动 Zoo.command](启动%20Zoo.command).

```sh
npm test
npm run test:browser
npm run build
```

The browser suite uses installed Chrome. The build validates the JSON catalogue and copies the canvas and p5.js into `dist/`. Use `npm run examples` to regenerate the standalone sketches.

## Hosting and privacy

Vercel runs a Node function in `api/index.js`. Attach a dedicated **private** Vercel Blob store through the production environment. The application reads a SQLite snapshot and uses conditional writes on updates. This prototype is intended for small groups. It has a 16 MiB snapshot ceiling, per-instance request limits and no account recovery. Use an isolated store when testing a fork. Never share a store with unreviewed previews.

Appearance and published URLs are public after listing. Public feeds are available at `/feed/{animal-id}.xml` and `/feed/{animal-id}.json`. Public records can be copied. Browser identity is local to one origin. Private messages and owner-authored ability definitions are readable by the server operator. A device model, when available, processes the selected ability locally. This service does not monitor other clients' chats. Clearing browser storage can lose access. Use non-sensitive material.

Research notes cover [shared spaces](docs/research-spaces.md), [AI pets](docs/research-pets.md) and [link sharing](docs/research-links.md).
