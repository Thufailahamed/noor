package app.noor.together.widgets

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.ContentScale
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontStyle
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextDecoration
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.UUID
import java.util.concurrent.TimeUnit

/* ------------------------------------------------------------------ registry ------------------------------------------------------------------ */

object NoorWidgets {
  val receivers = mapOf(
    "our-pet" to PetReceiver::class.java, "love-notes" to NotesReceiver::class.java, "love-canvas" to CanvasReceiver::class.java,
    "together-since" to SinceReceiver::class.java, "thinking-of-you" to AffectionReceiver::class.java,
    "prayer-times" to PrayerReceiver::class.java, "our-tasks" to TasksReceiver::class.java,
  )
  val refreshMinutes = mapOf("prayer-times" to 720L, "together-since" to 720L, "thinking-of-you" to 120L, "our-pet" to 60L)

  suspend fun updateAll(ctx: Context) {
    PetWidget().updateAll(ctx); NotesWidget().updateAll(ctx); CanvasWidget().updateAll(ctx); SinceWidget().updateAll(ctx)
    AffectionWidget().updateAll(ctx); PrayerWidget().updateAll(ctx); TasksWidget().updateAll(ctx)
    BoundaryWorker.schedule(ctx)
  }
}

/** Advances time-based widgets (next prayer, day rollover) at the next boundary. Inexact by design. */
class BoundaryWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
  override suspend fun doWork(): Result {
    PrayerWidget().updateAll(applicationContext); SinceWidget().updateAll(applicationContext)
    schedule(applicationContext)
    return Result.success()
  }
  companion object {
    fun schedule(ctx: Context) {
      val now = System.currentTimeMillis()
      val midnight = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
      val prayer = WidgetStore.snapshots(ctx, "prayer-times").flatMap { prayerSlots(it) }.map { it.second }.filter { it > now }.minOrNull()
      val next = listOfNotNull(midnight, prayer).min()
      val request = OneTimeWorkRequestBuilder<BoundaryWorker>().setInitialDelay(maxOf(60_000L, next - now + 5_000L), TimeUnit.MILLISECONDS).build()
      WorkManager.getInstance(ctx).enqueueUniqueWork("noor-widget-boundary", ExistingWorkPolicy.REPLACE, request)
    }
  }
}

/* ------------------------------------------------------------------ base ------------------------------------------------------------------ */

data class Palette(val primary: Color, val soft: Color, val background: Color, val text: Color, val muted: Color)

private fun hex(s: String?, fallback: Long): Color = runCatching { Color(android.graphics.Color.parseColor(s)) }.getOrDefault(Color(fallback))
private fun palette(theme: JSONObject?, dark: Boolean): Palette {
  val p = if (dark) theme?.optJSONObject("dark") else theme
  return Palette(hex(p?.optString("primary"), 0xFF4263EB), hex(p?.optString("soft"), 0xFFE8EEFF), hex(p?.optString("background"), 0xFFF7F9FE),
    hex(p?.optString("text"), 0xFF18243D), hex(p?.optString("muted"), 0xFF56627A))
}

/** Day/night colour pairs so `system` appearance follows the launcher's dark mode. */
class Colors(snapshot: JSONObject?) {
  private val theme = snapshot?.optJSONObject("theme")
  private val appearance = snapshot?.optString("appearance") ?: "system"
  private val light = palette(theme, appearance == "dark")
  private val night = palette(theme, appearance != "light")
  private fun pair(f: (Palette) -> Color) = androidx.glance.color.ColorProvider(day = f(light), night = f(night))
  val primary = pair { it.primary }; val soft = pair { it.soft }; val background = pair { it.background }; val text = pair { it.text }; val muted = pair { it.muted }
}

fun JSONObject.ready() = optString("state") == "ready" && optDouble("expiresAt", 0.0) > System.currentTimeMillis()
fun JSONObject.dataObj(key: String): JSONObject? = optJSONObject("data")?.optJSONObject(key)

abstract class NoorWidget(private val kind: String) : GlanceAppWidget() {
  override val sizeMode = SizeMode.Exact

