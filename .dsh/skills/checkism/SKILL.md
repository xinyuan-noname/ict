---
name: checkism-app
description: 开发、排查与交付 checkism（华为 ICT 每日清单 App）时使用：一级/二级自定义清单、四种类型、AI 规划与预览、截止/重复、今日与临时项、统一 UI、构建部署和验收约束。
---

# checkism App

checkism 是华为 ICT 参赛项目：React Native 每日清单 App + Go 后端 + 华为云 ECS 部署。

## 1. 当前信息架构

底部 Tab 固定为：

```text
今日 | 清单 | 洞察 | 我的
```

规则：

- **不再区分内置清单 / 自定义清单**；所有清单都是统一模板，统一在「清单管理」中管理。
- **不再区分重复性 / 截止性**；每个清单可以设置可选截止日期。
- 每个清单可选周期：按天 / 按周 / 按月，决定「今日 / 本周 / 本月」的汇总口径。
- 一级清单只负责分组；二级清单才选择类型：超过型 / 限额型 / 单一完成型 / 多形式完成型。
- 「清单」页显示当前清单详情 + 顶部横向清单切换；没有清单时显示新建入口。
- 「清单管理」只列清单，不再列喝水/服药/运动/英语/花销等内置项。
- 一级、二级都通过「清单管理」创建：
  - `＋ 新建清单` → 一级 AI 规划页（标题、周期、可选截止日期、描述，无模式）
- 二级清单在一级清单的编辑模式下添加，不再有独立「＋ 二级清单」入口。
- 一级、二级 AI 生成都必须先进入预览页，确认后才保存。
- 不提供「清单概览」区块；清单详情直接展示类型、周期、截止日期、执行说明和记录。


## 2. 清单类型

```ts
type CustomPlanMetric = 'exceed' | 'limit' | 'completion' | 'multi'; // multi 仅兼容旧数据
```

| 类型 | 语义 | 单位 |
|---|---|---|
| 超过型 | 越高越好，可设置周期份额 | 可自定义 |
| 限额型 | 额度内使用 | 可自定义 |
| 完成型 | 逐项完成，可拆多个事项/形式（合并原单一完成型与多形式完成型） | 可自定义 |

类型只出现在二级清单，**一级清单不显示类型**；同一一级清单下允许类型混合。旧 `multi` 数据加载后按「完成型」展示。

关键文件：

- `app/src/model/customPlan.ts`：`CustomPlan`、`CustomSkill.metric`、`CUSTOM_PLAN_METRICS`
- `app/src/model/customTemplates.ts`：三种模板（超过/限额/完成）
- `app/src/features/custom/RootCreatePanel.tsx`：一级 AI 规划 + 预览
- `app/src/features/custom/ChildCreatePanel.tsx`：二级创建 + AI 预览
- `app/src/features/custom/CustomPanel.tsx`：已保存清单的详情、进度、统计
- `app/src/features/settings/CheckSettingsPanel.tsx`：清单管理

## 3. 今日

「今日」页包含两个顶部子 Tab：

```text
今日 | 临时项
```

- 今日：汇总全部已开启清单与临时项。
- 二级清单关闭后不再出现在今日。
- 临时项：只对当天生效，支持新增、勾选、删除，保存到 `local.tempTasks.v1`。
- 截止项显示 `截止 YYYY-MM-DD`。

文件：

- `app/src/screens/DailyPage.tsx`
- `app/src/check/tempTaskStore.ts`
- `app/src/check/tempTask.ts`

## 4. 内置清单（UI 已取消）

2026-11-29 起，喝水 / 服药 / 运动 / 英语 / 花销不再出现在清单页、今日页、洞察页和清单管理中，统一改用四种模板。

- 旧本地数据键（`local.checkSettings.v1`、`local.checkCategories.v1`、饮水/服药/运动/英语/花销 store）**不要删除**，保留兼容；当前 UI 不读取这些内置清单数据。
- 旧的自定义清单数据仍读取 `local.customPlans.v2`；旧的 `mode` 字段保留但不再驱动 UI。
- 不要重新把内置清单入口加回底部 Tab 或清单管理。
- 身体档案/饮水目标仍在「我的」页保留为历史资料，不再对应内置清单。


## 5. AI 规划

接口：

```text
POST /v1/custom-plans/generate
```

请求字段：`need`、`mode`、`deadline`、`scope`（`root` / `skill`）、`skillName`、`unit`、`metric`、`answers`、`basePlan`。  
响应字段：`plan`、`reasoning[]`、`questions[]`、`traceId`。

客户端：

