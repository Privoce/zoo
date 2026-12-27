#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
# The standalone edition needs neither a runtime nor a package install.
if [[ ! -d node_modules || "$(node --version 2>/dev/null)" != v24.* ]] ||
   ! node -e 'for (const name of [...Object.keys(require("./package.json").dependencies), "esbuild"]) require.resolve(name)' >/dev/null 2>&1; then
  for edition in dist/Zoo.html Zoo.html; do
    if [[ -f "$edition" && -r "$edition" ]]; then
      exec open "$edition"
    fi
  done
  exec open "https://zoo.voce.chat/Zoo.html"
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
