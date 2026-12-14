# checkism 全景记录

> 单一事实来源（Single Source of Truth）
> 最后更新：2026-12-02
> 仓库：https://github.com/xinyuan-noname/ict
> 作品：**check · 每日健康清单**

本文档记录 checkism 的产品、技术、团队、构建、测试、部署、AI 模型、比赛提交和当前限制。其他文档作为专题展开，本文件用于快速了解全貌。

> **2026-12-02 信息架构重构（三）**：条目改为一次性任务，可多类别并顶部筛选；清单作为项目拆分容器，支持章节批量生成；移除「今日」tab 与临时项；底部变为「条目 / 日历 / 清单 / 统计 / 我的」；统计默认身高/体重/饮水/运动，可开关并创建日/周/季目标，目标作为提醒进入条目页，数值仍在统计页记录。第 2 章已按新架构重写；第 3 章及之后是历史记录，最新规则以 [`README.md`](../README.md) 和 `.dsh/skills/checkism/SKILL.md` 为准。
>
> **2026-12-03 迭代（四）**：条目页去掉顶部三项汇总，类别筛选支持多选并集；清单增加共享类别与完成时间，过期清单进「已结束」并从条目/日历隐藏；日历增加过期条目红色预警；统计页去说明卡，改为管理页 + 日/周/月/季柱状图 / 折线趋势 / 目标线；Markdown 兼容全角标点。
>
> **2026-12-03 迭代（五）**：统计子项改为顶部 nav，一次显示一项；条目页移除统计提醒；清单条目增加安排日 / 时段，未安排不进条目页，批量生成按天安排；日历按天展开时段并可追加安排；顶部齿轮按当前页切换。
>
> **2026-12-14 迭代（六）**：统计页精简，删除「我的统计 / x 项开启 / 自定义统计 / 已关闭 / 周期提示」，卡片移除开启开关，开关只在统计设置；日历选中日「＋ 新建条目」直接打开新建栏并默认选中日计划日。

---

## 0. 基本信息

| 项目 | 内容 |
|---|---|
| 作品名称 | check · 每日健康清单 |
| 队伍名称 | **闪队** |
| 学校 | **天津工业大学** |
| 指导教师 | **李杰** |
| 队长 | **陈皓庭** |
| 队长电话 | **18708477617** |
| 队长邮箱 | **3236256044@qq.com** |
| 队员 | **陈皓庭、白德布鑫、潘振宇** |
| 参赛赛题 | 第十一届华为 ICT 大赛中国创新赛 · 赛题 1 |
| 应用领域 | 生活服务 / 健康管理 |
| 技术栈 | React Native + TypeScript + Go 标准库 + 华为云 ECS/RDS/DCS + Ollama |
| 开源协议 | MIT |

### 团队分工（提交前可按实际调整）

| 成员 | 主要工作 |
|---|---|
| 陈皓庭 | 项目统筹、后端与云部署、接口联调 |
| 白德布鑫 | 客户端页面、交互与设计系统 |
| 潘振宇 | 测试、文档、演示与验收 |

---

## 1. 当前状态

| 能力 | 状态 | 说明 |
|---|---|---|
| Web / Android 客户端 | 已完成 | React Native 0.76.9，TypeScript |
| 华为账号登录 | 已完成 | Android 真机 `hid36683688` 登录成功 |
| 游客模式 | 已完成 | 本地保存、零出网 |
| 一次性条目 | 已完成 | 一条目一件事，完成即结束；可多类别、计划日、归属清单 |
| 清单 | 已完成 | 项目拆分容器；12 章批量生成；共享类别与完成时间；按天 / 时段安排；删除清单连同条目一起删除 |
| 日历 | 已完成 | 完成 / 计划 / 安排回看；早上 / 下午 / 晚上 / 全天分组；过期未完成条目红色预警；可追加安排 |
| 统计 | 已完成 | 默认身高/体重/饮水/运动；子项 nav + 日/周/月/季图表；日/周/季目标；数值仍在统计页 |
| 随页设置 | 已完成 | 条目类别 / 日历显示项 / 清单已结束 / 统计开关 |
| Markdown 导入 / 导出 | 已完成 | `#` 清单名、`##` 分组、`- [x]` 完成、`> 备注`；english.md 44 条 / 7 分组验证 |
| 日历 | 已完成 | 计划日与完成日回看，可补记/取消 |
| 统计 | 已完成 | 默认身高/体重/饮水/运动；可开关；日/周/季目标；数值仍在统计页 |
| 统计目标提醒 | 已完成 | 目标实时显示在条目页，不在条目存储里重复 |
| AI 生成清单 | 云上验证完成 | 生成条目草稿 + 规划思路 + 追问，预览确认后保存 |
| 华为云 ECS 部署 | Web Demo 已上线 | 2026-11-28 部署到 ECS `119.3.209.2`，Nginx + authd 原生运行 |
| Android 云端地址 | 已完成 | Release 指向 `http://119.3.209.2`，华为登录已验证 |
| 自动同步 | 待启用 | 当前为手工部署；GitHub Actions 脚本已准备 |
| RDS / DCS 实际接入 | 待执行 | 方案、schema、探活已准备 |

