# 自托管服务器与本机账号（加分项）

> 2026-12-15 · 用用户自己的 `tunnel-deploy` 部署 authd、App 内自选服务器与登录账号；华为登录保留为可选，自托管可不接华为。

## 用户能得到什么

- **自选服务器**：登录页 →「更换」→ 填入自己的 HTTPS 服务器地址 →「连接服务器」。地址保存在本机；「我的 → 当前服务器」可查看。切换服务器会回到登录页，账号只属于各自服务器。
- **自选登录方式**：
  - 华为账号：原有 Account Kit / 微信登录保留（官方服务器或配置了 OAuth 的服务器）；
  - **本机账号**：用户名 + 密码，注册即登录；不依赖华为、AGC、HMS 或微信；
  - 游客：继续本地预览，不登录。
- **可以不接华为**：自托管 authd 支持 `AUTH_MODE=local`，不需要 HUAWEI_CLIENT_ID/SECRET、AGC、HWSIM、Redis 或 MySQL；只需 Go 二进制 + JSON 数据目录。
- **账号切换**：游客可在「我的 → 登录 / 切换账号」返回登录页（保留游客档案）；登录用户「退出登录」后可用另一个本机账号 / 华为账号 / 游客重新进入。

## 前端流程

```text
登录页
  ├─ 华为账号  ← 可选；Web 端保持原禁用提示
  ├─ 本机账号  ← 默认在自托管服务器上展示
  │    ├─ 账号 / 密码 → 登录
  │    └─ 注册并登录（用户名 2–24 字符，密码 8–64 字符）
  └─ 游客进入预览
        │
        └─ 自选服务器
             ├─ 登录页「当前服务器 · 更换」
             ├─ 保存到本机（Web: localStorage；原生: AsyncStorage）
             └─ AppRoot 重建 AuthProvider / 各 Store，重新走登录
```

- 登录方式在 `app/src/auth/AuthProvider.ts` 中记录为 `huawei | wechat | local`；「我的」页据此显示“华为账号 / 微信账号 / 本机账号”，游客仍显示游客模式。
- 自托管服务器地址只接受 `https://`；`http://` 仅允许 localhost / 127.0.0.1 / 私网 IPv4（本地开发）。公网地址必须 HTTPS。
- Web 端从官方页面（如 `http://119.3.209.2`）访问自托管 authd 时依赖 CORS；服务端已对 bearer API 放开跨域头。微信绑定 cookie 仍是同源逻辑；切换自托管服务器时 Web 微信入口会被停用，避免发错地址。

## 1. 构建自托管 authd

只需 Go（≥1.23）与 Node（仅构建前端时需要）：

```bash
# 在仓库根目录
cd server
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -o /tmp/authd ./cmd/authd
# 1.2.0 新增：AUTH_MODE=local、本地账号接口、CORS 跨域支持
```

本机验证（不接华为、不接 HWSIM）：

```bash
mkdir -p /opt/check-selfhost/data
cd /opt/check-selfhost
AUTH_MODE=local \
ENV=production \
SERVER_ADDR=127.0.0.1:18443 \
DATABASE_DSN=/opt/check-selfhost/data/auth.json \
AUTH_STORAGE_NAMESPACE=selfhost \
SESSION_PEPPER="$(openssl rand -hex 32)" \
AUDIT_SINK=discard \
APP_VERSION=1.2.0 \
./authd
```

启动后验证：

```bash
curl -fsS http://127.0.0.1:18443/v1/health
curl -fsS http://127.0.0.1:18443/v1/auth/local/availability
# {"enabled":true,"signupEnabled":true,...}
```

要点：

- `AUTH_MODE=local` 是新增模式：不检查华为凭据、不允许带 HUAWEI 凭据或 HWSIM 地址；`/v1/auth/huawei/*` 会因没配置账号而上游失败，客户端默认走本机账号。
- `AUTH_STORAGE_NAMESPACE` 不要以 `-mock` 结尾（那是 mock 模式的保留规则）；生产可用 `selfhost`。
- `SESSION_PEPPER` 至少 16 个字符，建议 `openssl rand -hex 32`，之后不要更改（否则旧会话全部失效）。
- `AUDIT_SINK=discard` 适合小规模；要保留登录审计时改为 `file` 并确保数据目录可写。
- `ENV=production` 与 `AUTH_MODE=local` 的组合已实测可通过自检并启动。
- 本机账号数据保存在 `DATABASE_DSN` 指向的 auth JSON 的 `localCredentials` 中，密码只存 PBKDF2-HMAC-SHA256 哈希（120,000 次、随机盐、常量时间校验）；不存明文、不进日志和响应。

## 2. 用 tunnel-deploy 暴露 authd（可选，但这就是加分项）

按 [`docs/tunnel-deploy-small-scale.md`](tunnel-deploy-small-scale.md) 的方案，用一个独立部署目录运行 `tunnel-deploy`，把 authd 作为唯一 `server`：

