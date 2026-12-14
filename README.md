# check · 每日健康清单

> 华为 ICT 大赛 **赛题一** 作品：用华为云码道 CodeArts 代码智能体完成「想法 → 应用 → 云上 Demo」的完整闭环。

## 在线 Demo

华为云 ECS：**http://119.3.209.2/**

游客直达：**http://119.3.209.2/?demo=guest**  
健康检查：**http://119.3.209.2/v1/health**

Android Release 已指向 `http://119.3.209.2`，当前为临时 HTTP 演示；正式版本应切换 HTTPS 域名。
>
> 一条目一件事；清单把大目标拆成条目；日历回看计划与完成；统计把日 / 周 / 季目标放进待办。
>
> 2026-12-15 视觉升级：**「朱砂索引 · 青墨刻度」**暖纸编辑风；截图与 MiniMax M4 使用记录见 [docs/design-refresh.md](docs/design-refresh.md)。

## 这是什么

`check` 是一个跨端「条目 + 清单 + 日历 + 统计」App：

- **一次性条目**：一条条目就是一件可以一次完成的事（如「完成第一章·笔记」），完成即结束，不再每天重复。
- **多个类别**：每个条目可以选多个类别；条目页顶部的类别筛选也支持多选取并集，并支持「未分类」。
- **清单**：把一个目标拆成若干条目。例如 12 章复习 → 每章「笔记 / 例题 / 错题」；一个项目 → 需求 / 设计 / 开发 / 测试 / 演示。支持按章节批量生成；删除清单会连同其中的条目一起删除。
- **清单按天安排**：清单里的条目可选一个或多个安排日与时段（早上 / 下午 / 晚上 / 全天）；只有安排日才出现在条目页，未安排的条目不进入条目页。按章节批量生成会默认从开始日期起每天安排一章；日历里也可以把清单条目追加到某天。
- **清单共享类别与完成时间**：每个清单可设一个共享类别，清单里的条目自动带上；可设完成时间，过期后清单进入「已结束」，其条目不再进入条目与日历。
- **Markdown 导入 / 导出**：清单可导出 `.md`，保留 H2/H3 分组与 `[x]` 完成状态；也可导入 `.md` 或直接粘贴 Markdown——`#` 是清单名、`##` 是分组、`- [ ]` 是条目、`- [x]` 是已完成。示例：`D:\project\STUDY\english.md` 可直接导入为 44 条、7 个分组的清单。中文输入法的全角 `＃＊－［］＞` 也能识别。Web 可直接选择/下载文件，手机端用粘贴与系统分享。
- **日历**：按计划日、完成日与安排日回看；日期展开为「早上 / 下午 / 晚上 / 全天」时段；过期未完成条目红色预警，点一下补完成；可把清单条目安排到选中日期；选中日可直接「＋ 新建条目」，新建栏默认带出当天计划日。
- **统计**：默认身高、体重、饮水、运动；统计页顶部用子项导航切换统计，下面是「日 / 周 / 月 / 季」柱状图 + 折线趋势 + 目标线，数值仍在卡片「记录」里录入。统计开关收进右上角设置；关闭后不在统计页显示，也没有「已关闭」列表。条目页不显示统计提醒。
- **随页设置**：顶部齿轮按当前页变化——条目页管理类别，日历页管理显示项，清单页管理已结束清单，统计页管理统计开关；「我的」不显示齿轮。
- **AI 生成清单**：输入项目目标后由 Ollama 拆成条目，先展示规划思路与追问，确认后才保存。
- **类别管理**：顶部齿轮统一管理类别，删除类别只解除关联，不删除条目。
- **自托管 / 自选服务器（加分项）**：登录页可填自己的 HTTPS 服务器地址；支持「本机账号」注册 / 登录、游客与华为账号，华为登录不再是唯一选择。自托管 authd 支持 `AUTH_MODE=local`，不依赖华为 / 微信凭据，可配合 `tunnel-deploy` 小规模部署；详见 [docs/self-hosted.md](docs/self-hosted.md)。
- **华为日历**：把有日期且未完成的条目写进系统日历「checkism 待办」；入口在「我的 → 日历」，仅 Android 可用。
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

已在 Android 15 模拟器验证条目、日历、清单、统计、我的与类别管理；完整说明见 [docs/native-build.md](docs/native-build.md)。

### 下载安装包

- GitHub Releases（推荐）：<https://github.com/xinyuan-noname/ict/releases/latest>
- 华为云 ECS 镜像：<http://119.3.209.2/checkism-1.2.0.apk>
- v1.2.0 APK SHA-256：`7F642B2C21DC6BD077F8F6E8A34DA0B6E93C5212161C36D998D85A1AB0F6562C`

> 当前 APK 使用调试签名，供演示 / 测试安装；华为应用市场上架评估与所需发布签名、APP 备案、隐私政策清单见 [docs/huawei-appgallery.md](docs/huawei-appgallery.md)。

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
  features/items/      条目页、条目编辑、多选类别筛选、AI 草稿映射
  features/calendar/   日历：计划日 / 完成日 / 安排日回看、时段分组、过期预警、日历安排
  features/sets/       清单列表与详情、共享类别 / 完成时间、按天安排、章节批量生成、Markdown 导入/导出、AI 生成清单
  features/stats/      统计子项 nav、日/周/月/季图表、目标、数值记录
  features/settings/   随页设置：日历 / 清单 / 统计
  features/categories/ 类别管理弹层
  features/custom/     AI 规划展示组件（思路时间线、问答）
  features/profile/    我的（身体档案、华为日历、账号）
  ui/           设计令牌 + 基础组件 + 圆环
  model/        条目 / 清单 / 类别、Markdown 解析、统计与目标、日历月视图、迁移
  check/        本地存储：条目、统计、迁移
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

