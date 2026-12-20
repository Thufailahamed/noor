package app.noor.together.widgets

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

const val SNAPSHOT_SCHEMA_MIN = 1
const val SNAPSHOT_SCHEMA_MAX = 1

data class Credential(val token: String, val api: String, val scope: String)

/**
 * App-private widget storage. Glance runs inside the app process, so snapshots live in internal
 * storage (not world-readable). The widget credential is encrypted with an Android Keystore key.
 */
object WidgetStore {
  private const val KEY_ALIAS = "noor_widget_credential"
  private const val PREFS = "noor_widgets"

  private fun dir(ctx: Context) = File(ctx.filesDir, "widgets").apply { mkdirs() }

  fun bundle(ctx: Context): JSONObject? = runCatching {
    val json = JSONObject(File(dir(ctx), "snapshots.json").readText())
    val version = json.getInt("schemaVersion")
    if (version < SNAPSHOT_SCHEMA_MIN || version > SNAPSHOT_SCHEMA_MAX) return null
    val cred = credential(ctx)
    if (cred != null && cred.scope != json.optString("accountScope")) return null
    json
  }.getOrNull()

  fun saveBundle(ctx: Context, json: String) {
    val tmp = File(dir(ctx), "snapshots.tmp")
    tmp.writeText(json)
    tmp.renameTo(File(dir(ctx), "snapshots.json"))
  }

  fun snapshots(ctx: Context, kind: String): List<JSONObject> {
    val arr = bundle(ctx)?.optJSONArray("snapshots") ?: return emptyList()
    return (0 until arr.length()).map { arr.getJSONObject(it) }.filter { it.optString("widgetKind") == kind }
  }

  /** Placed widget id → chosen design id (from the configure activity); defaults to the newest design. */
  fun snapshotFor(ctx: Context, kind: String, appWidgetId: Int): JSONObject? {
    val chosen = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("design_$appWidgetId", null)
    val all = snapshots(ctx, kind)
    return all.firstOrNull { it.optString("configurationId") == chosen } ?: all.firstOrNull()
  }

  fun assign(ctx: Context, appWidgetId: Int, configurationId: String) {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("design_$appWidgetId", configurationId).apply()
  }

  fun update(ctx: Context, configurationId: String, change: (JSONObject) -> Unit) {
    val b = bundle(ctx) ?: return
    val arr = b.optJSONArray("snapshots") ?: return
    for (i in 0 until arr.length()) if (arr.getJSONObject(i).optString("configurationId") == configurationId) change(arr.getJSONObject(i))
    saveBundle(ctx, b.toString())
  }

  // Pending actions (offline queue): 24 h expiry, at most 50, at most 6 attempts.
  fun pending(ctx: Context): JSONArray = runCatching { JSONArray(File(dir(ctx), "pending-actions.json").readText()) }.getOrDefault(JSONArray())
  fun setPending(ctx: Context, items: List<JSONObject>) {
    val now = System.currentTimeMillis()
    val kept = items.filter { now - it.optLong("createdAt") < 86_400_000 && it.optInt("attempts") < 6 }.takeLast(50)
    File(dir(ctx), "pending-actions.json").writeText(JSONArray(kept).toString())
  }
  fun takePending(ctx: Context): String {
    val file = File(dir(ctx), "pending-actions.json")
    val text = if (file.exists()) file.readText() else "[]"
    file.delete()
    return text
  }

  // Credential.
  private fun key(): SecretKey {
    val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (ks.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
    val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    gen.init(KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
    return gen.generateKey()
  }

  fun setCredential(ctx: Context, cred: Credential?) {
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
    if (cred == null) { prefs.remove("credential").apply(); return }
    val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
    val plain = JSONObject().put("token", cred.token).put("api", cred.api).put("scope", cred.scope).toString().toByteArray()
    val sealed = Base64.encodeToString(cipher.iv, Base64.NO_WRAP) + "." + Base64.encodeToString(cipher.doFinal(plain), Base64.NO_WRAP)
    prefs.putString("credential", sealed).apply()
  }

  fun credential(ctx: Context): Credential? = runCatching {
    val sealed = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("credential", null) ?: return null
    val (iv, data) = sealed.split(".").map { Base64.decode(it, Base64.NO_WRAP) }
    val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, iv)) }
    val json = JSONObject(String(cipher.doFinal(data)))
    Credential(json.getString("token"), json.getString("api"), json.getString("scope"))
  }.getOrNull()

  /** Logout, account switch, unlink: remove everything widgets could show or do. */
  fun clearAll(ctx: Context) {
    setCredential(ctx, null)
    dir(ctx).listFiles()?.forEach { it.delete() }
  }
}