- `app/src/api/customPlanApi.ts`
- `CustomPlanApi.generate(token, need, mode, deadline?, options)`
- 展示组件：`app/src/features/custom/PlanThinking.tsx`、`PlanQa.tsx`
- 旧服务端兜底：`app/src/features/custom/planGuidance.ts`

流程：

1. 用户输入规划描述。
2. 客户端先展示规划过程：理解目标 → 拆分清单 → 量化指标 → 设计阶段 → 难度校准 → 可执行性检查。
3. 服务端返回一级/二级草稿 + `reasoning` + 4 个 `questions`（时间 / 基础 / 节奏 / 强度）。
4. 预览页展示 reasoning 时间线和问答卡；一级预览还要为每个二级清单选定类型。
5. 用户回答后携带 `basePlan` + `answers` 再次调用；服务端按答案调整 `start` / `end` / `steps`，返回新的 reasoning。
6. 用户确认后才写入 `createCustomPlanState`。

约束：

- 一级 `scope=root`；二级 `scope=skill` + `skillName` / `unit` / `metric`，服务端只保留 1 个 skill。
- `reasoning` 是可复核的规划步骤，不要描述成模型的隐藏思维链。
- 服务端 `calibratePlanDifficulty` 用「周期 × 每日基准 × 强度」给阶段总目标兜底：明显偏低的计划会在「难度校准」步骤里被抬高并给出算式；限额型不强制抬高。
- 云端无 Ollama 时开 `OLLAMA_FALLBACK=1`；回退路径也必须按 `answers` 调整目标，否则问答就是假的。
- 预览页必须保留“确认后才保存”的路径，生成结果不能直接落库。

## 6. 周期与截止日期

- `CustomPlan.period?: 'day' | 'week' | 'month' | 'quarter'`，默认 `day`；二级可覆盖 `CustomSkill.period`。
- `CustomPlanState.periodsBySkill` 保存每个二级的实际周期，`createCustomPlanState` / 加载旧数据时按 `skill.period ?? plan.period ?? 'day'` 初始化。
- 周期汇总用 `customPeriodCount(daily, period, today)`：
  - 按天 = 今天；
  - 按周 = 本周一至今天；
  - 按月 = 本月 1 号至今天；
  - 按季 = 本季度首日至今天。
- `CustomPlan.deadline?: 'YYYY-MM-DD'` 是**可选**字段，不再要求清单是「截止型」。
- 创建一级清单：填写标题、检查周期、可选截止日期，再选类型或 AI 规划。
- 创建二级清单：选一级、类型、单位、周期；截止日期继承一级，在一级详情修改。
- 清单详情可编辑标题、周期、截止日期；截止日期可清空。
- 截止日期使用统一组件 `app/src/ui/DateField.tsx`，不要用文本输入或旧 `DatePickerModal`。
- 日历同步只写有合法截止日期的清单，不再判断 `mode`。

## 7. UI 统一规则

- 所有超过型清单共用 `app/src/ui/MetricHero.tsx`。
- 日期选择统一用 `DateField`。
- 通用组件入口：`app/src/ui/primitives.tsx`。
- 不要新增平行卡片语言；沿用 `Surface / SectionHeader / Pill / AppButton / StatTile / Segmented`。
- 一级不显示类型；类型只出现在二级创建页、二级详情和设置里的二级行。
- 二级类型在创建时选定；一级 AI 预览要为每个二级清单选类型；二级预览可改类型并重塑系列。
- 执行页的「二级类型」「检查周期」只读显示，点「编辑」后才出现选项；改完点「完成」，进度保留。
- 不再出现「清单概览」「重复性」「截止性」等字样。
- 清单切换使用大卡片；一级卡片只显示二级数量/周期/截止日期，不显示一级类型；二级详情用类型主色（超过蓝、限额金、完成绿）。
- 超过型份额：`CustomSkill.quotas` 按 `day/week/month/quarter` 配置，`customSkillQuota` 取当前周期值，未配置时用按天份额 ×7/30/90 折算；详情「设置」里编辑。
- 洞察：`customPeriodTrend` 生成周 7 天 / 月按周分桶 / 季按月的 LineChart 数据，配合份额完成率统计。
- 完成型在详情里可「管理条目」：改名、删除、新增，保存后保留已有勾选进度。
- 超过型总量目标可在设置里编辑，也可留空；留空后显示「总量 未设置」，周期份额不受影响。
- 每次快速记录写 `recordsBySkill` 并显示「撤回上一条」；勾选事项可以直接取消勾选。
- 设置中一级、二级都有开关和「编辑」；二级还有「删除」；编辑模式下进入详情编辑，AI 优化也在编辑页内，不再单独放「迭代」入口。
- 有截止日期时，超过/限额型自动生成阶段性成就：7 / 14 / 30 / 45 天累计达标，以及当前月到截止月的每月成就（🔓/🔒 展示）。
- 清单详情不要统一用勾选表单：超过/限额显示「最近记录」，完成型显示「清单事项」勾选。
- 不使用弹窗做一级/二级创建；直接进入页面。
- 不把「每日」写回界面，统一叫「今日 / 本周 / 本月」。

