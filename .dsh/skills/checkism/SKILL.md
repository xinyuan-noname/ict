---
name: checkism-app
description: 开发、排查与交付 checkism（华为 ICT 每日 check App）时使用：一次性条目、多类别筛选、清单拆分、日历回看、默认统计与日/周/季目标、AI 生成清单、统一 UI、构建部署和验收约束。
---

# checkism App

checkism 是华为 ICT 参赛项目：React Native 条目 / 清单 / 日历 / 统计 App + Go 后端 + 华为云 ECS 部署。

## 1. 当前信息架构

底部 Tab 固定为：

```text
条目 | 日历 | 清单 | 统计 | 我的
```

规则：

- **条目是一次性任务**：一条条目就是一件可以一次完成的事（如「完成第一章·笔记」），完成即结束，不再每天重复。
- **条目可多类别**：`categoryIds` 是数组；条目页顶部按类别筛选，筛选本身也支持多选取并集（全部 / 多个类别 / 未分类）。
- **清单是拆分容器**：把一个目标拆成若干条目。例如 12 章复习 → 每章「笔记 / 例题 / 错题」；支持按章节批量生成。
- **清单条目要安排日期才进条目页**：`scheduleDays` + `slot`；未安排的清单条目只在清单里显示，不进入条目页；非清单条目仍始终显示。
- **清单共享一个类别**：清单上的 `categoryId` 会同步到其中所有条目；清单可设 `deadline`，完成时间后进入「已结束」，其条目不再进入条目/日历。
- **条目可归入一个清单，也可以不归入**；清单只是归属，不是层级。
- **日历与清单是分开的两个 tab**；日历按计划日（dueDay）与完成日（doneDay）回看。
- **统计默认身高 / 体重 / 饮水 / 运动**，可创建日 / 周 / 季目标。统计页只显示已启用的统计；开关收进右上角「统计设置」，不再有「已关闭」列表，也不再提供自定义统计创建入口。
- **统计页是管理页**：顶部是统计子项 nav，选中一项后显示柱状图 + 折线趋势 + 目标线；数值仍在卡片「记录」里录入。
- **条目页不再显示统计提醒**；目标只在统计页计算与展示。
- **顶部齿轮随当前页变化**：条目=类别管理、日历=日历设置、清单=清单设置、统计=统计设置；「我的」不显示齿轮。
- **不再有「今日」tab、临时项、check 最小单位、check 集分类**；旧数据一次性迁移成条目。
- 类别管理在条目页齿轮（无障碍名 `管理类别`）；清单与条目在各自页面创建。
- AI 生成清单：先预览条目与规划思路，确认后才保存。

## 2. 数据模型与关键文件

```text
app/src/model/item.ts               Item / ItemSet / ItemCategory / ItemsState + 多选筛选、活动/过期、安排日/时段、可见性
app/src/model/markdownList.ts       Markdown 清单解析 / 导出 / 文件名 / 全角标点兼容
app/src/model/statistic.ts          Statistic / StatGoal / 周期起点 / 目标进度 / 日周月季图表桶
app/src/model/goalReminder.ts       统计目标 → 条目页提醒行
app/src/model/calendarMonth.ts      月视图 42 格、月份加减、日期文案（UTC）
app/src/model/legacyItemsMigration.ts  旧 checkUnits / customPlans → 条目与清单
app/src/check/itemStore.ts          local.items.v1 + 旧数据迁移
app/src/check/statisticStore.ts     local.statistics.v2（读 v1 迁移）
app/src/features/items/ItemsPage.tsx
app/src/features/items/ItemSheet.tsx
app/src/features/items/itemUi.tsx   ItemRow / 类别筛选 / 多选类别 / 清单选择
app/src/features/items/aiDraft.ts   plan.skills → 条目标题 + 条目语言规划步骤
app/src/features/calendar/CalendarPage.tsx
app/src/features/calendar/ArrangeSheet.tsx  日历把清单条目安排到某天 / 时段
app/src/features/settings/PageSettingsSheets.tsx  日历 / 清单 / 统计的随页设置
app/src/features/sets/SetsPage.tsx
app/src/features/sets/SetSheet.tsx
app/src/features/sets/ChapterSheet.tsx  按章节批量生成
app/src/features/sets/AiSetPanel.tsx    AI 生成清单
app/src/features/stats/StatisticsPage.tsx
app/src/features/stats/StatChart.tsx     柱状 + 折线 + 目标线（纯 View，无图表依赖）
app/src/features/categories/CategoryManager.tsx
app/src/screens/CheckShell.tsx      五 tab、加载/持久化、类别弹层、AI 路由
```

