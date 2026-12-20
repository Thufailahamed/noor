import ExpoModulesCore
import AVFoundation
import Speech
import UIKit

private final class SpeechDriver: NSObject, AVSpeechSynthesizerDelegate {
  let speaker = AVSpeechSynthesizer()
  let mic = AVAudioEngine()
  var request: SFSpeechAudioBufferRecognitionRequest?
  var task: SFSpeechRecognitionTask?
  var current: AVSpeechUtterance?
  var emit: ((String, String) -> Void)?
  var generation = 0
  var session: (AVAudioSession.Category, AVAudioSession.Mode, AVAudioSession.CategoryOptions)?

  override init() {
    super.init()
    speaker.delegate = self
  }

  func stop() {
    generation += 1
    current = nil
    speaker.stopSpeaking(at: .immediate)
    task?.cancel()
    task = nil
    if request != nil {
      mic.stop()
      mic.inputNode.removeTap(onBus: 0)
      request?.endAudio()
      request = nil
    }
    if let old = session {
      let audio = AVAudioSession.sharedInstance()
      try? audio.setActive(false, options: .notifyOthersOnDeactivation)
      try? audio.setCategory(old.0, mode: old.1, options: old.2)
      session = nil
    }
  }

  func fail() { stop(); emit?("error", "") }

  func listen(_ locale: String) {
    stop()
    let id = generation
    SFSpeechRecognizer.requestAuthorization { status in
      DispatchQueue.main.async {
        guard id == self.generation else { return }
        guard status == .authorized else { self.fail(); return }
        AVAudioSession.sharedInstance().requestRecordPermission { granted in
          DispatchQueue.main.async {
            guard id == self.generation else { return }
            guard granted else { self.fail(); return }
            self.capture(locale, id)
          }
        }
      }
    }
  }

  func capture(_ locale: String, _ id: Int) {
    guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: locale)),
          recognizer.supportsOnDeviceRecognition, recognizer.isAvailable else { fail(); return }
    let audio = AVAudioSession.sharedInstance()
    session = (audio.category, audio.mode, audio.categoryOptions)
    do {
      try audio.setCategory(.record, mode: .measurement)
      try audio.setActive(true)
      let input = mic.inputNode
      let format = input.outputFormat(forBus: 0)
      guard format.sampleRate > 0 && format.channelCount > 0 else { fail(); return }
      let buffer = SFSpeechAudioBufferRecognitionRequest()
      buffer.requiresOnDeviceRecognition = true
      request = buffer
      input.installTap(onBus: 0, bufferSize: 1024, format: format) { data, _ in buffer.append(data) }
      try mic.start()
      emit?("listening", "")
      task = recognizer.recognitionTask(with: buffer) { result, error in
        DispatchQueue.main.async {
          guard self.generation == id else { return }
          if let result {
            let text = result.bestTranscription.formattedString
            if result.isFinal { self.stop() }
            self.emit?(result.isFinal ? "result" : "partial", text)
          } else if error != nil { self.fail() }
        }
      }
      DispatchQueue.main.asyncAfter(deadline: .now()+12) {
        if id == self.generation { self.request?.endAudio() }
      }
    } catch { fail() }
  }

  func speechSynthesizer(_ s: AVSpeechSynthesizer, didStart u: AVSpeechUtterance) {
    if current === u { emit?("speaking", "") }
  }
  func speechSynthesizer(_ s: AVSpeechSynthesizer, willSpeakRangeOfSpeechString range: NSRange, utterance u: AVSpeechUtterance) {
    if current === u { emit?("word", (u.speechString as NSString).substring(with: range)) }
  }
  func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) {
    if current === u { current = nil; emit?("idle", "") }
  }
}

public class LuluModule: Module {
  private let driver = SpeechDriver()
  public func definition() -> ModuleDefinition {
    Name("LuluVoice")
    Events("voice")
    OnCreate {
      self.driver.emit = { [weak self] state, value in
        self?.sendEvent("voice", ["state": state, "value": value])
      }
    }
    AsyncFunction("lowPower") { ProcessInfo.processInfo.isLowPowerModeEnabled }
    AsyncFunction("touch") { UIImpactFeedbackGenerator(style: .soft).impactOccurred() }.runOnQueue(.main)
    AsyncFunction("listen") { (locale: String) in self.driver.listen(locale) }.runOnQueue(.main)
    AsyncFunction("stop") { self.driver.stop() }.runOnQueue(.main)
    AsyncFunction("voices") { (locale: String) -> [[String:String]] in
      AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix(String(locale.prefix(2))) }
        .map { ["name":$0.name,"id":$0.identifier] }
    }.runOnQueue(.main)
    AsyncFunction("speak") { (text: String, locale: String, rate: Double, voice: String) in
      self.driver.stop()
      let u = AVSpeechUtterance(string: String(text.prefix(420)))
      u.voice = AVSpeechSynthesisVoice(identifier: voice) ?? AVSpeechSynthesisVoice(language: locale)
      u.rate = Float(rate) * AVSpeechUtteranceDefaultSpeechRate
      self.driver.current = u
      self.driver.speaker.speak(u)
    }.runOnQueue(.main)
    OnDestroy { [driver] in DispatchQueue.main.async { driver.stop() } }
  }
}
