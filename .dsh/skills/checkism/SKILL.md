---
name: checkism-app
description: 开发、排查与交付 checkism（华为 ICT 每日 check App）时使用：一次性条目、多类别筛选、清单集拆分、日历回看、默认统计与日/周/季目标、AI 生成清单集、统一 UI、构建部署和验收约束。
---

# checkism App

checkism 是华为 ICT 参赛项目：React Native 条目 / 清单集 / 日历 / 统计 App + Go 后端 + 华为云 ECS 部署。

## 1. 当前信息架构

底部 Tab 固定为：

```text
条目 | 日历 | 清单集 | 统计 | 我的
```

规则：

- **条目是一次性任务**：一条条目就是一件可以一次完成的事（如「完成第一章·笔记」），完成即结束，不再每天重复。
- **条目可多类别**：`categoryIds` 是数组；条目页顶部按类别筛选，支持「全部 / 某类别 / 未分类」。
- **清单集是拆分容器**：把一个目标拆成若干条目。例如 12 章复习 → 每章「笔记 / 例题 / 错题」；支持按章节批量生成。
- **条目可归入一个清单集，也可以不归入**；清单集只是归属，不是层级。
- **日历与清单集是分开的两个 tab**；日历按计划日（dueDay）与完成日（doneDay）回看。
- **统计默认身高 / 体重 / 饮水 / 运动**，可随时开关；可创建日 / 周 / 季目标。
- **统计目标只作为条目页的「统计提醒」**；数值仍在统计页记录，达标判断也在统计页计算。
- **不再有「今日」tab、临时项、check 最小单位、check 集分类**；旧数据一次性迁移成条目。
- 类别管理在页头齿轮（无障碍名 `管理类别`）；清单集与条目在各自页面创建。
- AI 生成清单集：先预览条目与规划思路，确认后才保存。

## 2. 数据模型与关键文件

```text
app/src/model/item.ts               Item / ItemSet / ItemCategory / ItemsState + 纯函数
app/src/model/statistic.ts          Statistic / StatGoal / 周期起点 / 目标进度 / 默认四项
app/src/model/goalReminder.ts       统计目标 → 条目页提醒行
app/src/model/calendarMonth.ts      月视图 42 格、月份加减、日期文案（UTC）
app/src/model/legacyItemsMigration.ts  旧 checkUnits / customPlans → 条目与清单集
app/src/check/itemStore.ts          local.items.v1 + 旧数据迁移
app/src/check/statisticStore.ts     local.statistics.v2（读 v1 迁移）
app/src/features/items/ItemsPage.tsx
app/src/features/items/ItemSheet.tsx
app/src/features/items/itemUi.tsx   ItemRow / 类别筛选 / 多选类别 / 清单集选择
app/src/features/items/aiDraft.ts   plan.skills → 条目标题 + 条目语言规划步骤
app/src/features/calendar/CalendarPage.tsx
app/src/features/sets/SetsPage.tsx
app/src/features/sets/SetSheet.tsx
app/src/features/sets/ChapterSheet.tsx  按章节批量生成
app/src/features/sets/AiSetPanel.tsx    AI 生成清单集
app/src/features/stats/StatisticsPage.tsx
app/src/features/categories/CategoryManager.tsx
app/src/screens/CheckShell.tsx      五 tab、加载/持久化、类别弹层、AI 路由
```

关键约束：

- 条目 id 全局唯一；条目完成后 `doneDay` 有值，取消完成会删除该字段。
- 清单集删除只解除条目的 `setId`，**不删除条目**。
- 类别删除只从 `categoryIds` 里移除，**不删除条目**。
- 统计目标不产生条目记录；条目页的提醒由 `goalReminder` 实时推导，不写入条目存储。
- 日期一律用 `businessToday()`（UTC+8 业务日），不要硬编码。

## 3. 条目页