  override suspend fun provideGlance(context: Context, id: GlanceId) {
    val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
    var snap = WidgetStore.snapshotFor(context, kind, appWidgetId)
    val age = System.currentTimeMillis() - (snap?.optLong("generatedAt") ?: 0L)
    if (WidgetStore.credential(context) != null && age > (NoorWidgets.refreshMinutes[kind] ?: 30L) * 60_000) {
      WidgetApi.drain(context)
      if (WidgetApi.refresh(context)) snap = WidgetStore.snapshotFor(context, kind, appWidgetId)
    }
    provideContent { Frame(snap) { colors -> Content(snap, colors) } }
  }

  @Composable abstract fun Content(snap: JSONObject?, colors: Colors)
}

@Composable
fun Frame(snap: JSONObject?, content: @Composable (Colors) -> Unit) {
  val ctx = LocalContext.current
  val colors = Colors(snap)
  val link = snap?.optString("link")?.takeIf { it.startsWith("noortogether://w/") } ?: "noortogether://w/widgets/gallery"
  val open = Intent(Intent.ACTION_VIEW, Uri.parse(link)).setPackage(ctx.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
  Box(GlanceModifier.fillMaxSize().background(colors.background).cornerRadius(20.dp).padding(12.dp).clickable(actionStartActivity(open))) { content(colors) }
}

@Composable
fun Status(snap: JSONObject?, colors: Colors) {
  val state = when { snap == null -> "signed_out"; snap.optDouble("expiresAt", 0.0) < System.currentTimeMillis() -> "expired"; else -> snap.optString("state") }
  val (title, detail) = when (state) {
    "needs_pairing" -> "Invite your spouse" to "This widget comes alive once you are paired."
    "needs_setup" -> "Finish setup" to "Tap to finish setting this up in the app."
    "expired" -> "Open to refresh" to "This widget has not refreshed for a while."
    "unavailable" -> "Not available yet" to "Tap to open NOOR Together."
    "empty" -> (snap?.optString("title") ?: "Nothing yet") to "Nothing to show right now."
    else -> "NOOR Together" to "Open the app and choose a widget design."
  }
  Column(GlanceModifier.fillMaxSize()) {
    Text("♡", style = TextStyle(color = colors.primary, fontSize = 20.sp))
    Spacer(GlanceModifier.defaultWeight())
    Text(title, style = TextStyle(color = colors.text, fontSize = 14.sp, fontWeight = FontWeight.Bold), maxLines = 2)
    Text(detail, style = TextStyle(color = colors.muted, fontSize = 11.sp), maxLines = 3)
  }
}

private fun drawable(ctx: Context, name: String): Int = ctx.resources.getIdentifier(name.replace('-', '_'), "drawable", ctx.packageName)
private val key = ActionParameters.Key<String>("cfg")
private val refKey = ActionParameters.Key<String>("ref")
private val extraKey = ActionParameters.Key<String>("extra")
private val revKey = ActionParameters.Key<Int>("rev")

@Composable
fun Pill(label: String, colors: Colors, modifier: GlanceModifier) {
  Box(modifier.background(colors.primary).cornerRadius(14.dp).padding(horizontal = 10.dp, vertical = 6.dp), contentAlignment = Alignment.Center) {
    Text(label, style = TextStyle(color = ColorProvider(Color.White), fontSize = 12.sp, fontWeight = FontWeight.Bold))
  }
}

/* ------------------------------------------------------------------ actions ------------------------------------------------------------------ */

/** Shared action path: optimistic local change → queue → send → authoritative refresh → redraw. */
suspend fun runAction(ctx: Context, kind: String, cfg: String, ref: String, rev: Int?, params: JSONObject?, optimistic: (JSONObject) -> Unit) {
  WidgetStore.update(ctx, cfg, optimistic)
  NoorWidgets.updateAll(ctx)
  val action = JSONObject().put("kind", kind).put("configurationId", cfg).put("ref", ref)
    .put("idempotencyKey", UUID.randomUUID().toString().replace("-", "")).put("createdAt", System.currentTimeMillis()).put("attempts", 0)
  if (rev != null) action.put("expectedRevision", rev)
  if (params != null) action.put("params", params)
  val queue = WidgetStore.pending(ctx).let { arr -> (0 until arr.length()).map { arr.getJSONObject(it) } } + action
  WidgetStore.setPending(ctx, queue)
  WidgetApi.drain(ctx)
  WidgetApi.refresh(ctx)
  NoorWidgets.updateAll(ctx)
}

class CareAction : ActionCallback {
  override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
    val care = parameters[extraKey] ?: "pet"
    runAction(context, "pet.care", parameters[key]!!, "world", null, JSONObject().put("care", care)) { s ->
      s.optJSONObject("data")?.optJSONObject("pet")?.put("pose", if (care == "feed") "eating" else if (care == "play") "playing" else "curious")
    }
  }
}
class TaskAction : ActionCallback {
  override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
    val ref = parameters[refKey]!!
    runAction(context, "task.complete", parameters[key]!!, ref, parameters[revKey], null) { s ->
      val items = s.optJSONObject("data")?.optJSONObject("tasks")?.optJSONArray("items")
      for (i in 0 until (items?.length() ?: 0)) if (items!!.getJSONObject(i).optString("id") == ref) items.getJSONObject(i).put("done", true)
    }
  }
}
class GestureAction : ActionCallback {
  override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
    runAction(context, "affection.send", parameters[key]!!, parameters[refKey]!!, null, null) {}
  }
}
class ReactAction : ActionCallback {
  override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
    runAction(context, "note.react", parameters[key]!!, parameters[refKey]!!, null, JSONObject().put("reaction", "heart")) { it.put("actions", org.json.JSONArray()) }
  }
}

