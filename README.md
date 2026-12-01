# check · 每日健康清单

> 华为 ICT 大赛 **赛题一** 作品：用华为云码道 CodeArts 代码智能体完成「想法 → 应用 → 云上 Demo」的完整闭环。

## 在线 Demo

华为云 ECS：**http://119.3.209.2/**

游客直达：**http://119.3.209.2/?demo=guest**  
健康检查：**http://119.3.209.2/v1/health**

Android Release 已指向 `http://119.3.209.2`，当前为临时 HTTP 演示；正式版本应切换 HTTPS 域名。
>
> 最小单位是 check —— 清单就是一个 check 条目集合。
> 今日勾选、日历回看、统计记录每日数值。

## 这是什么

`check` 是一个跨端每日 check App：

- **最小单位 check**：一条 check 只记录「今天做了 / 没做」，不承载次数与金额。
- **check 集与分类**：取消一级 / 二级清单；check 集（清单）就是一组 check，分类只负责分组；每个 check 集可开关、编辑、删除。
- **今日**：汇总已开启 check 集的条目，勾选即写入当天；临时项只对今天生效，支持按次打卡。
- **日历**：月视图回看每天完成了哪些 check，点条目可以补记或取消；中间 tab 从「清单」换成「日历」。
- **统计**：新建每日达到型 / 每日限额型统计（饮水、运动、花销……），每天记录数值并对比目标；只在自己的统计里计算达标，**不计入今日 check**。
- **AI 生成 check 集**：输入目标后由 Ollama 生成 check 草稿、规划思路与追问，确认后才保存。
- **管理**：顶部齿轮统一管理 check 集、分类与开关，不再有「清单」页与内置清单。
- **华为日历**：把今天未完成的临时项写进系统日历「checkism 待办」；入口在「我的 → 日历」，仅 Android 可用。
- **积分与头像框**：签到积分、像素头像框兑换与装备。
- **系统与云端**：实时查看 API / RDS / Redis / 华为账号 / MaaS 健康状态，以及 CodeArts 五步开发闭环。

三端同一套 React Native 代码（Web / Android / Windows），服务端是 Go 标准库四层架构。

## 快速开始

### 方式 A：只看 Web Demo（无需后端）

```bash
cd app
npm ci
npm run web:dev
```

打开 `http://127.0.0.1:3000/?demo=guest`。

游客模式零网络请求，所有清单数据保存在浏览器本地；适合快速评审界面与交互。

### 方式 B：完整本地联调

```bash
# 一条命令启动 hwsim + authd + Web 开发服务器（推荐）
npm run demo

# 或分开启动：
# 终端 1：根目录，启动 hwsim + authd + Metro + 静态预览
npm start
# 终端 2：Web 前端（同源代理 /v1 到 8443）
cd app && npm run web:dev
```

打开 `http://127.0.0.1:3000/` 登录，或 `?demo=guest` 直接进入游客主页。

### 方式 C：Docker 一键 Demo

```bash
cp deploy/env.example deploy/.env
# 至少修改 SESSION_PEPPER / MYSQL_PASSWORD / REDIS_PASSWORD
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build
```

打开 `http://127.0.0.1:8088/?demo=guest`，健康检查 `http://127.0.0.1:8088/v1/health`。

### 方式 D：Android 手机 / 模拟器调试

```powershell
# 必须从纯 ASCII 路径构建（中文路径会让 CMake/Ninja 失败）
# 详细步骤、JDK/SDK/NDK/Metro 配置见 docs/native-build.md
cd D:\ict_build\app\android
.\gradlew.bat assembleDebug -PreactNativeArchitectures=x86_64 --no-daemon `
  -I ..\..\.dev\mirror.init.gradle
adb install -r .\app\build\outputs\apk\debug\app-debug.apk
adb reverse tcp:8081 tcp:8081
cd D:\ict_build\app
npx react-native start --host 0.0.0.0 --port 8081
adb shell am start -n com.checkism.app/.MainActivity
```

独立安装包（内嵌 JS，不需要 Metro）：

```powershell
cd D:\ict_build\app\android
.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon `
  -I ..\..\.dev\mirror.init.gradle
adb install -r .\app\build\outputs\apk\release\app-release.apk
```

已在 Android 15 模拟器验证今日、日历、统计、我的与管理页；完整说明见 [docs/native-build.md](docs/native-build.md)。

## 赛题一交付索引

| 交付项 | 位置 |
|---|---|
| 赛题要求对照、Demo 脚本、CodeArts 使用记录 | [`docs/track1.md`](docs/track1.md) |
| 华为云 ECS / RDS / DCS 部署手册 | [`deploy/README.md`](deploy/README.md) |
| RDS for MySQL schema 基线 | [`db/schema.sql`](db/schema.sql) |
| Docker / Compose / Nginx | [`deploy/`](deploy/) |
| 华为账号登录规格与验收 | [`.codeartsdoer/specs/huawei_id_login/spec.md`](.codeartsdoer/specs/huawei_id_login/spec.md) |
| 开源许可证 | [`LICENSE`](LICENSE) |

云端健康检查会返回：

