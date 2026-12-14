# 上线和卖兑换码

网站域名：**xingguangshu.com**

整个网站是静态文件，加一个很小的 Node 服务验证兑换码。一台最便宜的国内轻量服务器（1 核 1–2 GB）就够了。

## 买家的体验

1. 打开你的网站，免费放照片、写祝福、预览、玩手势。
2. 点“导出手势动画”或“录视频”时，弹出“输入兑换码”，旁边有“去购买”链接，指向你的小红书、闲鱼或淘宝商品。
3. 买完后店铺自动发一个兑换码（像 `XMAS-K7P3-Q9MD`），输进去就解锁。
4. 解锁后这台电脑上一直有效，可以反复修改、反复导出。
5. 一个码最多在 2 台电脑上用（可改）。
6. 导出的礼物文件里，“我也做一棵”会跳回你的网站，相当于免费帮你拉新用户。

## 一、准备（需要你本人办理）

1. 在阿里云或腾讯云买域名，做实名认证。
2. 买一台国内轻量服务器，系统选 **Ubuntu 22.04 或 24.04**。
3. 在云厂商后台提交 **ICP 备案**（一般 1–3 周）。备案通过前，国内服务器的域名打不开。
4. 在云厂商控制台申请免费 SSL 证书（摄像头必须在 https 下才能用）。
5. 开一个店铺或商品页，商品类型选虚拟商品或卡密自动发货。

## 二、写配置、打包、上传

1. 复制 `site-config.example.json`，改名为 `site-config.json`，填上你的信息：

```json
{
  "redeemApi": "/api/redeem",
  "buyUrl": "https://你的商品链接",
  "price": "¥9.9",
  "icp": "京ICP备2026000000号-1",
  "contact": "有问题请联系：你的小红书号或微信号"
}
```

| 字段 | 作用 |
|---|---|
| `redeemApi` | 兑换码验证地址，照抄即可。删掉这一行，网站就完全免费 |
| `buyUrl` / `price` | 输入兑换码弹窗里的“去购买（¥9.9）” |
| `icp` | 备案号，显示在左侧面板底部，点击跳到工信部网站。**备案通过后必须填**，这是国家规定 |
| `contact` | 联系方式，显示在备案号上面，可以不填 |

改价格、改购买链接，只改这个文件，不用动网页，也不用重新打包，直接在服务器上改完刷新就生效。

2. 打包：在电脑上运行 `sh deploy/build.sh`，得到 `dist/xmas-tree.zip`（约 10 MB）。

3. 上传到服务器并解压到 `/var/www/xmas-tree/`：

```bash
scp dist/xmas-tree.zip root@你的服务器IP:/tmp/
ssh root@你的服务器IP "mkdir -p /var/www && cd /var/www && unzip -o /tmp/xmas-tree.zip"
```

以后更新网站，重新打包再上传一遍即可。兑换码数据存在 `/var/lib/xmas-redeem`，不会被覆盖。

**手机访问**：用手机打开网站时，会先提示“请用电脑打开”，并提供复制网址的按钮（也可以继续在手机上看）。

## 三、在服务器上装好

```bash
sudo apt update && sudo apt install -y nginx nodejs
sudo mkdir -p /var/lib/xmas-redeem && sudo chown www-data /var/lib/xmas-redeem
sudo cp deploy/nginx.conf /etc/nginx/conf.d/xmas-tree.conf     # 域名已经写好：xingguangshu.com
sudo cp deploy/xmas-redeem.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now xmas-redeem
sudo nginx -t && sudo systemctl reload nginx
```

需要 Node.js 18 以上，用 `node -v` 看版本。Ubuntu 自带的太旧时，按 nodejs.org 的说明装新版。

在云厂商的防火墙或安全组里放行 80 和 443 端口。不要放行 8787，兑换码服务只给本机的 nginx 用。

## 四、生成兑换码

在服务器上：

```bash
cd /var/www/xmas-tree
sudo -u www-data REDEEM_DATA=/var/lib/xmas-redeem node server/codes.mjs new 200 小红书第一批
```

- 生成的码保存在 `/var/lib/xmas-redeem/codes-日期.txt`，每行一个，可以直接导入店铺的卡密发货。
- **导入后把这个 txt 下载到自己电脑保存，然后在服务器上删掉。** 服务器的数据库里只存加密后的指纹，不存明文，被人拿到也还原不出兑换码。
- `/var/lib/xmas-redeem/secret.key` 一定要备份，丢了以后所有已售出的兑换码都会失效。

其他常用命令（前面同样加 `sudo -u www-data REDEEM_DATA=/var/lib/xmas-redeem`）：

| 命令 | 用途 |
|---|---|
| `node server/codes.mjs stats` | 一共多少个、用了多少个 |
| `node server/codes.mjs check XMAS-XXXX-XXXX` | 查一个码用在几台电脑上 |
| `node server/codes.mjs revoke XMAS-XXXX-XXXX` | 作废（比如买家退款了） |

## 五、可选：上 CDN

人多了以后，把 `vendor/` 和 `index.html` 放到对象存储（OSS/COS）并开 CDN，`/api/` 仍然指向这台服务器。CDN 回源和缓存规则照第二节的 nginx 配置设置即可。

## 防护措施

- **防猜码**：每个码有 8 位随机字符（约 8 千亿种组合），同一个 IP 10 分钟内最多输错 10 次。
- **防转卖**：一个码最多在 `MAX_DEVICES` 台电脑上用（在 `xmas-redeem.service` 里改）。同一台电脑可以无限次使用。
- **已知限制**：解锁状态存在浏览器里，懂技术的人可以改网页代码绕过“输入兑换码”这一步。对小额商品来说足够了；真要防住，需要把导出功能放到服务器端做，成本会高很多。
- **离线兜底**：如果买家已经兑换过、但当时服务器连不上，网页会让他继续导出，不会因为你的服务器出问题而影响已付费的用户。

## 本地试一试

```bash
node server/codes.mjs new 3 测试
PORT=8787 ALLOW_ORIGIN=http://localhost:8765 node server/redeem-server.mjs
```

再新建一个 `site-config.json`，`redeemApi` 写 `http://localhost:8787/api/redeem`，刷新 http://localhost:8765 就能看到效果。测试用的数据在 `server/data/`，测完可以整个删掉。