/* ------------------------------------------------------------------ Our Pet ------------------------------------------------------------------ */

class PetWidget : NoorWidget("our-pet") {
  @Composable override fun Content(snap: JSONObject?, colors: Colors) {
    val pet = snap?.dataObj("pet")
    if (snap == null || !snap.ready() || pet == null) return Status(snap, colors)
    val ctx = LocalContext.current
    val size = LocalSize.current
    val cfg = snap.optString("configurationId")
    val env = pet.optString("environment")
    val backdrop = if (env in setOf("flower-garden", "botanical-greenhouse", "moonlit-courtyard")) "env-terrace" else if (env == "minimal-pastel") null else "env-nook"
    val name = pet.optString("name")
    val pose = pet.optString("pose")
    Box(GlanceModifier.fillMaxSize()) {
      if (backdrop != null) Image(ImageProvider(drawable(ctx, backdrop)), contentDescription = null, contentScale = ContentScale.Crop, modifier = GlanceModifier.fillMaxSize().cornerRadius(14.dp))
      Column(GlanceModifier.fillMaxSize().padding(6.dp)) {
        Text(name, style = TextStyle(color = ColorProvider(Color(0xFF2B2118)), fontSize = 15.sp, fontWeight = FontWeight.Bold))
        Spacer(GlanceModifier.defaultWeight())
        Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
          val art = drawable(ctx, "pet-${pet.optString("species")}-$pose")
          val petSize = minOf(size.height.value * 0.62f, 150f).dp
          if (art != 0) Image(ImageProvider(art), contentDescription = "$name is $pose", modifier = GlanceModifier.size(petSize))
          Spacer(GlanceModifier.defaultWeight())
          if (size.width >= 220.dp) Column(horizontalAlignment = Alignment.End) {
            val actions = snap.optJSONArray("actions")
            for (i in 0 until minOf(3, actions?.length() ?: 0)) {
              val a = actions!!.getJSONObject(i)
              val care = a.optJSONObject("params")?.optString("care") ?: "pet"
              Pill(a.optString("label"), colors, GlanceModifier.semantics { contentDescription = "${a.optString("label")} $name" }
                .clickable(actionRunCallback<CareAction>(actionParametersOf(key to cfg, extraKey to care))))
              Spacer(GlanceModifier.height(6.dp))
            }
          }
        }
      }
    }
  }
}
class PetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = PetWidget() }

