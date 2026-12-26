#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  echo '请先安装 Node.js 24，再重新打开。'
  exit 1
fi
if [[ ! -d node_modules ]]; then
  npm ci --no-audit --no-fund
fi
port="${PORT:-4321}"
url="http://127.0.0.1:$port"
zoo_ready() {
  curl --max-time 1 -fsS "$url/health" 2>/dev/null | grep -q '"service":"zoo"'
}
if zoo_ready; then
  open "$url"
  exit 0
fi
(
  for interval in {1..30}; do
    sleep 0.3
    if zoo_ready; then
      open "$url"
      break
    fi
  done
) &
echo "在浏览器中打开 Zoo。关闭此窗口或按 Control+C 停止服务。"
exec node src/server.js