- 顶部汇总：待完成 / 今日完成 / 全部条目。
- 类别筛选：全部、每个类别（带数量）、有未分类时的「未分类」；多类别条目会出现在多个筛选下。
- 「统计提醒」：来自启用的统计目标，显示周期、目标、当前值/目标、进度；点击跳到统计 tab 并自动打开该统计的记录 Sheet。
- 条目列表：未完成在前，按计划日升序；已完成按完成日倒序。
- 一行包含：完成圆圈、标题、清单集、完成日/计划日、类别、备注。
- 新建/编辑条目用 Sheet：标题、多选类别、可选清单集、可选计划日（`DateField`）、备注、删除。
- 文件：`ItemsPage.tsx`、`ItemSheet.tsx`、`itemUi.tsx`。

## 4. 日历

- 月视图：周一为第一列，固定 42 格；今天描边、选中填充；完成日显示 1–4 个点，超过 4 个显示 `+`。
- 月份可前进/后退，「下个月」最多到当前月；点上下月补格会同时切换月份。
- 月汇总：本月完成、活跃天数、连续完成（按完成日）。
- 选中日明细：
  - 「这天完成」：`doneDay === 选中日` 的条目，点圆圈取消完成；
  - 「计划条目」：`dueDay === 选中日` 且未完成的条目，点圆圈补记为当天完成；
  - 未来日期不能打卡，只展示计划。
- 文件：`features/calendar/CalendarPage.tsx`、`model/calendarMonth.ts`。

## 5. 清单集

- 列表页：每个清单集卡片显示名称、说明、`x/y` 条目与进度条；顶部「＋ 新建」。
- 详情页（仍在清单集 tab 内）：
  - 返回、编辑清单集、进度百分比；
  - 「＋ 添加条目」：打开条目 Sheet，默认归属当前清单集；
  - 「按章节批量生成」：章节数、单位、前缀、每章条目（默认 `笔记 例题 错题`），生成如「完成第1章·笔记」；
  - 条目列表与完成勾选；
  - 删除清单集：只解除归属，条目保留。
- 新建/编辑清单集 Sheet：名称、图标、说明；重名不拦截。
- 文件：`SetsPage.tsx`、`SetSheet.tsx`、`ChapterSheet.tsx`、`AiSetPanel.tsx`。

## 6. 统计

```ts
type StatisticKind = 'reach' | 'limit';
type StatisticPeriod = 'day' | 'week' | 'quarter';
type StatisticAggregate = 'sum' | 'latest';
```

默认四项（`builtin: true`，只能开关不能删除）：

| 统计 | 单位 | 类型 | 周期汇总 |
|---|---|---|---|
| 身高 | cm | 达到 | 取最新值 |
| 体重 | kg | 限额 | 取最新值 |
| 饮水 | ml | 达到 | 累计 |
| 运动 | 分钟 | 达到 | 累计 |

- 卡片：默认统计 + 自定义统计；显示当前值（累计型看今天，latest 看最近一次）、目标列表、开关、记录、＋目标。
- 记录 Sheet：填今天数值；快捷按钮基于每日目标 1/4、1/2、目标；可清空今天。数值仍存在统计页。
- 目标 Sheet：每个统计每周期最多一个目标（日 / 周 / 季）；可删除；已有目标会显示当前进度与状态。
- 达标：达到型「本周期值 ≥ 目标」，限额型「本周期值 ≤ 上限」；没有记录不算达标。
- 关闭的统计进入「已关闭」列表，可重新打开；关闭后不再生成条目页提醒。
- 自定义统计：名称、单位、图标、类型（达到/限额）、周期汇总（累计/取最新值）；自定义统计可在目标 Sheet 里删除。
- **页面不出现「每日记录」字样**；基础四项是默认统计，不是内置清单。
- 文件：`features/stats/StatisticsPage.tsx`、`model/statistic.ts`、`model/goalReminder.ts`。

## 7. AI 生成清单集

接口沿用：

```text
POST /v1/custom-plans/generate
```

流程：

1. 清单集页 →「✨ AI 帮我拆分清单集」。
2. 描述项目（或点预设：12 章复习 / 课程项目 / 毕业论文 / 搬家）。
3. 客户端显示加载中的规划时间线（理解目标 → 拆成条目 → 控制数量 → 可执行性检查）。
4. 服务端返回 `plan.skills`；`planToItemTitles` 把每条 skill 映射为一条条目标题（去重）。
5. 预览：清单集名称、条目列表（可删除、可追加）、`buildItemReasoning` 规划步骤、`PlanQa` 问答。
6. 回答后带 `basePlan` + `answers` 再调一次；更新条目草稿与规划步骤。
7. 点「创建清单集」后才写入清单集与条目。