> 结论：Web Demo、生产模式 authd 与 Android Release 都已指向华为云 ECS；当前为临时 HTTP 演示，拿到域名/证书后切换 HTTPS。

---

## 2. 产品信息架构

```text
底部导航
├─ 条目      一次性任务；多类别筛选；统计目标提醒
├─ 日历      按计划日 / 完成日回看
├─ 清单    把大目标拆成条目（12 章 / 项目拆分）
├─ 统计      默认四项 + 自定义；数值记录与日/周/季目标
└─ 我的      账号、身体档案、华为日历

结构
├─ 类别（条目可多选）
└─ 条目（一次性任务；可归入一个清单）
   └─ 清单（项目拆分容器，可选归属）
```

### 交互规则

- 条目是一次性任务：完成后结束，不再每天重复；可设计划日、备注、多个类别。
- 清单只负责拆分与归属：12 章复习可批量生成「完成第1章·笔记 / 例题 / 错题」。
- 清单是项目拆分容器（12 章复习可批量生成条目）；删除清单会连同条目一起删除。
- 清单支持 Markdown 导入 / 导出：`#` 清单名、`##` 分组、`- [ ]` / `- [x]` 条目、`> 备注`；Web 可选文件/下载，Android 用粘贴/分享。
- 条目页顶部按类别筛选（全部 / 多个类别 / 未分类，多选取并集）；条目页不再有顶部三项汇总。
- 清单可设共享类别与完成时间：共享类别同步到清单内所有条目；过期清单进「已结束」，条目从条目/日历隐藏。
- 清单条目可安排到一天或多天，并选早上 / 下午 / 晚上 / 全天；只有安排日出现在条目页；批量生成从开始日期起每天一章。
- 日历对计划日 / 安排日已过且未完成的条目做红色预警；选中日按时间段分组；可把清单条目追加到某天。
- 统计页顶部是统计子项 nav，一次显示一项；下方切日 / 周 / 月 / 季看图表。统计页不显示「我的统计 / x 项开启 / 自定义统计 / 已关闭」，卡片无开关，开关只在统计设置。条目页不再显示统计提醒。
- 日历选中日「＋ 新建条目」直接打开新建栏，计划日默认选中日。
- 顶部齿轮随当前页变化：条目类别、日历显示项、清单已结束、统计开关。
- 日历按计划日与完成日回看；过去日期可补记，未来日期不可点。
- 统计默认身高、体重、饮水、运动，可随时开关；每个统计每个周期最多一个目标。
- 统计页顶部子项 nav 切换统计，卡片显示柱状图 + 折线趋势 + 目标线。
- 统计目标只用于统计页达标判断；数值仍记录在统计页。
- 类别管理在顶部齿轮；删除类别只解除关联，删除清单会连同条目一起删除。

> 2026-11-29 起，第 3 章中关于内置清单（喝水/服药/运动/英语/花销）、重复/截止模式、清单概览的描述均为历史记录；2026-12-02 起一级/二级、check 集、四种类型也成为历史。最新规则见第 2 章、README 与 skill。

---

## 3. 功能清单

### 3.1 健康

- **喝水**：身体档案计算目标；杯 / 瓶 / 自定义单位；记录撤销。
- **服药**：早 / 中 / 晚 / 睡前四时段；补打；撤回。
- **运动**：步行 / 骑行 / 跑步 / 游泳；周 / 月 / 季度统计。

### 3.2 英语

| 技能 | 内容 | 单位 |
|---|---|---|
| 听 | 听力词汇、VOA、六级听力、精听、观影 | 词 / 章 / 篇 / 部 |
| 说 | 口语练习、跟读 | 次 / 篇 |
| 读 | 百词斩、阅读、阅读词汇 | 词 / 页 |
| 写 | 英语写作、仿写 | 篇 |

- 每条清单独立 `itemProgress` / `itemTargets`。
- 目标支持按天 / 按周 / 按月。
- 快捷记录只更新对应技能系列，不误加其他系列。
- 阶段使用起点 / 终点 / 阶数对数插值，仅作为条目进度计算。

### 3.3 自定义清单