```js
// /srv/check-selfhost/tunnel-deploy.config.js
module.exports = {
  name: 'check-selfhost',
  server: {
    command: '/opt/check-selfhost/authd',
    env: {
      AUTH_MODE: 'local',
      ENV: 'production',
      SERVER_ADDR: '127.0.0.1:18443',
      DATABASE_DSN: '/opt/check-selfhost/data/auth.json',
      AUTH_STORAGE_NAMESPACE: 'selfhost',
      SESSION_PEPPER: process.env.SESSION_PEPPER,
      AUDIT_SINK: 'discard',
      APP_VERSION: '1.2.0',
    },
  },
  tunnel: {
    target: 'http://127.0.0.1:18443',
    metricsPort: 49999,
    health: { path: '/v1/health', okStatuses: [200], intervalMs: 30000 },
  },
  urlFile: '../check-selfhost-url/url.txt',
  git: {
    enabled: true,
    cwd: '../check-selfhost-url',
    remote: 'origin',
    branch: 'prod',
    message: 'chore: update self-host url',
    required: false,
  },
  restart: { delayMs: 15000, max: { server: 3, cloudflared: 3 } },
  log: { file: 'logs/deploy.log', level: 'info' },
};
```

- 不需要 `worker`、`redis` 段（authd 当前只需本地 JSON 文件）。
- 仓库可以使用官方 Web；自托管本体只做 API 和认证。用户从官方 Web / Android 的登录页填 tunnel URL 即可。
- `tunnel-deploy` 的 quick tunnel 每次重启换地址；用户需在登录页重新填入新地址，或使用固定域名 + 命名隧道。指针仓库可用来发布当前地址。
- 如果希望 Web 页面也从自托管域名打开，需要额外把 `app/dist` 静态资源放在该域名下（当前 authd 不伺服 Web 静态文件；本加分项采用“官方 Web + 自选 API 服务器”）。

## 3. 在 App / Web 中使用

1. 打开登录页，点「当前服务器 · 更换」。
2. 填 `https://xxxx.trycloudflare.com`，点「连接服务器」；页面会重建连接并回到登录页。
3. 选择「本机账号」页签；首次使用点「注册并登录」，填账号（2–24 字符）和密码（至少 8 位）；以后用「本机账号登录」。
4. 「我的」页显示 `当前服务器` 和 `本机账号`；「退出登录」后可换另一个账号 / 服务器 / 游客。
5. 游客可在「我的 → 登录 / 切换账号」回到登录页；游客档案保留，可再次点游客进入同一 guestId。
6. 华为账号仍可在「华为账号」页签使用（官方服务器 real 模式）；自托管 local-only 模式下请用本机账号或游客。

## 4. 账号与 API

- `POST /v1/auth/local/register`：`{username, password, platform, clientVersion?}` → 注册成功即返回会话（`firstLogin: true`）。
- `POST /v1/auth/local/login`：`{username, password, platform}` → 返回会话（`firstLogin: false`）。
- `GET /v1/auth/local/availability`：`{enabled:true, signupEnabled:true, traceId}`。
- `platform` 可取 `android | ios | windows | web`；`web` 仅本地账号支持（华为原白名单不变）。
- 本地账号会话与华为/微信共用 `SessionService`，所以 `/v1/auth/session/validate`、`/v1/auth/me`、`/v1/auth/logout` 完全复用。
- 用户名归一化：trim 首尾空白，仅折叠 ASCII A–Z；可用 Unicode 字母/数字、`_`、`-`、`.`；2–24 个字符。密码不裁剪，8–64 个字符。
- 错误码复用现有字典：重复注册 / 密码错误 / 格式错误 = `AUTH_006`（前端按注册/登录上下文显示友好文案）；禁用 = `AUTH_010`；限流 = `AUTH_007`；内部 = `AUTH_014`。
- 当前未提供：密码重置、删除账号、修改密码、邀请码、账号资料编辑；这些是后续安全与运营项。

## 5. 小规模边界与安全

- `tunnel-deploy` quick tunnel 是公开无鉴权入口；本机账号登录只保护业务 API，注册接口本身是开放的。小规模演示可用；公网长期运行应考虑邀请码、反代访问控制或关闭公开注册。
- 登录失败限流 10 次/分钟/IP；注册 30 次/分钟/IP（内存限流，单进程有效）。
- 不存明文密码；建议定期备份 `auth.json`（凭据哈希 + 会话），`SESSION_PEPPER` 单独保管。
- 本机账号只存在于当前服务器；切换服务器后账号不通用；当前没有跨服务器账号迁移。
- 自托管 local-only 模式不提供华为登录；如果希望同一服务器同时支持华为登录，使用 `AUTH_MODE=real` 并配置 AGC/Huawei 环境，或保留官方 ECS 服务。
- 现有业务数据（条目/清单/日历等）沿用当前前端的本地数据逻辑；本机账号解决的是服务器认证、账号归属与可选服务器的入口。

## 6. 已完成的验证

- 前端单测 33 suites / 201 tests；Web 交互 14 suites / 43 tests；TypeScript 通过。
- Go `go test ./...` 全包通过；新增本机账号 service / handler / 密码哈希 / 文件存储 / 配置模式测试。
- 本地 mock 模式与 `AUTH_MODE=local` 两种 authd 都实际启动并验证：注册、登录、重复注册、错误密码、`/v1/auth/me`、`/v1/auth/session/validate`、限流与 CORS 预检。
- Web 真机流程：登录页自选服务器 → 本机账号登录 → 刷新后恢复会话 → 我的页显示“当前服务器 / 本机账号” → 退出 → 切换服务器 → 注册新账号并登录。
- 官方华为云 authd 已升级并确认 `/v1/auth/local/availability` 返回启用；华为原有登录链路与数据结构保持兼容（同一 auth JSON 增量保存 `localCredentials`）。
- 华为 PPA-AL20（Android 10）安装 v1.2.0：启动、既有华为登录态、积分、五个 Tab 正常。
