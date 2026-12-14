# tunnel-deploy 小规模使用搭建方案

> 适用版本：`tunnel-deploy@1.0.0`（Node.js ≥ 18.17，零第三方 npm 依赖）
> 参考：[npm](https://www.npmjs.com/package/tunnel-deploy) · [GitHub](https://github.com/xinyuan-noname/tunnel-deploy)
> 方案定位：**单机、单实例、单隧道、低维护**，适合个人项目、小团队内部工具、比赛/评审临时 Demo。

## 0. 先说结论

小规模不需要上 Docker/K8s，也不需要买域名、开 80/443。用一台小 Linux 机器：`tunnel-deploy` 以 systemd 常驻，管住 `server`（+可选 worker / Redis）和 `cloudflared`；隧道地址变化时自动写到独立的**指针仓库** `url.txt`，用户和启动页从固定的 GitHub Raw 地址读取最新入口。

```text
                         ┌──────────────────────────────┐
   用户 / 浏览器 ──HTTPS──▶│ Cloudflare Quick Tunnel       │
                         │ https://xxxx.trycloudflare.com│
                         └──────────────┬───────────────┘
                                        │ 出站连接（无需开入站端口）
                         ┌──────────────▼───────────────┐
                         │ tunnel-deploy（systemd 守护） │
                         │  server  → 127.0.0.1:3100     │
                         │  worker  → 可选                │
                         │  redis   → 127.0.0.1:6391 可选 │
                         └──────────────┬───────────────┘
                                        │ 地址变化时
                                        ▼
                         /srv/app-url/url.txt
                         └─ git commit/push → 指针仓库 prod 分支
                                               │
                     固定读取地址：raw.githubusercontent.com/<user>/<app-url>/prod/url.txt
```

建议规模：日活几十人以内、并发个位数到十几、可接受重启时 URL 变化、无固定 OAuth 回调/Webhook 的接口。

## 1. 小规模约束（先决定要不要用）

| 项目 | 建议 |
|---|---|
| 机器 | 1 台 1–2 vCPU / 1–2 GiB 的 Linux 机器即可；也可先用家宽机器/WSL 验证 |
| 进程 | **只运行一个 tunnel-deploy 实例**，避免端口和 `url.txt` 推送互相竞争 |
| Redis / worker | 一开始**不启用**；应用确实需要再加，不要为了“架构完整”而加 |
| Git | 先 `--no-git` 跑通隧道，再接指针仓库 |
| URL | quick tunnel 地址每次重启会变，不保证可用性；用于短期 Demo 或内部工具 |
| 固定 URL | 需要华为账号回调、支付回调、Android 固定 API 地址等，**不要用 quick tunnel**；改用命名隧道 + 固定域名，或保留现有 Nginx/ECS |
| Windows | 长期运行建议 WSL/Linux；README 明确 Windows 的进程树清理是“尽力而为” |

> 如果你要把 **tunnel-deploy 接到当前 checkism**：当前 checkism 是 `authd` + Nginx 分开的服务，而且 Android 端/AGC 登录使用固定 API 地址和回调，quick tunnel 的动态地址不适合直接替换现有 ECS 部署。详见文末第 10 节。

## 2. 机器与账号准备

以 Ubuntu 22.04 / Debian 12 为例，全程使用非 root 用户 `tunnel`：

```bash
# 1) 基础依赖
sudo apt update
sudo apt install -y git curl ca-certificates openssh-client

# Node 20 LTS：用 NodeSource 或发行版官方方式安装，确保 node >= 18.17
node -v   # 建议 v20.x

# 2) cloudflared（Quick Tunnel 必需）
# 从 Cloudflare 官方下载对应架构的 .deb 后安装
curl -L -o /tmp/cloudflared.deb \
  https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
sudo dpkg -i /tmp/cloudflared.deb
cloudflared --version

# 3) Redis 只有确实需要时才安装
# sudo apt install -y redis-server

# 4) 创建运行用户与目录
sudo useradd --system --create-home --shell /usr/sbin/nologin tunnel
sudo mkdir -p /srv/app /srv/app-url
sudo chown -R tunnel:tunnel /srv/app /srv/app-url
```

### 指针仓库（推荐，和业务仓库分离）

1. 新建 GitHub 仓库 `<user>/myapp-url`，只跟踪 `url.txt`，不要 `.gitignore` 掉它。  
2. 新建 `prod` 分支，放一个占位文件：
   ```text
   https://placeholder.invalid
   ```
3. 在指针仓库的 **Settings → Deploy keys** 添加服务器运行用户的 SSH 公钥，勾选 **Allow write access**。  
   这把部署密钥只给指针仓库写权限，不给业务仓库和个人账号。
4. 以 `tunnel` 用户完成克隆、身份和连通性：
   ```bash
   sudo -u tunnel -H bash
   cd ~
   ssh-keygen -t ed25519 -C "tunnel-deploy@myapp"
   cat ~/.ssh/id_ed25519.pub        # 加到指针仓库 Deploy keys
   ssh-keyscan github.com >> ~/.ssh/known_hosts
   ssh -T git@github.com            # 应看到 Hi <user>!
   git clone git@github.com:<user>/myapp-url.git /srv/app-url
   git -C /srv/app-url checkout prod
   git -C /srv/app-url config user.name "myapp deploy"
   git -C /srv/app-url config user.email "deploy@example.com"
   ```
5. 用户消费地址：
   ```text
   https://raw.githubusercontent.com/<user>/myapp-url/prod/url.txt
   ```
   - `raw.githubusercontent.com` 有缓存，实时页面读取时加 `?t=${Date.now()}`，或改用 GitHub Contents API。  
   - 指针仓库建议 **public**（里面只有临时公网 URL）；若坚持 private，消费方需要 GitHub token 或 API，不能直接匿名读 raw。

## 3. 目录与最小配置

```text
/srv/app/                         # 业务代码 + tunnel-deploy.config.js + logs/
  server.js / worker.js           # 示例；任何语言都可以，替换 command 即可
  logs/deploy.log
  .tunnel-deploy/redis/           # 启用 Redis 后由工具自动创建
/srv/app-url/                     # 指针仓库
  url.txt
/etc/myapp.env                    # root 管理、600；应用密钥（不进 git）
/etc/systemd/system/myapp-tunnel.service
```

### 安装工具

```bash
# Node 项目：固定版本，安装为 devDependency，systemd 用 npx --no-install 启动
cd /srv/app
npm ci --omit=dev                 # 先装业务依赖；开发依赖按项目需要
npm install --save-dev tunnel-deploy@1.0.0

# 或者全局安装（非 Node 项目也推荐独立工具目录/全局安装）
# sudo npm install -g tunnel-deploy@1.0.0
```

```bash
npx tunnel-deploy init            # 可选：生成配置模板
npx tunnel-deploy doctor          # 检查命令、端口、git、忽略文件等
```

> `.env` 不会被 `tunnel-deploy` 自动加载。生产环境推荐用 systemd `EnvironmentFile` 注入，配置里通过 `process.env` 读取。

### `tunnel-deploy.config.js`（通用最小版）

```js
// /srv/app/tunnel-deploy.config.js
'use strict';

/** @type {import('tunnel-deploy').DeployConfig} */
module.exports = {
  name: 'myapp',

  server: {
    command: 'node',
    args: ['server.js'],
    env: {
      NODE_ENV: 'production',
      PORT: '3100',
      REDIS_PORT: '6391',
      // 敏感值来自 systemd EnvironmentFile，不写死在仓库里
      SESSION_SECRET: process.env.SESSION_SECRET,
    },
  },

  // 可选：不是常驻后台任务才要 worker；一次性任务用 cron，不要放这里
  worker: {
    command: 'node',
    args: ['worker.js'],
    env: { REDIS_PORT: '6391' },
  },

  // 可选：不需要 Redis 就整段删掉
  redis: { port: 6391 },

  tunnel: {
    target: 'http://127.0.0.1:3100',     // 必须和 server 的 PORT 一致
    metricsPort: 49999,                   // 避开常见端口
    protocol: 'http2',
    health: {
      enabled: true,
      path: '/health',
      okStatuses: [200],
      intervalMs: 30000,
      initialDelayMs: 30000,             // 给 quick tunnel DNS 生效留时间
      maxFailures: 10,
    },
  },

  urlFile: '../app-url/url.txt',          // 相对配置文件所在目录

  git: {
    enabled: true,
    cwd: '../app-url',
    remote: 'origin',
    branch: 'prod',
    message: 'chore: update public url',
    maxAttempts: 5,
    retryDelayMs: 5000,
    timeoutMs: 60000,
    // 默认 true：URL 推送失败会停掉整个栈。
    // 小规模若更在意服务在线，可改 false；但要另看日志确认指针更新。
    required: false,
  },

  restart: {
    windowMs: 60000,
    delayMs: 10000,                       // 比默认 5s 更保守，降低 Cloudflare 429 概率
    max: { redis: 3, worker: 3, server: 3, cloudflared: 3 },
  },

  log: {
    file: 'logs/deploy.log',
    console: true,
    level: 'info',
  },
};
```

几个配置要点：

- `server` / `worker` 必须是**前台常驻**命令。如果命令 fork 后立刻退出，tunnel-deploy 会认为它崩溃并反复重启。
- `server` 的端口必须和 `tunnel.target` 一致；端口被旧进程占用时先清理。
- `redis` 默认只监听 `127.0.0.1`，不要改动暴露到公网。
- `tunnel.health` 的默认条件是“任何 `<500` 都算通过”；小项目没有统一健康页时这是合理的，但若 `/health` 会返回 500/503 专门表示故障，请写 `okStatuses: [200]`。
- `git.required` 的取舍：
  - `true`（默认）：URL 是访问入口的唯一事实源，推不上去就让服务停下来，避免用户看到过期地址。
  - `false`：GitHub 短暂故障不影响应用在线，但指针可能短暂过期；适合小团队内部工具，并配日志告警。
- `restart.delayMs` 不要比默认更激进：quick tunnel 被 Cloudflare 限流（429）时，短时间内反复申请会进入较长的冷却。

## 4. 首次启动与联调

```bash
sudo -u tunnel -H bash
cd /srv/app

# 1) 先不推 GitHub，只验证进程与隧道
npx --no-install tunnel-deploy doctor --no-git
npx --no-install tunnel-deploy start --no-git

# 2) 看到 url.txt 后另开终端验证
cat ../app-url/url.txt
# 假设是 https://xxxx.trycloudflare.com
curl -fsS https://xxxx.trycloudflare.com/health
curl -fsS https://xxxx.trycloudflare.com/

# 3) Ctrl+C 停止后，再启用 git 验证指针推送
npx --no-install tunnel-deploy start
```

第一次启动后检查：

```bash
git -C /srv/app-url log --oneline -3
git -C /srv/app-url show --stat --oneline HEAD
cat /srv/app-url/url.txt
```

预期日志（示例）：

```text
[INFO] server 已就绪：localhost:3100
[INFO] 🌐 公网地址：https://xxxx.trycloudflare.com
[INFO] 已写入 /srv/app-url/url.txt
[INFO] [git] 已提交并推送 url.txt → origin/prod（a1b2c3d）
```

如果启动后立刻退出，先看 `logs/deploy.log` 里对应的 server/worker 日志；`npx tunnel-deploy doctor` 也会检查端口和 git。常见原因是 `server` 没监听在 `tunnel.target` 的端口、端口被占用、或 Node 路径不在 systemd 的 `PATH` 里。

## 5. 用 systemd 常驻

`tunnel-deploy` 不自己 daemonize，交给 systemd 守护主进程即可；它会管理自己的子进程组。

```ini
# /etc/systemd/system/myapp-tunnel.service
[Unit]
Description=myapp public stack (tunnel-deploy)
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=300
StartLimitBurst=5

[Service]
Type=simple
User=tunnel
Group=tunnel
WorkingDirectory=/srv/app
Environment=NODE_ENV=production
EnvironmentFile=/etc/myapp.env
ExecStart=/usr/bin/env npx --no-install tunnel-deploy start
Restart=on-failure
RestartSec=15
TimeoutStopSec=30
KillMode=control-group
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo chmod 600 /etc/myapp.env        # 由 root 管理，例如 SESSION_SECRET=...
sudo systemctl daemon-reload
sudo systemctl enable --now myapp-tunnel
systemctl status myapp-tunnel --no-pager
journalctl -u myapp-tunnel -f
tail -f /srv/app/logs/deploy.log
```

注意：

- 如果 Node 通过 nvm 安装，systemd 的默认 `PATH` 可能找不到 `node`/`npx`；要么用 NodeSource 装到 `/usr/bin`，要么在 unit 里写完整路径/显式设置 `PATH`。
- `User=tunnel` 必须能读代码目录、写 `logs/` 和指针仓库、并使用自己的 `~/.ssh`。`EnvironmentFile` 由 systemd（root）读取，不要求 `tunnel` 用户能读。
- `Restart=on-failure` 是整栈兜底；应用内部重启由 `tunnel-deploy` 的 `restart` 策略处理。不要两个地方都把重启间隔设得太短。
- 只开 SSH 22（最好白名单），**不需要开 80/443**；cloudflared 会从出站 443 建立连接。
- `cloudflared` 的 metrics 端口只用于本机监控，不要暴露公网。

## 6. 用户如何找到最新入口

不要把这个 `trycloudflare.com` 地址当成永久域名发给用户，因为重启后会变。推荐两种小规模做法：

1. **固定指针地址 + 公告页/启动页**  
   人们收藏固定 GitHub Raw 地址或一个静态落地页；页面读取 `url.txt` 后展示/跳转最新地址。
2. **团队内部工具**  
   在飞书/企微/群公告里放指针仓库链接；每次 `url.txt` 更新后按需打开。

一个极简读取示例（落地页可以是 GitHub Pages 或现有静态站）：

```js
async function openLatest() {
  const raw = 'https://raw.githubusercontent.com/<user>/myapp-url/prod/url.txt';
  const res = await fetch(`${raw}?t=${Date.now()}`, { cache: 'no-store' });
  const url = (await res.text()).trim();
  if (/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(url)) {
    location.href = url;
  }
}
```

这里做域名白名单校验，避免把不可信指针内容当跳转目标。

> 如果用户的浏览器/客户端必须长期使用一个固定地址，请改用**命名隧道 + 固定域名**；quick tunnel 的地址轮换是机制本身的一部分。

## 7. 运维清单（小规模）

**每天/按需**

```bash
systemctl status myapp-tunnel --no-pager
tail -n 100 /srv/app/logs/deploy.log
git -C /srv/app-url log --oneline -3
cat /srv/app-url/url.txt
curl -fsS http://127.0.0.1:3100/health
```

- 查看日志：systemd 用 `journalctl -u myapp-tunnel -f`；应用输出在 `logs/deploy.log`。
- 健康检查：`tunnel.health` 连续失败达到 `maxFailures` 会重启 cloudflared；默认 `30s × 10`，给新 URL 的 DNS 留了时间。
- **Cloudflare 429**：先停止重启、等冷却（可能约半小时），把 `restart.delayMs` 调大；不要连续 `systemctl restart`。
- **Git 推送失败**：看 `logs/deploy.log` 中的 git 错误；确认 `git remote -v`、`ssh -T git@github.com`、`git config user.name/user.email`、`url.txt` 没被忽略。`required: false` 时服务不会因此下线，但要确认指针是否仍旧。
- **重启/换地址**：`sudo systemctl restart myapp-tunnel` 后检查 `url.txt` 是否推了新 commit；旧 URL 会失效，用户应通过指针/落地页进入。

**备份与状态**

- 应用数据库/上传文件：`/srv/app` 下的数据目录，每日备份到另一位置。
- 若启用 Redis：数据目录 `.tunnel-deploy/redis`（AOF/RDB）；确认它到底是不是重要状态，重要数据不要只依赖 quick tunnel 方案。
- 备份 `/srv/app-url`（Git 仓库本身也有远端副本）。
- `/etc/myapp.env`、SSH 私钥和 GitHub deploy key 单独安全保存，不进代码仓库。

**日志轮转**

`logs/deploy.log` 会持续增长。加一个 logrotate 条目（每日或按大小，保留 7–14 份），避免占满磁盘；应用自己的日志同理。

**发布/回滚**

1. 先测试新版本（本地/临时端口）。
2. 替换 `/srv/app` 代码或切换到 release 目录。
3. `sudo systemctl restart myapp-tunnel`；检查日志、`/health`、指针仓库的新 commit。
4. 回滚同理；旧 quick tunnel 地址作废，仍通过指针/落地页找到新地址。

## 8. 安全清单

- **Quick tunnel 是公开且无鉴权的**：任何拿到 URL 的人都能访问，必须在应用层加登录/邀请码/基本认证，管理后台不要直接暴露；敏感数据不要只靠“地址没人知道”。
- 不要把 Redis、数据库、cloudflared metrics 端口开到公网；默认本机绑定即可。
- 配置文件和业务仓库不放 token、私钥、API key；使用 systemd `EnvironmentFile` 或外置秘密；`.env` 不会自动加载，注意显式传入。
- 指针仓库的 `url.txt` 会公开；仓库设为 public 时只放地址，不放内部信息。
- 给指针仓库使用独立 deploy key（只写这个仓库），不要复用个人全权限 key；SSH 主机密钥验证后再 clone/push。
- quick tunnel 无 SLA，且受 Cloudflare 使用条款约束；关键业务用命名隧道，获得固定主机名、更稳定的连接和可配置的访问控制。

## 9. 成本与扩容

- 一台最低配 Linux 云主机即可；不用 RDS、ELB、对象存储；Cloudflare quick tunnel 和 GitHub 指针仓库均为免费额度。国内小规格云主机通常几十元/月量级，家用机器/旧电脑可进一步省成本。
- 资源开销主要是应用本身；`tunnel-deploy` 和 `cloudflared` 很轻。Redis 启用后也按小内存配置即可。
- 小规模上限不是 tunnel-deploy 的主要限制，而是单实例、quick tunnel 稳定性和应用自身并发；需要高可用、多副本或固定域名时再升级，不要提前复杂化。

## 10. 如果接到当前 checkism 项目

当前 checkism 已经把「自选服务器 + 本机账号」做成了加分项，详细说明见 [`docs/self-hosted.md`](self-hosted.md)。最小形态是：

```text
官方 Web（119.3.209.2，静态 Web） ── CORS ──▶ 自托管 authd（Go，单端口）
官方 Android APK ── 自选服务器地址 ─────────▶ 自托管 authd
```

`tunnel-deploy` 只需要管 `authd` 一个主进程和 cloudflared：`AUTH_MODE=local` 时**不需要华为 OAuth 凭据、AGC、HWSIM 或 Redis**；`server` 直接运行 authd，`tunnel.health.path` 用 `/v1/health`。官方 Web 和 Android 在登录页「更换服务器」填入 tunnel 地址，然后使用**本机账号**登录；华为登录是可选的（自托管 local-only 模式下不可用，但不会强制出现）。

仍需注意：

- quick tunnel 地址每次重启会变，用户需要重新在登录页填入新地址；若希望用户只填一次，使用命名隧道 + 固定域名，或把指针仓库作为一个发布页。
- 自托管 authd 只提供 API，不伺服 `app/dist`；官方 Web 页面通过 CORS 访问它，Android 则直接填写服务器地址。
- 华为账号回调仍依赖固定 AGC 配置与固定域名；自托管 local-only 模式绕开这个问题，走本机账号；混合模式（real）仍使用现有 ECS/Nginx 与 AGC。
- 本机账号只存在于所选服务器；换服务器后账号不通用。当前没有密码重置 / 删除账号 / 邀请码 UI，开放注册，公网部署时请自行评估访问控制。

因此建议：

- **加分项 Demo**：用 `tunnel-deploy` 运行自托管 authd（local mode），官方 Web/APK 点「更换服务器」→ 注册本机账号 → 登录；无需华为。
- **正式/固定地址**：保留当前官方 ECS + Nginx（real 模式 + 华为登录），或为自托管服务器配固定域名 / 命名隧道。
- **当前官方服务**：仍然由 `authd + Nginx` 提供；本地账号接口也会随新版本启用，用户可在官方站点选择「本机账号」或华为账号。

## 11. 上线前检查表

- [ ] 指针仓库已创建 `prod` 分支和 `url.txt`，`.gitignore` 没有忽略它。
- [ ] `tunnel` 用户能 `ssh -T git@github.com`、能 push 指针仓库。
- [ ] `npx tunnel-deploy doctor` 通过；`server` 前台运行并监听 `127.0.0.1:3100`。
- [ ] `--no-git` 模式下公网 `/health` 返回 200，`url.txt` 正确。
- [ ] 启用 Git 后 `url.txt` 有新 commit；Raw 地址能读到新地址。
- [ ] `systemd` 能 `enable --now`，`Restart=on-failure` 生效；重启后指针更新。
- [ ] 应用层有登录/访问控制；Redis、metrics 没有暴露公网。
- [ ] 日志轮转、数据备份、密钥保管已安排。
- [ ] 明确“quick tunnel URL 会变”；需要固定地址的场景已改用命名隧道/固定域名。
- [ ] 如果使用华为账号/支付/Webhook，先确认回调地址是否允许变化。

---

**参考**

- [tunnel-deploy GitHub README](https://github.com/xinyuan-noname/tunnel-deploy)
- [tunnel-deploy on npm](https://www.npmjs.com/package/tunnel-deploy)
- [Cloudflare Quick Tunnels 文档](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
- [Cloudflare 命名隧道文档](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/)