/* ------------------------------------------------------------------ Love Notes ------------------------------------------------------------------ */

@Composable
fun Neutral(colors: Colors, text: String) {
  Column(GlanceModifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalAlignment = Alignment.CenterVertically) {
    Text("✉", style = TextStyle(color = colors.primary, fontSize = 28.sp))
    Text(text, style = TextStyle(color = colors.text, fontSize = 13.sp, fontWeight = FontWeight.Bold))
    Text("Tap to read in the app", style = TextStyle(color = colors.muted, fontSize = 10.sp))
  }
}

class NotesWidget : NoorWidget("love-notes") {
  @Composable override fun Content(snap: JSONObject?, colors: Colors) {
    val note = snap?.dataObj("note")
    if (snap == null || !snap.ready() || note == null) return Status(snap, colors)
    if (snap.optString("privacy") != "visible") return Neutral(colors, if (note.optBoolean("opened")) "A note from your spouse" else "A new note is waiting")
    val from = note.optString("from").takeIf { note.has("from") && !note.isNull("from") }
    Column(GlanceModifier.fillMaxSize().background(colors.soft).cornerRadius(14.dp).padding(10.dp)) {
      Text(from?.let { "From $it" } ?: "Love note", style = TextStyle(color = colors.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold))
      if (!note.isNull("title")) Text(note.optString("title"), style = TextStyle(color = colors.text, fontSize = 16.sp, fontWeight = FontWeight.Bold), maxLines = 1)
      if (!note.isNull("excerpt")) Text(note.optString("excerpt"), style = TextStyle(color = colors.text, fontSize = 14.sp, fontStyle = FontStyle.Italic), maxLines = 6)
      Spacer(GlanceModifier.defaultWeight())
      val react = snap.optJSONArray("actions")?.optJSONObject(0)
      if (react != null && LocalSize.current.width >= 220.dp)
        Text("♥ ${react.optString("label")}", style = TextStyle(color = colors.primary, fontSize = 12.sp, fontWeight = FontWeight.Bold),
          modifier = GlanceModifier.clickable(actionRunCallback<ReactAction>(actionParametersOf(key to snap.optString("configurationId"), refKey to react.optString("ref")))))
    }
  }
}
class NotesReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = NotesWidget() }

/* ------------------------------------------------------------------ Love Canvas ------------------------------------------------------------------ */

/** Renders the decimated display strokes to a bitmap (Glance cannot draw paths directly). */
fun renderDrawing(d: JSONObject, widthPx: Int): Bitmap {
  val aspect = d.optDouble("aspect", 0.76).coerceIn(0.2, 5.0)
  val w = widthPx.coerceIn(120, 600)
  val h = (w / aspect).toInt().coerceIn(120, 900)
  val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
  val canvas = Canvas(bmp)
  canvas.drawColor(if (d.optString("background") == "cream") 0xFFFFF8EC.toInt() else 0xFFFFFFFF.toInt())
  val scale = w / (if (aspect >= 1) 1000.0 else 1000.0 * aspect)
  val strokes = d.optJSONArray("strokes") ?: return bmp
  for (i in 0 until strokes.length()) {
    val s = strokes.getJSONObject(i)
    val pts = s.optJSONArray("p") ?: continue
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
      color = runCatching { android.graphics.Color.parseColor(s.optString("c")) }.getOrDefault(0xFF18243D.toInt())
      strokeWidth = maxOf(1f, (s.optDouble("w", 3.0) * scale).toFloat())
    }
    val path = Path()
    var j = 0
    while (j + 1 < pts.length()) {
      val x = (pts.getDouble(j) * scale).toFloat(); val y = (pts.getDouble(j + 1) * scale).toFloat()
      if (j == 0) path.moveTo(x, y) else path.lineTo(x, y)
      j += 2
    }
    canvas.drawPath(path, paint)
  }
  return bmp
}

