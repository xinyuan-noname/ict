---
name: checkism-app
description: 开发、排查与交付 checkism（华为 ICT 每日 check App）时使用：check 最小单位、check 集与分类、今日勾选、日历回看、每日统计、AI 生成 check 集、统一 UI、构建部署和验收约束。
---

# checkism App

checkism 是华为 ICT 参赛项目：React Native 每日 check App + Go 后端 + 华为云 ECS 部署。

## 1. 当前信息架构

底部 Tab 固定为：

```text
今日 | 日历 | 统计 | 我的
```

规则：

- **最小单位是 check**：一条 check 只表达「今天做了 / 没做」，没有次数、单位、目标进度、阶段。
- **清单就是 check 集**：一个 check 集（清单）本质上是若干 check 的集合。
- **只有两层结构**：check 集分类（只分组） → check 集 → check。**没有一级清单 / 二级清单**。
- check 集不再有类型（完成型 / 限额型 / 超过型）、周期、截止日期、mode；这些概念已从 UI 与存储移除。
- 「今日」按分类 / check 集分组展示今天的 check；勾选即写入当天。
- 「日历」是中间 tab：月视图回看每天完成了哪些 check，点条目可补记或取消。
- 「统计」替代原「洞察」：可新建每日达到型 / 每日限额型统计（饮水、运动、花销……），**不计入今日 check**。
- 管理入口在页头齿轮（无障碍名 `管理 check 集`）：底部弹层分「check 集 / 分类」两页；新建与编辑进入整页。
- 新建 check 集可以手动，也可以「AI 帮我生成 check 集」；AI 结果必须先预览，确认后才保存。

## 2. 数据模型与关键文件

```text
app/src/model/checkUnit.ts          Check / CheckSet / CheckCategory / CheckUnits / CheckLogs + 纯函数
app/src/model/statistic.ts          Statistic（daily-reach / daily-limit）+ 达标、趋势、连续
app/src/model/calendarMonth.ts      月视图 42 格、月份加减、日期文案（UTC）
app/src/model/legacyCheckMigration.ts  旧 customPlans.v2 → check 集
app/src/check/checkUnitStore.ts     local.checkUnits.v1 + local.checkLogs.v1
app/src/check/statisticStore.ts     local.statistics.v1
app/src/features/checks/TodayPage.tsx
app/src/features/checks/CalendarPage.tsx
app/src/features/checks/StatisticsPage.tsx
app/src/features/checks/CheckSetManager.tsx
app/src/features/checks/CheckSetEditor.tsx
app/src/features/checks/AiCheckSetPanel.tsx
app/src/features/checks/aiDraft.ts  plan.skills → check + check 语言规划步骤
app/src/features/checks/checkUi.tsx CheckRow / CheckSetCard / IconChoiceGrid / CategoryChips
app/src/screens/CheckShell.tsx      底部导航、数据加载与持久化、管理/编辑/AI 路由
```

关键约束：

- check id 全局唯一；重命名 check 保留 id 与历史；删除 check 或 check 集要清理对应 `CheckLogs`。
- `CheckLogs` 只记录已完成的日期，值为 `1`；取消勾选会删除该日期键，不留空对象。
- 关闭（`enabled: false`）的 check 集不进入今日与日历，但保留在管理和历史中。
- 标签只用于分组；删除分类时先把它的 check 集移动到第一个剩余分类，最后一个分类不可删。
- 日期一律用 `businessToday()`（UTC+8 业务日），不要硬编码。

## 3. 今日

- 顶部汇总：今日完成 / 待完成 / 连续打卡 + 进度条。
- 只汇总**已开启** check 集的 check；分类多于一个时才显示分类标题。
- 点一行 check 切换当天状态；`CheckSetCard` 显示 `x/y 完成` 与进度。
- 空态分两种：还没有 check 集、所有 check 集都已关闭。
- 临时项在页面底部，只对当天生效，支持按次打卡；**临时项不是 check，不计入今日 check 完成度**。
- 文件：`TodayPage.tsx`、`check/tempTaskStore.ts`、`model/tempTask.ts`、`components/TempTaskSheet.tsx`。

