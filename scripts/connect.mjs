import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'

const usage = '用法：[ZOO_ANIMAL=动物ID] node scripts/connect.mjs <codex|claude> [--check]'
const [client, flag] = process.argv.slice(2)

function hiddenToken() {
  if (!process.stdin.isTTY) throw new Error('请在交互终端输入密钥，或先设置 ZOO_TOKEN 环境变量。')
  const output = new Writable({
    write(_chunk, _encoding, done) {
      done()
    },
  })
  const input = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 })
  process.stderr.write('粘贴「连接 AI」里的 Zoo 密钥，回车继续（不会显示）：')
  return new Promise((resolve, reject) => {
    input.once('SIGINT', () => input.close())
    input.once('close', () => {
      process.stderr.write('\n')
      reject(new Error('已取消连接。'))
    })
    input.question('', (answer) => {
      resolve(answer)
      input.close()
    })
  })
}

// Inspect only the named entry. Never print raw settings, headers or CLI errors.
function inspect(args) {
  const env = { ...process.env }
  delete env.ZOO_TOKEN
  const result = spawnSync(client, args, { env, encoding: 'utf8', timeout: 10_000 })
  if (result.error?.code === 'ENOENT') throw new Error(`找不到 ${client}，请先安装该 CLI。`)
  if (result.error) throw new Error(`无法检查 ${client}，请确认 CLI 可以启动。`)
  return result
}

function launchArgs(url) {
  const help = inspect(['--help']).stdout
  if (client === 'claude') {
    if (!help.includes('--strict-mcp-config')) throw new Error('请更新 Claude Code 或参考 docs/mcp.md 手动配置。')
    const zoo = { type: 'http', url, headers: { Authorization: 'Bearer ${ZOO_TOKEN}' } }
    return ['--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: { zoo } })]
  }
  // A pre-existing Codex daemon may not have inherited this terminal's token.
  const args = help.includes('--no-daemon') ? ['--no-daemon'] : []
  const saved = inspect(['mcp', 'get', 'zoo', '--json'])
  if (saved.status === 0) {
    let entry
    try {
      entry = JSON.parse(saved.stdout)
    } catch {
      throw new Error('无法读取已配置的 zoo 服务。')
    }
    if (
      entry.enabled !== false &&
      entry.transport?.url === url &&
      entry.transport.bearer_token_env_var === 'ZOO_TOKEN'
    ) {
      return args
    }
    throw new Error('已有其他配置或已停用的 zoo 服务，已保留原设置。请在 Codex 检查配置。')
  }
  if (!/No MCP server named ['"]?zoo['"]? found/i.test(saved.stderr)) {
    throw new Error('无法确认 Codex 现有配置，未做任何修改。请参考 docs/mcp.md。')
  }
  return [...args, '-c', `mcp_servers.zoo.url="${url}"`, '-c', 'mcp_servers.zoo.bearer_token_env_var="ZOO_TOKEN"']
}

async function checkConnection(url, token) {
  // Local-only, no redirects, no chat or game action.
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(4000),
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: 'Bearer ' + token,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
  }).catch(() => null)
  if (!response) throw new Error('连不上本机 Zoo。请检查服务是否已启动及端口是否正确。')
  if (response.status === 401) throw new Error('密钥无效。请回「连接 AI」重新复制。')
  if (response.status === 403 || response.status === 404)
    throw new Error('请确认 ZOO_ANIMAL 和密钥属于同一只动物。')
  const data = await response.json().catch(() => null)
  if (!response.ok || data?.id !== 1 || !data.result) throw new Error('Zoo MCP 检查失败，请核对本机服务。')
}

async function main() {
  if (client === '--help') return console.log(usage)
  if (!['codex', 'claude'].includes(client) || (flag && flag !== '--check') || process.argv.length > 4) {
    throw new Error(usage)
  }
  const port = Number(process.env.ZOO_PORT || 4321)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('ZOO_PORT 需要是有效的本机端口号。')
  const id = process.env.ZOO_ANIMAL || ''
  if (id && !/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new Error('ZOO_ANIMAL 应填写动物 ID，不要填写昵称或网址。')
  const url = `http://127.0.0.1:${port}/mcp` + (id ? '/' + id : '')
  const args = launchArgs(url)
  const token = (process.env.ZOO_TOKEN || (await hiddenToken())).trim()
  if (!/^zoo_mcp_[A-Za-z0-9_-]{32}$/.test(token)) throw new Error('请粘贴「连接 AI」里的 MCP 密钥。')
  await checkConnection(url, token)
  if (flag === '--check') return console.log('Zoo MCP 已响应，未启动对话。')
  console.log('Zoo 已连接。进入对话后可以说「用 Zoo 把我的动物改成橙色水豚」。')
  const run = spawnSync(client, args, { env: { ...process.env, ZOO_TOKEN: token }, stdio: 'inherit' })
  if (run.error) throw new Error('无法启动客户端，请检查 CLI 安装。')
  process.exitCode = run.status ?? 1
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
