#!/bin/zsh
set -eu
cd "${0:A:h}"

# Keep the same file URL across launches, even after a new build.
for edition in Zoo.html dist/Zoo.html; do
  if [[ -f "$edition" && -r "$edition" ]]; then
    exec open "$edition"
  fi
done

# First launch from a source checkout without a build. Never replace a user's file.
if [[ -e Zoo.html || -L Zoo.html ]]; then
  print -u2 '无法打开 Zoo.html，请检查文件权限。'
  exit 1
fi
download=$(mktemp .Zoo.XXXXXXXX)
trap 'rm -f "$download"' EXIT
if ! curl -q -fsSL --proto '=https' --max-time 90 https://zoo.voce.chat/Zoo.html > "$download" ||
   ! grep -qF '<title>Zoo</title>' "$download" ||
   [[ "$(tail -n 1 "$download")" != '</html>' ]]; then
  print -u2 '首次打开需要下载 Zoo.html，请联网后重试。'
  exit 1
fi
mv -n "$download" Zoo.html
open Zoo.html
