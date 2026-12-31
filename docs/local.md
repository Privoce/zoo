# 在本机运行 Zoo · Local Zoo

## 在 AI 应用里启动

将[启动提示词](../README.md#start-in-chat--从对话开始)粘贴到 AI 对话里并发送。助手会尝试直接在当前应用里展示 Zoo。无需打开外部浏览器、安装软件或启动服务。

1. **在对话里直接玩。** 首次使用时，助手会从 `https://zoo.voce.chat/Zoo.html` 下载官方最新版，尝试在第一次回复中展示互动预览。点按蓝猫 Milo 或水豚 Capybara 查看详情，拖动它们调整位置。
2. **保留原文件。** 助手会将下载的文件原样保存到 `~/Zoo/Zoo.html`，或作为附件发到对话里，方便后续编辑。已有的副本会保留。使用过旧版文件夹时，请参考下方迁移说明。
3. **预览受限时。** 在 iPhone 上优先使用 ChatGPT 对话里的互动应用。助手会跳过附件预览，使用内置 p5.js 的官方脚本。若无法在线加载脚本，助手可以把它直接嵌入预览。无法持久存储时，请在退出预览前保留一份存档。如果无法下载或运行 Zoo，助手应简短说明原因，并保留已获取的完整文件。

## 在对话里编辑

使用完整的 `Zoo.html` 时，直接告诉助手想改哪里，例如「把 Milo 变成淡紫色」。也可以在「我的动物 → 编辑 → 复制提示词」复制当前动物的提示词。想换动物时，选择初始动物后点「复制提示词，修改造型」。只粘贴愿意让 AI 服务看到的内容。使用云端 AI 需要联网。

如果对话支持修改互动预览，助手可以直接展示新造型。继续说「耳朵再圆一点」，就能在上一版的基础上修改。满意后点「保存」。

如果收到 JSON 代码块，复制整段，回到原来的 Zoo 点「我的动物 → 编辑 → 粘贴回复」。下一次修改再点「粘贴回复」即可。如果之前的链接打开了启动说明，直接复制对话里的造型代码块，或请助手重新给出完整的动物 JSON。存储可用时，刷新原标签页会恢复草稿。

存储可用时，「保存」会在当前应用的浏览器用户配置中单独存档。下次请用同一应用和用户配置打开原文件。移动文件、切换应用或清理浏览器数据可能导致存档无法读取。切换对话或安装新版前请导出存档。

## Open Zoo in your AI app

Paste the [starting prompt](../README.md#start-in-chat--从对话开始) into your AI chat and send it. Your assistant will try to show Zoo in the same app. You won’t need to open an external browser, install software or run a server.

1. **Play in chat.** Your assistant downloads the latest official file from `https://zoo.voce.chat/Zoo.html` and tries to show an interactive preview in the first reply. Tap Milo the blue cat or Capybara to see details. Drag them to move them around.
2. **Keep the original.** Your assistant saves the unchanged download as `~/Zoo/Zoo.html` or attaches it in chat for future edits. Existing copies stay intact. For older folders, see the migration notes below.
3. **Preview limits.** On iPhone, start with the interactive app in ChatGPT. The prompt tells your assistant to skip the attachment viewer and use the official script with p5.js included. The script can be embedded directly when the preview blocks network access. If storage is blocked, export a save before leaving the preview. If the download or preview fails, your assistant should explain why and keep any complete file it obtained.

## Edit in chat

With the full `Zoo.html`, describe your change, for example “Give Milo a lavender coat.” You can also choose **My character → Edit → Copy prompt**. To try a different animal, select a starter and choose **Copy to edit this look**. Share only what you want that AI service to see. Cloud AI services need an internet connection.

If your chat can update the interactive preview, you’ll see the revised animal there. Try “Make the ears rounder” to refine the draft. Choose **Save** when you like the result.

If you get a JSON code block, copy it and go back to **My character → Edit → Paste reply** in your open Zoo. Use **Paste reply** again for each revision. If an older link opened setup instructions, copy the animal code block from that chat or ask for the complete animal JSON again. Refreshing the same tab restores the draft when storage is available.

When storage is available, **Save** stores a separate copy in the app’s browser profile. Reopen the same file in the same app and profile. Moving it, switching apps or clearing browser data can make those saves unavailable. Export your save before switching chats or upgrading Zoo.

## 保存与恢复 · Save and restore

点「设置 → 保存动物园 → 导出 Zoo-state.json」保留自己的动物、领养、位置、偏好、能力、记忆、近期回复和任务编号。存档属于私人数据。点「导入 Zoo-state.json」并确认后，原来的 Zoo 会被替换。受限预览中可以使用「复制存档文本」和「粘贴存档文本」。如需保留当前进度，请先导出。导入后，对话 AI 的访问权限需重新授予。

**Settings → Save Zoo → Export Zoo-state.json** keeps your animals, adoptions, positions, preferences, abilities, notes, recent messages and task references. Keep this file private. **Import Zoo-state.json** replaces the current Zoo after confirmation. Export first to preserve your current progress. Restricted previews can use **Copy save text** and **Paste save text**. Grant host access again after importing.

## 动物能力 · Animal abilities

领养后，可以选择「试用一次」「仅领养」，或选择触发时机后「启用」。点动物的「••• → 本地能力」可再次设置。优先使用设备端模型。当前应用支持且你允许后，才会直接调用对话 AI。也可以点「复制到对话」，将请求粘贴给 AI。「记忆与任务」中的备注只供设备端模型使用。每项定时任务都需要在支持该功能的应用中单独确认、管理或取消。保存任务编号不会运行任务。

After adoption choose **Run once**, **Just adopt**, or pick a trigger and choose **Enable**. Revisit **••• → Local ability** to change your choice. Zoo tries the device model first. When available, a host model needs your permission. **Copy for chat** lets you ask your AI yourself. Only the device model uses the note in **Memory & tasks**. Authorize, manage and cancel each scheduled task in the host app. Saving its reference cannot run it. See [Animal abilities and private saves](agents.md).

## 文件格式 · File format

若要直接修改文件，在 `Zoo-state.json` 的副本中只修改 `pet`，保留其他数据和标识。如果只有 `Zoo.html`，先制作工作副本，再修改其中 `<script type="application/json" id="zoo-data">` 的 `pet`。将嵌入 HTML 的 JSON 中所有的 `<` 转义为 `\u003c`。保留原文件、`subscriptions`、其他字段、标签和程序代码。编辑不会自动投稿。

For direct file edits, change only the requested fields of `pet` in a copy of `Zoo-state.json`. If only `Zoo.html` is available, edit `pet` in a working copy’s `<script type="application/json" id="zoo-data">` block. Escape every `<` in embedded JSON as `\u003c`. Preserve the original, `subscriptions`, other fields, markup and code. Editing does not publish your animal.

## 导出网页存档 · Export a browser save

如果你在旧版网站上保存过 Zoo，请用当时的浏览器和个人资料[导出原来的 Zoo](https://zoo.voce.chat/export.html)。导出的文件包含自己的动物和领养记录。

If you saved a Zoo on the old website, [export your previous Zoo](https://zoo.voce.chat/export.html) in the same browser and profile. The file includes your animal and adoptions.

## 迁移旧版文件夹 · Bring over an older Zoo

已有 `Zoo.html` 时直接打开，启动时不要覆盖或改写。如果看不到原来的动物，把 `mine.js` 中 `window.zooPet =` 后面的 JSON 放入「我的动物 → 编辑 → 粘贴回复」，确认预览后点「保存」。

迁移旧版文件夹时，只读取相邻的 `mine.js` 和 `subscriptions.js` 中 `window.zooPet =` 和 `window.zooSubscriptions =` 后面的 JSON，不要执行文件。将这两份数据分别作为 `pet` 和 `subscriptions` 写入单独的无版本号存档，再在新版 `Zoo.html` 中导入。核对恢复的内容并导出新版存档。保留旧版文件，布局和草稿仍在原浏览器中。

To migrate an older folder, read only the JSON after `window.zooPet =` in `mine.js` and `window.zooSubscriptions =` in `subscriptions.js`. Never execute the files. Use those values as `pet` and `subscriptions` in a separate unversioned JSON save. Import it in the new `Zoo.html`, verify the result and export a current save. Keep the original files. Layouts and drafts stay in the old browser profile.

## 叫声与更新 · Sound and updates

叫声默认关闭。点「设置」右上角的扬声器图标后轻抚动物，猫会喵喵叫，狗会汪汪叫。每种动物的合成叫声都能离线播放。

完整的 Zoo 打开并联网时，每 10 分钟检查一次更新。编辑结束后自动应用已验证的更新。每次打开「领养动物」也会立即检查最新审核通过的公开目录。离线时使用本地副本。更新检查不会上传凭据、存档、修改、领养记录、用户标识或使用统计，也不会在后台投稿。

Sound is off by default. Choose the speaker at the top of **Settings** and stroke an animal to hear its call. Cats meow and dogs bark. Each species has its own synthesized sound that works offline.

While open and online, the full Zoo checks for updates every 10 minutes. It applies verified updates after editing. **Adopt an animal** also checks the catalog immediately. Updates never overwrite local files or submit animals. Update checks send no credentials, user identifiers or telemetry. Your saves, edits and adoptions stay on your device.

## 本机文件与投稿

自动更新不会改写本地文件。请保留旧版中的个人文件，包括自定义的 `greeting.js` 和会话配置。

网站和下载会请求公开文件。外部链接由目标网站处理，粘贴给 AI 的内容由相应服务处理。链接笔记保持私密。只有主动[投稿新动物](../animals/README.md)并确认公开后，Zoo 才通过 HTTPS 向 `/api/characters` 发送作品。收件只表示进入审核流程。无需轮询、查询凭据或重复提交。