## 8. 数据与存储

自定义清单：

```text
local.customPlans.v2
```

其他：

```text
local.checkSettings.v1
local.checkCategories.v1
local.expense.v1
local.tempTasks.v1
local.menusClosedDefault.v1
```

登录后的喝水数据走云端 `CheckStore`；服药/运动/英语/花销有本地 store。不要随意清空旧 key。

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
- 不提交 `D:\ict_build` 构建副本或临时 `.dev` 截图，除非明确需要。

## 11. 验收

最低门槛：

```text
TypeScript 通过
Jest 全绿（当前 25 suites / 147 tests）
Release APK 构建成功
真机安装成功
云上 Web 可访问
```

UI 改动后至少验证：

- 底部只有「清单 / 今日 / 洞察 / 我的」
- 清单页不再出现生活 / 英语等内置清单
- 清单管理只列清单，不列内置项
- 创建页有周期（按天/周/月）和可选截止日期，没有重复/截止模式
- 清单详情没有「清单概览」
- 今日页只汇总已开启清单和临时项
- 截止日期可设置、可清空
- 日期选择器样式一致

## 12. 已知坑

- 设置弹层底部按钮在键盘打开时会被键盘遮挡；操作前先收起键盘。
- ADB 坐标点击不稳定，优先用 `uiautomator dump` 的 bounds。
- 新建自定义清单后必须启用该一级分类，否则分类回落会跳回内置页。
- `CustomPanel` 空一级清单需要显示二级创建入口，不能白屏。
- 不要用固定日期值或硬编码当前业务日；用 `businessToday()`。
- 不要把类型重新上提到一级；二级可以混合类型。

## 13. 华为日历同步

把截止清单与今日临时项写进系统日历的「checkism 待办」账户（`account_name=checkism`、`account_type=LOCAL`）。

- 华为日历**不支持 webcal/.ics 订阅**，只能导入文件或加 CalDAV；所以走 `CalendarContract` 原生写入。
- 原生模块：`app/android/app/src/main/java/com/checkism/app/CalendarModule.kt`
  - `sync(payload)` 增量对账；稳定标识写在事件描述首行 `checkism-sid:<sid>`
  - 全天事件的提醒分钟相对 UTC 零点，本地 09:00 需减去时区偏移（东八区 = 60）
  - `clear()` 先删事件再删日历账户，返回事件条数
- TS：`app/src/calendar/calendarTasks.ts`（纯函数）、`runCalendarSync.ts`、`calendarSyncStore.ts`（`local.calendarSync.v1`）、`app/src/native/CalendarModule.ts`
- UI：`ProfilePanel`（我的 → 日历）里的开关 + 立即同步 / 清除；**不要**放进「清单管理」，它按重复/截止分两个窗口会出现两份
- 触发：开关开启、清单变化后 1.5s 防抖、回到前台、手动「立即同步」
- 只写有日期约束的待办；重复型清单不产生事件
- 细节与验证命令见 `docs/huawei-calendar.md`

- 新建清单页有「复刻生活清单模板（喝水 / 服药 / 运动 / 花销 / 英语）」，用于回归验证旧生活清单；模板带截止日期、周期份额和阶段性成就。
## 14. 最近迭代

- 2026-11-30：完成型条目可改名/删除/新增；超过型总量可编辑可留空；编辑与 AI 优化统一到编辑页，测试数 147。
- 2026-11-29：超过型份额（天/周/月/季）+ 周/月/季洞察趋势；清单表单按类型重做；设置支持一级/二级开关、编辑和 AI 迭代。
- 2026-11-29：统一清单改版。取消内置清单与重复/截止区分；底部改为「清单 / 今日 / 洞察 / 我的」；清单可设按天/周/月周期和可选截止日期；移除清单概览；AI 生成支持 period/deadline。
- 2026-11-29：新增华为日历同步（原生 CalendarContract 写入 + 增量对账 + 设置页开关）。
- 2026-11-29：临时项支持 `target` / `doneCount` 按次打卡，加号弹窗设定今天次数。
- 2026-11-29：AI 规划返回 `reasoning` / `questions`；一级/二级预览展示思考过程与问答，基于 `basePlan` 校准阶段目标；云端 fallback 同步按答案调整。
- 2026-11-29：二级类型改为创建时选定、执行页只读、编辑模式才可改；服务端增加「周期 × 每日基准 × 强度」难度校准和强度问答。

