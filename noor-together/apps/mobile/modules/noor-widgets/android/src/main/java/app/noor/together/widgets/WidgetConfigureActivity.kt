package app.noor.together.widgets

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import android.widget.ArrayAdapter
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import kotlinx.coroutines.launch

/**
 * Optional, re-openable configuration: pick which saved design a placed widget shows.
 * Designs are created in the app's Widget Studio; Android widget placement stays manual.
 */
class WidgetConfigureActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val id = intent?.extras?.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID) ?: AppWidgetManager.INVALID_APPWIDGET_ID
    setResult(RESULT_CANCELED, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id))
    if (id == AppWidgetManager.INVALID_APPWIDGET_ID) return finish()
    val provider = AppWidgetManager.getInstance(this).getAppWidgetInfo(id)?.provider?.className
    val kind = NoorWidgets.receivers.entries.firstOrNull { it.value.name == provider }?.key
    val designs = kind?.let { WidgetStore.snapshots(this, it) } ?: emptyList()
    val done = {
      setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id))
      kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Default).launch { NoorWidgets.updateAll(applicationContext) }
      finish()
    }
    if (designs.size <= 1) { designs.firstOrNull()?.let { WidgetStore.assign(this, id, it.optString("configurationId")) }; return done() }
    val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(48, 48, 48, 24) }
    root.addView(TextView(this).apply { text = "Choose a design"; textSize = 20f })
    val list = ListView(this)
    list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, designs.map { it.optString("title") })
    list.setOnItemClickListener { _, _, position, _ -> WidgetStore.assign(this, id, designs[position].optString("configurationId")); done() }
    root.addView(list)
    setContentView(root)
  }
}