### 日常使用（不需要改代码）

1. 「条目」→「＋ 新建条目」：写标题，选多个类别，可选清单与计划日。
2. 勾圆圈完成；点标题编辑或删除。
3. 「清单」→ 新建清单（可设共享类别与完成时间）→ 添加条目，或用「按章节批量生成」从开始日期起每天安排一章；也可以「导入 Markdown」或让 AI 生成。
4. 清单条目只有到了安排日才出现在「条目」；也可以在「日历」里点「＋ 安排」把清单条目追加到某天某个时段。
5. 「清单」详情右上角「导出 Markdown」可下载 `.md`，分组和完成状态会保留。
6. 「统计」→ 顶部切换统计子项，再切「日 / 周 / 月 / 季」看柱状图与折线趋势；「记录」写数值，「＋ 目标」设日 / 周 / 季目标；统计开关在右上角设置里。
7. 统计目标只在统计页计算，条目页不再显示统计提醒。
8. 计划日已过且未完成的条目会在日历顶部的红色预警里，点一下即可补完成；日历选中日「＋ 新建条目」直接打开新建栏。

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

当前基线：前端 201 个单元测试 + 43 个 Web 交互测试通过，Go 全包测试通过，Webpack 生产构建通过。

## 截图

| 条目 | 日历 | 清单 | 统计 |
|---|---|---|---|
| ![条目](docs/screenshots/check-items.png) | ![日历](docs/screenshots/check-calendar.png) | ![清单](docs/screenshots/check-sets.png) | ![统计](docs/screenshots/check-stats.png) |

更多：[清单详情（共享类别 / 安排日）](docs/screenshots/check-set-detail.png) · [新建清单（共享类别 / 完成时间）](docs/screenshots/check-set-sheet.png) · [条目安排](docs/screenshots/check-item-schedule.png) · [章节批量安排](docs/screenshots/check-chapter-sheet.png) · [日历安排](docs/screenshots/check-arrange.png) · [日历新建条目](docs/screenshots/check-calendar-create.png) · [日历设置](docs/screenshots/check-calendar-settings.png) · [日 / 周 / 季目标](docs/screenshots/check-goal-sheet.png) · [类别管理](docs/screenshots/check-categories.png)

统计子项与图表：[统计导航](docs/screenshots/check-stats-nav.png) · [周](docs/screenshots/check-stats-week.png) · [月](docs/screenshots/check-stats-month.png) · [季](docs/screenshots/check-stats-quarter.png)

2026-12-15 视觉升级后的个人页、登录页与桌面展示：[我的](docs/screenshots/check-profile.png) · [登录](docs/screenshots/check-login.png) · [桌面展示](docs/screenshots/check-desktop-login.png) · [视觉升级说明](docs/design-refresh.md)。

自托管加分项：[自托管登录 · 本机账号](docs/screenshots/check-login-selfhosted.png) · [自托管账号的「我的」页](docs/screenshots/check-profile-selfhosted.png) · [自托管与本机账号说明](docs/self-hosted.md) · [tunnel-deploy 小规模部署方案](docs/tunnel-deploy-small-scale.md)。

Markdown 导入 / 导出：

| 导入 `.md`（示例 english.md） | 导入后的清单 | 导出 Markdown |
|---|---|---|
| ![Markdown 导入](docs/screenshots/check-markdown-import.png) | ![导入后的清单](docs/screenshots/check-markdown-imported.png) | ![导出 Markdown](docs/screenshots/check-markdown-export.png) |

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

- 华为 AGC Android 应用已登记（包名 `com.checkism.app`、app_id `119717995`），用于华为账号登录；真实登录需配置 `HUAWEI_CLIENT_ID` / `HUAWEI_CLIENT_SECRET` / 回调地址，本地可用 `hwsim` 模拟器。应用市场尚未提交，上架前置项见 [docs/huawei-appgallery.md](docs/huawei-appgallery.md)。
- Android 已接入真实 Account Kit：包名 `com.checkism.app`，依赖 `com.huawei.hms:hwid:6.12.0.300`（该版本 POM 完整，能解析 base/ui/log/stats 等传递依赖），AGC 配置在 `app/android/app/agconnect-services.json`。已在华为 PPA-AL20 真机完成华为账号授权并登录成功，服务端返回 `login_success`。首次构建需能访问华为 Maven 仓库。详见 [`app/android/hms/README.md`](app/android/hms/README.md)。
- 为支持无云环境评审，数据面默认使用 `server/data/*.json` 文件存储；RDS schema、连接探活、部署编排已提供，SQL 仓储迁移是下一里程碑。
- Redis 当前提供地址探活与云端状态展示；会话缓存 / 分布式限流迁移是下一里程碑。
- MaaS 当前提供健康探活；模型能力接入是下一里程碑。
- iOS / Windows 原生构建需要 macOS + Xcode / VS 2022 C++ 工作负载；Web 产物可在任意静态服务器运行。

## License

[MIT](LICENSE)
