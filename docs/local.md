# 在本机运行 Zoo · Local Zoo

## 直接打开

手机或电脑访问 [zoo.voce.chat/start](https://zoo.voce.chat/start)。首次打开就能看到小猫 Milo 和水豚 Capybara。想换一只，在「设置 → 我的动物」里点「选择初始动物」。用同一个浏览器回来就能看到自己的存档。点「设置 → 分享 Zoo」复制入口，也可以选「复制提示词」。邀请里没有存档或本地地址。

电脑离线使用可[下载 Zoo.html](https://zoo.voce.chat/Zoo.html)。在浏览器中打开原文件。单文件版、网页版和下方的文件夹版分别保存。移动文件、切换浏览器或清理浏览器数据可能导致原来的存档无法读取。

## 在对话里编辑

初次选好动物，点「复制提示词，修改造型」。已有自己的动物，点「我的动物 → 编辑 → 复制提示词」。粘贴到当前 AI 对话，告诉它想改哪里。新建动物或在单文件版中编辑时，把回复粘回 Zoo。编辑已保存的网页动物时，在同一浏览器打开 AI 回复的预览链接。满意后再保存。只粘贴愿意让 AI 服务看到的内容。使用云端 AI 需要联网。

On mobile or desktop, paste the edit prompt into any AI chat, including ChatGPT Free. For a starter or Zoo.html, paste the reply back into Zoo. For a saved web animal, open the preview link in the same browser. Repeat until you like it, then save. A phone chat cannot directly edit a folder on your computer.

## 在 Codex 里打开

1. 下载 [capi.zip](https://zoo.voce.chat/capi/capi.zip)，解压到独立文件夹。在有 Node.js 24 的电脑上，用 Codex 或 Claude Code 打开它。已有文件夹请继续使用，避免覆盖存档。
2. 让 AI 运行 `node run.mjs --offline`，打开命令打印的本机地址。端口可能变化。运行时无需安装依赖。
3. 新建动物时将选中造型的提示词粘贴到这个文件夹的对话里。提示词中的 `node edit.mjs live` 命令可通过标准输入接收完整动物 JSON，直接更新已打开的画布。只使用当前本机预览的端口和标识，不要把命令发给别人。
4. 编辑已有动物时，AI 先用 `node edit.mjs show` 读取 `mine.js`，再把要改的字段交给 `node edit.mjs preview`。打开返回的完整本地链接，在画布上确认后自行保存。

For a saved animal, run these commands in the extracted folder. Keep the viewer running and substitute its actual port in the second terminal.

```sh
node run.mjs --offline
```

```sh
node edit.mjs show
printf '%s' '{"color":"#b6a0ef"}' | node edit.mjs preview http://127.0.0.1:4328/
```

Keep all pending edits in each preview until the user saves. The local guides in `AGENTS.md` and `CLAUDE.md` cover revisions, drawing limits and the difference between a live starter and a saved character.

## 数据与更新

每次发布都附带同一份公开动物和动态。网页版、单文件版和文件夹版每次打开「领养动物」都会用 HTTPS GET 请求最新审核通过的公开目录。请求不附带凭据、动物标识或个人数据。没有网络时继续使用本地副本。查看动态、领养或移除动物无需向 Zoo 发送个人选择。文件夹版把作品写入 `mine.js`，把领养记录写入 `subscriptions.js`。升级下载包前先备份个人文件，包括自定义的 `greeting.js` 和会话配置。

网站和下载会请求公开文件。外部链接由目标网站处理，粘贴给 AI 的内容由相应服务处理。链接笔记保持私密。只有主动[投稿新动物](../animals/README.md)并确认公开后，Zoo 才通过 HTTPS 向 `/api/characters` 发送作品。收件只表示进入审核流程。无需轮询、查询凭据或重复提交。
