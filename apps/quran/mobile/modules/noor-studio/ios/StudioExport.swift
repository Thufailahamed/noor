@preconcurrency import AVFoundation
import ImageIO

struct RenderInput: Decodable {
  struct Frame: Decodable {
    let fileUri: URL
    let startMs: Int
    let endMs: Int
  }

  let audioUri: URL
  let outputUri: URL
  let fromMs: Int
  let toMs: Int
  let width: Int
  let height: Int
  let frames: [Frame]

  func validate() throws {
    guard audioUri.isFileURL, outputUri.isFileURL, outputUri.pathExtension == "mp4",
      fromMs >= 0, toMs > fromMs, toMs - fromMs <= 180_000,
      width >= 360, height >= 360, width <= 1920, height <= 1920,
      width.isMultiple(of: 2), height.isMultiple(of: 2),
      !frames.isEmpty, frames.count <= 30, frames.first?.startMs == fromMs, frames.last?.endMs == toMs
    else { throw RenderError.invalidInput }
    var expected = fromMs
    for frame in frames {
      guard frame.fileUri.isFileURL, frame.startMs == expected, frame.endMs > expected
      else { throw RenderError.invalidInput }
      expected = frame.endMs
    }
  }
}

enum RenderError: Error {
  case invalidInput, imageUnavailable, encoderUnavailable, audioUnavailable, outputFailed
}

private func milliseconds(_ value: Int) -> CMTime {
  CMTime(value: CMTimeValue(value), timescale: 1000)
}

final class ExportJob: @unchecked Sendable {
  private let lock = NSLock()
  private var completed: Double = 0
  var task: Task<Void, Never>?

  var progress: Double {
    lock.lock()
    defer { lock.unlock() }
    return completed
  }

  func report(_ value: Double) {
    lock.lock()
    completed = max(completed, value)
    lock.unlock()
  }

  func render(_ input: RenderInput) async throws {
    try input.validate()
    let audio = AVURLAsset(url: input.audioUri)
    guard
      let audioTrack = try await audio.loadTracks(withMediaType: .audio).first,
      CMTimeCompare(try await audio.load(.duration), milliseconds(input.toMs)) >= 0
    else { throw RenderError.audioUnavailable }
    let visual = input.outputUri.deletingLastPathComponent().appendingPathComponent(UUID().uuidString).appendingPathExtension("mp4")
    defer { try? FileManager.default.removeItem(at: visual) }
    try await renderFrames(input, to: visual)

    try Task.checkCancellation()
    let video = AVURLAsset(url: visual)
    guard let videoTrack = try await video.loadTracks(withMediaType: .video).first else { throw RenderError.outputFailed }
    let composition = AVMutableComposition()
    guard let outVideo = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid),
      let outAudio = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
    else { throw RenderError.encoderUnavailable }
    let length = milliseconds(input.toMs - input.fromMs)
    try outVideo.insertTimeRange(CMTimeRange(start: .zero, duration: length), of: videoTrack, at: .zero)
    try outAudio.insertTimeRange(CMTimeRange(start: milliseconds(input.fromMs), duration: length), of: audioTrack, at: .zero)
    guard let session = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetHighestQuality)
    else { throw RenderError.encoderUnavailable }
    session.outputURL = input.outputUri
    session.outputFileType = .mp4
    session.shouldOptimizeForNetworkUse = true

    let sampler = Task {
      while !Task.isCancelled {
        report(0.8 + Double(session.progress) * 0.19)
        try? await Task.sleep(nanoseconds: 250_000_000)
      }
    }
    defer { sampler.cancel() }
    try await withTaskCancellationHandler {
      try Task.checkCancellation()
      await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
        session.exportAsynchronously { continuation.resume() }
      }
    } onCancel: {
      session.cancelExport()
    }
    try Task.checkCancellation()
    guard session.status == .completed else { throw session.error ?? RenderError.outputFailed }
    report(1)
  }

  private func renderFrames(_ input: RenderInput, to output: URL) async throws {
    let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
    let video = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: input.width,
      AVVideoHeightKey: input.height,
    ])
    let frames = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: video, sourcePixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String: input.width,
      kCVPixelBufferHeightKey as String: input.height,
      kCVPixelBufferCGImageCompatibilityKey as String: true,
      kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
    ])
    guard writer.canAdd(video) else { throw RenderError.encoderUnavailable }
    writer.add(video)
    guard writer.startWriting() else { throw writer.error ?? RenderError.encoderUnavailable }
    defer { if writer.status == .writing { writer.cancelWriting() } }
    writer.startSession(atSourceTime: .zero)
    guard let pool = frames.pixelBufferPool else { throw RenderError.encoderUnavailable }

    let total = Double(input.toMs - input.fromMs)
    for frame in input.frames {
      try Task.checkCancellation()
      let pixel = try loadFrame(frame.fileUri, pool: pool, width: input.width, height: input.height)
      // Use the verified boundary as the first sample, then hold this image until the next ayah.
      for time in stride(from: frame.startMs, to: frame.endMs, by: 33) {
        try Task.checkCancellation()
        while !video.isReadyForMoreMediaData {
          guard writer.status == .writing else { throw writer.error ?? RenderError.outputFailed }
          try await Task.sleep(nanoseconds: 5_000_000)
        }
        guard frames.append(pixel, withPresentationTime: milliseconds(time - input.fromMs))
        else { throw writer.error ?? RenderError.outputFailed }
        report(0.8 * Double(time - input.fromMs) / total)
      }
    }
    writer.endSession(atSourceTime: milliseconds(input.toMs - input.fromMs))
    video.markAsFinished()
    await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
      writer.finishWriting { continuation.resume() }
    }
    try Task.checkCancellation()
    guard writer.status == .completed else { throw writer.error ?? RenderError.outputFailed }
    report(0.8)
  }

  private func loadFrame(_ uri: URL, pool: CVPixelBufferPool, width: Int, height: Int) throws -> CVPixelBuffer {
    guard let source = CGImageSourceCreateWithURL(uri as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
    else { throw RenderError.imageUnavailable }
    var output: CVPixelBuffer?
    let result = CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &output)
    guard result == kCVReturnSuccess, let output else { throw RenderError.encoderUnavailable }
    CVPixelBufferLockBaseAddress(output, [])
    defer { CVPixelBufferUnlockBaseAddress(output, []) }
    guard let context = CGContext(data: CVPixelBufferGetBaseAddress(output), width: width, height: height,
      bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(output),
      space: CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.noneSkipFirst.rawValue)
    else { throw RenderError.imageUnavailable }
    context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
    return output
  }
}