## 4. 日历

- 月视图：周一为第一列，固定 6 行 42 格；今天描边、选中填充；有完成的日期显示 1–4 个点，超过 4 个显示 `+`。
- 月份可前进/后退，但「下个月」最多到当前月；点上下月补格会同时切换月份。
- 月汇总：本月完成、活跃天数、连续打卡；非当前月显示「回到今天」。
- 选中日明细：按分类 / check 集展示当天所有 check；可补记或取消（未来日期不可点）。
- 只统计已开启 check 集；统计不进入日历。
- 文件：`CalendarPage.tsx`、`model/calendarMonth.ts`。

## 5. 统计

```ts
type StatisticKind = 'daily-reach' | 'daily-limit';
```

| 类型 | 达标条件 | 状态文案 |
|---|---|---|
| 每日达到型 | 当天记录 ≥ 目标 | 还差 x 单位 / 今日已达标 |
| 每日限额型 | 当天有记录且 ≤ 上限 | 未超上限，还剩 x / 超出 x |

- 新建统计：底部 Sheet，常用模板（饮水 / 运动 / 花销 / 阅读 / 背单词）、名称、单位、每日目标、类型、图标。
- 记录：点统计卡片 → Sheet，填写今天数值；快捷按钮按目标 1/4、1/2、目标递增，可清零。
- 卡片展示今日值 / 目标、进度、最近 7 天柱状、连续达标天数。
- **统计只在自己的页面计算达标，不进入今日 check、日历 check、今日完成度。**
- 文件：`StatisticsPage.tsx`、`model/statistic.ts`、`check/statisticStore.ts`。

## 6. AI 生成 check 集

接口沿用：

```text
POST /v1/custom-plans/generate
```

请求字段：`need`、`scope`、`period`、`answers`、`basePlan` 等；响应字段：`plan`、`reasoning[]`、`questions[]`、`traceId`。

客户端流程：

1. 用户描述目标（或点预设）。
2. 先显示加载中的规划时间线（理解目标 → 拆成 check → 控制数量 → 可执行性检查）。
3. 服务端返回 `plan.skills`；`planToChecks(plan)` 把每条 skill 映射为一条 check（去重、保留 emoji）。
4. 预览页展示：
   - `buildCheckReasoning` 生成的 check 语言规划步骤（**不使用服务端旧版「二级清单 / 设计阶段」reasoning**）；
   - 可编辑的 check 集名称、分类、check 列表（可删除、可追加）；
   - `PlanQa` 问答；回答后带 `basePlan` + `answers` 再次调用，更新草稿。
5. 用户点「创建 check 集并开始打卡」后才写入状态。

约束：

- 游客 / 未登录：显示登录门槛，不调用 API；游客仍可手动创建。
- `reasoning` 是可复核的规划步骤，不描述模型的隐藏思维链。
- 生成结果绝不直接落库；必须走预览确认。
- 文件：`AiCheckSetPanel.tsx`、`aiDraft.ts`、`api/customPlanApi.ts`、`features/custom/PlanThinking.tsx`、`PlanQa.tsx`、`planGuidance.ts`（仅兜底问答）。

## 7. UI 统一规则

- 通用组件入口：`app/src/ui/primitives.tsx`；不要新增平行卡片语言，沿用 `Surface / SectionHeader / Pill / AppButton / StatTile / Segmented / ProgressBar`。
- check 行/卡片统一用 `checkUi.tsx` 的 `CheckRow` / `CheckSetCard`，今日与日历共用。
- 底部弹层用于管理、统计新建/记录、分类编辑；check 集新建/编辑用整页（`CheckSetEditor`），不要用弹窗。
- 弹层里不要 `autoFocus`：键盘会遮住底部按钮；整页编辑器可以自动聚焦名称。
- 需要确认删除时用 `components/AppDialog` 的 `showDialog`，Web 上 `Alert.alert` 不可靠（华为日历是 Android-only 例外）。
- 页面主色统一 `feature.custom`（teal）；不要按类型给 check 集上色，类型概念已移除。
- 时间文案：今日页说「今日」，统计页可以说「每日目标 / 每日达到型」；不要再出现「一级 / 二级清单」。
- 空态、加载态用 `EmptyState` / `Surface tone="soft"`；不要白屏。