关键约束：

- 条目 id 全局唯一；条目完成后 `doneDay` 有值，取消完成会删除该字段。
- 删除清单会**连同其中的条目一起删除**（不可恢复）；类别删除只从 `categoryIds` 里移除，不删除条目。
- 统计目标不产生条目记录；条目页的提醒由 `goalReminder` 实时推导，不写入条目存储。
- 日期一律用 `businessToday()`（UTC+8 业务日），不要硬编码。

## 3. 条目页

- 顶部不再有「待完成 / 今日完成 / 全部条目」汇总卡，也**不再显示统计提醒**；直接从类别筛选开始。
- 类别筛选：全部、每个类别（带数量）、有未分类时的「未分类」；**筛选支持多选，取并集**；「全部」清空选择。
- 条目列表：
  - 非清单条目始终显示；
  - 清单条目只有在 `scheduleDays` 包含今天时才显示，未安排的清单条目不进入条目页；
  - 已完成的清单条目只在完成当天保留，后续安排日不再出现；
  - 所属清单已过完成时间的条目隐藏；
  - 未完成在前，按计划日升序；已完成按完成日倒序。
- 一行包含：完成圆圈、标题、清单、完成日/计划日、类别、备注、安排日与时段。
- 新建/编辑条目用 Sheet：标题、多选类别、可选清单、可选计划日（`DateField`）、备注、删除。
- 文件：`ItemsPage.tsx`、`ItemSheet.tsx`、`itemUi.tsx`。

## 4. 日历

- 月视图：周一为第一列，固定 42 格；今天描边、选中填充；完成日显示 1–4 个点，超过 4 个显示 `+`。
- 月份可前进/后退，「下个月」最多到当前月；点上下月补格会同时切换月份。
- 月汇总：本月完成、活跃天数、连续完成（按完成日）。
- 选中日明细：
  - 「这天完成」：`doneDay === 选中日` 的条目，点圆圈取消完成；
  - 「计划条目」：`dueDay === 选中日` 且未完成的条目，点圆圈补记为当天完成；
  - 未来日期不能打卡，只展示计划。
- **过期预警**：计划日 / 安排日全部过去且未完成的条目显示在月卡下方的红色「N 条条目已过期」卡片里，点行即记为今天完成；月视图对应日期右上角有红点。
- **时段**：选中日期下的计划条目按「早上 / 下午 / 晚上 / 全天」分组；`slot` 来自条目的安排。
- **日历安排**：选中今天或未来日期时，计划条目标题旁有「＋ 安排」，打开 `ArrangeSheet`，可把清单条目追加到该日，选择时段；已在该日的条目标记为已安排且不可取消，取消需到条目安排里改。
- **日历设置**（齿轮）：显示/隐藏「这天完成」、显示/隐藏过期预警，存 `local.viewPrefs.v1`。
- **日历新建条目**：选中日标题下有「＋ 新建条目」（空态用大按钮）；点击直接打开 `ItemSheet`，不再跳去条目页；`defaultDueDay` 为选中日。保存后当天计划里立即出现。
- 过期预警与日历数据都只用 `activeItems`（所属清单已结束的条目排除）。
- 文件：`features/calendar/CalendarPage.tsx`、`model/calendarMonth.ts`。