1. 用户输入自然语言目标；
2. 后端 `/v1/custom-plans/generate` 调用 Ollama；未配置模型时走规则回退；
3. 模型生成一级标题、二级清单、条目和阶段；
4. 服务端归一化并校验，同时返回可展示的规划思路和 3 个校准问题；
5. 客户端先展示「理解目标 → 拆分清单 → 量化指标 → 设计阶段 → 可执行性检查」的规划过程；
6. 用户回答每天可投入时间 / 当前基础 / 偏好节奏后，服务端基于当前草稿校准 `start` / `end` / `steps`；
7. 用户预览、编辑确认后保存到本机。

### 3.4 截止性清单

自定义清单生成时可以选择两种类型：

```text
重复性：按天 / 周 / 月持续记录
截止性：在指定日期前完成，按事项勾选，不按天重复
```

截止性清单包含：

- 截止日期使用日历选择器，不再手输 `YYYY-MM-DD`
- 剩余天数 / 已截止提示
- 完成事项数 / 总事项数
- 事项级勾选，完成后不再重复
- 标题 / 日期内联编辑
- 手动新增截止事项
- 全部事项完成后「完成并归档」
- 归档后灰色显示，但仍可勾选、编辑、取消归档
- 归档清单仍可在列表和清单管理中删除
- 关闭最后一个截止清单后，主页面不再显示旧清单，只显示「打开清单管理」空态
- 完成归档不发积分（积分统一由签到获得）

生成结果先进入「AI 草稿预览」：一级标题根据目标生成；二级清单的图标、标题、内容都可以编辑，二级清单和条目可以删除，也可以继续添加条目。生成内容以 `[ ] 条目` 形式展示并标注「阶段 N」。一级创建页先选择「按什么类型规划」，AI 按该类型出草稿；预览里每个二级清单还可以单独改类型，改类型会同步重塑条目结构，确认创建后类型固定；执行页只读显示类型，只有点「编辑」进入编辑模式后才能改，已记录进度保留。确认后才保存。预览顶部会展示 AI 的规划思路：理解目标、拆分清单、量化指标、设计阶段、难度校准、可执行性检查，每一步给出具体依据；随后 AI 追问每天可投入时间、当前基础、偏好节奏、目标强度 4 个问题，回答后按当前草稿重新校准阶段目标，并显示「已按你的回答校准」，可以再调整一次。

每条系列不再只有一个数字：`object`（对象/范围）、`method`（方法）、`actions`（2–4 个操作步骤）、`verify`（完成标准）。预览和清单详情都会显示「这次怎么做」，明确到「高数极限与导数 / 先看例题再限时做题 / 做 6 题 → 订正 2 题 / 做对 5/6 题」这种可执行粒度。

四种类型在生成时按不同结构落地：

- 超过型：`start → end` 累计阶段，steps 3–8；
- 限额型：一条额度上限，start=1、end=额度、steps=1；
- 单一完成型：2–4 个一次性事项，每条 start=1、end=1、steps=1；
- 多形式完成型：2–4 种形式，各自 `start → end`。

模型漏写 guide 时服务端用科目默认说明兜底；完全无法生成时仍回退到基准草稿。

2026-11-29 补充：所有超过型二级都可分别设置按天 / 周 / 月 / 季份额；详情目标、今日/洞察按当前周期联动。洞察页提供周 / 月 / 季趋势折线、累计、份额、完成率、日均和剩余份额。清单详情不再统一用勾选表单：超过/限额显示最近记录，完成型显示清单事项；单一完成型与多形式完成型已合并为「完成型」。每次快速记录都会留下记录，可撤回上一条。设置中一级和二级都可开关、编辑，二级可删除；一级不显示类型，AI 迭代入口只在清单管理、编辑模式下显示。底部顺序调整为今日 → 清单 → 洞察 → 我的。有截止日期时自动生成阶段性成就：7 / 14 / 30 / 45 天累计达标，以及从当前月到截止月的每月成就。新建清单页提供「复刻生活清单模板（喝水 / 服药 / 运动 / 花销 / 英语）」，用于验证旧生活清单可统一到新模板。

2026-11-30 补充：完成型条目支持在详情里改名、删除和新增，保存后保留已有勾选进度；超过型总量目标可在设置里编辑，也可留空，留空时显示「总量 未设置」且不影响周期份额；编辑和 AI 迭代统一——清单管理只保留「编辑」，进入详情编辑后可手动改条目/节点，也可在编辑页内用 AI 优化，已有进度尽量保留。

2026-11-30 再次收敛：类型只保留完成型和限额型；超过型并入完成型条目的进度，不再有独立超过型、份额、总量字段入口。完成型条目可单独设当前进度和目标，详情去掉快速记录；清单页去掉「＋ 新建清单」；详情页去掉常驻「设置」，改由清单管理进入编辑弹层；AI 优化也收进编辑弹层，不再单独开界面；洞察在完成型下按条目监控。