```json
{
  "status": "ok",
  "checks": {
    "config": "ok",
    "storage": "ok",
    "huawei": "ok",
    "rds": "ok",
    "redis": "ok",
    "maas": "not_configured"
  },
  "cloud": { "provider": "huaweicloud", "region": "cn-north-4", "deploymentId": "check-demo-001" }
}
```

未配置 RDS / Redis / MaaS 时对应项为 `not_configured`，不会伪造连接。

## 架构与扩展

```text
app/src/
  app/          应用外壳（宽屏产品叙事 + 手机预览）、导航守卫
  features/checks/  今日 / 日历 / 统计 / check 集管理 / check 集编辑 / AI 生成
  features/custom/  AI 规划展示组件（思路时间线、问答）
  features/profile/ 我的（身体档案、华为日历、账号）
  ui/           设计令牌 + 基础组件 + 圆环
  model/        check 集 / 分类、打卡记录、统计、日历月视图等纯模型
  check/        本地存储：check 集、打卡记录、统计、迁移
  screens/      登录 / 主壳 / 签到 / 系统与云端
  api/          接口客户端（超时、错误分流、traceId）
  navigation/   底部 tab 定义
server/
  cmd/authd     HTTP 服务
  cmd/hwsim     华为账号本地模拟器（仅开发）
  internal/
    handler → service → port ← adapter
    adapter/cloud  华为云资源只读探活
    adapter/store/filestore  离线文件存储
contracts/      OpenAPI + 错误码单一源
deploy/         Docker / Compose / Nginx / ECS 脚本
db/             RDS for MySQL schema 基线
```

### 新增 check 与统计（不需要改代码）

1. 顶部齿轮 →「＋ 新建 check 集」，填名称、选分类、逐条添加 check。
2. 今日勾选；日历里回看或补记。
3. 「统计」页 →「＋ 新建统计」，选每日达到型 / 每日限额型，填单位与每日目标；每天点卡片记录数值。
4. 临时项只在今天生效，不进入 check 集；统计只在自己的页面计算达标，不进入今日 check。

### 新增一个云资源探活

1. `server/internal/adapter/cloud` 实现 `Probe(ctx) string`。
2. `server/cmd/authd/main.go` 注入 `Cloud` map。
3. `/v1/health` 自动返回新检查项；`SystemScreen` 增加一行状态即可。

## 验证

```bash
# 前端
cd app
npm run typecheck
npm test
npm run web:build

# 服务端
cd ../server
go build ./...
go test ./...

# 契约
cd ..
npm run check:contracts
```

当前基线：前端 180 个单元测试 + 32 个 Web 交互测试通过，Go 全包测试通过，Webpack 生产构建通过。

## 截图

| 今日 | 日历 | 统计 | 管理 |
|---|---|---|---|
| ![今日](docs/screenshots/check-today.png) | ![日历](docs/screenshots/check-calendar.png) | ![统计](docs/screenshots/check-stats.png) | ![管理](docs/screenshots/check-manager.png) |

Android 实机/模拟器：

| 登录 | 我的 | 系统与云端 |
|---|---|---|
| ![登录](docs/screenshots/android-login-success.png) | ![我的](docs/screenshots/android-profile.png) | ![系统](docs/screenshots/android-system.png) |

## 项目全景

[checkism 全景记录（单一事实来源）](docs/checkism-complete-record.md)

应用图标：

![checkism icon](app/assets/brand/icon-master.png)

## 项目提交材料

- [项目完成报告模板（Markdown）](docs/completion-report-template.md)
- Word 版与官方作品信息表仅在本地生成，已按 `*.docx` 规则忽略，不随仓库提交：
  - `docs/项目完成报告-闪队-已填写.docx`
  - `docs/【赛题1-作品信息收集表】闪队-已填写.docx`

队伍名称：闪队。
团队成员：陈皓庭、白德布鑫、潘振宇。
学校：天津工业大学；指导教师：李杰；队长：陈皓庭，18708477617，3236256044@qq.com。

## 当前边界（如实说明）

- 华为 AGC 应用未在仓库内登记，真实华为账号登录需要自行配置 `HUAWEI_CLIENT_ID` / `HUAWEI_CLIENT_SECRET` / 回调地址；本地可用 `hwsim` 模拟器。
- Android 已接入真实 Account Kit：包名 `com.checkism.app`，依赖 `com.huawei.hms:hwid:6.12.0.300`（该版本 POM 完整，能解析 base/ui/log/stats 等传递依赖），AGC 配置在 `app/android/app/agconnect-services.json`。已在华为 PPA-AL20 真机完成华为账号授权并登录成功，服务端返回 `login_success`。首次构建需能访问华为 Maven 仓库。详见 [`app/android/hms/README.md`](app/android/hms/README.md)。
- 为支持无云环境评审，数据面默认使用 `server/data/*.json` 文件存储；RDS schema、连接探活、部署编排已提供，SQL 仓储迁移是下一里程碑。
- Redis 当前提供地址探活与云端状态展示；会话缓存 / 分布式限流迁移是下一里程碑。
- MaaS 当前提供健康探活；模型能力接入是下一里程碑。
- iOS / Windows 原生构建需要 macOS + Xcode / VS 2022 C++ 工作负载；Web 产物可在任意静态服务器运行。

## License

[MIT](LICENSE)
