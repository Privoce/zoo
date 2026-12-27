# 在本机运行 Zoo · Local Zoo

## 在 AI 应用里启动

将[启动提示词](../README.md#start-in-chat--从对话开始)粘贴到 Codex、Cursor、Claude Code 或其他能运行本机命令的 AI 应用。每次复用自己的 Zoo 文件夹。

1. 首次使用时让 AI 下载并检查 [capi.zip](https://zoo.voce.chat/capi/capi.zip)，解压到新建的 `~/Zoo` 或其他空目录，不要覆盖已有文件。下次直接打开原文件夹。
2. 在文件夹里阅读 `AGENTS.md`，用 Node.js 24 运行 `node edit.mjs show` 检查当前动物，然后运行 `node launch.mjs`。启动器会复用或启动这个文件夹的本机服务，无需安装依赖。旧版没有启动器时，运行 `node run.mjs --offline` 并保持进程运行。
3. 优先在 AI 应用内用户可见的浏览器或预览窗口打开实际输出的 `127.0.0.1` 地址，后续修改沿用同一个标签页。如果不支持，AI 应给出可点击的本机链接，不自动启动外部浏览器。端口可能变化。需要停止由启动器管理的服务时，在原文件夹运行 `node launch.mjs --stop`。

## 无法执行本机命令时

不要把远程沙盒的本机地址发给用户。电脑上可以[下载 Zoo.html](https://zoo.voce.chat/Zoo.html) 离线使用。保存文件后在浏览器中打开。手机用户或想玩网页版的用户可以[打开 Zoo](https://zoo.voce.chat/start)。首次打开就能看到小猫 Milo 和水豚 Capybara。换动物时点「设置 → 我的动物 → 选择初始动物」。

文件夹版、单文件版和网页版各自保存。单文件版和网页版使用原浏览器的存档。移动文件、切换浏览器或清理浏览器数据可能导致原来的存档无法读取。

## 在对话里编辑

「我的动物 → 编辑 → 复制提示词」可以修改已有动物。想换动物时，选择初始动物后点「复制提示词，修改造型」。将提示词粘贴到当前 AI 对话里，告诉它想改哪里。只粘贴愿意让 AI 服务看到的内容。使用云端 AI 需要联网。

- **文件夹版**　新建动物时，提示词中的 `node edit.mjs live` 命令通过标准输入接收完整动物 JSON，直接更新已打开的画布。只使用当前本机预览的端口和标识。修改已有动物时，AI 先运行 `node edit.mjs show`，再把变动交给 `node edit.mjs preview`。在同一个标签页打开输出的完整本机预览链接。
- **单文件版和网页版**　修改单文件版动物或新建网页动物时，把回复粘回 Zoo。编辑已保存的网页动物时，支持本机命令的 AI 可以把动物带到本机 Zoo 预览。点「保存」才会替换本机动物，网页版存档保持不变。继续用网页版时，在原标签页打开预览链接。

刷新原标签页会恢复尚未保存的预览。满意后自己点「保存」，关闭预览则放弃草稿。

## Local commands

Use your existing Zoo folder or inspect and extract [capi.zip](https://zoo.voce.chat/capi/capi.zip) into a new `~/Zoo` folder. With Node.js 24, run these commands in the extracted folder. The launcher reuses or starts this folder’s viewer. Leave it running. For older kits without the launcher, use `node run.mjs --offline`.

```sh
node edit.mjs show
node launch.mjs
```

Open the printed address in the AI app’s visible preview. Reuse that tab for edits. If the app lacks a built-in preview, send the exact clickable local link without opening an external browser. Use the actual port for edits. For example, if the viewer printed `http://127.0.0.1:4328/`, run the following command.

```sh
printf '%s' '{"color":"#b6a0ef"}' | node edit.mjs preview http://127.0.0.1:4328/
```

Keep all pending edits in each preview until the user saves. Refreshing that tab restores the draft. Closing the preview discards it. The local guides in `AGENTS.md` and `CLAUDE.md` cover revisions and drawing limits. To stop a managed viewer, use `node launch.mjs --stop`.

## 数据与更新

每次发布都附带同一份公开动物和动态。网页版、单文件版和文件夹版每次打开「领养动物」都会用 HTTPS GET 请求最新审核通过的公开目录。请求不附带凭据、动物标识或个人数据。没有网络时继续使用本地副本。查看动态、领养或移除动物无需向 Zoo 发送个人选择。文件夹版把作品写入 `mine.js`，把领养记录写入 `subscriptions.js`。升级下载包前先备份个人文件，包括自定义的 `greeting.js` 和会话配置。

网站和下载会请求公开文件。外部链接由目标网站处理，粘贴给 AI 的内容由相应服务处理。链接笔记保持私密。只有主动[投稿新动物](../animals/README.md)并确认公开后，Zoo 才通过 HTTPS 向 `/api/characters` 发送作品。收件只表示进入审核流程。无需轮询、查询凭据或重复提交。