> 这里展示的是可核对的生成依据摘要，不是隐藏的逐步内部思维链。

服务端会按目标周期、每日时间、当前基础、推进节奏和目标强度校准阶段总目标：例如「3 个月 × 每天至少 6 题」会把偏低的 30 题数学目标抬到 540 题，并在「难度校准」步骤里给出计算依据。每日时间或用户明确写出的「每天 20 页」会参与计算；限额型不强制抬高。

云端未配置 Ollama 时走模板回退；回退路径同样会根据问答答案调整阶段起点、终点和档数，保证 App 端能完整演示「生成思路 → 问答 → 校准」链路。

2026-11-29 已在 ECS 安装 Ollama 0.40.19 并拉取 `qwen2.5:0.5b`，authd 通过 `127.0.0.1:11434` 调用真实模型（一次完整生成约 27–34 秒）。已知目标（考研 / 英语 / 健身 / 阅读 / 编程等）会先用基准草稿做结构种子，并在 Prompt 里要求保留二级清单；模型输出若丢失这些清单就立即回退，避免 0.5B 把「数学 / 英语 / 政治」泛化成「学习 / 复习 / 总结」。

模板回退也会按「考研 / 英语 / 健身 / 阅读 / 编程」给出具体科目，不再固定成学习、练习、复盘。

现有健康、英语清单属于重复性；截止性通过「自定义 → 截止性」新增。

### 3.5 清单表单与清单管理

自定义清单生成后以「清单表单」呈现：按二级技能分组，每行复选框 + 名称 + 描述 + 完成状态，风格接近 STUDY 里的 Markdown 清单：

```text
阅读
- [ ] 入门 —— ...
- [x] 熟练 —— ...
```

清单按一级 / 二级管理：

- 一级分组可折叠，展开后显示二级清单；
- 一级可整体关闭：健康、英语、每个自定义清单都有自己的开关；
- 一级关闭后自动回落到其他可用分类；
- 内置：一级「健康」下有喝水 / 服药 / 运动；一级「英语」下固定为听 / 说 / 读 / 写；
- 自定义：每个自定义清单自身是一级，清单内的技能是二级；
- 自定义一级清单可在管理中继续添加二级清单；
- 支持保存多个重复性自定义清单和多个截止性自定义清单；
- 不再是「我的清单」这一泛化一级标题；如果没有有效标题，会根据首个技能归一化为「阅读清单」等；
- 重复性和截止性创建入口分开：「＋ 新建重复性清单」「＋ 新建截止性清单」。

截止性创建页固定带截止日期，不再和重复性共用类型切换：

![截止性创建](screenshots/android-deadline-create.png)

顶部齿轮「清单管理」只显示当前窗口对应的类型：

- 当前在「重复」窗口：显示内置生活 / 英语清单，以及重复性自定义清单；
- 当前在「截止」窗口：只显示截止性自定义清单；
- 标题显示「清单管理 · 重复性」或「清单管理 · 截止性」；
- 创建按钮也只保留当前类型的入口；
- 每个自定义清单是一级，清单内技能是二级。

### 3.6 积分与头像框

- 积分只有一种：签到积分，走云端账本；
- 完成截止清单、完成自定义清单不再发积分；
- 头像框使用统一积分兑换；
- 六套像素头像框：青岚光环、樱瓣、电路、晨曦门扉、星巢、猫爪；
- 头像框资源由 authd `/assets/frames/` 提供，Nginx 同源反代；
- 头像框支持 1x / 2x / 3x，Android 与 Web 都显示为像素风；头像缩小到框内，不遮挡五官。
- 点击头像框可打开兑换预览，在真实头像上查看效果后再确认。

![头像框兑换预览](screenshots/avatar-frame-preview.png)

![头像框](screenshots/avatar-frames.png)

清单管理的结构：

```text
重复窗口
├─ 内置清单
│  ├─ 健康：喝水 / 服药 / 运动
│  └─ 英语：英语
└─ 重复性自定义清单
   └─ 学习清单：学习 / 练习 / 复盘

截止窗口
└─ 截止性自定义清单
   └─ 12 月考研：数学 / 英语 / 政治
```

### 3.4 账号与数据

- 华为 Account Kit 授权码登录；
- 游客本地预览；
- 积分、签到、头像框、宠物；
- 云资源健康探活。

---

## 3.7 我的页面

「我的」已重构为简洁的个人中心：