约束：

- 游客 / 未登录：显示登录门槛，不调用 API；游客仍可手动创建清单集。
- 不使用服务端旧版「一级 / 二级清单 / 设计阶段」reasoning；客户端用条目语言重新生成。
- 生成结果绝不直接落库，必须预览确认。
- 文件：`features/sets/AiSetPanel.tsx`、`features/items/aiDraft.ts`、`api/customPlanApi.ts`、`features/custom/PlanThinking.tsx`、`PlanQa.tsx`。

## 8. UI 统一规则

- 通用组件入口：`app/src/ui/primitives.tsx`；沿用 `Surface / SectionHeader / Pill / AppButton / StatTile / Segmented / ProgressBar / Sheet`。
- 条目行统一 `ItemRow`；类别筛选统一 `CategoryFilterBar`；多选类别统一 `CategoryMultiPicker`。
- 底部弹层用于：新建/编辑条目、新建/编辑清单集、章节批量生成、统计记录、统计目标、自定义统计、类别管理。
- 清单集详情与 AI 页是整页，不使用弹窗。
- 弹层里不要 `autoFocus`：键盘会遮住底部按钮。
- 删除确认用 `components/AppDialog` 的 `showDialog`（Web 上 `Alert.alert` 不可靠；华为日历是 Android-only 例外）。
- 主色统一 `feature.custom`；类别图标用 emoji，不新增平行卡片语言。
- 不要出现「今日」「临时项」「check 集」「每日记录」等旧 IA 用语。

## 9. 数据与存储

现行 key：

```text
local.items.v1           { categories, sets, items }
local.statistics.v2      Statistic[]（默认四项 + goals + records）
local.calendarSync.v1    华为日历同步状态
```

兼容 / 迁移来源，不要随意清空：

```text
local.checkUnits.v1      上一版 check 集 + check → 迁移为清单集 + 条目
local.checkLogs.v1       旧多天打卡 → 只取最近完成日
local.customPlans.v2     更早的一级/二级清单 → 清单集 + 条目
local.statistics.v1      旧 target → 每日目标；补齐身高/体重默认项
local.checkSettings.v1
local.checkCategories.v1
local.expense.v1
local.tempTasks.v1       临时项已废弃，不再读取
```

迁移规则：

- 只有 `local.items.v1` 不存在时才迁移；迁移后立即写入新 key。
- 旧 check 的多天打卡无法映射成一次性条目，只取最近一次完成日。
- 新 key 已存在（哪怕空数据）就不再迁移，避免删除后复活。
- `CheckShell` 首次加载完成（`loaded`）后才开启持久化 effect，避免空状态覆盖本地数据。

## 10. 开发与交付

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

## 11. Git 与工作流

- 远程：`git push ict main`
- 用户要求正常 push 时再 push，不需要额外确认。
- **禁止新增 `.github/workflows` 自动部署工作流**；曾因 `deploy-huaweicloud.yml` 每次 push 自动部署并发失败邮件，已删除。
- 部署用直接 scp，不靠 GitHub Actions。
- 不提交 `D:\ict_build` 构建副本或临时 `.dev` / `.tmp` 截图，除非明确需要。

## 12. 验收

最低门槛：

```text
TypeScript 通过
Jest 全绿（当前 30 suites / 173 tests）
Web 交互测试全绿（13 suites / 34 tests，必须 --runInBand）
Release APK 构建成功
真机安装成功
云上 Web 可访问
```

UI 改动后至少验证：

- 底部只有「条目 / 日历 / 清单集 / 统计 / 我的」。
- 条目可新建、多选类别、按类别筛选、勾选完成、删除。
- 清单集可新建；详情可添加条目、按章节批量生成（12×3=36 条）。
- 日历能看计划日与完成日；过去日期可补记，未来日期不可点。
- 统计默认身高/体重/饮水/运动；可开关；记录数值；可设日/周/季目标。
- 统计目标出现在条目页「统计提醒」；点击能跳到统计页并打开记录。
- 统计页不出现「每日记录」；统计提醒不进入条目的完成数。
- 类别可新建/改名/删除；删类别不删条目。
- 「我的」仍有身体档案与华为日历设置。

