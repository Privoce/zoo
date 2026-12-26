import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import { species } from '../public/animals.js'

const appearance = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(1)
      .max(12)
      .regex(/^[\p{L}\p{M}\p{N} _·-]+$/u)
      .optional(),
    species: z.enum(Object.keys(species)).optional(),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0, '请指定名字、物种或颜色。')

const publication = z.strictObject({
  url: z
    .string()
    .trim()
    .max(2048)
    .url()
    .regex(/^https?:\/\//i)
    .refine((value) => {
      const url = URL.parse(value)
      return url && !url.username && !url.password && !/[\p{Cc}\p{Cf}\\]/u.test(value)
    }, '仅限无登录凭据的 HTTP(S) 地址。'),
  title: z
    .string()
    .trim()
    .max(68)
    .regex(/^[^\p{Cc}\p{Cf}]*$/u)
    .optional(),
  category: z.enum(['web', 'video', 'news', 'image']).optional(),
  eventId: z
    .string()
    .regex(/^[A-Za-z0-9_.:-]{1,80}$/)
    .optional()
    .describe('同一发布请求重试时复用的随机标识'),
})

function createServer(api) {
  const server = new McpServer({ name: 'zoo-' + api.me().pet.id, version: '0.3.0' })

  function tool(name, description, inputSchema, run) {
    server.registerTool(
      name,
      {
        description,
        inputSchema,
        annotations: { readOnlyHint: false, destructiveHint: name === 'zoo_appearance', openWorldHint: true },
        _meta: { 'anthropic/requiresUserInteraction': true },
      },
      (args) => {
        try {
          const result = run(args)
          return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result }
        } catch (error) {
          // Never expose database errors or reflect a submitted URL in a model response.
          const text =
            error.status === 403
              ? '只能操作自己创建的动物。Capi 属于 Han Su，订阅者只有查看权限。'
              : error.status === 409
                ? '该编号已用于其他内容。'
                : error.status === 429
                  ? '操作太频繁，请稍后再试。'
                  : '操作失败，请检查参数和连接。'
          return { isError: true, content: [{ type: 'text', text }] }
        }
      },
    )
  }

  tool(
    'zoo_appearance',
    '按用户明确要求修改用户自己创建的动物的名字、物种或颜色。无法修改订阅的动物（包括 Han Su 的 Capi）。',
    appearance,
    (args) => {
      const { name, species, color } = api.updatePet(args)
      return { name, species, color }
    },
  )
  tool(
    'zoo_share',
    '仅按用户明确要求，以用户自己创建的动物公开发布一条链接。不能以订阅的动物发帖。发布会把当前动物和未删除的历史内容列入公开订阅源。不要自动抓取或提交聊天、凭据、私人链接。',
    publication,
    (args) => {
      const { duplicate } = api.publish(args)
      return { published: true, duplicate: Boolean(duplicate) }
    },
  )
  return server
}

// The public server can only read the supplied snapshot. Resource URLs identify
// the bundled content and are never fetched or executed.
function createCapiServer({ instructions, files, manifest }) {
  const server = new McpServer({ name: 'capi', version: '0.3.0' }, { instructions })
  for (const { name, uri, mimeType, text } of files) {
    server.registerResource(name, uri, { mimeType }, () => ({ contents: [{ uri, mimeType, text }] }))
  }
  server.registerPrompt('capi', { description: '读取 Han Su 的 Capi 订阅说明。' }, () => ({
    messages: [{ role: 'user', content: { type: 'text', text: instructions } }],
  }))
  server.registerTool(
    'capi_subscription',
    {
      description:
        '订阅 Han Su 的水豚 Capi。读取公开的 p5 草图、本地问候提示和 RSS 快照。无需参数，不会创建账号或修改动物。',
      inputSchema: z.strictObject({}),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    () => ({
      content: [
        { type: 'text', text: JSON.stringify(manifest) },
        // Send the sketch and feed in the first result even on clients without resources/read.
        ...files
          .filter((f) => ['capi.js', 'greeting.js', 'feed.xml'].includes(f.name))
          .map(({ uri, mimeType, text }) => ({ type: 'resource', resource: { uri, mimeType, text } })),
      ],
      structuredContent: manifest,
    }),
  )
  return server
}

// The outer authenticated route checks both the bearer credential and animal ID.
export function handleMcp(req, res, api) {
  return serve(req, res, () => createServer(api))
}

export function handleCapiMcp(req, res, pack) {
  return serve(req, res, () => createCapiServer(pack))
}

async function serve(req, res, create) {
  res.set('Cache-Control', 'no-store')
  const origin = req.get('Origin')
  if (origin !== undefined && origin !== (res.locals.zooOrigin || req.protocol + '://' + req.get('Host')))
    return res.sendStatus(403)
  if (req.method !== 'POST') return res.set('Allow', 'POST').sendStatus(405)
  const server = create()
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  res.once('close', () => {
    void server.close()
  })
  await server.connect(transport)
  await transport.handleRequest(req, res, req.body)
}