- 顶部账号卡：头像、华为账号 / 游客模式、每日饮水目标、账号连接状态；
- 身体档案：身高、体重、年龄、性别与建议饮水量；
- 积分与奖励：签到与积分商城；
- 账号：登录 / 退出；
- 已移除「数据与同步」和「演示与架构」入口，避免把运维信息暴露给普通用户。

![我的页面](screenshots/android-profile.png)
## 3.8 默认关闭的清单菜单

首次进入或升级后，一级分类和二级清单默认全部关闭：

- 生活 / 英语默认关闭；
- 喝水 / 服药 / 运动默认关闭；
- 英语听 / 说 / 读 / 写现在都有独立二级开关，默认关闭；
- 只开启「读」时，英语页只显示「读」；
- 自定义清单默认关闭；
- 主页面显示「所有清单已关闭」，引导进入「清单管理」；
- 用户开启后的选择会保存在本机，不会每次启动重置。

![默认关闭](screenshots/android-menus-closed.png)

![清单管理全部关闭](screenshots/android-menus-settings-off.png)

![英语二级开关](screenshots/android-english-switches.png)
## 3.9 花销清单

「生活」下新增「花销」清单：

- 默认每日预算 28 元；
- 新增记录默认金额 28 元，可修改；
- 支持备注；快速金额显示最近 5 次输入过的金额（去重，最新在前）；
- 今日花销、剩余预算、进度条；
- 删除记录；
- 统计页查看累计花销、笔数、记账天数；
- 数据保存在本机 `local.expense.v1`。

![花销清单](screenshots/android-expense.png)
## 3.10 清单类型与上限

所有清单按目标语义分为四类，页面顶部统一展示类型和规则：

| 类型 | 清单 | 规则 |
|---|---|---|
| 超过型 | 喝水、英语 | 目标越高越好，按达成比例计算 |
| 限额型 | 花销 | 在额度内使用，超出提示 |
| 多形式记录型 | 运动 | 步行 / 骑行 / 跑步 / 游泳分别记录，不显示周 / 月 / 季 |
| 完成型 | 服药、自定义 | 逐项完成，全部完成即达成 |

花销上限可调整，默认 28 元，保存后立即重算剩余额度和进度。

![花销上限](screenshots/android-expense-limit.png)
## 3.11 今日汇总

底部导航新增「今日」，位置在「截止」和「洞察」之间：

- 汇总已开启的基础清单（喝水 / 服药 / 运动 / 花销 / 英语）；
- 一级分类关闭后，其二级清单不再出现在今日；
- 顶部二级 Tab：「今日 / 临时项」；
- 临时项新建 / 编辑时设定「今天需要做几次」，按 − / ＋ 逐次打卡，达到计划次数后自动完成，只对当天生效；
- 所有基础清单与自定义清单共用同一行样式；
- 英语按听 / 说 / 读 / 写分别成行，不再汇总成一条；
- 花销显示今日还能花多少；运动只显示今日记录，不显示周期；
- 汇总已开启的截止清单；
- 汇总已开启的 AI 生成重复清单；
- 同一清单的每个条目只显示一行；
- 显示阶段完成数；
- 勾选会同步回原清单；
- 全部完成显示 100% 进度；
- 空态可跳转重复清单 / 截止清单。

![今日汇总](screenshots/android-today.png)
## 3.12 自定义清单类型

新建重复性 / 截止性清单时可选择：

- 超过型：目标越高越好；
- 限额型：在额度内使用；
- 单一完成型：逐项完成一次；
- 多形式完成型：多种形式分别完成。

一级清单不区分类型；二级清单才选择四种类型，并可指定所属一级清单。类型会显示在预览、清单管理和每日汇总中。除单一完成型外，二级清单的单位可在预览中直接编辑。新建页可一键使用四种模板生成初始清单。

![四种模板](screenshots/android-templates.png)

已有自定义清单时，清单管理底部固定「新建」按钮，不再受列表滚动影响。

![新建自定义清单](screenshots/android-custom-create.png)
## 4. 技术架构

```text
React Native（Web / Android）
        │ HTTPS / JSON
        ▼
Nginx（静态资源 + /v1 同源反代）
        │
        ▼
authd（Go 标准库）
handler → service → port ← adapter
        │                    │
        │                    ├── filestore
        │                    ├── Huawei Account Kit
        │                    ├── WeChat
        │                    └── Ollama
        ▼
RDS MySQL / DCS Redis（云上）
```

### 分层

| 层 | 职责 |
|---|---|
| handler | HTTP、鉴权、错误包络 |
| service | 业务规则、事务、限流 |
| port | 仓储与外部能力接口 |
| adapter | 文件存储、华为账号、Ollama 等实现 |
| domain | 模型、校验、统计算法 |

### 客户端关键目录

