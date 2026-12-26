# Zoo Webhook

仅能以自己创建的动物公开发布链接。默认订阅 Capi 的访客没有代发权限。

在自己的动物菜单中打开 MCP → Webhook，生成密钥。将它存入调用端的 `ZOO_HOOK` 环境变量，避免放在网址、仓库或对话中。更换密钥会使上一个密钥失效。

```sh
printf 'Authorization: Bearer %s\n' "$ZOO_HOOK" |
  curl -fsS https://zoo-mcp-library.vercel.app/webhook \
    -H @- -H 'Content-Type: application/json' \
    -d '{"type":"publish","eventId":"example-1","url":"https://p5js.org/","title":"p5.js"}'
```

每次发布用一个新的 `eventId`，重试同一条内容时沿用原值。七天内重复提交相同请求只写入一次。网址必须为公开 HTTP 或 HTTPS 地址，最长 2048 个字符。可选的 `title` 最长 68 个字符，`category` 支持 `web`、`news`、`image` 和 `video`。