## 5. 清单

- 列表页：每个清单卡片显示名称、说明、`x/y` 条目、共享类别与完成时间；进行中的清单在上，过期的在「已结束」分组（半透明，仍可进入管理）。
- 详情页（仍在清单 tab 内）：
  - 返回、编辑清单、导出 Markdown、进度百分比；
  - 名称下方显示共享类别与「截止 / 已结束」日期；
  - 「＋ 添加条目」：打开条目 Sheet，默认归属当前清单并带上共享类别；条目 Sheet 里有「安排」区，可加多个安排日并选时段；
  - 「按章节批量生成」：章节数、单位、前缀、每章条目、开始日期、时段；第 1 章安排到开始日期，之后每天一章，每章条目共用该日与时段；
  - 条目列表按 Markdown 分组（`sectionPath`）分节展示，显示每个条目的安排日 / 时段或「未安排 · 不在条目页显示」，完成勾选；
  - 删除清单：清单里的条目一并删除；
- 新建/编辑清单 Sheet：名称、图标、说明、共享类别（单选）、完成时间（可选）；完成时间当天仍有效，次日进入已结束。
- 清单设置（齿轮）：显示 / 隐藏「已结束」清单，存 `local.viewPrefs.v1`。
- 清单类别变更时，`CheckShell.saveSet` 会把新类别加到清单内所有条目，并移除旧共享类别；删除类别会清空清单的 `categoryId`。
- 文件：`SetsPage.tsx`、`SetSheet.tsx`、`ChapterSheet.tsx`、`AiSetPanel.tsx`、`ImportMarkdownSheet.tsx`、`ExportMarkdownSheet.tsx`。

## 5.1 Markdown 导入 / 导出

- 导入入口：清单列表「导入 Markdown」；导出入口：清单详情右上「导出 Markdown」。
- 约定：
  - `# 标题` → 清单名（没有则用文件名 / 默认名）；
  - `##` / `###` … → 条目的 `sectionPath`；清单详情按分组显示；
  - `- [ ]` / `- [x]`（也支持 `*`、`+`、数字列表）→ 条目；`[x]` 导入为已完成；
  - 紧跟在条目后的 `> 备注` → 条目 note；标题下的引用忽略；
  - 代码块内容不导入；最多 500 条。
- 导入的 `[x]` 会记为**今天完成**（Markdown 没有完成日期）。
- 导入时可多选类别，应用到整批条目；也可以点「✨ 让 AI 生成清单」跳到 AI 流程。
- 导出：`# 清单名` + 按 `sectionPath` 逐级输出 `##` / `###` + `- [x]` / `- [ ]` + `  > 备注`；分类、计划日、完成日不写入 Markdown。
- 平台：Web 支持选择 `.md` 文件与下载 `.md`；Android 用粘贴导入，导出通过系统分享 / 复制（未接原生文件选择器）。
- 文件：`model/markdownList.ts`（解析 / 导出纯函数）、`features/sets/ImportMarkdownSheet.tsx`、`ExportMarkdownSheet.tsx`。
- 已用 `D:\project\STUDY\english.md` 验证：44 条条目、7 个分组、完成状态与 `> 日期` 备注都能正确导入。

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