```text
app/src/features/*          按清单拆分的 Today / Stats / Achievements
app/src/features/registry.tsx 面板注册表
app/src/navigation/*         一级 / 二级 / 洞察状态
app/src/ui/*                 设计令牌与基础组件
app/src/model/*              数据模型、对数插值
app/src/auth/*               登录态与安全存储
```

---

## 5. 数据模型

### 英语

```ts
target: number
wordsByDay: Record<day, number>
itemProgress: Record<itemId, number>
itemTargets: Record<itemId, number>
dailyBySkill: Record<skill, Record<day, number>>
targetsBySkill: Record<skill, number>
periodsBySkill: Record<skill, 'day' | 'week' | 'month'>
```

### 自定义清单

```ts
CustomPlanState {
  plan: { title, icon, description, skills[] }
  itemProgress
  itemTargets
  dailyBySkill
  targetsBySkill
  periodsBySkill
}
```

### 阶段 / 条目序列

```ts
{ id, name, desc, icon, start, end, steps, pointsStart, pointsEnd }
```

生成：

```text
need[i] = start * (end / start) ^ (i / (steps - 1))
```

首尾固定，取整并保证严格递增；用于生成条目的阶段阈值。

---

## 6. AI 小模型

### 本地运行状态

```text
Ollama 0.40.13
模型：qwen2.5:0.5b
大小：约 397 MB
地址：http://127.0.0.1:11434
```

- 从 Ollama Windows ZIP 中仅提取 CPU 运行文件，避免下载 1.5 GB GPU 依赖。
- 模型已拉取并完成真实生成测试。
- 0.5B 输出不够稳定，服务端已做归一化：
  - 非法 ID 自动生成；
  - 缺少 `{need}` 自动补全；
  - `steps` 限制 3-8；
  - 空技能 / 空序列补默认项；
  - 重复项去重。

### 后端接口

```http
POST /v1/custom-plans/generate
Authorization: Bearer <sessionToken>
Content-Type: application/json

{"need":"我想用 3 个月准备考研，每天学数学、英语和政治"}
```

### 相关配置

```dotenv
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen2.5:0.5b
OLLAMA_TIMEOUT=60s
OLLAMA_FALLBACK=1
```

生产建议使用 `qwen2.5:1.5b` 或更强模型；0.5B 适合低配 ECS / 演示。

---

## 7. 华为云部署

### 资源

| 资源 | 用途 |
|---|---|
| ECS | Nginx + authd + Ollama |
| RDS for MySQL | 用户、会话、清单数据 |
| DCS for Redis | 缓存 / 限流 |
| ELB / WAF | HTTPS、域名 |
| AGC | 华为账号 Client ID / 回调 |
| SWR（可选） | 镜像仓库 |

### 当前实际部署（2026-11-28）

ECS：

```text
公网 IP：119.3.209.2
规格：2 vCPU / 4 GiB
系统：Huawei Cloud EulerOS 3.0
访问：http://119.3.209.2/
```

采用原生方式部署，避免 Docker Hub 拉取超时：

```text
/opt/check/authd                 Linux amd64 authd 二进制
/opt/check/web/                  webpack 生产产物
/etc/systemd/system/authd.service
/etc/check/authd.env             生产环境变量（600，不提交）
/etc/nginx/conf.d/check.conf     Nginx 80 + /v1 反代到 127.0.0.1:8443
```

Ollama（2026-11-29 安装，原生 CPU 模式）：

```text
/usr/local/bin/ollama
/usr/local/lib/ollama/            llama-server / CPU runner
/etc/systemd/system/ollama.service
模型：qwen2.5:0.5b
模型目录：/usr/share/ollama/.ollama/models
监听：127.0.0.1:11434
安装包：ModelScope Lixiang/ollama-release v0.40.19（国内下载）
```

`authd` 使用默认 `OLLAMA_BASE_URL=http://127.0.0.1:11434`，无需额外配置；`OLLAMA_FALLBACK=1` 保留，模型超时或输出不合法时回退到基准清单。

运行状态：

```text
authd   active / enabled
nginx   active / enabled
/v1/health  200
/readyz     ready
```

已验证：

- `/v1/health` 返回 `env=production`、`checks.huawei=ok`
- Nginx 同源反代 `/v1/`
- Web 首页标题 `check · 每日健康清单`
- AGC 使用 Android package、App ID、release SHA-256 指纹校验

尚未完成：

- 域名 / HTTPS
- Android Release 已指向云端 HTTP；HTTPS 域名待配置
- RDS / DCS 真实数据面
- GitHub Actions 自动同步（ECS 仓库当前不是 git clone 形式）

### 部署文件

