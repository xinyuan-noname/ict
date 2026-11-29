package com.checkism.app

import android.content.ContentUris
import android.content.ContentValues
import android.net.Uri
import android.provider.CalendarContract
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Executors

/**
 * 把 checkism 的待办写入系统日历（华为日历即为系统日历的默认 UI）。
 *
 * 设计要点：
 * - 使用 LOCAL 账户的独立日历「checkism 待办」，与用户自己的日历互不干扰；
 * - 每条待办是全天事件，用描述首行的 `checkism-sid:` 作为稳定标识做增量对账，
 *   不依赖本地映射表，重装/换设备也不会重复创建；
 * - 所有 ContentResolver 操作放在单线程池，避免阻塞 JS 线程。
 */
class CalendarModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {

    companion object {
        private const val ACCOUNT_NAME = "checkism"
        private const val ACCOUNT_TYPE = CalendarContract.ACCOUNT_TYPE_LOCAL
        private const val CALENDAR_NAME = "checkism"
        private const val CALENDAR_DISPLAY_NAME = "checkism 待办"
        private const val SID_PREFIX = "checkism-sid:"
        private const val DEFAULT_ALARM_MINUTES = 9 * 60
        private const val DAY_MS = 24L * 60 * 60 * 1000
        private val EVENT_URI: Uri = CalendarContract.Events.CONTENT_URI
    }

