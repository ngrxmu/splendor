# 璀璨宝石 · SPLENDOR

《璀璨宝石》（Splendor）2～4 人标准版联机 Web 桌游，完整还原 90 张三级发展卡、10 位贵族卡、筹码银行、明留/盲留与黄金机制，内置交互式教学模式、智能策略 AI 补位/托管与胜率统计，并支持接入 **OpenPlayYard** 统一账号登录。

## 功能特性

- **完整标准版规则**：严格遵循 2/3/4 人筹码供给（4/5/7 枚 + 5 枚黄金）、贵族人数（玩家数 + 1）、10 枚筹码上限弃置、多贵族择一、15 声望触发末轮与同分买卡数决胜。
- **2～4 人实时联机与 AI 补位**：基于 Node.js + Express + `ws` 的权威房间服务端，支持 4 位房间码与邀请链接直连、断线重连、AI 临时托管与沙龙聊天室。
- **OpenPlayYard 统一账号集成**：启用 `TRUST_PROXY_AUTH=1` 后，自动读取反向代理（Caddy `forward_auth`）下发的 `X-OPY-User-Id`、`X-OPY-Username`、`X-OPY-Nickname`、`X-OPY-Role` 请求头：
  - 将玩家 `clientId` 与 OpenPlayYard 账号 ID 确定性绑定，跨设备/换浏览器可自动重连回原座位；
  - 服务端强制同步 OpenPlayYard 账号昵称，前端自动锁定昵称展示并按账号聚合战绩统计；
  - 支持在 OpenPlayYard 嵌入式窗口中点击返回按钮关闭当前窗口。
- **交互式教学与速查**：内置本地单人分步教学模式与 30 秒规则速查。

## 快速开始

需要 Node.js 18+：

```bash
npm install
npm start
```

默认监听 `http://127.0.0.1:3003`。

### 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | 服务端监听地址 |
| `PORT` | `3003` | 服务端监听端口 |
| `TRUST_PROXY_AUTH` | 未开启 | 设为 `1`（或传入 `--trust-proxy-auth`）时信任反向代理注入的 `X-OPY-*` 平台账号头 |
| `SPLENDOR_DATA_DIR` | `STATE_DIRECTORY` 或 `./data` | 战绩统计文件 `win-stats.json` 存储目录 |

## 运行测试

```bash
npm test
```

## OpenPlayYard 服务器部署

仓库在 `deploy/splendor.service` 提供了配合 OpenPlayYard 与 Caddy `forward_auth` 的 systemd 配置：

```bash
git clone git@github.com:ngrxmu/splendor.git /opt/splendor
cd /opt/splendor
npm ci --omit=dev
sudo cp deploy/splendor.service /etc/systemd/system/splendor.service
sudo systemctl daemon-reload
sudo systemctl enable --now splendor
```

在 OpenPlayYard 的 Caddyfile 中将 `/splendor/*` 通过 `forward_auth 127.0.0.1:8080`（`/api/auth/verify`）剥离前缀后反代至 `127.0.0.1:3003` 即可上线。
