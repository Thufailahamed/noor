package app.noor.together.widgets

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

class NoorWidgetsModule : Module() {
  private val ctx get() = requireNotNull(appContext.reactContext).applicationContext

  override fun definition() = ModuleDefinition {
    Name("NoorWidgets")

    Function("isSupported") { true }

    Function("writeSnapshots") { json: String ->
      WidgetStore.saveBundle(ctx, json)
      CoroutineScope(Dispatchers.Default).launch { NoorWidgets.updateAll(ctx) }
    }

    Function("setCredential") { token: String, api: String, scope: String ->
      WidgetStore.setCredential(ctx, Credential(token, api, scope))
    }

    Function("clearAll") {
      WidgetStore.clearAll(ctx)
      CoroutineScope(Dispatchers.Default).launch { NoorWidgets.updateAll(ctx) }
    }

    Function("reloadAll") { CoroutineScope(Dispatchers.Default).launch { NoorWidgets.updateAll(ctx) } }

    Function("takePendingActions") { WidgetStore.takePending(ctx) }

    AsyncFunction("installedWidgets") {
      val manager = AppWidgetManager.getInstance(ctx)
      val out = JSONArray()
      for ((kind, receiver) in NoorWidgets.receivers) {
        manager.getAppWidgetIds(ComponentName(ctx, receiver)).forEach { out.put(JSONObject().put("kind", kind).put("family", "android")) }
      }
      out.toString()
    }
  }
}
