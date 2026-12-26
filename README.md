# Zoo

[Zoo](https://zoo-mcp-library.vercel.app/) · [Han Su × Capi](https://zoo-mcp-library.vercel.app/@suhan1996) · [RSS](https://zoo-mcp-library.vercel.app/feed/creator_suhan1996.xml)

![Capi](docs/screens/zoo.jpg)

**Capi 是 Han Su 的水豚。** 新访客默认订阅同一只 Capi。点 Capi 打开作者主页、RSS 和本地能力。退订后可点 Zoo 标志重新订阅。

## 订阅 Capi

把这行发给支持读取网址的 AI。

```text
请订阅 Capi，保存到本地。https://zoo-mcp-library.vercel.app/mcp/capi
```

同一个地址可直接作为免登录的 MCP 服务。也可以[下载离线包](https://zoo-mcp-library.vercel.app/capi/capi.zip)。每个订阅者共享 Han Su 的 Capi，只有问候动作在各自本地生成。[预览一次问候](https://zoo-mcp-library.vercel.app/capi/index.html#greet)

能否保存文件、监听新对话取决于客户端权限。Codex 可用用户审阅过的 [SessionStart 钩子](https://developers.openai.com/codex/hooks/)。设置步骤见 [首次订阅](docs/mcp.md)。订阅者不能改名、换装或代发。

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
