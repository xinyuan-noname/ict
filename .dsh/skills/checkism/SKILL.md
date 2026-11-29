---
name: checkism-app
description: 开发、排查与交付 checkism（华为 ICT 每日清单 App）时使用：一级/二级自定义清单、四种类型、AI 规划与预览、截止/重复、今日与临时项、统一 UI、构建部署和验收约束。
---

# checkism App

checkism 是华为 ICT 参赛项目：React Native 每日清单 App + Go 后端 + 华为云 ECS 部署。

## 1. 当前信息架构

底部 Tab 固定为：

```text
重复 | 截止 | 今日 | 洞察 | 我的
```

规则：

- 「重复」「截止」是两种清单模式，不是清单类型。
- 一级清单只负责分组，**不区分类型**。
- 二级清单才选择类型：超过型 / 限额型 / 单一完成型 / 多形式完成型。
- 一级、二级都通过「清单管理」创建：
  - `＋ 一级清单` → 一级 AI 规划页（标题 + 描述，无类型）
  - `＋ 二级清单` → 二级创建页（先选一级、再选类型/单位、AI 生成）
- 两个入口都直接进入独立页面，不弹窗，不共用生成页。
- 一级、二级 AI 生成都必须先进入预览页，确认后才保存。
- 截止性二级页显示并同步所属一级的截止日期。

## 2. 清单类型

```ts
type CustomPlanMetric = 'exceed' | 'limit' | 'completion' | 'multi';
```

| 类型 | 语义 | 单位 |
|---|---|---|
| 超过型 | 越高越好 | 可自定义 |
| 限额型 | 额度内使用 | 可自定义 |
| 单一完成型 | 逐项完成一次 | 不需要 |
| 多形式完成型 | 多种形式分别完成 | 可自定义 |

类型可以下放到每个二级清单，同一一级清单下允许多种类型混合。

关键文件：

- `app/src/model/customPlan.ts`：`CustomPlan`、`CustomSkill.metric`、`CUSTOM_PLAN_METRICS`
- `app/src/model/customTemplates.ts`：四种模板
- `app/src/features/custom/RootCreatePanel.tsx`：一级 AI 规划 + 预览
- `app/src/features/custom/ChildCreatePanel.tsx`：二级创建 + AI 预览
- `app/src/features/custom/CustomPanel.tsx`：已保存清单的详情、进度、统计
- `app/src/features/settings/CheckSettingsPanel.tsx`：清单管理

## 3. 今日

「今日」页包含两个顶部子 Tab：

```text
今日 | 临时项
```

- 今日：汇总已开启的截止清单、生成清单和基础清单。
- 一级分类关闭后，其二级清单不再出现在今日。
- 临时项：只对当天生效，支持新增、勾选、删除，保存到 `local.tempTasks.v1`。
- 截止项显示 `截止 YYYY-MM-DD`。

文件：

- `app/src/screens/DailyPage.tsx`
- `app/src/check/tempTaskStore.ts`
- `app/src/check/tempTask.ts`

## 4. 已有内置清单（迁移未完成）

内置清单仍存在，不能直接删除：

- 喝水：ml 目标、杯量、身体档案公式
- 服药：药物、剂量、时段
- 运动：步行/骑行/跑步/游泳、距离、时长
- 花销：额度、账本、周期
- 英语：听/说/读/写、词表、日/周/月目标

用户希望未来用「四种自定义类型模板 + 远端大模型」复刻内置清单，但目前通用模板没有这些独立引擎，直接删除会丢计算和历史数据。改动前必须保留导出/迁移方案。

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

## 6. Deadline 与 Repeated

- `CustomPlan.mode: 'recurring' | 'deadline'`
- `CustomPlan.deadline?: 'YYYY-MM-DD'`
- 一级、二级创建页都跟随当前 Tab 的模式。
- 截止性二级的父清单只显示截止性一级。
- 截止日期使用统一组件 `app/src/ui/DateField.tsx`，不要再用文本输入或旧 `DatePickerModal`。
- 修改截止性二级页的日期必须同步回一级清单。

## 7. UI 统一规则

- 所有超过型清单共用 `app/src/ui/MetricHero.tsx`。
- 日期选择统一用 `DateField`。
- 通用组件入口：`app/src/ui/primitives.tsx`。
- 不要新增平行卡片语言；沿用 `Surface / SectionHeader / Pill / AppButton / StatTile / Segmented`。
- 一级不显示四种类型卡片；类型只出现在二级创建页和二级详情。
- 二级类型在创建时选定：一级 AI 预览要为每个二级清单选类型；二级创建页本身有类型选择。
- 执行页的「二级类型」只读显示，点「编辑」后才出现四种类型；改完点「完成」，进度保留。
- 不使用弹窗做一级/二级创建；直接进入页面。
- 不把「每日」写回界面，统一叫「今日」。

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
Jest 全绿（当前 25 suites / 136 tests）
Release APK 构建成功
真机安装成功
云上 Web 可访问
```

UI 改动后至少验证：

- 一级创建页无四种类型
- 二级创建页有四种类型和父级选择
- AI 生成先出预览
- 截止日期从一级同步到二级/今日
- 今日页分类关闭后隐藏二级
- 日期选择器样式一致

## 12. 已知坑

- 设置弹层底部按钮在键盘打开时会被键盘遮挡；操作前先收起键盘。
- ADB 坐标点击不稳定，优先用 `uiautomator dump` 的 bounds。
- 新建自定义清单后必须启用该一级分类，否则分类回落会跳回内置页。
- `CustomPanel` 空一级清单需要显示二级创建入口，不能白屏。
- 不要用固定日期值或硬编码当前业务日；用 `businessToday()`。
- 不要把类型重新上提到一级；二级可以混合类型。

## 13. 最近迭代

- 2026-11-29：临时项支持 `target` / `doneCount` 按次打卡，加号弹窗设定今天次数。
- 2026-11-29：AI 规划返回 `reasoning` / `questions`；一级/二级预览展示思考过程与问答，基于 `basePlan` 校准阶段目标；云端 fallback 同步按答案调整。
- 2026-11-29：二级类型改为创建时选定、执行页只读、编辑模式才可改；服务端增加「周期 × 每日基准 × 强度」难度校准和强度问答。

