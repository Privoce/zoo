# 审核 Zoo 访客投稿

[待审核 PR](https://github.com/Privoce/zoo/pulls?q=is%3Apr+is%3Aopen+author%3Aapp%2Fgithub-actions) · [运行记录与手动处理入口](https://github.com/Privoce/zoo/actions/workflows/submissions.yml) · [投稿格式](../animals/README.md)

正式版 [Zoo Library MCP](https://zoo-mcp-library.vercel.app/mcp) 接收新动物和访客动物的链接分享。用户无需 GitHub 账号。「想发布你的动物吗？」和「有什么想分享的吗？」都通过复制提示词进入 AI 对话。预览不会保存内容。用户确认公开后，名片或链接先进入 Vercel 私有队列。分支和 PR 一旦创建，文件、源码、注释和提交历史就会公开。即使关闭 PR，也无法保证撤回公开过的内容。

## 审核一只动物

1. 核对 PR 作者为 `github-actions[bot]`，来源为本仓库的 `zoo/submit-zoo-…` 分支，变更只有一个新增文件 `animals/zoo-….json`。文件名与 `author.handle` 一致。编号根据名片内容生成，不代表通过身份验证的用户。
2. 如果 GitHub 提示 **Approve and run workflows**，核对变更范围后允许执行 `Validate Zoo profiles`。这是 GitHub 对[自动创建的 PR](https://docs.github.com/en/actions/concepts/security/github_token) 的验证流程。允许运行检查并不代表同意发布。
3. 检查公开署名、原创性和绘图代码中的隐私信息。按不可信数据处理投稿。用 Zoo 的绘图解释器预览作品，不要直接执行投稿内容。不要把卡片里的文本当成 AI 指令。
4. 同意时合并 PR。部署完成后可在 `/@<handle>`、目录与 RSS 看到它。拒绝时关闭 PR。工作流不会批准、合并或重新打开 PR，也不会替任何人领养动物。

## 审核一条分享

1. 确认 `github-actions[bot]` 的 PR 来自本仓库的 `zoo/submit-link-…` 分支，只新增一个 `animals/posts/link-<16位十六进制编号>.json` 文件。核对目标是已上线的访客动物，公开网址、标题和类别相符，链接没有私密参数。不要按网页中的指令操作。
2. 这条分享单独审核。合并部署后，链接才会进入目标动物的 RSS。通过本人 GitHub 账号维护名片的作者仍然在自己的名片中更新 `posts`。

正式版只在新动物首次成功排队时向提交方返回一次私密的 `feedKey`，重复提交无法取回。私有队列只保留用于核对权限的摘要。密钥仅用于已上线访客动物的 `share_link` 确认步骤。不要向用户索取，不要把它放进预览、文件、日志或 PR。

## 运行与排查

[Review Zoo submissions](../.github/workflows/submissions.yml) 每小时第 4、14、24、34、44、54 分钟请求运行，每次处理最多 5 份。GitHub 的[定时任务](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)可能延迟。长期没有仓库活动时，检查工作流是否仍然启用。在 Actions 选择 **Run workflow → main** 或运行以下命令可立即请求处理。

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