## 8. 数据与存储

现行 key：

```text
local.checkUnits.v1      { categories, sets }
local.checkLogs.v1       { checkId: { 'YYYY-MM-DD': 1 } }
local.statistics.v1      Statistic[]
local.tempTasks.v1       临时项
local.calendarSync.v1    华为日历同步状态
```

旧 key 保留兼容，不要随意清空：

```text
local.customPlans.v2     首次加载新数据时迁移为 check 集（旧 plan = check 集，旧 skill = check）
local.customPlan.v1
local.checkSettings.v1
local.checkCategories.v1
local.expense.v1
local.menusClosedDefault.v1
```

迁移规则：

- 只有 `local.checkUnits.v1` **不存在**时才迁移旧清单；迁移后立即写入新 key。
- 旧清单的阶段进度不折算成历史打卡，只保留条目。
- 新 key 已存在（哪怕是空数组）就不再迁移，避免删除后又被旧数据复活。
- `CheckShell` 首次加载完成（`loaded`）后才开启持久化 effect，避免用空状态覆盖本地数据。

## 9. 开发与交付

源目录：

```text
D:\project\华为ICT\ict
```

Android 构建副本（必须 ASCII 路径）：

```text
D:\ict_build
```

标准流程：

```powershell
cd D:\project\华为ICT\ict\app
npm run typecheck
npm test -- --silent
npx jest --config jest.config.web.js --runInBand
npm run web:build
```

Release APK：

```powershell
robocopy D:\project\华为ICT\ict\app\src D:\ict_build\app\src /E
cd D:\ict_build\app\android
$env:JAVA_HOME="$env:LOCALAPPDATA\Programs\Microsoft\jdk-17.0.10.7-hotspot"
$env:ANDROID_HOME="$env:LOCALAPPDATA\Android\Sdk"
$env:Path="$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"
gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon -I ..\..\.dev\mirror.init.gradle
```

产物：

```text
D:\ict_build\app\android\app\build\outputs\apk\release\app-release.apk
D:\ict_build\checkism-release.apk
```

安装：

```powershell
adb -s 6VPYD21608214977 install -r D:\ict_build\checkism-release.apk
```

云上 Web：

```text
http://119.3.209.2/
```

部署：`scp app/dist/* root@119.3.209.2:/opt/check/web/`，不要重新添加 GitHub Actions workflow。

## 10. Git 与工作流

- 远程：`git push ict main`
- 用户要求正常 push 时再 push，不需要额外确认。
- **禁止新增 `.github/workflows` 自动部署工作流**；曾因 `deploy-huaweicloud.yml` 每次 push 自动部署并发失败邮件，已删除。
- 部署用直接 scp，不靠 GitHub Actions。
- 不提交 `D:\ict_build` 构建副本或临时 `.dev` / `.tmp` 截图，除非明确需要。

## 11. 验收

最低门槛：

```text
TypeScript 通过
Jest 全绿（当前 30 suites / 180 tests）
Web 交互测试全绿（13 suites / 32 tests，必须 --runInBand）
Release APK 构建成功
真机安装成功
云上 Web 可访问
```

UI 改动后至少验证：

- 底部只有「今日 / 日历 / 统计 / 我的」，没有「清单」「洞察」。
- 今日只汇总已开启 check 集；勾选后 `x/y 完成` 变化，刷新后仍在。
- 日历显示当月，今天高亮；点某天能看到该天完成的 check；过去日期可补记。
- 统计可新建（饮水/运动/花销），可记录今天数值；统计不出现在今日与日历。
- 齿轮 → 管理可开关 check 集、编辑、删除；分类可新建/改名/删除。
- 新建 check 集可填名称、分类、多条 check；保存后回到今日。
- 游客点 AI 生成会引导登录；登录后生成必须先预览再保存。
- 「我的」仍有身体档案与华为日历设置。

