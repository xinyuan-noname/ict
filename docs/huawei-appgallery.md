# 华为应用市场（AppGallery）上架评估

> 评估日期：2026-12-14。结论：**当前 APK 不能直接提交华为应用市场**；Android APK 链路具备可行性，但需要先补发布签名、APP 备案、隐私政策 URL 和 AGC 后台资料。HarmonyOS 5 / NEXT 机型不运行 Android APK，需要单独的鸿蒙原生包。

## 1. 当前状态

| 项目 | 状态 | 说明 |
|---|---|---|
| 包名 / 版本 | 已有 | `com.checkism.app`，versionCode 3，versionName 1.2.0 |
| AGC Android 应用 | 已有登录配置 | `agconnect-services.json`：app_id `119717995`，project_id `101653523865616082`；供华为账号登录使用 |
| 华为账号登录 | 真机验证 | PPA-AL20（Android 10）登录成功 |
| 发布签名 | **阻塞** | `app/build.gradle` 的 release 仍使用 `debug.keystore`；AppGallery 上架必须用发布证书 / Profile |
| APP 备案 | **缺失** | 应用含华为账号登录、云同步、AI，属于联网服务；中国大陆上架需 APP 备案 |
| 隐私政策 URL | **缺失** | 登录页只写了“同意用户协议与隐私政策”，项目内没有公开的隐私政策网页 |
| 商店素材 | 部分 | 有截图和 192px 图标；还需按 AGC 要求准备图标、截图、简介、分类、测试账号 |
| 开发者账号实名 | 需人工确认 | 华为账号已登录，但开发者联盟实名 / 企业认证需在 AGC 控制台确认 |
| 软件著作权 | 未申请 | 官方说明非游戏类“非必选资质”，建议申请 |
| HarmonyOS NEXT | **不兼容** | HarmonyOS 5 起移除 Android 兼容层，Android APK 不能安装；需鸿蒙原生 HAP |

## 2. 阻塞项与办理顺序

1. **华为开发者账号实名**
   - 登录 AppGallery Connect，确认个人 / 企业开发者实名状态。
   - 个人开发者可以上架普通应用，不要求公司资质。

2. **生成发布签名**
   - 当前 release 使用 debug key，签名 SHA-256：
     `FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`
   - 需生成发布密钥（`.p12` / `.jks`）、发布证书 / Profile，并配置 `signingConfigs.release`。
   - 发布签名变化后，必须把新的 SHA-256 指纹加入 AGC 的 Android 应用 / Account Kit 配置，否则华为账号登录会失败。
   - 更换签名还意味着手机上已安装的 debug 版本不能覆盖安装，需要卸载重装（本地数据会丢）。

3. **APP 备案**
   - 通过服务器接入商（华为云）提交 APP 备案；准备应用名称、包名、签名公钥 / 指纹、主办者材料、隐私政策、域名 / 服务器信息。
   - APP 备案与网站 ICP 备案是两件独立事项；有网站 ICP 不等于 App 已备案。

4. **隐私政策与用户协议**
   - 需要一个公网可访问的隐私政策 URL（建议 HTTPS）。
   - 内容需覆盖：收集的数据（华为账号标识、云同步数据、AI 请求内容、健康记录等）、用途、第三方服务（华为账号 / HMS、AI 服务）、存储与删除、联系方式、权限说明。
   - 登录页的“用户协议与隐私政策”应变成可点击链接。

5. **商店素材与提审**
   - 图标、截图、应用简介、分类、内容分级、测试账号、审核说明。
   - Android 应用在 AppGallery Connect 的 Android 入口手动上传 APK 并提交审核。
   - 当前 AGC API 不支持 Android 应用上传 / 提审，只能人工在控制台完成。

6. **鸿蒙原生版本（可选但重要）**
   - 如果要覆盖 HarmonyOS 5 / NEXT 用户，需要另行开发鸿蒙原生应用（ArkTS / HAP）。
   - React Native Android APK 不能直接上架为 HarmonyOS 应用；包名全局唯一，Android 与 HarmonyOS 是不同应用类型。

## 3. 结论

- **Android APK 上架华为应用市场：可行但未就绪。** 当前卡在发布签名、APP 备案、隐私政策 URL 和后台资料；这些不能仅靠改代码自动完成。
- **HarmonyOS NEXT：当前工程不可直接发布。** 需要鸿蒙原生适配。
- **华为云下载镜像：已完成。** APK 已放到现有华为云 ECS：`http://119.3.209.2/checkism-1.2.0.apk`（演示构建，debug 签名，不是应用市场包）。
- **GitHub Release：已发布。** 见仓库 Releases 页面；APK 作为 Release 资产提供下载。

## 4. 参考

- [应用资质审核要求（华为官方）](https://developer.huawei.com/consumer/cn/doc/doccenter-submission/80301)
- [应用审核 Checklist（华为官方）](https://developer.huawei.com/consumer/cn/doc/App/50170)
- [发布应用流程（华为开发者问答）](https://developer.huawei.com/consumer/cn/forum/topic/0203229818818649140)
- [Android APK 可以上架华为应用市场（华为开发者问答）](https://developer.huawei.com.cn/consumer/cn/forum/topic/0201219928279780360)
- [AGC API 不支持 Android 上传 / 提审（华为开发者问答）](https://developer.huawei.com.cn/consumer/cn/forum/topic/0209226929612686030)
- [HarmonyOS NEXT 不再兼容 Android APK（华为开发者问答）](https://developer.huawei.com/consumer/cn/forum/topic/0204229298603106010)