```text
deploy/docker-compose.yml    web / authd / ollama / mysql / redis / hwsim
deploy/Dockerfile.server
deploy/Dockerfile.web
deploy/nginx.conf
deploy/ecs-bootstrap.sh
deploy/auto-deploy.sh
deploy/env.example
```

### Compose 中的 Ollama

```yaml
ollama:
  image: ollama/ollama:0.40.13
  volumes:
    - ollama-models:/root/.ollama

ollama-init:
  image: ollama/ollama:0.40.13
  command: ["ollama pull ${OLLAMA_MODEL:-qwen2.5:0.5b}"]
```

首次启动自动拉取模型；authd 通过 `http://ollama:11434` 调用。

### 首次部署

本地测试当前使用 `LOCAL_TEST_API=true`，Android 构建直接访问电脑局域网：

```text
http://192.168.137.1:8443
```

同时 `app/android/app/src/release/AndroidManifest.xml` 允许局域网 HTTP，便于本地 Release 包脱离 Metro 打开。

> 正式上云前必须：把 `app/src/shared/config.ts` 的 `LOCAL_TEST_API` 改为 `false`，恢复生产 HTTPS 域名，并移除 release 的 cleartext 配置。

### 本地登录前必须启动 authd

手机登录失败时先检查电脑后端，而不是重复点登录：

```powershell
# 终端 1：启动后端（保持窗口不关）
powershell -ExecutionPolicy Bypass -File scripts/start-authd-real.ps1

# 终端 2：确认电脑和局域网都可访问
curl http://127.0.0.1:8443/v1/health
curl http://192.168.137.1:8443/v1/health
```

手机与电脑必须同一局域网，且 Windows 防火墙放行 TCP 8443。健康检查返回 `status: ok` 后再打开 App。

`scripts/start-authd-real.ps1` 会把 `SESSION_PEPPER` 保存到 `server/data/session.pepper`（本地忽略文件）。不要每次启动都生成新 pepper，否则旧会话会全部失效，App 会提示 `AUTH_005 登录已过期`。

当前本地验证结果：authd 启动后，华为账号 `hid36683688` 登录成功，云端同步开启。

```bash
sudo mkdir -p /opt/check
sudo chown "$USER" /opt/check
git clone git@github.com:xinyuan-noname/ict.git /opt/check
cd /opt/check
cp deploy/env.example deploy/.env
vi deploy/.env
sudo bash deploy/ecs-bootstrap.sh
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build
```

### 生产环境变量

```dotenv
ENV=production
AUTH_MODE=real
AUTH_ALLOW_MOCK=0
AUTH_STORAGE_NAMESPACE=cloud
SESSION_PEPPER=<32字节随机值>
HUAWEI_CLIENT_ID=<AGC Client ID>
HUAWEI_CLIENT_SECRET=<AGC Client Secret>
WINDOWS_REDIRECT_URI=https://<domain>/auth/windows/callback
OLLAMA_MODEL=qwen2.5:0.5b
OLLAMA_FALLBACK=0
```

---

## 8. 自动同步

### GitHub Actions

```text
push main
  → .github/workflows/deploy-huaweicloud.yml
  → SSH 到 ECS
  → cd /opt/check && bash deploy/auto-deploy.sh
  → git reset --hard origin/main
  → docker compose build/up
  → /v1/health 检查
  → 失败回滚上一 commit
```

GitHub Secrets：

```text
HUAWEI_ECS_HOST
HUAWEI_ECS_USER
HUAWEI_ECS_SSH_KEY
HUAWEI_ECS_PORT
HUAWEI_ECS_DEPLOY_PATH
```

### CodeArts / Jenkins

`deploy/auto-deploy.sh` 不依赖 GitHub Actions，可由 CodeArts 流水线或 Jenkins 的 Shell 任务直接执行。

详细步骤：[deploy/README.md](../deploy/README.md)

---

## 9. 构建与测试

### 前端

```bash
cd app
npm run typecheck
npm test
npm run web:build
```

当前基线：

```text
前端 Jest：22 个测试文件、120 项通过
TypeScript：通过
Webpack：生产构建通过
```

### 后端

```bash
cd server
go build ./...
go test ./...
```

覆盖：

- 登录 / 会话 / 鉴权
- 清单 / 饮水 / 服药 / 运动
- 奖励 / 宠物 / PK
- 自定义清单生成与回退
- 云资源健康探活

> 已知既有测试 `TestLedgerOrderAndPaging` 偶发分页重叠，与自定义清单功能无关；如长时间稳定复现，应单独修复。

### 密钥扫描

```bash
npm run secret:scan
```

---

## 10. 图标与品牌

应用图标已自定义：

![checkism icon](../app/assets/brand/icon-master.png)

Android 真机应用信息页：

