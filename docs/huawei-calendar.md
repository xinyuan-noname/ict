# 华为日历同步

把 checkism 的待办写进系统日历，华为手机上显示为独立的「checkism 待办」日历账户。
这是「待办进华为生态」的落地路径——华为备忘录/待办没有对外开放 API，但系统日历通过
`CalendarContract` 完全可写。

| 我的 → 日历 | 华为日历里的效果 |
|---|---|
| ![开关](screenshots/huawei-calendar.png) | ![日程](screenshots/huawei-calendar-app.png) |

## 1. 为什么不是「订阅 .ics」

华为日历（含鸿蒙）**不支持 webcal / .ics 链接订阅**，只能「导入日程」文件或添加 CalDAV 账户
（[华为开发者问答](https://developer.huawei.com/consumer/cn/forum/topic/0202203356443725037)、
[荣耀社区](https://club.honor.com/cn/thread-30375058-1-1.html)）。
导入是快照、不会自动刷新，做成订阅也没有客户端支持，所以直接走系统日历库写入。

## 2. 数据范围

check 是每日勾选，不产生「某天到期」的事件；统计也不写入系统日历。
只写「今天还没完成的临时项」，避免每日刷屏：

| 来源 | 条件 | 事件日期 |
|---|---|---|
| 今日临时项 | `day === 今天` 且未完成 | 今天全天 |

## 3. 实现

```text
app/src/calendar/calendarTasks.ts        纯函数：本地数据 -> 日历事件（可单测）
app/src/calendar/runCalendarSync.ts      编排：读状态/权限/数据 -> 调原生 -> 落盘结果
app/src/calendar/calendarSyncStore.ts    本地状态 local.calendarSync.v1
app/src/native/CalendarModule.ts         RN 桥接（Platform.OS === 'android' 才可用）
app/src/features/profile/ProfilePanel.tsx 入口 UI：我的 → 日历（开关 + 立即同步 + 清除）
android/.../CalendarModule.kt            原生实现：建日历账户 + 事件增量对账
```

原生侧要点：

- 账户 `checkism` / 类型 `LOCAL`，插入日历需带 `CALLER_IS_SYNCADAPTER` 与账户参数；
- 事件为全天事件，`DTSTART/DTEND` 用 UTC 零点（`ALL_DAY=1` + `EVENT_TIMEZONE=UTC`）；
- **提醒分钟相对 UTC 零点**，所以本地 09:00 要换算成 `540 - 时区偏移`（东八区 = 60）；
- 稳定标识在事件描述首行 `checkism-sid:<sid>`，每次同步读回做增量：
  新增 / 更新（标题、日期、描述变化）/ 删除（本地已不存在）；
- 不依赖本地映射表，换设备或重装后仍然幂等。

## 4. 触发时机

- 开启开关时立即全量对账；
- check 集变化后 1.5s 防抖对账（为以后可能出现的日期型待办预留）；
- App 回到前台时补一次（覆盖跨天后临时项日期滚动；临时项本身也在此时更新）；
- 「我的 → 日历」里「立即同步 / 清除日历」手动执行。

临时项的增删改目前以「回到前台」和手动同步为准，不额外建事件监听。

## 5. 权限与降级

Manifest 声明 `READ_CALENDAR` / `WRITE_CALENDAR`，运行时用 `PermissionsAndroid.requestMultiple` 申请。
Web / Windows 无系统日历能力，开关置灰并提示「请在 Android 手机上使用」。
关闭开关会删除整个「checkism 待办」日历，不留残渣。

## 6. 验证

```powershell
adb shell content query --uri content://com.android.calendar/calendars --projection _id:account_name:calendar_displayName
adb shell content query --uri content://com.android.calendar/events --projection _id:title:dtstart:allDay:description
adb shell content query --uri content://com.android.calendar/reminders --projection event_id:minutes
```

期望：`account_name=checkism`、事件描述首行为 `checkism-sid:...`、提醒分钟为 60（东八区 09:00）。
真机（PPA-AL20 / EMUI 10）已验证：首次写入 1 条、重复同步 0/0/0、清除后重建。

## 7. 后续

- 如果以后 check 集支持截止日期，再按日期生成事件（`calendarTasks` 的 plan 分支仍保留）；
- 反向读取：用户在华为日历里删除/改期后回写本地；
- CalDAV 服务端（华为日历支持添加 CalDAV 账户），可覆盖非 Android 端。
