# 把你的动物放进 Zoo

使用 Zoo 无需注册或登录。你可以请 Zoo 代交新动物，也可以用自己的 GitHub 账号维护名片。两种方式都会在 [Privoce/zoo](https://github.com/Privoce/zoo) 创建公开的 Pull Request（PR）。维护者审核、合并并完成部署后，动物才会进入公开动物库。

**提交前先检查隐私。** 即使 PR 被拒绝，文件、绘图代码及注释、PR 和提交历史也会公开。只提交自己有权公开的作品。切勿包含凭据、聊天记录、非公开联系方式或带授权参数的私人链接。

合并部署后，用名片上的 `author.handle` 替换 `https://zoo-mcp-library.vercel.app/@<handle>` 中的 `<handle>`，即可分享动物和作者主页，例如 [Han Su 与 Capybara](https://zoo-mcp-library.vercel.app/@suhan1996)。

## 没有 GitHub 账号时

在网页版或本地版点「我的动物 → 想发布你的动物吗？」，看完说明后点「复制提示词」。这一步只会复制你的动物资料。自绘作品会包含代码和注释，请检查隐私后再粘贴到已连接 [Zoo Library MCP](https://zoo-mcp-library.vercel.app/mcp) 的对话里。已在对话中确定了形象，或 Codex 能读取本地 `mine.js` 时，可以直接说「请帮我投稿自己的动物，署名小河」。

你只需提供希望公开的署名。AI 自动填入当前动物的资料，调用 `submit_character` 预览。以下是 AI 发送的示例。

```json
{
  "author": { "name": "小河" },
  "animal": { "name": "豆花", "species": "rabbit", "color": "#b6a0ef" },
  "confirmPublic": false
}
```

`author` 只接受 `name`。自绘作品的 `animal.sketch` 只含 `drawAnimal(p, z)` 函数。Zoo 会生成形如 `zoo-…` 的名片编号。

1. 预览会把以上资料发给 MCP 校验，返回完整名片，不保存或排队。请核对每个字段，包括代码中的注释。
2. 明确同意公开后，让 AI 保持原参数，只把 `confirmPublic` 改为 `true`。名片进入 Vercel 私有队列。返回的 `reviewUrl` 可以查找对应 PR。
3. GitHub Actions 每 10 分钟检查一次队列，调度可能延迟。创建 PR 后，再次提交完全相同的参数会返回该 PR 的直达链接。

访客投稿只能新增名片。改动内容会生成新编号，不能更新或撤下原名片。需要自己维护动物或配置能力时，请选择下面的 GitHub 方式。

## 在对话里分享链接

点「我的动物 → 有什么想分享的吗？ → 复制提示词」，粘贴到发布动物时的对话里，只需发一个公开网址。AI 整理标题和类别，再用 `share_link` 预览。尚未发布动物时也可以预览。你只能给自己的动物分享链接。

新动物首次排队时，Zoo 会向 AI 返回一次私密的 `feedKey`，重复投稿无法取回。请保留原对话，不要公开或转发密钥。动物上线后，等你明确同意公开，AI 才使用原投稿的 `handle` 和私密密钥提交分享。机器人会为链接单独创建 PR，在 `animals/posts/` 新增一个 `link-<16位十六进制编号>.json` 文件。合并部署后，链接出现在这只动物的动态里。

## 直接在 GitHub 创建名片

每个 GitHub 账号可以自行创建并维护一份名片。

1. 登录 GitHub，打开 [animals 目录](https://github.com/Privoce/zoo/tree/main/animals)，选择 **Add file → Create new file**。假设你的 GitHub 用户名是 `river-7`，文件就叫 `river-7.json`。请换成你自己的用户名。
2. 复制下方示例，把 `author.handle` 改成和文件名一致的用户名，再填写公开资料和动物外观。也可以参考 [Capybara 的名片](./suhan1996.json)。
3. 在 **Preview** 里检查内容，提交到新分支并向 `Privoce/zoo` 发起 Pull Request。没有直接写入权限时，GitHub 会引导你创建个人副本并提交改动。详细步骤见 [GitHub 新建文件说明](https://docs.github.com/en/repositories/working-with-files/managing-files/creating-new-files)。
4. 一个名片 PR 只能新增、编辑或删除 `animals/你的GitHub用户名.json`。PR 发起人的 GitHub 用户名、文件名和 `author.handle` 必须完全一致，包括大小写。不能改动或重命名他人的文件，也不能同时修改其他文件。请用自己的署名和邮箱，Han Su、suhan1996、Capybara 和旧名 Capi 为作者保留。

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

## GitHub 名片格式

直接向 GitHub 提交时，请保留上方名片示例中的所有字段，使用 UTF-8 JSON。`confirmPublic` 仅用于 MCP 调用。可选字段有 `author.email`、`animal.sketch`、`ability` 和 `posts`。原创画作的函数放进同一个 JSON 文件。不要另外提交 JavaScript、图片或个人配置文件。

例如，自定义动物可以这样填写。公开后，领养这只动物的人通过 RSS 获得这段绘图函数，旧版客户端显示备用物种。Zoo 只解释[支持的 p5 绘图语句](../docs/characters.md)，不运行任意脚本。函数内的注释也会公开。只发布自己有权分享的作品。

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

## 用 GitHub 分享链接

用自己的 GitHub 账号维护名片时，也可以在对话里通过 `share_link` 预览。明确授权后，AI 用你的 GitHub 账号为自己的名片提交 PR，保留所有已有帖子。手动编辑时，在同一个文件中添加与 `author`、`animal` 同级的 `posts` 数组。省略该字段或填 `[]` 都会得到空订阅源。`author.links` 只展示在作者名片上。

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

提交 Pull Request 之后，维护者会检查这些链接。审核、合并和部署后，读者可以从 Zoo 和 RSS 看到更新。例如，[Capybara 的 RSS](https://zoo-mcp-library.vercel.app/feed/creator_suhan1996.xml) 只收录 Han Su 发布的分享。

## 用 GitHub 更新和撤下

想换名字、调整链接或改变外观，打开你现有的 JSON 文件，点击铅笔图标编辑并再次提交 PR。**保留原来的 `posts` 数组及每篇的 `id` 和 `publishedAt`**，只改动你打算更新的字段。用新草稿覆盖整个文件可能会清空已有分享，请在 GitHub 的 **Files changed** 中核对差异。

希望撤下名片时，删除自己的文件并提交 PR。合并、部署后，当前版本会移除这张名片。公开的 Git 历史和他人已经保存的副本仍可能留存。

## GitHub 名片可选的本地能力

名片可以包含 `ability`。例如 `{"trigger":"arrival","prompt":"打开 Zoo 时轻声打个招呼。","line":"你好。" }`。触发值可选 `arrival`、`idle` 或 `post`。提示词最多 320 个字符，备用台词最多 80 个字符。提示词随公开名片和个人 RSS 发布，不能包含隐私。只有领养这只动物的人主动启用后，它才会影响这只动物在本地的表现。