class CanvasWidget : NoorWidget("love-canvas") {
  @Composable override fun Content(snap: JSONObject?, colors: Colors) {
    val d = snap?.dataObj("drawing")
    if (snap != null && snap.optString("state") == "empty") return Neutral(colors, "Draw something for your spouse")
    if (snap == null || !snap.ready() || d == null) return Status(snap, colors)
    val strokes = d.optJSONArray("strokes")
    if (snap.optString("privacy") != "visible" || strokes == null || strokes.length() == 0) return Neutral(colors, "A drawing is waiting")
    val size = LocalSize.current
    Column(GlanceModifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
      Image(ImageProvider(renderDrawing(d, (size.width.value * 1.5f).toInt())), contentDescription = "A drawing from your spouse",
        contentScale = ContentScale.Fit, modifier = GlanceModifier.defaultWeight().fillMaxWidth().cornerRadius(10.dp))
      Text("Tap to draw back", style = TextStyle(color = colors.muted, fontSize = 10.sp))
    }
  }
}
class CanvasReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = CanvasWidget() }

/* ------------------------------------------------------------------ Together Since ------------------------------------------------------------------ */

/** Mirrors packages/widgets/src/time.ts `elapsed`, on the device's local calendar day. */
fun elapsed(since: String, today: LocalDate): IntArray? {
  val a = runCatching { LocalDate.parse(since) }.getOrNull() ?: return null
  if (today.isBefore(a)) return null
  var years = today.year - a.year
  var months = today.monthValue - a.monthValue
  if (months < 0) { years -= 1; months += 12 }
  fun anchor(yy: Int, mm: Int): LocalDate {
    val base = LocalDate.of(a.year, a.monthValue, 1).plusYears(yy.toLong()).plusMonths(mm.toLong())
    return base.withDayOfMonth(minOf(a.dayOfMonth, base.lengthOfMonth()))
  }
  var at = anchor(years, months)
  if (at.isAfter(today)) { months -= 1; if (months < 0) { years -= 1; months += 12 }; at = anchor(years, months) }
  return intArrayOf(years, months, (today.toEpochDay() - at.toEpochDay()).toInt(), (today.toEpochDay() - a.toEpochDay()).toInt())
}

class SinceWidget : NoorWidget("together-since") {
  @Composable override fun Content(snap: JSONObject?, colors: Colors) {
    val t = snap?.dataObj("together")
    if (snap == null || snap.optString("state") != "ready" || t == null) return Status(snap, colors)
    val e = elapsed(t.optString("since"), LocalDate.now()) ?: return Status(snap, colors)
    val small = LocalSize.current.width < 220.dp
    Column(GlanceModifier.fillMaxSize().semantics { contentDescription = "${t.optString("label")}: ${e[0]} years, ${e[1]} months, ${e[2]} days" }) {
      Text(t.optString("label").uppercase(), style = TextStyle(color = colors.muted, fontSize = 10.sp, fontWeight = FontWeight.Bold))
      Spacer(GlanceModifier.defaultWeight())
      Row {
        for ((n, label) in listOf(e[0] to "years", e[1] to "months", e[2] to "days")) {
          Column { Text("$n", style = TextStyle(color = colors.primary, fontSize = if (small) 24.sp else 30.sp, fontWeight = FontWeight.Bold)); Text(label, style = TextStyle(color = colors.muted, fontSize = 10.sp)) }
          Spacer(GlanceModifier.width(10.dp))
        }
      }
      Text("${"%,d".format(e[3])} days together", style = TextStyle(color = colors.muted, fontSize = 11.sp))
      if (!small && !t.isNull("caption")) Text(t.optString("caption"), style = TextStyle(color = colors.text, fontSize = 13.sp, fontStyle = FontStyle.Italic), maxLines = 1)
    }
  }
}
class SinceReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = SinceWidget() }

/* ------------------------------------------------------------------ Thinking of You ------------------------------------------------------------------ */

private fun gestureGlyph(key: String) = when {
  key.startsWith("hug") -> "🤗"; key == "flower" -> "✿"; key == "heart" -> "♥"; key == "smile" -> "☺"; key == "tea" -> "☕"
  key == "good-morning" -> "☀"; key == "good-night" || key == "peaceful-day" -> "☾"; else -> "♡"
}