    private val executor = Executors.newSingleThreadExecutor()
    private val dayFormat = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
        isLenient = false
    }

    override fun getName(): String = "CalendarModule"

    @ReactMethod
    fun isAvailable(promise: Promise) {
        executor.execute {
            val ok = try {
                var reachable = false
                context.contentResolver.query(
                    CalendarContract.Calendars.CONTENT_URI,
                    arrayOf(CalendarContract.Calendars._ID),
                    null,
                    null,
                    null
                )?.use { reachable = true }
                reachable
            } catch (e: Exception) {
                false
            }
            promise.resolve(ok)
        }
    }

    @ReactMethod
    fun sync(payload: String, promise: Promise) {
        executor.execute {
            try {
                val events = JSONObject(payload).optJSONArray("events") ?: JSONArray()
                promise.resolve(reconcile(events))
            } catch (e: Exception) {
                promise.reject("E_CALENDAR_SYNC", e.message ?: "calendar sync failed", e)
            }
        }
    }

    @ReactMethod
    fun clear(promise: Promise) {
        executor.execute {
            try {
                val calendarId = findCalendarId()
                var deleted = 0
                if (calendarId != null) {
                    // 先删事件拿到真实条数，再删日历账户（账户删除会级联清空）。
                    deleted = context.contentResolver.delete(
                        EVENT_URI,
                        "${CalendarContract.Events.CALENDAR_ID} = ?",
                        arrayOf(calendarId.toString())
                    )
                    context.contentResolver.delete(
                        syncAdapterUri(CalendarContract.Calendars.CONTENT_URI),
                        "${CalendarContract.Calendars._ID} = ?",
                        arrayOf(calendarId.toString())
                    )
                }
                val result = Arguments.createMap()
                result.putInt("deleted", deleted)
                promise.resolve(result)
            } catch (e: Exception) {
                promise.reject("E_CALENDAR_CLEAR", e.message ?: "calendar clear failed", e)
            }
        }
    }

    private fun reconcile(events: JSONArray): WritableMap {
        val calendarId = ensureCalendar()
        val existing = readExisting(calendarId)
        val incoming = LinkedHashMap<String, CalendarEvent>()

        for (i in 0 until events.length()) {
            val item = events.optJSONObject(i) ?: continue
            val sid = item.optString("sid").trim()
            val title = item.optString("title").trim()
            val start = parseDay(item.optString("day").trim()) ?: continue
            if (sid.isEmpty() || title.isEmpty()) continue
            incoming[sid] = CalendarEvent(
                sid = sid,
                title = title,
                description = item.optString("description"),
                startMillis = start,
                alarmMinutes = item.optInt("alarmMinutes", DEFAULT_ALARM_MINUTES)
            )
        }

        var created = 0
        var updated = 0
        var deleted = 0

        for (event in incoming.values) {
            val current = existing[event.sid]
            if (current == null) {
                insertEvent(calendarId, event)
                created++
            } else if (current.title != event.title ||
                current.startMillis != event.startMillis ||
                current.description != event.description
            ) {
                updateEvent(current.id, event)
                updated++
            }
        }
        for (current in existing.values) {
            if (!incoming.containsKey(current.sid)) {
                context.contentResolver.delete(
                    ContentUris.withAppendedId(EVENT_URI, current.id), null, null
                )
                deleted++
            }
        }

        val result = Arguments.createMap()
        result.putInt("calendarId", calendarId.toInt())
        result.putInt("created", created)
        result.putInt("updated", updated)
        result.putInt("deleted", deleted)
        result.putInt("total", incoming.size)
        return result
    }

    private data class CalendarEvent(
        val sid: String,
        val title: String,
        val description: String,
        val startMillis: Long,
        val alarmMinutes: Int
    )

    private data class ExistingEvent(
        val id: Long,
        val sid: String,
        val title: String,
        val description: String,
        val startMillis: Long
    )

    private fun readExisting(calendarId: Long): Map<String, ExistingEvent> {
        val out = LinkedHashMap<String, ExistingEvent>()
        val projection = arrayOf(
            CalendarContract.Events._ID,
            CalendarContract.Events.TITLE,
            CalendarContract.Events.DESCRIPTION,
            CalendarContract.Events.DTSTART
        )
        context.contentResolver.query(
            EVENT_URI,
            projection,
            "${CalendarContract.Events.CALENDAR_ID} = ?",
            arrayOf(calendarId.toString()),
            null
        )?.use { cursor ->
            val idIndex = cursor.getColumnIndexOrThrow(CalendarContract.Events._ID)
            val titleIndex = cursor.getColumnIndexOrThrow(CalendarContract.Events.TITLE)
            val descIndex = cursor.getColumnIndexOrThrow(CalendarContract.Events.DESCRIPTION)
            val startIndex = cursor.getColumnIndexOrThrow(CalendarContract.Events.DTSTART)
            while (cursor.moveToNext()) {
                val description = cursor.getString(descIndex) ?: ""
                val sid = extractSid(description) ?: continue
                out[sid] = ExistingEvent(
                    id = cursor.getLong(idIndex),
                    sid = sid,
                    title = cursor.getString(titleIndex) ?: "",
                    description = stripMarker(description),
                    startMillis = cursor.getLong(startIndex)
                )
            }
        }
        return out
    }

    private fun insertEvent(calendarId: Long, event: CalendarEvent) {
        val values = ContentValues().apply {
            put(CalendarContract.Events.CALENDAR_ID, calendarId)
            put(CalendarContract.Events.TITLE, event.title)
            put(CalendarContract.Events.DESCRIPTION, marker(event.sid) + event.description)
            put(CalendarContract.Events.DTSTART, event.startMillis)
            put(CalendarContract.Events.DTEND, event.startMillis + DAY_MS)
            put(CalendarContract.Events.ALL_DAY, 1)
            put(CalendarContract.Events.EVENT_TIMEZONE, "UTC")
            put(CalendarContract.Events.HAS_ALARM, 1)
            put(CalendarContract.Events.STATUS, CalendarContract.Events.STATUS_CONFIRMED)
        }
        val uri = context.contentResolver.insert(EVENT_URI, values) ?: return
        val eventId = ContentUris.parseId(uri)
        val reminder = ContentValues().apply {
            put(CalendarContract.Reminders.EVENT_ID, eventId)
            put(
                CalendarContract.Reminders.MINUTES,
                alarmMinutesFor(event.startMillis, event.alarmMinutes)
            )
            put(CalendarContract.Reminders.METHOD, CalendarContract.Reminders.METHOD_ALERT)
        }
        context.contentResolver.insert(CalendarContract.Reminders.CONTENT_URI, reminder)
    }

    /**
     * 全天事件的 DTSTART 是 UTC 零点，提醒分钟数也相对 UTC 零点，
     * 因此要把「本地 09:00」换算成「距 UTC 零点的分钟数」。
     */
    private fun alarmMinutesFor(startMillis: Long, localMinutes: Int): Int {
        val offsetMinutes = TimeZone.getDefault().getOffset(startMillis) / 60000
        return (localMinutes - offsetMinutes).coerceIn(0, 24 * 60)
    }

    private fun updateEvent(eventId: Long, event: CalendarEvent) {
        val values = ContentValues().apply {
            put(CalendarContract.Events.TITLE, event.title)
            put(CalendarContract.Events.DESCRIPTION, marker(event.sid) + event.description)
            put(CalendarContract.Events.DTSTART, event.startMillis)
            put(CalendarContract.Events.DTEND, event.startMillis + DAY_MS)
        }
        context.contentResolver.update(
            ContentUris.withAppendedId(EVENT_URI, eventId), values, null, null
        )
    }

    private fun ensureCalendar(): Long {
        findCalendarId()?.let { return it }
        val values = ContentValues().apply {
            put(CalendarContract.Calendars.ACCOUNT_NAME, ACCOUNT_NAME)
            put(CalendarContract.Calendars.ACCOUNT_TYPE, ACCOUNT_TYPE)
            put(CalendarContract.Calendars.NAME, CALENDAR_NAME)
            put(CalendarContract.Calendars.CALENDAR_DISPLAY_NAME, CALENDAR_DISPLAY_NAME)
            put(CalendarContract.Calendars.CALENDAR_COLOR, 0xFF2F6BFF.toInt())
            put(
                CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL,
                CalendarContract.Calendars.CAL_ACCESS_OWNER
            )
            put(CalendarContract.Calendars.OWNER_ACCOUNT, ACCOUNT_NAME)
            put(CalendarContract.Calendars.VISIBLE, 1)
            put(CalendarContract.Calendars.SYNC_EVENTS, 1)
            put(CalendarContract.Calendars.CALENDAR_TIME_ZONE, TimeZone.getDefault().id)
        }
        val uri = context.contentResolver.insert(
            syncAdapterUri(CalendarContract.Calendars.CONTENT_URI), values
        ) ?: throw IllegalStateException("cannot create checkism calendar")
        return ContentUris.parseId(uri)
    }

    private fun findCalendarId(): Long? {
        context.contentResolver.query(
            CalendarContract.Calendars.CONTENT_URI,
            arrayOf(CalendarContract.Calendars._ID),
            "${CalendarContract.Calendars.ACCOUNT_NAME} = ? AND ${CalendarContract.Calendars.ACCOUNT_TYPE} = ?",
            arrayOf(ACCOUNT_NAME, ACCOUNT_TYPE),
            null
        )?.use { cursor ->
            if (cursor.moveToFirst()) {
                return cursor.getLong(0)
            }
        }
        return null
    }

    private fun syncAdapterUri(uri: Uri): Uri =
        uri.buildUpon()
            .appendQueryParameter(CalendarContract.CALLER_IS_SYNCADAPTER, "true")
            .appendQueryParameter(CalendarContract.Calendars.ACCOUNT_NAME, ACCOUNT_NAME)
            .appendQueryParameter(CalendarContract.Calendars.ACCOUNT_TYPE, ACCOUNT_TYPE)
            .build()

    private fun parseDay(day: String): Long? {
        if (!Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(day)) return null
        return try {
            dayFormat.parse(day)?.time
        } catch (e: Exception) {
            null
        }
    }

    private fun marker(sid: String): String = "$SID_PREFIX$sid\n"

    private fun extractSid(description: String): String? {
        if (!description.startsWith(SID_PREFIX)) return null
        val line = description.substringBefore('\n')
        val sid = line.removePrefix(SID_PREFIX).trim()
        return sid.ifEmpty { null }
    }

    private fun stripMarker(description: String): String {
        if (!description.startsWith(SID_PREFIX)) return description
        val index = description.indexOf('\n')
        return if (index >= 0) description.substring(index + 1) else ""
    }
}
