import AVFAudio
import AVFoundation
import ExpoModulesCore
import Foundation

private final class VerorySpeechDelegate: NSObject, AVSpeechSynthesizerDelegate {
  private let onEvent: (String, String, String?) -> Void

  init(onEvent: @escaping (String, String, String?) -> Void) {
    self.onEvent = onEvent
    super.init()
  }

  private func key(for utterance: AVSpeechUtterance) -> String {
    return String(describing: ObjectIdentifier(utterance))
  }

  func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
    onEvent(key(for: utterance), "speaking", nil)
  }

  func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
    onEvent(key(for: utterance), "idle", nil)
  }

  func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
    onEvent(key(for: utterance), "idle", nil)
  }
}

public class VerorySpeechModule: Module {
  private var synthesizer: AVSpeechSynthesizer?
  private var delegate: VerorySpeechDelegate?
  private var speechGeneration: Int = 0
  private var activeUtteranceKey: String?

  private func onMain(_ action: @escaping () -> Void) {
    if Thread.isMainThread {
      action()
    } else {
      DispatchQueue.main.async(execute: action)
    }
  }

  private func ensureSynthesizer() -> AVSpeechSynthesizer {
    if let synthesizer { return synthesizer }
    let synth = AVSpeechSynthesizer()
    let del = VerorySpeechDelegate { [weak self] utteranceKey, state, message in
      self?.onMain {
        guard let self, utteranceKey == self.activeUtteranceKey else { return }
        if state != "speaking" {
          self.activeUtteranceKey = nil
          try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
        var payload: [String: Any] = ["state": state]
        if let message { payload["message"] = message }
        self.emit(event: "QuestionSpeechState", payload: payload)
      }
    }
    synth.delegate = del
    delegate = del
    synthesizer = synth
    return synth
  }

  private func qualityRank(_ voice: AVSpeechSynthesisVoice) -> Int {
    if #available(iOS 16.0, *) {
      if voice.quality == .premium { return 3 }
    }
    if voice.quality == .enhanced { return 2 }
    return 1
  }

  private func selectEnglishVoice(preferredLocale: String) -> AVSpeechSynthesisVoice? {
    let english = AVSpeechSynthesisVoice.speechVoices().filter {
      $0.language.lowercased().hasPrefix("en")
    }
    guard !english.isEmpty else { return nil }
    let target = preferredLocale.lowercased()
    let sorted = english.sorted { lhs, rhs in
      let lhsExact = lhs.language.lowercased() == target ? 1 : 0
      let rhsExact = rhs.language.lowercased() == target ? 1 : 0
      if lhsExact != rhsExact { return lhsExact > rhsExact }
      let lhsUs = lhs.language.lowercased() == "en-us" ? 1 : 0
      let rhsUs = rhs.language.lowercased() == "en-us" ? 1 : 0
      if lhsUs != rhsUs { return lhsUs > rhsUs }
      return qualityRank(lhs) > qualityRank(rhs)
    }
    return sorted.first
  }

  private func mapIosSpeechRate(_ androidScaleRate: Double) -> Float {
    let mapped: Float
    if !androidScaleRate.isFinite {
      mapped = 0.48
    } else if androidScaleRate <= 0.75 {
      mapped = 0.42
    } else if androidScaleRate <= 0.95 {
      mapped = 0.48
    } else {
      mapped = 0.56
    }
    return min(max(mapped, AVSpeechUtteranceMinimumSpeechRate), AVSpeechUtteranceMaximumSpeechRate)
  }

  private func activatePlaybackSession() {
    let session = AVAudioSession.sharedInstance()
    // .playback overrides the hardware silent switch so TTS remains audible.
    try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
    try? session.setActive(true)
  }

  private func speakInternal(text: String, locale: String, iosRate: Float, promise: Promise) {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty else {
      promise.reject("EMPTY_QUESTION", "Question text is empty")
      return
    }
    onMain {
      let captured = self.speechGeneration
      guard let voice = self.selectEnglishVoice(preferredLocale: locale) else {
        promise.reject("LOCAL_ENGLISH_VOICE_UNAVAILABLE", "No English TTS voice available")
        return
      }
      if captured != self.speechGeneration {
        promise.resolve(nil)
        return
      }
      let synth = self.ensureSynthesizer()
      self.activeUtteranceKey = nil
      if synth.isSpeaking {
        synth.stopSpeaking(at: .immediate)
      }
      self.activatePlaybackSession()
      let utterance = AVSpeechUtterance(string: trimmed)
      utterance.voice = voice
      utterance.rate = iosRate
      self.activeUtteranceKey = String(describing: ObjectIdentifier(utterance))
      synth.speak(utterance)
      promise.resolve(nil)
    }
  }

  public func definition() -> ModuleDefinition {
    Name("VerorySpeech")

    Events("QuestionSpeechState")

    OnDestroy {
      self.onMain {
        self.speechGeneration += 1
        self.activeUtteranceKey = nil
        self.synthesizer?.stopSpeaking(at: .immediate)
        self.synthesizer?.delegate = nil
        self.synthesizer = nil
        self.delegate = nil
      }
    }

    AsyncFunction("isAvailable") { (promise: Promise) in
      self.onMain {
        promise.resolve(self.selectEnglishVoice(preferredLocale: "en-US") != nil)
      }
    }

    AsyncFunction("speak") { (text: String, locale: String, promise: Promise) in
      self.speakInternal(text: text, locale: locale, iosRate: 0.48, promise: promise)
    }

    AsyncFunction("speakWithRate") { (text: String, locale: String, rate: Double, promise: Promise) in
      self.speakInternal(text: text, locale: locale, iosRate: self.mapIosSpeechRate(rate), promise: promise)
    }

    AsyncFunction("stop") { (promise: Promise) in
      self.onMain {
        self.speechGeneration += 1
        self.activeUtteranceKey = nil
        self.synthesizer?.stopSpeaking(at: .immediate)
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        self.emit(event: "QuestionSpeechState", payload: ["state": "idle"])
        promise.resolve(nil)
      }
    }
  }
}
