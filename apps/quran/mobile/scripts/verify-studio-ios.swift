import AVFoundation
import ImageIO
import UniformTypeIdentifiers

/// Host smoke test for the same AVFoundation composition engine shipped to iOS.
/// Uses two solid images and synthetic PCM, with no Quran or licensed third-party media.
@main
struct StudioSmoke {
  static func main() async throws {
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: directory) }

    let audio = directory.appendingPathComponent("fixture.wav")
    let sampleCount: AVAudioFrameCount = 96_000
    let format = AVAudioFormat(standardFormatWithSampleRate: 48_000, channels: 1)!
    let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: sampleCount)!
    buffer.frameLength = sampleCount
    for frame in 0..<Int(sampleCount) {
      buffer.floatChannelData![0][frame] = 0.1 * sin(Float(frame) * 0.0576)
    }
    do {
      let file = try AVAudioFile(forWriting: audio, settings: format.settings)
      try file.write(from: buffer)
    }

    let first = try image(directory.appendingPathComponent("first.png"), red: 0.8, green: 0.2)
    let second = try image(directory.appendingPathComponent("second.png"), red: 0.2, green: 0.8)
    let output = directory.appendingPathComponent("test.mp4")
    let input = RenderInput(audioUri: audio, outputUri: output, fromMs: 250, toMs: 1750, width: 360, height: 640, frames: [
      RenderInput.Frame(fileUri: first, startMs: 250, endMs: 1000),
      RenderInput.Frame(fileUri: second, startMs: 1000, endMs: 1750),
    ])
    let job = ExportJob()
    try await job.render(input)
    let asset = AVURLAsset(url: output)
    let duration = try await asset.load(.duration).seconds
    let audioTracks = try await asset.loadTracks(withMediaType: .audio)
    let videoTracks = try await asset.loadTracks(withMediaType: .video)
    let size = try await videoTracks.first?.load(.naturalSize)
    guard abs(duration - 1.5) < 0.065, audioTracks.count == 1, videoTracks.count == 1,
      size == CGSize(width: 360, height: 640), job.progress == 1 else { throw RenderError.outputFailed }

    let generator = AVAssetImageGenerator(asset: asset)
    generator.requestedTimeToleranceBefore = .zero
    generator.requestedTimeToleranceAfter = .zero
    let earlier = try await generator.image(at: CMTime(value: 200, timescale: 1000)).image
    let later = try await generator.image(at: CMTime(value: 1000, timescale: 1000)).image
    let red = try pixel(earlier)
    let green = try pixel(later)
    guard red[0] > red[1], green[1] > green[0] else { throw RenderError.outputFailed }

    let cancelledOutput = directory.appendingPathComponent("cancelled.mp4")
    let cancelledInput = RenderInput(audioUri: audio, outputUri: cancelledOutput, fromMs: input.fromMs, toMs: input.toMs,
      width: input.width, height: input.height, frames: input.frames)
    let cancelled = Task { try await ExportJob().render(cancelledInput) }
    cancelled.cancel()
    do {
      try await cancelled.value
      throw RenderError.outputFailed
    } catch is CancellationError {
      guard !FileManager.default.fileExists(atPath: cancelledOutput.path) else { throw RenderError.outputFailed }
    }
    print("Studio native AVFoundation MP4, audio, dimensions, duration, timed frames and cancellation verified")
  }

  static func pixel(_ image: CGImage) throws -> [UInt8] {
    var pixel = [UInt8](repeating: 0, count: 4)
    try pixel.withUnsafeMutableBytes { buffer in
      guard let context = CGContext(data: buffer.baseAddress, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
      else { throw RenderError.imageUnavailable }
      context.draw(image, in: CGRect(x: 0, y: 0, width: 1, height: 1))
    }
    return pixel
  }

  static func image(_ url: URL, red: CGFloat, green: CGFloat) throws -> URL {
    let context = CGContext(data: nil, width: 360, height: 640, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    context.setFillColor(red: red, green: green, blue: 0.3, alpha: 1)
    context.fill(CGRect(x: 0, y: 0, width: 360, height: 640))
    guard let image = context.makeImage(),
      let destination = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)
    else { throw RenderError.imageUnavailable }
    CGImageDestinationAddImage(destination, image, nil)
    guard CGImageDestinationFinalize(destination) else { throw RenderError.imageUnavailable }
    return url
  }
}
