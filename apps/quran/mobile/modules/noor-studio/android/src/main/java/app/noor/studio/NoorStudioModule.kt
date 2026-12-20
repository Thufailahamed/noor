package app.noor.studio

import android.media.MediaMetadataRetriever
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Effects
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.io.File

@OptIn(UnstableApi::class)
class NoorStudioModule : Module() {
  private data class Job(val id: String, val transformer: Transformer, val output: File, val promise: Promise)
  private var job: Job? = null

  private fun localFile(value: String): File {
    val uri = Uri.parse(value)
    require(uri.scheme == "file" && uri.authority.isNullOrEmpty()) { "A local file is required" }
    return File(requireNotNull(uri.path))
  }

  override fun definition() = ModuleDefinition {
    Name("NoorStudio")

    AsyncFunction("durationMs") { value: String ->
      val path = localFile(value).absolutePath
      val retriever = MediaMetadataRetriever()
      try {
        retriever.setDataSource(path)
        val duration = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
        require(duration != null && duration > 0) { "Audio duration unavailable" }
        duration
      } finally {
        retriever.release()
      }
    }

    AsyncFunction("render") { id: String, payload: String, promise: Promise ->
      if (job != null) {
        promise.reject("studio_busy", "A video export is already running", null)
        return@AsyncFunction
      }
      try {
        val context = requireNotNull(appContext.reactContext)
        val input = JSONObject(payload)
        val start = input.getLong("fromMs")
        val end = input.getLong("toMs")
        val width = input.getInt("width")
        val height = input.getInt("height")
        val frames = input.getJSONArray("frames")
        val audio = localFile(input.getString("audioUri"))
        val output = localFile(input.getString("outputUri"))
        require(audio.isFile && output.extension == "mp4" && !output.exists())
        require(start >= 0 && end > start && end - start <= 180_000)
        require(width in 360..1920 && height in 360..1920 && width % 2 == 0 && height % 2 == 0)
        require(frames.length() in 1..30)
        var expected = start
        val images = (0 until frames.length()).map { index ->
          val frame = frames.getJSONObject(index)
          val from = frame.getLong("startMs")
          val to = frame.getLong("endMs")
          val file = localFile(frame.getString("fileUri"))
          require(file.isFile && expected == from && to > from)
          expected = to
          val item = MediaItem.Builder().setUri(Uri.fromFile(file))
            .setMimeType(MimeTypes.IMAGE_PNG).setImageDurationMs(to - from).build()
          EditedMediaItem.Builder(item).setFrameRate(30).build()
        }
        require(expected == end)
        val clip = MediaItem.ClippingConfiguration.Builder().setStartPositionMs(start).setEndPositionMs(end).build()
        val recitation = EditedMediaItem.Builder(
          MediaItem.Builder().setUri(Uri.fromFile(audio)).setClippingConfiguration(clip).build()
        ).setRemoveVideo(true).build()
        val composition = Composition.Builder(
          EditedMediaItemSequence.withVideoFrom(images),
          EditedMediaItemSequence.withAudioFrom(listOf(recitation))
        ).setEffects(Effects(emptyList(), listOf(Presentation.createForWidthAndHeight(
          width, height, Presentation.LAYOUT_SCALE_TO_FIT
        )))).build()
        val transformer = Transformer.Builder(context)
          .setVideoMimeType(MimeTypes.VIDEO_H264)
          .setAudioMimeType(MimeTypes.AUDIO_AAC)
          .addListener(object : Transformer.Listener {
            override fun onCompleted(composition: Composition, exportResult: ExportResult) {
              if (job?.id != id) return
              job = null
              if (output.length() > 0 && exportResult.audioMimeType != null && exportResult.videoMimeType != null) {
                promise.resolve(Uri.fromFile(output).toString())
              } else {
                output.delete()
                promise.reject("studio_output", "The export has no audio or video", null)
              }
            }

            override fun onError(composition: Composition, exportResult: ExportResult, exception: ExportException) {
              if (job?.id != id) return
              job = null
              output.delete()
              promise.reject("studio_output", "The MP4 could not be encoded", exception)
            }
          }).build()
        job = Job(id, transformer, output, promise)
        transformer.start(composition, output.absolutePath)
      } catch (exception: Exception) {
        job?.output?.delete()
        job = null
        promise.reject("studio_input", "The MP4 could not be prepared", exception)
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("progress") { id: String ->
      val current = job
      if (current == null || current.id != id) return@AsyncFunction 0.0
      val sampled = ProgressHolder()
      if (current.transformer.getProgress(sampled) == Transformer.PROGRESS_STATE_AVAILABLE) {
        sampled.progress / 100.0
      } else {
        0.0
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("cancel") { id: String ->
      val current = job
      if (current != null && current.id == id) {
        job = null
        current.transformer.cancel()
        current.output.delete()
        current.promise.reject("studio_cancelled", "Export cancelled", null)
      }
    }.runOnQueue(Queues.MAIN)
  }
}