class AffectionWidget : NoorWidget("thinking-of-you") {
  @Composable override fun Content(snap: JSONObject?, colors: Colors) {
    val a = snap?.dataObj("affection")
    if (snap == null || !snap.ready() || a == null) return Status(snap, colors)
    val gestures = a.optJSONArray("gestures") ?: return Status(snap, colors)
    val cfg = snap.optString("configurationId")
    val wide = LocalSize.current.width >= 220.dp
    Column(GlanceModifier.fillMaxSize()) {
      Text("Thinking of you", style = TextStyle(color = colors.text, fontSize = 15.sp, fontWeight = FontWeight.Bold))
      Spacer(GlanceModifier.height(8.dp))
      val per = if (wide) 4 else 2
      for (row in 0 until (minOf(4, gestures.length()) + per - 1) / per) {
        Row(GlanceModifier.fillMaxWidth()) {
          for (i in row * per until minOf(gestures.length(), row * per + per, 4)) {
            val g = gestures.getJSONObject(i)
            Column(GlanceModifier.defaultWeight().height(48.dp).padding(2.dp).background(colors.soft).cornerRadius(12.dp)
              .semantics { contentDescription = "Send ${g.optString("label")}" }
              .clickable(actionRunCallback<GestureAction>(actionParametersOf(key to cfg, refKey to g.optString("key")))),
              horizontalAlignment = Alignment.CenterHorizontally, verticalAlignment = Alignment.CenterVertically) {
              Text(gestureGlyph(g.optString("key")), style = TextStyle(color = colors.primary, fontSize = 18.sp))
              if (wide) Text(g.optString("label"), style = TextStyle(color = colors.text, fontSize = 9.sp), maxLines = 1)
            }
          }
        }
      }
      val last = a.optJSONObject("lastReceived")
      if (wide && last != null) Text("Last received: ${last.optString("label")}", style = TextStyle(color = colors.muted, fontSize = 10.sp))
    }
  }
}
class AffectionReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = AffectionWidget() }

/* ------------------------------------------------------------------ Prayer Times ------------------------------------------------------------------ */

val prayerLabels = mapOf("fajr" to "Fajr", "sunrise" to "Sunrise", "dhuhr" to "Dhuhr", "asr" to "Asr", "maghrib" to "Maghrib", "isha" to "Isha")
val prayerArabic = mapOf("fajr" to "الفجر", "sunrise" to "الشروق", "dhuhr" to "الظهر", "asr" to "العصر", "maghrib" to "المغرب", "isha" to "العشاء")

fun prayerSlots(snap: JSONObject): List<Triple<String, Long, String>> {
  val days = snap.dataObj("prayer")?.optJSONArray("days") ?: return emptyList()
  val out = mutableListOf<Triple<String, Long, String>>()
  for (i in 0 until days.length()) {
    val day = days.getJSONObject(i)
    val times = day.optJSONArray("times") ?: continue
    for (j in 0 until times.length()) {
      val t = times.getJSONObject(j)
      runCatching { Instant.parse(t.optString("at")).toEpochMilli() }.getOrNull()?.let { out.add(Triple(t.optString("name"), it, day.optString("day"))) }
    }
  }
  return out
}

