package com.lmr.calllog

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.CallLog
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

class LmrCallLogModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LmrCallLog")

    Function("hasCallLogPermission") {
      val ctx = appContext.reactContext ?: return@Function false
      ContextCompat.checkSelfPermission(
        ctx,
        Manifest.permission.READ_CALL_LOG
      ) == PackageManager.PERMISSION_GRANTED
    }

    AsyncFunction("getRecentCalls") { limit: Int ->
      val ctx = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")

      val granted = ContextCompat.checkSelfPermission(
        ctx,
        Manifest.permission.READ_CALL_LOG
      ) == PackageManager.PERMISSION_GRANTED

      if (!granted) {
        throw SecurityException("READ_CALL_LOG permission not granted")
      }

      readCallLogs(ctx, limit.coerceIn(1, 200), null, 0L)
    }

    AsyncFunction("getLatestCallForNumber") { phoneNumber: String, sinceTimestampMs: Double ->
      val ctx = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")

      val granted = ContextCompat.checkSelfPermission(
        ctx,
        Manifest.permission.READ_CALL_LOG
      ) == PackageManager.PERMISSION_GRANTED

      if (!granted) {
        return@AsyncFunction null
      }

      val results = readCallLogs(
        ctx = ctx,
        limit = 30,
        targetPhone = phoneNumber,
        sinceMs = sinceTimestampMs.toLong()
      )
      results.firstOrNull()
    }

    AsyncFunction("openDialer") { phoneNumber: String ->
      val activity = appContext.currentActivity
        ?: throw IllegalStateException("No active Android activity")
      val cleaned = phoneNumber.replace(Regex("[^+\\d]"), "")
      val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$cleaned"))
      activity.startActivity(intent)
      true
    }
  }

  private fun normalizeTail(raw: String?): String {
    val digits = (raw ?: "").replace(Regex("\\D"), "")
    return if (digits.length > 10) digits.substring(digits.length - 10) else digits
  }

  private fun formatDuration(totalSeconds: Long): String {
    val mins = totalSeconds / 60
    val secs = totalSeconds % 60
    return String.format(Locale.US, "%02d:%02d", mins, secs)
  }

  private fun toIsoUtc(epochMs: Long): String {
    val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
    sdf.timeZone = TimeZone.getTimeZone("UTC")
    return sdf.format(Date(epochMs))
  }

  private fun mapCallType(typeCode: Int): String {
    return when (typeCode) {
      CallLog.Calls.OUTGOING_TYPE -> "OUTGOING"
      CallLog.Calls.INCOMING_TYPE -> "INCOMING"
      CallLog.Calls.MISSED_TYPE -> "MISSED"
      CallLog.Calls.REJECTED_TYPE -> "REJECTED"
      CallLog.Calls.VOICEMAIL_TYPE -> "VOICEMAIL"
      else -> "UNKNOWN"
    }
  }

  private fun readCallLogs(
    ctx: android.content.Context,
    limit: Int,
    targetPhone: String?,
    sinceMs: Long
  ): List<Map<String, Any?>> {
    val list = mutableListOf<Map<String, Any?>>()
    val targetTail = if (targetPhone != null) normalizeTail(targetPhone) else null

    val projection = arrayOf(
      CallLog.Calls._ID,
      CallLog.Calls.NUMBER,
      CallLog.Calls.TYPE,
      CallLog.Calls.DURATION,
      CallLog.Calls.DATE,
      CallLog.Calls.CACHED_NAME
    )

    val cursor = ctx.contentResolver.query(
      CallLog.Calls.CONTENT_URI,
      projection,
      null,
      null,
      "${CallLog.Calls.DATE} DESC"
    )

    cursor?.use { c ->
      val idxId = c.getColumnIndex(CallLog.Calls._ID)
      val idxNum = c.getColumnIndex(CallLog.Calls.NUMBER)
      val idxType = c.getColumnIndex(CallLog.Calls.TYPE)
      val idxDur = c.getColumnIndex(CallLog.Calls.DURATION)
      val idxDate = c.getColumnIndex(CallLog.Calls.DATE)
      val idxName = c.getColumnIndex(CallLog.Calls.CACHED_NAME)

      var scanned = 0
      while (c.moveToNext() && scanned < limit) {
        scanned++
        val id = if (idxId >= 0) c.getString(idxId) else ""
        val number = if (idxNum >= 0) c.getString(idxNum) ?: "" else ""
        val typeCode = if (idxType >= 0) c.getInt(idxType) else CallLog.Calls.OUTGOING_TYPE
        val durationSecs = if (idxDur >= 0) c.getLong(idxDur) else 0L
        val dateMs = if (idxDate >= 0) c.getLong(idxDate) else System.currentTimeMillis()
        val cachedName = if (idxName >= 0) c.getString(idxName) else null

        if (sinceMs > 0L && dateMs < (sinceMs - 5000L)) {
          continue
        }

        if (targetTail != null && targetTail.isNotEmpty()) {
          val rowTail = normalizeTail(number)
          if (rowTail != targetTail) {
            continue
          }
        }

        list.add(
          mapOf(
            "deviceCallId" to "${id}_${dateMs}",
            "phoneNumber" to number,
            "cachedName" to cachedName,
            "callType" to mapCallType(typeCode),
            "durationSeconds" to durationSecs.toInt(),
            "durationFormatted" to formatDuration(durationSecs),
            "timestampMs" to dateMs.toDouble(),
            "calledAtIso" to toIsoUtc(dateMs)
          )
        )
      }
    }

    return list
  }
}
