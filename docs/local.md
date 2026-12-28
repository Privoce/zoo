# 在本机运行 Zoo · Local Zoo

## 在 AI 应用里启动

将[启动提示词](../README.md#start-in-chat--从对话开始)粘贴到当前 AI 应用。在 ChatGPT 桌面端（含免费版）无法访问本机文件时，助手可用[启动指南](https://zoo.voce.chat/start.zh.md)中的 HTML 代码块在对话或画布里显示 Zoo。若只看到代码，点「预览」。沙盒获准加载 Zoo 的公开代码后才能互动，否则只显示静态图。预览不会在本机安装软件，存档可能只在本次预览中有效。

如果当前应用不支持预览，助手应先说明限制，等你选择网页版或本机文件后再发链接。手机用户或选择[网页版 Zoo](https://zoo.voce.chat/start)的用户优先用应用内浏览器打开。只有核实后，助手才能说 Zoo 已打开或已保存。

在 Codex、Cursor、Claude Code 等能访问本机的应用中，只使用已知的 Zoo 文件夹或 `~/Zoo`，不要搜索「下载」目录、扫描其他文件夹或覆盖文件。

1. 下载或运行套件前，在用户电脑上执行 `node --version`。只使用已有的 Node.js 24。不要安装或升级任何软件，不要修改运行环境。版本不符、无法执行本机命令或启动失败时，立即转到第 3 步。
2. **已有 Node.js 24。** 复用原文件夹。首次使用时下载并检查 [capi.zip](https://zoo.voce.chat/capi/capi.zip)，解压到新建的专用文件夹，优先用 `~/Zoo`。阅读 `AGENTS.md`，运行 `node edit.mjs show` 检查当前动物，再运行 `node launch.mjs` 复用或启动本机服务。旧版没有启动器时，运行 `node run.mjs --offline` 并保持进程运行。使用实际输出的 `127.0.0.1` 地址，跳过第 3 步。需要停止由启动器管理的服务时，在原文件夹运行 `node launch.mjs --stop`。
3. **单文件版。** 无法访问本机文件时，按上面的对话预览方式操作。否则复用套件里的 `Zoo.html` 或 `~/Zoo/Zoo.html`。没有时直接[下载 Zoo.html](https://zoo.voce.chat/Zoo.html) 到可写的 Zoo 专用文件夹。

支持时在 AI 应用内用户可见的浏览器或预览窗口打开本机文件或地址，后续修改沿用同一个标签页。不要启动外部浏览器或发送远程沙盒的本机地址。

文件夹版、单文件版和网页版各自保存。单文件版和网页版使用原浏览器的存档。移动文件、切换浏览器或清理浏览器数据可能导致原来的存档无法读取。

## 在对话里编辑

「我的动物 → 编辑 → 复制提示词」可以修改已有动物。想换动物时，选择初始动物后点「复制提示词，修改造型」。将提示词粘贴到当前 AI 对话里，告诉它想改哪里。只粘贴愿意让 AI 服务看到的内容。使用云端 AI 需要联网。

- **文件夹版**　新建动物时，提示词中的 `node edit.mjs live` 命令通过标准输入接收完整动物 JSON，直接更新已打开的画布。只使用当前本机预览的端口和标识。修改已有动物时，AI 先运行 `node edit.mjs show`，再把变动交给 `node edit.mjs preview`。在同一个标签页打开输出的完整本机预览链接。
- **单文件版和网页版**　修改单文件版动物或新建网页动物时，把回复粘回 Zoo。编辑已保存的网页动物时，已启动 Node.js 24 本机服务时，AI 可以把动物带到文件夹版 Zoo 预览。点「保存」才会替换本机动物，网页版存档保持不变。继续用网页版时，在原标签页打开预览链接。

刷新原标签页会恢复尚未保存的预览。满意后自己点「保存」，关闭预览则放弃草稿。

## Preview in ChatGPT

If ChatGPT desktop (including Free) can’t access your local files, it can use the HTML block in the [start guide](https://zoo.voce.chat/start.en.md) in chats that support previews or Canvas. Select **Preview** if you see the code and that option is available. The sandbox shows a still picture unless it can load Zoo’s public code. It installs nothing on your computer and may keep saves only for this session.

If a preview is unavailable, your assistant should explain the limitation and ask which alternative you prefer before sending a link or download. On mobile or if you choose [Zoo on the web](https://zoo.voce.chat/start), use the built-in browser when available. Web saves are separate. Your assistant should confirm opening or saving only after verifying it.

## Local commands

Before downloading or running the kit, run `node --version` on the user’s computer. Use only an existing Node.js 24. Never install or upgrade anything or change the environment. Check only the known Zoo folder or `~/Zoo`. Never search Downloads, scan other folders or overwrite files.

If Node.js 24 is unavailable, local commands are impossible or launch fails, immediately reuse the kit’s `Zoo.html` or `~/Zoo/Zoo.html`. If missing, [download Zoo.html](https://zoo.voce.chat/Zoo.html) into a dedicated writable folder. Open it in the in-app preview. Paste JSON edits back into this file. It saves separately.

With Node.js 24, reuse your extracted kit or inspect and extract [capi.zip](https://zoo.voce.chat/capi/capi.zip) into a new `~/Zoo` folder. Run these commands in the folder. Leave the viewer running. Older kits without the launcher use `node run.mjs --offline`.

```sh
node edit.mjs show
node launch.mjs
```

Open the printed address in the AI app’s visible preview. Reuse that tab for edits. Don’t launch an external browser or send a remote sandbox address. Use the actual port for edits. For example, if the viewer printed `http://127.0.0.1:4328/`, run the following command.

```sh
printf '%s' '{"color":"#b6a0ef"}' | node edit.mjs preview http://127.0.0.1:4328/
```

Keep all pending edits in each preview until the user saves. Refreshing that tab restores the draft. Closing the preview discards it. The local guides in `AGENTS.md` and `CLAUDE.md` cover revisions and drawing limits. To stop a managed viewer, use `node launch.mjs --stop`.

## 叫声与更新 · Sound and updates

叫声默认关闭。点「设置」右上角的扬声器图标后轻抚动物，猫会喵喵叫，狗会汪汪叫。每种动物的合成叫声都能离线播放。

Zoo 打开并联网时，每 10 分钟检查一次新版本。发现新版后，Zoo 会在操作结束后自动刷新。本地版会验证并加载新版界面，离线时使用随附版本。各版本都会先验证目录更新再使用。每次打开「领养动物」也会立即检查最新审核通过的公开目录。离线时使用本地副本。更新检查不会上传凭据、存档、修改、领养记录、用户标识或使用统计，也不会在后台投稿。

Sound is off by default. Choose the speaker at the top of **Settings** and stroke an animal to hear its call. Cats meow and dogs bark. Each species has its own synthesized sound that works offline.

While open and online, Zoo checks for a new release every 10 minutes. Zoo applies updates after editing. Local editions verify and load the new interface in the browser. All editions validate catalog updates before using them. **Adopt an animal** also checks the catalog immediately. Updates never overwrite local files or submit animals. Update checks send no credentials, user identifiers or telemetry. Your saves, edits and adoptions stay on your device.

## 本机文件与投稿

更新不会覆盖本地文件。文件夹版把作品写入 `mine.js`，把领养记录写入 `subscriptions.js`。升级下载包前先备份个人文件，包括自定义的 `greeting.js` 和会话配置。

网站和下载会请求公开文件。外部链接由目标网站处理，粘贴给 AI 的内容由相应服务处理。链接笔记保持私密。只有主动[投稿新动物](../animals/README.md)并确认公开后，Zoo 才通过 HTTPS 向 `/api/characters` 发送作品。收件只表示进入审核流程。无需轮询、查询凭据或重复提交。
