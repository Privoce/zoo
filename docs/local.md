# 在本机运行 Zoo · Local Zoo

## 在 AI 应用里启动

将[启动提示词](../README.md#start-in-chat--从对话开始)粘贴到当前 AI 应用。目标是获得一份可编辑的 `Zoo.html`。无需安装软件或保持后台程序运行。助手应在应用内预览，不要打开外部浏览器、发网站链接或让你获取或粘贴 Markdown。

1. **能访问本机文件。** 在 Codex、Cursor、Claude Code 等应用中，助手会直接打开已知 Zoo 文件夹里的 `Zoo.html` 或 `~/Zoo/Zoo.html`。文件不存在时才从 `https://zoo.voce.chat/Zoo.html` 获取完整文件并存入专用文件夹。使用过旧版文件夹时，首次打开新文件前请参考下方迁移说明。
2. **只能生成文件。** 在 iPhone、Android 或桌面版 ChatGPT（含免费版）等应用中，如果当前对话能获取并生成文件，助手可以把完整的 `Zoo.html` 作为附件交给你，并在支持时直接预览。请保留最新附件。对话中的附件不会自动保存到设备上。
3. **临时预览。** 无法提供完整文件时，支持 HTML 预览的对话可以显示简易离线版本。看到「预览」按钮时点它。它无需联网，只能修改猫的名字和颜色，关闭后可能丢失。文件和预览都不可用时，助手会说明限制。

## 在对话里编辑

使用完整的 `Zoo.html` 时，直接告诉助手想改哪里，例如「把 Milo 变成淡紫色」。也可以在「我的动物 → 编辑 → 复制提示词」复制当前动物的提示词。想换动物时，选择初始动物后点「复制提示词，修改造型」。只粘贴愿意让 AI 服务看到的内容。使用云端 AI 需要联网。

助手可以直接修改文件中的动物数据，在应用内刷新原文件，或返回修改后的附件。只想预览时，或对话不能修改文件时，把 JSON 回复放进「粘贴回复」，如有「预览」按钮就点它。存储可用时，刷新原标签页会恢复草稿。

「保存」会在当前应用的浏览器用户配置中单独存档。下次请用同一应用和用户配置打开原文件。移动文件、切换应用或清理浏览器数据可能导致存档无法读取。助手直接修改文件中的动物后，刷新即可看到改动。

## Open Zoo in your AI app

Paste the [starting prompt](../README.md#start-in-chat--从对话开始) into your AI chat to get one editable `Zoo.html`. Nothing needs to keep running after you close the chat or restart your computer. Your assistant should stay in the app, without launching another browser, sending a website link or asking you to retrieve or paste Markdown.

1. **Device access.** In Codex, Cursor, Claude Code or an app with access to your computer, your assistant opens the existing file in your known Zoo folder or `~/Zoo/Zoo.html`. Only if missing, it fetches the complete file from `https://zoo.voce.chat/Zoo.html` into that folder. For older Zoo folders, see the migration notes below before opening a new download.
2. **File tools only.** In ChatGPT on iPhone, Android or desktop (including Free), a chat with access to file and download tools can provide the complete standalone `Zoo.html` as an attachment and preview it in the app when supported. Keep the latest attachment. A chat attachment doesn’t automatically save to your device.
3. **Temporary preview.** If your chat can’t provide the full file, choose **Preview** when available to see a small offline version. It works without network access and lets you change only the cat’s name and color. If the chat can’t provide a file or interactive preview, your assistant should explain the limitation.

## Edit in chat

With the full `Zoo.html`, describe your change, for example “Give Milo a lavender coat.” You can also choose **My character → Edit → Copy prompt**. To try a different animal, select a starter and choose **Copy to edit this look**. Share only what you want that AI service to see. Cloud AI services need an internet connection.

Your assistant can edit the animal directly in your file and reload it in the same app, or return a revised attachment. For a preview-only request or a chat without file tools, use **Paste reply** to enter the JSON and choose **Preview** when shown. Refreshing that tab restores the draft when storage is available.

**Save** stores a separate copy in the app’s browser profile. Reopen the same file in the same app and profile. Moving it, switching apps or clearing browser data can make those saves unavailable. Reloading picks up the assistant’s direct changes to the animal in the file.

## 文件格式 · File format

在文件开头附近找到 `<script type="application/json" id="zoo-data">`。用户要求修改造型时，只按要求修改其中 JSON 的 `pet`，保留 `subscriptions`、其他字段、标签和程序代码。将 JSON 中所有的 `<` 转义为 `\u003c`。编辑不会自动投稿。

Near the top of `Zoo.html`, the `<script type="application/json" id="zoo-data">` block contains plain JSON. For a requested appearance edit, change only the relevant fields in `pet`. Keep `subscriptions`, all other data, markup and code intact. Escape every `<` in the JSON as `\u003c`. Editing does not publish your animal.

## 导出网页存档 · Export a browser save

如果你在旧版网站上保存过 Zoo，请用当时的浏览器和个人资料[导出原来的 Zoo](https://zoo.voce.chat/export.html)。导出的文件包含自己的动物和领养记录。

If you saved a Zoo on the old website, [export your previous Zoo](https://zoo.voce.chat/export.html) in the same browser and profile. The file includes your animal and adoptions.

## 迁移旧版文件夹 · Bring over an older Zoo

已有 `Zoo.html` 时直接打开，启动时不要覆盖或改写。如果看不到原来的动物，把 `mine.js` 中 `window.zooPet =` 后面的 JSON 放入「我的动物 → 编辑 → 粘贴回复」，确认预览后点「保存」。

仅在旧版文件夹里首次打开新下载的文件前，助手可以同时迁移动物和领养记录。布局和草稿留在原浏览器中。

1. 在新文件旁的 `mine.js` 和 `subscriptions.js` 中，分别只读取 `window.zooPet =` 和 `window.zooSubscriptions =` 后面的 JSON。不要执行文件。缺少文件、数据无效或标签不匹配时，保留原文件并说明无法迁移。
2. 将两份数据分别写入新文件 `zoo-data` 中的 `pet` 和 `subscriptions`。按上文说明转义 JSON。保留其他内容。
3. 在应用内打开新文件，核对动物和领养记录。不要上传或分享含有个人数据的文件。旧版文件留在原处。

Open an existing `Zoo.html` unchanged during setup. If the original animal is missing, use **My character → Edit → Paste reply** with only the JSON after `window.zooPet =` in `mine.js`. Check the preview and choose **Save**.

Only before opening a **new download** in an older Zoo folder, your assistant can bring over the saved animal and adoptions. Layouts and drafts stay in the original browser.

1. Read only the JSON after `window.zooPet =` in the adjacent `mine.js` and `window.zooSubscriptions =` in `subscriptions.js`. Never execute either file. If a file is missing, the data is invalid or the expected tag is absent, leave the files alone and report that migration was skipped.
2. Put the two values in `pet` and `subscriptions` respectively in the new file’s `zoo-data` block. Escape the JSON as described above. Preserve the rest of the file.
3. Open the new file in the app and check the animal and adoptions. Keep the file private because it now contains personal data. Preserve the original folder files.

## 叫声与更新 · Sound and updates

叫声默认关闭。点「设置」右上角的扬声器图标后轻抚动物，猫会喵喵叫，狗会汪汪叫。每种动物的合成叫声都能离线播放。

完整的 Zoo 打开并联网时，每 10 分钟检查一次更新。编辑结束后自动应用已验证的更新。每次打开「领养动物」也会立即检查最新审核通过的公开目录。离线时使用本地副本。更新检查不会上传凭据、存档、修改、领养记录、用户标识或使用统计，也不会在后台投稿。

Sound is off by default. Choose the speaker at the top of **Settings** and stroke an animal to hear its call. Cats meow and dogs bark. Each species has its own synthesized sound that works offline.

While open and online, the full Zoo checks for updates every 10 minutes. It applies verified updates after editing. **Adopt an animal** also checks the catalog immediately. Updates never overwrite local files or submit animals. Update checks send no credentials, user identifiers or telemetry. Your saves, edits and adoptions stay on your device.

## 本机文件与投稿

自动更新不会改写本地文件。请保留旧版中的个人文件，包括自定义的 `greeting.js` 和会话配置。

网站和下载会请求公开文件。外部链接由目标网站处理，粘贴给 AI 的内容由相应服务处理。链接笔记保持私密。只有主动[投稿新动物](../animals/README.md)并确认公开后，Zoo 才通过 HTTPS 向 `/api/characters` 发送作品。收件只表示进入审核流程。无需轮询、查询凭据或重复提交。