## 12. 已知坑

- 弹层底部按钮会被键盘遮挡：Sheet 内不要自动聚焦输入框。
- `Sheet` 用 Modal，Web 测试里要查 `document.body` 而不是 `#root`。
- 新增 check 集后要立即选中/启用，否则用户会以为没保存（当前保存后自动回今日）。
- 日历给上下月补格也能点：点完要同步切换月份，否则会看到「选中日期不在当前月」。
- 未来日期不允许打卡；`isFutureDay` 用 ISO 字符串比较。
- 删除 check 集必须同时清 `CheckLogs`，否则日历会出现孤立数据。
- 统计的「连续达标」在今天还没记录时从昨天开始数，避免早上打开就断。
- 不要用固定日期值或硬编码当前业务日；用 `businessToday()`。
- ADB 坐标点击不稳定，优先用 `uiautomator dump` 的 bounds。

## 13. 华为日历同步

把今天未完成的临时项写进系统日历的「checkism 待办」账户（`account_name=checkism`、`account_type=LOCAL`）。

- check 是每日勾选，不产生「某天到期」事件；统计也不写入系统日历。
- 华为日历**不支持 webcal/.ics 订阅**，只能导入文件或加 CalDAV；所以走 `CalendarContract` 原生写入。
- 原生模块：`app/android/app/src/main/java/com/checkism/app/CalendarModule.kt`
  - `sync(payload)` 增量对账；稳定标识写在事件描述首行 `checkism-sid:<sid>`
  - 全天事件的提醒分钟相对 UTC 零点，本地 09:00 需减去时区偏移（东八区 = 60）
  - `clear()` 先删事件再删日历账户，返回事件条数
- TS：`app/src/calendar/calendarTasks.ts`（纯函数，plan 分支保留给未来的日期型待办）、`runCalendarSync.ts`、`calendarSyncStore.ts`、`app/src/native/CalendarModule.ts`
- UI：`ProfilePanel`（我的 → 日历）里的开关 + 立即同步 / 清除；不要放进 check 集管理。
- 触发：开关开启、check 集变化后 1.5s 防抖（预留）、回到前台、手动「立即同步」。
- 细节与验证命令见 `docs/huawei-calendar.md`。

## 14. 最近迭代

- 2026-12-02：信息架构重构。最小单位 check；清单改为 check 集 + check 集分类，取消一级/二级与四种类型/周期/截止；底部改为「今日 / 日历 / 统计 / 我的」；洞察改为统计（每日达到/限额，独立于今日 check）；新增月历回看；AI 改为生成 check 集并先预览后保存。
- 2026-11-30：类型收敛为完成型/限额型；完成型条目可设进度、详情无快速记录、洞察按条目；清单页去掉新建入口；设置改弹层、AI 优化收进弹层。
- 2026-11-29：超过型份额（天/周/月/季）+ 周/月/季洞察趋势；清单表单按类型重做；设置支持一级/二级开关、编辑和 AI 迭代。
- 2026-11-29：统一清单改版。取消内置清单与重复/截止区分；底部改为「清单 / 今日 / 洞察 / 我的」；清单可设按天/周/月周期和可选截止日期；移除清单概览；AI 生成支持 period/deadline。
- 2026-11-29：新增华为日历同步（原生 CalendarContract 写入 + 增量对账 + 设置页开关）。
- 2026-11-29：临时项支持 `target` / `doneCount` 按次打卡，加号弹窗设定今天次数。
- 2026-11-29：AI 规划返回 `reasoning` / `questions`；预览展示思考过程与问答，基于 `basePlan` 校准阶段目标；云端 fallback 同步按答案调整。
