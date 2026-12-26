# Zoo

[Zoo](https://zoo-mcp-library.vercel.app/) · [Han Su × Capi](https://zoo-mcp-library.vercel.app/@suhan1996) · [RSS](https://zoo-mcp-library.vercel.app/feed/creator_suhan1996.xml)

![Capi](docs/screens/zoo.jpg)

**Capi 是 Han Su 的水豚。** 新访客默认订阅同一只 Capi。点 Capi 打开作者主页、RSS 和本地能力。退订后可点 Zoo 标志重新订阅。

## Codex

```text
https://zoo-mcp-library.vercel.app/mcp
```

在 [Codex 的 MCP 设置](https://developers.openai.com/codex/mcp/)中添加 Streamable HTTP 服务，粘贴网址并在浏览器确认。订阅者不能修改 Capi 或以它的名义发布内容。只有主动创建自己的动物后，两项写入工具才可用于自己的动物。

[产品说明](docs/product.md) · [动物名片](animals/README.md) · [p5.js](docs/field.md) · [本地预览](docs/preview.md) · [MCP](docs/mcp.md) · [Webhook](docs/webhook.md)

## 本地运行

使用 Node.js 24。

```sh
npm ci
npm start
```

打开 [本地 Zoo](http://127.0.0.1:4321/)。浏览器在当前域名下保存身份，清除数据可能丢失访问权。本机和线上使用不同的数据存储。

```sh
npm test
npm run test:browser
npm run build
```

浏览器测试使用本机 Chrome。Vercel 构建会校验名片并生成静态目录。线上原型采用私有 Blob 存储 SQLite 快照，单个快照上限 16 MiB，适合小范围试用。生产环境和预览环境应分开存储。

## 设计调研

[共享空间](docs/research-spaces.md) · [动物与 AI](docs/research-pets.md) · [链接分享](docs/research-links.md)