- 页面顶部第一行是**统计子项 nav**（横向滚动）：只列出已启用的统计，选中一项只显示该统计的详情卡；没有「我的统计」标题行、不显示「x 项开启」、没有「＋ 自定义统计」入口、没有「已关闭」列表。
- 第二行是「日 / 周 / 月 / 季」切换；卡片：默认值、图表、目标列表、记录、＋目标。卡片内不再有「开启」开关。
- 图表 `StatChart`：柱状（周期值）+ 折线（趋势）+ 目标虚线；纯 View 实现，不引入图表库。
- 图表桶 `statisticChartBuckets`：日=最近 7 天、周=最近 6 周、月=最近 6 个月、季=最近 4 季；累计型按桶求和，取最新型取桶内最后一条；目标线与达标只看日 / 周 / 季目标（月没有目标）。
- 记录 Sheet：填今天数值；快捷按钮基于每日目标 1/4、1/2、目标；可清空今天。数值仍存在统计页。
- 目标 Sheet：每个统计每周期最多一个目标（日 / 周 / 季）；可删除；已有目标会显示当前进度与状态。
- 达标：达到型「本周期值 ≥ 目标」，限额型「本周期值 ≤ 上限」；没有记录不算达标。
- 关闭的统计只在右上角「统计设置」里管理；关闭后不在统计页出现，没有「已关闭」折叠区，卡片上也没有开关。
- 统计设置（齿轮）：列出所有统计（含已关闭与历史自定义统计）的开关，切换启用状态。
- 统计页不再提供自定义统计创建入口；已有自定义统计数据保留，可在统计设置里开关。
- **页面不出现「每日记录」字样**；基础四项是默认统计，不是内置清单。
- 文件：`features/stats/StatisticsPage.tsx`、`features/stats/StatChart.tsx`、`model/statistic.ts`、`model/goalReminder.ts`。

## 7. AI 生成清单

接口沿用：

```text
POST /v1/custom-plans/generate
```

流程：

1. 清单页 →「✨ AI 帮我拆分清单」。
2. 描述项目（或点预设：12 章复习 / 课程项目 / 毕业论文 / 搬家）。
3. 客户端显示加载中的规划时间线（理解目标 → 拆成条目 → 控制数量 → 可执行性检查）。
4. 服务端返回 `plan.skills`；`planToItemTitles` 把每条 skill 映射为一条条目标题（去重）。
5. 预览：清单名称、条目列表（可删除、可追加）、`buildItemReasoning` 规划步骤、`PlanQa` 问答。
6. 回答后带 `basePlan` + `answers` 再调一次；更新条目草稿与规划步骤。
7. 点「创建清单」后才写入清单与条目。

约束：

- 游客 / 未登录：显示登录门槛，不调用 API；游客仍可手动创建清单。
- 不使用服务端旧版「一级 / 二级清单 / 设计阶段」reasoning；客户端用条目语言重新生成。
- 生成结果绝不直接落库，必须预览确认。
- 文件：`features/sets/AiSetPanel.tsx`、`features/items/aiDraft.ts`、`api/customPlanApi.ts`、`features/custom/PlanThinking.tsx`、`PlanQa.tsx`。

## 8. UI 统一规则

- 通用组件入口：`app/src/ui/primitives.tsx`；沿用 `Surface / SectionHeader / Pill / AppButton / StatTile / Segmented / ProgressBar / Sheet`。
- 条目行统一 `ItemRow`；类别筛选统一 `CategoryFilterBar`；多选类别统一 `CategoryMultiPicker`。
- 底部弹层用于：新建/编辑条目、新建/编辑清单、章节批量生成、统计记录、统计目标、类别管理。
- 清单详情与 AI 页是整页，不使用弹窗。
- 弹层里不要 `autoFocus`：键盘会遮住底部按钮。
- 清单条目安排用条目 Sheet 内联「安排」区（多个日期 chips + 时段 + DateField），日历追加用 `ArrangeSheet`。
- 顶部齿轮必须按 tab 分流：条目→类别管理、日历→日历设置、清单→清单设置、统计→统计设置；不要再用一个「管理类别」包打天下。
- 删除确认用 `components/AppDialog` 的 `showDialog`（Web 上 `Alert.alert` 不可靠；华为日历是 Android-only 例外）。
- 主色统一 `feature.custom`；类别图标用 emoji，不新增平行卡片语言。
- 不要出现「今日」「临时项」「check 集」「每日记录」等旧 IA 用语。

## 9. 数据与存储

现行 key：

