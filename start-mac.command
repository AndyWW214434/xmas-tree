#!/bin/sh
# 星光圣诞树 · Mac 启动：双击运行（或在终端里输入 sh 再把这个文件拖进去，回车）
# 在本机开一个小服务器并打开 Chrome；关掉这个窗口就停止。
cd "$(dirname "$0")" || exit 1
ROOT="$(pwd)"
PY=""
for c in python3 python; do
  p="$(command -v $c 2>/dev/null)" || continue
  # /usr/bin/python3 is only a stub until the Command Line Tools are installed: don't trigger the install prompt
  if [ "$p" = "/usr/bin/python3" ] && ! /usr/bin/xcode-select -p >/dev/null 2>&1; then continue; fi
  "$p" -c 'import sys; sys.exit(sys.version_info[0] < 3)' >/dev/null 2>&1 && { PY="$p"; break; }
done
echo "🎄 星光圣诞树 正在启动……"
FIFO="$(mktemp -u /tmp/xmas-tree.XXXXXX)"; mkfifo "$FIFO"
if [ -n "$PY" ]; then "$PY" tools/serve.py "$ROOT" 8765 > "$FIFO" & else /usr/bin/perl tools/serve.pl "$ROOT" 8765 > "$FIFO" & fi
SRV=$!
trap 'kill $SRV 2>/dev/null; rm -f "$FIFO"' EXIT INT TERM HUP
read -r LINE < "$FIFO"; rm -f "$FIFO"
case "$LINE" in URL*) URL="${LINE#URL }" ;; *) echo "启动失败：$LINE"; read -r _; exit 1 ;; esac
echo "已经打开：$URL"
echo "请用 Chrome 或 Edge 使用。用完关掉这个窗口即可。"
if [ -d "/Applications/Google Chrome.app" ]; then open -a "Google Chrome" "$URL"
elif [ -d "/Applications/Microsoft Edge.app" ]; then open -a "Microsoft Edge" "$URL"
else open "$URL"; fi
wait $SRV
