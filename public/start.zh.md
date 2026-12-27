# 在用户电脑上打开 Zoo

在 Codex、Cursor、Claude Code 等能执行本机命令的 AI 应用中，直接启动用户自己的 Zoo，无需先提问。

1. 优先使用用户已解压的 Zoo 文件夹。首次使用时，下载并检查 [capi.zip](https://zoo.voce.chat/capi/capi.zip)，解压到新建的 `~/Zoo` 文件夹。如果该路径已被其他内容占用，另建目录。不要覆盖任何文件。
2. 进入文件夹，阅读 `AGENTS.md`。用 Node.js 24 运行 `node edit.mjs show` 确认用户的动物，再运行 `node launch.mjs` 复用或启动本机服务。旧版缺少启动器时，运行 `node run.mjs --offline` 并保持进程运行。
3. 在当前 AI 应用内用户可见的浏览器或预览窗口中打开实际输出的 `127.0.0.1` 地址，后续修改沿用同一个标签页。如果不支持，就把实际地址作为可点击的本机链接发给用户。不要启动外部浏览器。

按 `AGENTS.md` 在这个 Zoo 里预览修改。刷新原标签页会恢复草稿。用户可以点「保存」或关闭预览放弃草稿。

如果无法在用户电脑上运行命令，给电脑用户发送[下载 Zoo.html](https://zoo.voce.chat/Zoo.html) 的链接。不要发送远程沙盒的本机地址。手机用户或明确要网页版的用户可以[打开 Zoo](https://zoo.voce.chat/start)。不同版本的存档相互独立。