```text
local.items.v1           { categories, sets, items }
local.statistics.v2      Statistic[]（默认四项 + goals + records）
local.calendarSync.v1    华为日历同步状态
local.viewPrefs.v1       随页设置：显示已结束清单 / 日历显示完成 / 日历显示过期预警
```

兼容 / 迁移来源，不要随意清空：

```text
local.checkUnits.v1      上一版 check 集 + check → 迁移为清单 + 条目
local.checkLogs.v1       旧多天打卡 → 只取最近完成日
local.customPlans.v2     更早的一级/二级清单 → 清单 + 条目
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
Jest 全绿（当前 31 suites / 192 tests）
Web 交互测试全绿（13 suites / 40 tests，必须 --runInBand）
Release APK 构建成功
真机安装成功
云上 Web 可访问
```

UI 改动后至少验证：

- 底部只有「条目 / 日历 / 清单 / 统计 / 我的」。
- 条目可新建、多选类别、按类别筛选（筛选也支持多选并集）、勾选完成、删除；条目页不再有顶部三项汇总。
- 清单可新建；详情可添加条目、按章节批量生成（12×3=36 条，从开始日期起每天安排一章）；清单可设共享类别和完成时间，过期清单进「已结束」，其条目从条目/日历隐藏。
- 清单条目未安排时不出现在条目页；安排日才出现；日历可把清单条目追加到某天并选时段。
- 日历能看计划日、完成日与安排日；按早上 / 下午 / 晚上 / 全天分组；过去日期可补记，未来日期不可点；过期未完成条目在日历红色预警。
- 统计默认身高/体重/饮水/运动；顶部子项 nav 切换统计；统计页没有「我的统计 / x 项开启 / 自定义统计 / 已关闭 / 周期提示」；卡片没有开启开关，开关在统计设置里；可记录数值、设日/周/季目标；按日/周/月/季显示柱状 + 折线 + 目标线。
- 条目页不显示统计提醒。
- 顶部齿轮随当前页变化：条目类别 / 日历设置 / 清单设置 / 统计设置。
- 日历点「＋ 新建条目」直接打开新建栏，计划日默认选中日。
- 清单可导入 Markdown（`#` 名称 / `##` 分组 / `- [x]` 完成），并导出为 `.md`；导出再导入能还原分组与完成状态。
- 类别可新建/改名/删除；删类别不删条目。
- 「我的」仍有身体档案与华为日历设置。

## 13. 已知坑

- 弹层底部按钮会被键盘遮挡：Sheet 内不要自动聚焦输入框。
- `Sheet` 用 Modal，Web 测试里要查 `document.body` 而不是 `#root`。
- 条目编辑时清空计划日/清单/备注要显式 `delete`，不能只靠条件展开（否则旧值残留）。
- 日历给上下月补格也能点：点完要同步切换月份。
- 未来日期不允许打卡；`isFutureDay` 用 ISO 字符串比较。
- 删除清单必须连同其条目一起删除，避免留下无归属条目。
- 统计目标只做提醒，不要把它写成条目完成记录；否则数值与完成状态会出现两份真相。
- Markdown 导入的 `[x]` 没有完成日期，统一记为导入当天；导入前要提示用户。
- Web 的 `navigator.clipboard` 在非安全上下文可能不可用，失败时提示手动选择文本；`Blob` 下载不受影响。
- Android 没有接系统文件选择器：导入靠粘贴，导出走 `Share.share`；不要把 Web 的 DOM 文件 API 用到原生分支。
- 统计默认四项不能删除，只能关闭；`normalizeStatistics` 会在缺失时补齐。
- 统计页不要再出现「我的统计 / x 项开启 / 自定义统计 / 已关闭」；开关只在统计设置里。关闭后的统计由设置重新打开，不要恢复已关闭列表。
- 日历「＋ 新建条目」必须打开 `ItemSheet`；不要再 switchTab 到条目页。新建栏 `defaultDueDay` 用当前选中日。
- 清单完成时间当天仍有效（`today <= deadline`）；过期清单的条目只能从「已结束」进入管理，不要从条目页绕过隐藏规则。
- 清单条目只有在 `scheduleDays` 包含当天时才进条目页；未安排不要回退成「全部显示」。
- 已完成清单条目只在完成当天保留，不要让它出现在后续安排日。
- 日历「＋ 安排」只追加新条目；当天已安排的条目应显示为已安排且不可取消，避免误改早上/下午/晚上时段。
- 清单共享类别变更要把类别同步到其中所有条目；删除类别要同时清空 `ItemSet.categoryId`。
- 图表用纯 View 绘制，折线依赖 `onLayout` 宽度；不要在首帧宽度为 0 时假设线段已存在。
- 统计图表的目标线只取对应周期目标；月视图没有「月目标」，不要硬造目标值。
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

