package app.noor.lulu

import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.speech.*
import android.speech.tts.*
import android.view.HapticFeedbackConstants
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.functions.Queues
import java.util.Locale

class LuluModule : Module() {
  private var mic: SpeechRecognizer? = null
  private var engine: TextToSpeech? = null
  @Volatile private var generation = 0
  private fun emit(state: String, value: String = "") =
    sendEvent("voice", mapOf("state" to state, "value" to value))
  private fun stop() {
    generation++
    mic?.destroy()
    mic = null
    engine?.stop()
  }

  private fun listen(locale: String) {
    stop()
    val ctx = appContext.reactContext ?: return emit("error")
    if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx)) {
      emit("error")
      return
    }
    val id = generation
    mic = SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx).apply {
      setRecognitionListener(object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) { if(id == generation) emit("listening") }
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() { if(id == generation) emit("thinking") }
        override fun onError(error: Int) { if(id == generation) { stop(); emit("error") } }
        override fun onResults(results: Bundle?) {
          if(id != generation) return
          val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
          stop()
          if(text == null) emit("error") else emit("result", text)
        }
        override fun onPartialResults(partialResults: Bundle?) {
          if(id == generation) partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { emit("partial", it) }
        }
        override fun onEvent(eventType: Int, params: Bundle?) {}
      })
      startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
      })
    }
  }

  override fun definition() = ModuleDefinition {
    Name("LuluVoice")
    Events("voice")
    OnCreate {
      appContext.reactContext?.let { ctx ->
        engine = TextToSpeech(ctx) { if(it != TextToSpeech.SUCCESS) emit("error") }
      }
    }
    AsyncFunction("lowPower") { appContext.reactContext?.getSystemService(android.os.PowerManager::class.java)?.isPowerSaveMode ?: false }
    AsyncFunction("touch") {
      appContext.currentActivity?.window?.decorView?.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
      Unit
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("stop") { stop() }.runOnQueue(Queues.MAIN)
    AsyncFunction("listen") { locale: String -> listen(locale) }.runOnQueue(Queues.MAIN)
    AsyncFunction("voices") { locale: String ->
      engine?.voices.orEmpty().filter { !it.isNetworkConnectionRequired && it.locale.language == locale.take(2) }
        .map { mapOf("name" to it.name, "id" to it.name) }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("speak") { text: String, locale: String, rate: Double, voice: String ->
      stop()
      val id = generation
      val tts = engine
      val choices = tts?.voices.orEmpty().filter { !it.isNetworkConnectionRequired && it.locale.language == locale.take(2) }
      val selected = choices.find { it.name == voice } ?: choices.find { it.locale == Locale.forLanguageTag(locale) } ?: choices.firstOrNull()
      if (tts == null || selected == null) emit("error") else {
        tts.voice = selected
        tts.setSpeechRate(rate.toFloat())
        tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
          override fun onStart(key: String?) { if(generation == id && key == id.toString()) emit("speaking") }
          override fun onDone(key: String?) { if(generation == id && key == id.toString()) emit("idle") }
          override fun onError(key: String?) { if(generation == id && key == id.toString()) emit("error") }
          override fun onRangeStart(key: String?, start: Int, end: Int, frame: Int) {
            if(generation == id && key == id.toString() && start in 0..end && end <= text.length)
              emit("word", text.substring(start, end))
          }
        })
        if(tts.speak(text.take(420),TextToSpeech.QUEUE_FLUSH,null,id.toString()) == TextToSpeech.ERROR) emit("error")
      }
    }.runOnQueue(Queues.MAIN)
    OnDestroy { engine?.shutdown(); mic?.destroy() }
  }
}