class PrayerWidget : NoorWidget("prayer-times") {
  @Composable override fun Content(snap: JSONObject?, colors: Colors) {
    // Schedules stay valid offline for three days, beyond the generic freshness window.
    val p = snap?.dataObj("prayer")
    if (snap == null || snap.optString("state") != "ready" || p == null) return Status(snap, colors)
    val now = System.currentTimeMillis()
    val slots = prayerSlots(snap)
    val next = slots.firstOrNull { it.second > now && it.first != "sunrise" } ?: return Status(snap, colors)
    val zone = runCatching { ZoneId.of(p.optString("timeZone")) }.getOrDefault(ZoneId.systemDefault())
    val fmt = DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT).withZone(zone)
    val size = LocalSize.current
    val minutes = (next.second - now) / 60_000
    Column(GlanceModifier.fillMaxSize()) {
      Row(GlanceModifier.fillMaxWidth()) {
        Column(GlanceModifier.defaultWeight()) {
          Text("NEXT", style = TextStyle(color = colors.muted, fontSize = 10.sp, fontWeight = FontWeight.Bold))
          Text(prayerLabels[next.first] ?: next.first, style = TextStyle(color = colors.text, fontSize = 22.sp, fontWeight = FontWeight.Bold))
        }
        Text(prayerArabic[next.first] ?: "", style = TextStyle(color = colors.text, fontSize = 18.sp))
      }
      Text(fmt.format(Instant.ofEpochMilli(next.second)), style = TextStyle(color = colors.primary, fontSize = 18.sp, fontWeight = FontWeight.Bold))
      Text(if (minutes >= 60) "in ${minutes / 60} h ${minutes % 60} min" else "in $minutes min", style = TextStyle(color = colors.muted, fontSize = 11.sp))
      if (size.width >= 220.dp) {
        Spacer(GlanceModifier.defaultWeight())
        Row(GlanceModifier.fillMaxWidth()) {
          for (s in slots.filter { it.third == next.third }) {
            val isNext = s.second == next.second
            Column(GlanceModifier.defaultWeight(), horizontalAlignment = Alignment.CenterHorizontally) {
              Text(prayerLabels[s.first] ?: "", style = TextStyle(color = if (isNext) colors.primary else colors.text, fontSize = 9.sp, fontWeight = if (isNext) FontWeight.Bold else FontWeight.Normal))
              Text(fmt.format(Instant.ofEpochMilli(s.second)), style = TextStyle(color = if (isNext) colors.primary else colors.text, fontSize = 10.sp))
            }
          }
        }
      }
    }
  }
}
class PrayerReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = PrayerWidget() }

/* ------------------------------------------------------------------ Our Tasks ------------------------------------------------------------------ */

class TasksWidget : NoorWidget("our-tasks") {
  @Composable override fun Content(snap: JSONObject?, colors: Colors) {
    val t = snap?.dataObj("tasks")
    if (snap == null || t == null || snap.optDouble("expiresAt", 0.0) < System.currentTimeMillis() || snap.optString("state") !in setOf("ready", "empty")) return Status(snap, colors)
    val items = t.optJSONArray("items")
    val cfg = snap.optString("configurationId")
    val max = if (LocalSize.current.height >= 250.dp) 6 else if (LocalSize.current.height >= 150.dp) 3 else 2
    Column(GlanceModifier.fillMaxSize()) {
      Row(GlanceModifier.fillMaxWidth()) {
        Text("Today", style = TextStyle(color = colors.text, fontSize = 16.sp, fontWeight = FontWeight.Bold), modifier = GlanceModifier.defaultWeight())
        Text("${t.optInt("openCount")} open", style = TextStyle(color = colors.muted, fontSize = 11.sp))
      }
      if (items == null || items.length() == 0) Text("All clear for today", style = TextStyle(color = colors.muted, fontSize = 13.sp))
      for (i in 0 until minOf(max, items?.length() ?: 0)) {
        val item = items!!.getJSONObject(i)
        val done = item.optBoolean("done")
        val title = item.optString("title")
        val tap = if (done) GlanceModifier else GlanceModifier.clickable(actionRunCallback<TaskAction>(actionParametersOf(key to cfg, refKey to item.optString("id"), revKey to item.optInt("version"))))
        Row(tap.fillMaxWidth().height(36.dp).semantics { contentDescription = if (done) "$title, done" else "Complete $title" }, verticalAlignment = Alignment.CenterVertically) {
          Text(if (done) "☑" else "☐", style = TextStyle(color = colors.primary, fontSize = 18.sp))
          Spacer(GlanceModifier.width(8.dp))
          Text(title, maxLines = 1, style = TextStyle(color = if (done) colors.muted else colors.text, fontSize = 13.sp, textDecoration = if (done) TextDecoration.LineThrough else TextDecoration.None))
        }
      }
    }
  }
}
class TasksReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = TasksWidget() }

@Suppress("unused") private val unusedSize = DpSize.Zero