- 2026-12-14（七）：统计页精简：删除「我的统计 / x 项开启 / 自定义统计 / 已关闭 / 周期提示」，卡片移除开启开关；统计开关只在右上角统计设置里，关闭后统计页不显示。日历选中日「＋ 新建条目」改为直接打开新建栏并带出选中日计划日。
- 2026-12-03（六）：统计改为子项顶部 nav（身高 / 体重 / 饮水 / 运动 / 自定义），一次只显示一项图表；条目页移除统计提醒；清单条目增加安排日与时段（早上 / 下午 / 晚上 / 全天），未安排不进条目页，批量生成从开始日期起每天一章；日历按天展开时段并可「＋ 安排」清单条目；顶部齿轮按当前页切换为类别 / 日历 / 清单 / 统计设置。
- 2026-12-03（五）：条目页去掉顶部三项汇总；类别筛选支持多选并集；清单增加共享类别与完成时间，过期清单进「已结束」且条目从条目/日历隐藏；日历增加过期条目红色预警与月份红点；统计页删除顶部说明卡，改为管理页 + 日/周/月/季柱状图 / 折线趋势 / 目标线；Markdown 解析兼容中文输入法全角标点。
- 2026-12-02（四）：清单支持 Markdown 导入 / 导出。`# 标题` → 清单名，`##/###` → 条目分组 `sectionPath`，`- [x]` → 已完成，`> 备注` → 条目备注；Web 可选文件 / 下载 `.md`，Android 用粘贴与分享；已用 `D:\project\STUDY\english.md` 验证 44 条 / 7 分组。
- 2026-12-02（三）：条目 / 清单 / 日历 / 统计五部分。条目改为一次性任务，可多类别与顶部筛选；清单作为项目拆分容器，支持 12 章批量生成；临时项与「今日」移除；统计默认身高/体重/饮水/运动，可开关，支持日/周/季目标并把提醒放进条目页；「每日记录」区块移除。
- 2026-12-02（二）：最小单位 check；清单改为 check 集 + check 集分类，取消一级/二级与四种类型/周期/截止；底部改为「今日 / 日历 / 统计 / 我的」；洞察改为统计；新增月历回看；AI 改为生成 check 集并先预览后保存。
- 2026-11-30：类型收敛为完成型/限额型；完成型条目可设进度、详情无快速记录、洞察按条目；清单页去掉新建入口；设置改弹层、AI 优化收进弹层。
- 2026-11-29：超过型份额（天/周/月/季）+ 周/月/季洞察趋势；清单表单按类型重做；设置支持一级/二级开关、编辑和 AI 迭代。
- 2026-11-29：统一清单改版。取消内置清单与重复/截止区分；底部改为「清单 / 今日 / 洞察 / 我的」；清单可设按天/周/月周期和可选截止日期；移除清单概览；AI 生成支持 period/deadline。
- 2026-11-29：新增华为日历同步（原生 CalendarContract 写入 + 增量对账 + 设置页开关）。
- 2026-11-29：AI 规划返回 `reasoning` / `questions`；预览展示思考过程与问答，基于 `basePlan` 校准阶段目标；云端 fallback 同步按答案调整。
