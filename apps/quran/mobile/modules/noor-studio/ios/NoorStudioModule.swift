import AVFoundation
import ExpoModulesCore

public final class NoorStudioModule: Module {
  private var jobs: [String: ExportJob] = [:]

  public func definition() -> ModuleDefinition {
    Name("NoorStudio")

    AsyncFunction("durationMs") { (uri: URL) async throws -> Int in
      guard uri.isFileURL else { throw RenderError.invalidInput }
      let duration = try await AVURLAsset(url: uri).load(.duration)
      guard duration.seconds.isFinite, duration.seconds > 0 else { throw RenderError.audioUnavailable }
      return Int(floor(duration.seconds * 1000))
    }

    AsyncFunction("render") { (id: String, payload: String, promise: Promise) in
      guard self.jobs.isEmpty else {
        promise.reject("studio_busy", "A video export is already running")
        return
      }
      do {
        let input = try JSONDecoder().decode(RenderInput.self, from: Data(payload.utf8))
        try input.validate()
        let job = ExportJob()
        self.jobs[id] = job
        job.task = Task.detached {
          do {
            try await job.render(input)
            await MainActor.run {
              self.jobs.removeValue(forKey: id)
              promise.resolve(input.outputUri.absoluteString)
            }
          } catch {
            try? FileManager.default.removeItem(at: input.outputUri)
            await MainActor.run {
              self.jobs.removeValue(forKey: id)
              if error is CancellationError {
                promise.reject("studio_cancelled", "Export cancelled")
              } else {
                promise.reject(error)
              }
            }
          }
        }
      } catch {
        promise.reject(error)
      }
    }.runOnQueue(.main)

    AsyncFunction("progress") { (id: String) -> Double in self.jobs[id]?.progress ?? 0 }.runOnQueue(.main)
    AsyncFunction("cancel") { (id: String) in self.jobs[id]?.task?.cancel() }.runOnQueue(.main)
  }
}
