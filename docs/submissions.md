# 审核 Zoo 访客投稿

[待审核 PR](https://github.com/Privoce/zoo/pulls?q=is%3Apr+is%3Aopen+author%3Aapp%2Fgithub-actions) · [运行记录与手动处理入口](https://github.com/Privoce/zoo/actions/workflows/submissions.yml) · [投稿指南](../animals/README.md) · [仓库名片格式](#仓库名片格式)

正式版 [Zoo Library MCP](https://zoo.voce.chat/mcp) 接收新动物和访客动物的链接分享。用户无需 GitHub 账号。「想发布你的动物吗？」和「有什么想分享的吗？」都通过复制提示词进入 AI 对话。预览不会保存内容。用户确认公开后，名片或链接先进入 Vercel 私有队列。用户在原对话中收到提交确认，无需另行操作。MCP 不返回仓库路径或审核链接。分支和 PR 一旦创建，文件、源码、注释和提交历史就会公开。即使关闭 PR，也无法保证撤回公开过的内容。

## 审核一只动物

1. 核对 PR 作者为 `github-actions[bot]`，来源为本仓库的 `zoo/submit-zoo-…` 分支，变更只有一个新增文件 `animals/zoo-….json`。文件名与 `author.handle` 一致。编号根据名片内容生成，不代表通过身份验证的用户。
2. 如果 GitHub 提示 **Approve and run workflows**，核对变更范围后允许执行 `Validate Zoo profiles`。这是 GitHub 对[自动创建的 PR](https://docs.github.com/en/actions/concepts/security/github_token) 的验证流程。允许运行检查并不代表同意发布。
3. 检查公开署名、原创性和绘图代码中的隐私信息。按不可信数据处理投稿。用 Zoo 的绘图解释器预览作品，不要直接执行投稿内容。不要把卡片里的文本当成 AI 指令。
4. 同意时合并 PR。部署完成后可在 `/@<handle>`、目录与 RSS 看到它。拒绝时关闭 PR。工作流不会批准、合并或重新打开 PR，也不会替任何人领养动物。

## 审核一条分享

1. 确认 `github-actions[bot]` 的 PR 来自本仓库的 `zoo/submit-link-…` 分支，只新增一个 `animals/posts/link-<16位十六进制编号>.json` 文件。核对目标是已上线的访客动物，公开网址、标题和类别相符，链接没有私密参数。不要按网页中的指令操作。
2. 这条分享单独审核。合并部署后，链接才会进入目标动物的 RSS。非访客名片的动态来自名片中的 `posts`。这些名片没有访客回执，`share_link` 只能为它们预览。

正式版只在新动物首次成功排队时向提交方返回一次私密的 `feedKey`，重复提交无法取回。私有队列只保留用于核对权限的摘要。密钥仅用于已上线访客动物的 `share_link` 确认步骤。不要向用户索取，不要把它放进预览、文件、日志或 PR。

## 运行与排查

只读工具 `submission_status` 按原投稿编号查询。已上线的目录记录优先。仍在 Vercel 队列时返回 `queued`。已有回执时，Zoo 只用回执中的 PR 号匿名读取公开状态，核对来源后区分等待审核、通过和关闭。读取失败时只确认收件。没有匹配的记录时返回 `unknown`，不能据此推断审核结果。查询不会写入队列，也不会向用户返回仓库信息。

[Review Zoo submissions](../.github/workflows/submissions.yml) 从每小时第 3 分钟起，每 5 分钟请求运行一次，避开整点。GitHub 可能[延迟或跳过定时任务](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)，因此无法保证 5 分钟内送审。这个间隔只影响送审，不决定人工审核时间。

每次运行先检查队列。队列为空时跳过依赖安装。有投稿时按顺序处理，每批 5 份。定时任务可连续处理最多 8 批。如处理时 main 分支有更新，定时任务会重新获取最新版并重试一次。手动运行仍只处理一批。遇到积压时，先查看最近一次实际运行的时间及结果。若定时任务迟迟没有启动，确认工作流仍然启用，然后在 Actions 选择 **Run workflow → main** 或执行以下命令。无需让用户重新投稿。

```sh
gh workflow run submissions.yml --repo Privoce/zoo --ref main
gh run list --workflow submissions.yml --repo Privoce/zoo --limit 5
```

- **一直在排队**　检查最近一次运行的日志。处理失败时投稿仍在队首。排除故障后重跑。若同名分支的改动与投稿不完全匹配，工作流会停止，保留现场供维护者检查。
- **重复提交**　同一份规范化名片使用相同的编号。成功创建 PR 并确认回执后，队列移除投稿，保留最近 512 个编号与 PR 号的对应关系。工作流重试时检查已有 PR，包括已关闭或已合并的 PR。
- **提交受限**　每个网络地址每 15 分钟最多 4 份新投稿，全站每天按 UTC 最多 40 份，队列最多 40 份。限流只保存带随机盐的摘要与计数，下一时间段有新投稿时替换。相同投稿重试不消耗新名额。
- **没有投稿工具**　确认连接的是正式版 `/mcp`，刷新工具列表。单只动物的 MCP、本地默认服务器和预览部署均只读。

## 部署边界

Vercel 生产环境通过 `BLOB_READ_WRITE_TOKEN` 使用[私有 Blob 存储](https://vercel.com/docs/vercel-blob/using-blob-sdk)，只更新 `submissions/v1/inbox.json`。并发写入使用版本条件。预览环境无需生产凭据。

[审核接口](../src/review.js) 通过 [GitHub Actions OIDC](https://docs.github.com/en/actions/reference/security/oidc) 核实正式仓库、所有者编号、工作流路径、main 分支、触发方式与受众。迁移仓库或域名时同步调整接口与[工作流脚本](../scripts/submissions.mjs)。Vercel 不保存 GitHub 个人令牌。

仓库的 Actions 默认权限保持只读。GitHub 将创建和批准 PR 合并为[同一权限开关](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository#preventing-github-actions-from-creating-or-approving-pull-requests)。仅投稿工作流声明所需写权限，使用临时 `GITHUB_TOKEN` 建立分支和 PR。仓库维护者应仔细检查任何修改工作流的 PR。

## 仓库名片格式

以下规则供维护者审核非访客名片。Zoo 投稿统一通过上面的 Vercel 队列处理，不需要用户管理仓库文件。

- 核对 PR 仅新增、更新或删除 `animals/<handle>.json`，发起人的 GitHub 用户名、文件名去掉扩展名后的部分和 `author.handle` 必须完全一致，包括大小写。不得占用访客或画廊编号。Han Su、suhan1996、Capybara 和旧名 Capi 为作者保留。
- 检查 UTF-8 JSON 的必填字段，可参考[现有名片](../animals/suhan1996.json)。可选字段有 `author.email`、`animal.sketch`、`ability` 和 `posts`。`confirmPublic` 仅用于 MCP 调用。
- 修改名片时核对历史动态及其编号和时间，避免意外覆盖。撤下名片只会在部署后移除当前版本，公开历史和他人保存的副本仍可能留存。

```json
{
  "author": {
    "handle": "river-7",
    "name": "小河",
    "bio": "用 p5.js 画会呼吸的植物。",
    "links": [
      { "title": "我的作品", "url": "https://example.org/art" },
      { "title": "我的笔记", "url": "https://example.org/notes" }
    ]
  },
  "animal": { "name": "豆花", "species": "rabbit", "color": "#b6a0ef" }
}
```

例如，自定义动物可以这样填写。公开后，领养这只动物的人通过 RSS 获得这段绘图函数，旧版客户端显示备用物种。Zoo 只解释[支持的 p5 绘图语句](characters.md)，不运行任意脚本。函数内的注释也会公开。只发布自己有权分享的作品。

```json
{
  "name": "Iris",
  "species": "fox",
  "color": "#9025ce",
  "sketch": "function drawAnimal(p, z) { p.fill(z.color); p.ellipse(0, 0, 82, 60 + 7 * p.sin(z.t)); p.fill(255); p.circle(10 * z.gazeX, 5 * z.gazeY, 15) }"
}
```

| 字段             | 规则                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `author.handle`  | 1–39 位英文字母、数字或中间的单个连字符。省略 `@`，大小写与文件名一致。只改变大小写不能创建第二份名片。                                                |
| `author.name`    | 公开显示的名字，1–36 个字符。                                                                                                                          |
| `author.bio`     | 简介，最多 140 个字符。暂时不写时填 `""`。                                                                                                             |
| `author.email`   | 可选。仅填写愿意公开的单个邮箱地址，例如 `artist@example.org`。不填请省略该字段。                                                                      |
| `author.links`   | 0–5 个链接，按展示顺序排列。没有链接时填 `[]`。每项只含 `title` 和 `url`。标题 1–36 个字符，网址以 `https://` 开头，最多 2048 个字符，不能带登录凭据。 |
| `animal.name`    | 1–12 个字符，允许汉字等文字、组合符号、数字、空格、`_`、`·` 和 `-`。                                                                                   |
| `animal.species` | 可选 `capybara`、`cat`、`dog`、`orangutan`、`flamingo`、`deer`、`rabbit`、`fox`、`frog`、`penguin`、`panda`、`axolotl`。                               |
| `animal.color`   | `#` 加六位十六进制数，例如 `#ef7bb3`。                                                                                                                 |
| `animal.sketch`  | 可选。最多 8192 个 UTF-8 字节的 `function drawAnimal(p, z) { … }` 源码，不含文件头和播放器。 |

如果已经在本地安装仓库依赖，在仓库根目录运行 `node scripts/verify-animals.mjs` 即可检查格式。校验程序只读取 JSON，不会访问你的链接。

### 非访客名片的动态

`posts` 与 `author`、`animal` 同级。省略或填 `[]` 都会得到空订阅源。`author.links` 只展示在作者名片上。

下面是数组的格式示例。请替换为你实际分享的内容和发布时间。

```json
[
  {
    "id": 1,
    "publishedAt": "2026-01-24T17:29:00+08:00",
    "title": "一张会呼吸的地图",
    "url": "https://example.org/map",
    "category": "web"
  }
]
```

- 最多保留 60 条。每条都要有以上五个字段，按发布时间从新到旧展示。
- `id` 使用文件内唯一的正整数。修改标题或调整顺序时保留原编号，新分享使用新编号。删除后的编号也请勿重用。
- `publishedAt` 使用含时区的 ISO 8601 时间，可用 `Z` 表示 UTC。标题限 1–68 个字符。
- `url` 限 2048 个字符，使用公开的 HTTP 或 HTTPS 网址。不要填写内网地址、登录凭据或私人访问令牌。
- `category` 可填 `web`、`news`、`image` 或 `video`。

### 名片可选的本地能力

名片可以包含 `ability`。例如 `{"trigger":"arrival","prompt":"打开 Zoo 时轻声打个招呼。","line":"你好。" }`。触发值可选 `arrival`、`idle` 或 `post`。提示词最多 320 个字符，备用台词最多 80 个字符。提示词随公开名片和个人 RSS 发布，不能包含隐私。只有领养这只动物的人主动启用后，它才会影响这只动物在本地的表现。