## 13. 已知坑

- 弹层底部按钮会被键盘遮挡：Sheet 内不要自动聚焦输入框。
- `Sheet` 用 Modal，Web 测试里要查 `document.body` 而不是 `#root`。
- 条目编辑时清空计划日/清单集/备注要显式 `delete`，不能只靠条件展开（否则旧值残留）。
- 日历给上下月补格也能点：点完要同步切换月份。
- 未来日期不允许打卡；`isFutureDay` 用 ISO 字符串比较。
- 删除清单集必须只解除 `setId`，不能连带删除条目。
- 统计目标只做提醒，不要把它写成条目完成记录；否则数值与完成状态会出现两份真相。
- 统计默认四项不能删除，只能关闭；`normalizeStatistics` 会在缺失时补齐。
- 不要用固定日期值或硬编码当前业务日；用 `businessToday()`。
- ADB 坐标点击不稳定，优先用 `uiautomator dump` 的 bounds。

## 14. 华为日历同步

把「有计划日且未完成」的条目写进系统日历的「checkism 待办」账户（`account_name=checkism`、`account_type=LOCAL`）。

- 条目完成后不再产生事件；没有计划日的条目不写，避免刷屏。
- 华为日历**不支持 webcal/.ics 订阅**，只能导入文件或加 CalDAV；所以走 `CalendarContract` 原生写入。
- 原生模块：`app/android/app/src/main/java/com/checkism/app/CalendarModule.kt`
  - `sync(payload)` 增量对账；稳定标识写在事件描述首行 `checkism-sid:<sid>`
  - 全天事件的提醒分钟相对 UTC 零点，本地 09:00 需减去时区偏移（东八区 = 60）
  - `clear()` 先删事件再删日历账户，返回事件条数
- TS：`app/src/calendar/calendarTasks.ts`（纯函数）、`runCalendarSync.ts`、`calendarSyncStore.ts`
- UI：`ProfilePanel`（我的 → 日历）里的开关 + 立即同步 / 清除；不要放进类别弹层。
- 触发：开关开启、条目变化后 1.5s 防抖、回到前台、手动「立即同步」。
- 细节与验证命令见 `docs/huawei-calendar.md`。

## 15. 最近迭代

- 2026-12-02（三）：条目 / 清单集 / 日历 / 统计五部分。条目改为一次性任务，可多类别与顶部筛选；清单集作为项目拆分容器，支持 12 章批量生成；临时项与「今日」移除；统计默认身高/体重/饮水/运动，可开关，支持日/周/季目标并把提醒放进条目页；「每日记录」区块移除。
- 2026-12-02（二）：最小单位 check；清单改为 check 集 + check 集分类，取消一级/二级与四种类型/周期/截止；底部改为「今日 / 日历 / 统计 / 我的」；洞察改为统计；新增月历回看；AI 改为生成 check 集并先预览后保存。
- 2026-11-30：类型收敛为完成型/限额型；完成型条目可设进度、详情无快速记录、洞察按条目；清单页去掉新建入口；设置改弹层、AI 优化收进弹层。
- 2026-11-29：超过型份额（天/周/月/季）+ 周/月/季洞察趋势；清单表单按类型重做；设置支持一级/二级开关、编辑和 AI 迭代。
- 2026-11-29：统一清单改版。取消内置清单与重复/截止区分；底部改为「清单 / 今日 / 洞察 / 我的」；清单可设按天/周/月周期和可选截止日期；移除清单概览；AI 生成支持 period/deadline。
- 2026-11-29：新增华为日历同步（原生 CalendarContract 写入 + 增量对账 + 设置页开关）。
- 2026-11-29：AI 规划返回 `reasoning` / `questions`；预览展示思考过程与问答，基于 `basePlan` 校准阶段目标；云端 fallback 同步按答案调整。
