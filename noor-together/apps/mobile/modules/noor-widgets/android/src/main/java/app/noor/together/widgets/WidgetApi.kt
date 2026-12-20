package app.noor.together.widgets

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Minimal client for widget endpoints. Short timeouts; never blocks the launcher. */
object WidgetApi {
  private fun open(cred: Credential, path: String) = (URL(cred.api + "/api/v1" + path).openConnection() as HttpURLConnection).apply {
    connectTimeout = 8000; readTimeout = 8000
    setRequestProperty("Authorization", "Widget ${cred.token}")
  }

  suspend fun refresh(ctx: Context): Boolean = withContext(Dispatchers.IO) {
    val cred = WidgetStore.credential(ctx) ?: return@withContext false
    runCatching {
      val conn = open(cred, "/widgets/snapshots")
      when (conn.responseCode) {
        200 -> {
          val text = conn.inputStream.bufferedReader().readText()
          if (JSONObject(text).optString("accountScope") != cred.scope) return@runCatching false
          WidgetStore.saveBundle(ctx, text); true
        }
        401 -> { WidgetStore.clearAll(ctx); false }
        else -> false
      }
    }.getOrDefault(false)
  }

  /** Returns the receipt status, or null when offline (the action stays queued). */
  suspend fun send(ctx: Context, action: JSONObject): String? = withContext(Dispatchers.IO) {
    val cred = WidgetStore.credential(ctx) ?: return@withContext null
    runCatching {
      val conn = open(cred, "/widgets/actions").apply {
        requestMethod = "POST"; doOutput = true
        setRequestProperty("Content-Type", "application/json")
      }
      val body = JSONObject(action.toString()).apply { remove("attempts") }
      conn.outputStream.use { it.write(body.toString().toByteArray()) }
      if (conn.responseCode == 401) return@runCatching "rejected"
      val stream = if (conn.responseCode < 400) conn.inputStream else conn.errorStream
      JSONObject(stream.bufferedReader().readText()).optString("status", "failed")
    }.getOrNull()
  }

  suspend fun drain(ctx: Context) {
    val left = mutableListOf<JSONObject>()
    val items = WidgetStore.pending(ctx)
    for (i in 0 until items.length()) {
      val item = items.getJSONObject(i)
      if (send(ctx, item) == null) { item.put("attempts", item.optInt("attempts") + 1); left.add(item) }
    }
    WidgetStore.setPending(ctx, left)
  }
}
