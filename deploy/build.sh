#!/bin/sh
# 把网站打包成 dist/xmas-tree.zip，上传到服务器解压就能用。
# 用法：sh deploy/build.sh
set -e
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist/xmas-tree/server dist/xmas-tree/deploy
cp index.html README.md site-config.example.json dist/xmas-tree/
cp -R vendor dist/xmas-tree/
cp server/*.mjs dist/xmas-tree/server/           # 不含 server/data（兑换码数据只在服务器上生成）
cp deploy/nginx.conf deploy/xmas-redeem.service deploy/DEPLOY.md dist/xmas-tree/deploy/
if [ -f site-config.json ]; then cp site-config.json dist/xmas-tree/; fi
(cd dist && zip -qr xmas-tree.zip xmas-tree)
echo "已打包：dist/xmas-tree.zip（$(du -h dist/xmas-tree.zip | cut -f1)）"
[ -f site-config.json ] || echo "提醒：还没有 site-config.json，网站会是完全免费的。照 site-config.example.json 写一个再打包。"
