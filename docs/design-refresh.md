# 前端视觉升级 · 朱砂索引 · 青墨刻度

> 2026-12-15 · 使用 MiniMax M4 参与设计审计、设计系统代码生成与二轮视觉复盘。
> 交付版本：v1.2.0（versionCode 3）；APK SHA-256：`7F642B2C21DC6BD077F8F6E8A34DA0B6E93C5212161C36D998D85A1AB0F6562C`。

## 视觉方向

把原先“冷灰底 + 通用白卡片”的界面，改为**暖象牙纸底、朱砂印记、青墨数据**的轻编辑手账风格：

- **暖纸底** `#F6F2EA`、暖白卡片 `#FFFDF9`、墨色正文 `#1E1A16`。
- **朱砂红** `#C7000B`：品牌印章、主 CTA、逾期/提醒。
- **青墨** `#0B7A7C`：进度、数据、完成与功能强调。
- 更自信的排版：正文 15 / 元信息 13 / 辅助 12；减少 10px 以下的文字，图表轴标签从 9 提升到 11。
- 更克制的层次：1px 暖色细边框、轻暖棕阴影、22–24px 卡片圆角、16px 主按钮圆角。
- 页面头部由“小图标 + 标题”升级为**品牌印章 + CHECK eyebrow + 大标题**；右上角齿轮、积分、头像统一尺寸和触控热区。
- 底部 Tab 由混合 Unicode glyph 改为 **01–05 编辑索引** + active 胶囊，避免不同平台图标字体差异。
- 主页应用图标改为**汉字印记**（条 / 历 / 清 / 统），分类与统计筛选不再混用彩色 emoji；分类/统计/清单的数据层保持不变。
- 统计图统一青墨柱、朱砂目标虚线、墨色趋势线；日历增加「过期 / 完成」图例。
- 桌面 Web 舞台从深色霓虹改为与 App 同源的暖纸编辑版式；手机机身为深色边框形成对比。
- 空态、日历、个人页、登录页同步换肤；「我的」页状态色从旧蓝色统一到青墨。

## 截图

| 条目 | 日历 | 清单 | 统计 |
|---|---|---|---|
| ![条目](screenshots/check-items.png) | ![日历](screenshots/check-calendar.png) | ![清单](screenshots/check-sets.png) | ![统计](screenshots/check-stats.png) |

| 清单详情 | 我的 | 登录 | 桌面展示 |
|---|---|---|---|
| ![清单详情](screenshots/check-set-detail.png) | ![我的](screenshots/check-profile.png) | ![登录](screenshots/check-login.png) | ![桌面](screenshots/check-desktop-login.png) |

![Android 当前版本](screenshots/android-profile.png)

> 截图来自 496×807 的窄屏 Web 预览（与手机布局一致）以及华为 PPA-AL20 真机。真机系统字体被用户设置为手写体，因此 Android 截图与 Web 的字体外观不同；App 未设置自定义字体。

## MiniMax M4 使用与预算

预算：20 元。按官方国内 API 价格（输入 5 元 / 百万 tokens、输出 20 元 / 百万 tokens，缓存未折减）保守估算：

| 调用 | 用途 | 输入 tokens | 输出 tokens | 估算费用 |
|---|---|---:|---:|---:|
| smoke | 验证 key / 模型 | 216 | 3 | ¥0.0011 |
| image-smoke | 验证 M4 图片输入 | 582 | 188 | ¥0.0067 |
| audit | 8 张截图视觉审计 | 5,341 | 8,000 | ¥0.1867 |
| design-system-code | 生成 theme.tsx / primitives.tsx | 10,627 | 25,299 | ¥0.5591 |
| visual-review | 新版截图二轮复盘 | 6,179 | 8,000 | ¥0.1909 |
| **合计** | | **22,945** | **41,490** | **≈ ¥0.94** |

实际花费不足预算的 5%。M4 提供设计方向、设计系统代码初稿与二轮评审；提示词约束了五个 Tab 的功能、信息架构、文案、label、testID 与“不新增依赖”，并由工程师完成集成、人工修正、测试与真机验证。

## 验证

- TypeScript `tsc --noEmit` 通过。
- Jest：33 suites / 201 tests 通过（含本机账号与服务器地址校验）。
- Web 交互：14 suites / 43 tests 通过（因分类/统计筛选去 emoji，测试选择器同步改为名称）。
- Webpack 生产构建通过。
- 360px 窄屏 Web 与 496px 预览均无溢出；页面 header、Tab、筛选条、统计 nav 正常。
- 华为 PPA-AL20（Android 10）真机：安装并打开新版，切换五个 Tab；新建测试条目、编辑、删除并清理；华为账号登录态与积分显示正常。
- Android Release APK 构建通过。

## 变更文件

- `app/src/ui/theme.tsx`：暖纸色板、字号层级、新增 accent / lineSoft / 控制阴影 token。
- `app/src/ui/primitives.tsx`：Surface、AppButton、Segmented、SectionHeader、Sheet、IconBadge 等组件视觉升级。
- `app/src/screens/CheckShell.tsx`：印章 header、暖色圆晕、active 胶囊、01–05 Tab 索引、触控热区。
- `app/src/app/AppFrame.tsx`、`app/src/screens/LoginScreen.tsx`：桌面展示与登录页统一暖纸编辑风、汉字印记。
- `app/src/features/**`：条目/清单/日历/统计/个人页的图标、颜色、字号、图例与图表语义同步。
- `app/__tests__/web/checkFlow.test.tsx`：筛选与统计选择器从“emoji + 名称”改为“名称”。