![Android app icon](screenshots/android-app-icon.png)

- 主色：品牌红 `#C7000B`
- 背景：暖白 `#FFF8F3`
- 白色对勾 + 青色小点
- Android：
  - `mipmap-* / ic_launcher.png`
  - `mipmap-* / ic_launcher_round.png`
  - `mipmap-anydpi-v26 / ic_launcher.xml`
  - `drawable-nodpi / ic_launcher_foreground.png`
  - `values/colors.xml`
- Web：
  - `app/web/favicon.png`
  - `app/web/icon-192.png`
  - `app/web/icon-512.png`
  - `index.html` 中内联 favicon / apple-touch-icon
- 源文件：
  - `app/assets/brand/icon-master.png`
  - `app/assets/brand/icon-foreground.png`
  - `app/assets/brand/icon-round.png`
  - 生成脚本：`scripts/generate-app-icon.py`

---

## 11. 关键文件索引

```text
app/                         React Native 客户端
app/src/features/            生活 / 英语 / 自定义 / 我的
app/src/model/               数据模型、对数插值
app/src/ui/                  设计系统
app/src/api/                 客户端 API
server/                      Go 服务端
server/internal/handler/     HTTP
server/internal/service/     业务
server/internal/port/        接口
server/internal/adapter/     存储 / 华为 / Ollama
deploy/                      Docker / ECS / 自动同步
docs/                        设计、部署、报告、验收
contracts/                   OpenAPI
db/schema.sql                MySQL schema
```

---

## 12. 比赛提交材料

| 材料 | 说明 |
|---|---|
| 作品信息收集表 | `docs/【赛题1-作品信息收集表】闪队-已填写.docx`（本地，Git 忽略） |
| 项目完成报告 | `docs/项目完成报告-闪队-已填写.docx`（本地，Git 忽略） |
| 提交压缩包 | `release/赛题1-天津工业大学-闪队-陈皓庭-18708477617.zip`（本地，Git 忽略） |
| Markdown 报告 | `docs/completion-report-template.md`（Git 跟踪） |
| 作品截图 | `docs/screenshots/`、`release/.../作品截图/` |

官方命名规则：

```text
赛题1-学校-队名-队长姓名-手机号
```

当前：

```text
赛题1-天津工业大学-闪队-陈皓庭-18708477617
```

> 团队合照暂未提供；官方说明允许在“团队合照”一栏备注“暂无队伍合照”。

---

## 13. 已知限制与待办

1. 华为云 ECS 尚未实际部署；需要 ECS、SSH、域名与 AGC 生产配置。
2. RDS / DCS 当前是 schema 和探活准备，文件存储仍是默认数据面。
3. `qwen2.5:0.5b` 生成质量有限，建议生产使用 1.5B 或更强模型。
4. iOS / Windows 原生构建尚未验证。
5. 性能压测、长稳测试、真实设备多机型覆盖待补。
6. 团队合照、演示视频、CodeArts 对话截图待补。
7. 历史 Git 提交中仍包含早期 docx；当前索引已通过 `*.docx` 忽略。

---

## 14. 版本记录

| 提交 | 内容 |
|---|---|
| `a8dfce8` | 兼容小模型输出并规范成就结构 |
| `a103477` | 华为云 Ollama compose 与自动同步 |
| `5d05a1a` | 项目完成报告与赛题 1 作品信息模板 |
| `31f9a8e` | 填写学校/指导教师并忽略 docx |
| `0bf9d05` | 队伍名称更新为闪队 |
| `75c84ec` | 忽略 release 提交包 |
| `2fc0e84` | 设置 checkism 图标并新增全景记录 |
| `e24e7bb` | 新增截止性清单类型 |
| `ea7d837` | 清单管理、类型底栏与表单视图 |
| `c8000ff` | 重复与截止并列底部 Tab |
| `6cedcc7` | 多个自定义清单与一级/二级管理 |
| `a83a800` | 清单管理随当前重复/截止窗口切换 |
| `d00d93a` | 截止清单归档、清单积分与商城 |
| `115cf80` | 一级清单折叠、开关与英语听说读写 |

---

## 15. 常用命令

```bash
# 前端
cd app
npm install
npm run typecheck
npm test

# 后端
cd ../server
go build ./...
go test ./...

# Web 构建
cd ../app
npm run web:build

# 密钥扫描
cd ..
npm run secret:scan
```

---

## 16. 相关文档

- [README](../README.md)
- [赛题交付说明](track1.md)
- [部署手册](../deploy/README.md)
- [Ollama 说明](ollama.md)
- [项目完成报告](completion-report-template.md)
- [验收报告](acceptance-report.md)
- [开发 Skill](skills/checkism/SKILL.md)
