import CryptoKit
import ExpoModulesCore
import Foundation

public class VeroryBuildInfoModule: Module {
  private static func infoBool(_ key: String) -> Bool {
    guard let value = Bundle.main.object(forInfoDictionaryKey: key) else { return false }
    if let flag = value as? Bool { return flag }
    if let number = value as? NSNumber { return number.boolValue }
    if let text = value as? String { return text == "1" || text.lowercased() == "true" }
    return false
  }

  private static func infoString(_ key: String, fallback: String = "") -> String {
    guard let text = Bundle.main.object(forInfoDictionaryKey: key) as? String else { return fallback }
    return text.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  private static var isDebugBuild: Bool {
    #if DEBUG
    return true
    #else
    return false
    #endif
  }

  private static var verificationClientAllowed: Bool {
    return infoBool("VeroryAccountVerificationClientEnabled")
  }

  private static func sha256Hex(_ value: String) -> String {
    let digest = SHA256.hash(data: Data(value.utf8))
    return digest.map { String(format: "%02x", $0) }.joined()
  }

  private static func matchesRegex(_ text: String, pattern: String) -> Bool {
    guard let regex = try? NSRegularExpression(pattern: pattern) else { return false }
    let range = NSRange(location: 0, length: text.utf16.count)
    return regex.firstMatch(in: text, options: [], range: range) != nil
  }

  public func definition() -> ModuleDefinition {
    Name("VeroryBuildInfo")

    Constant("versionName") {
      Self.infoString("CFBundleShortVersionString", fallback: "0.0.0")
    }
    Constant("versionCode") {
      Int(Self.infoString("CFBundleVersion", fallback: "0")) ?? 0
    }
    Constant("isDebugBuild") {
      Self.isDebugBuild
    }
    Constant("buildProfile") {
      Self.infoString("VeroryBuildProfile", fallback: "preview")
    }
    Constant("ascAppId") {
      Self.infoString("VeroryAscAppId", fallback: "6852697944")
    }
    Constant("accountVerificationClientEnabled") {
      Self.verificationClientAllowed
    }
    Constant("accountBillingEnabled") {
      Self.verificationClientAllowed && Self.infoBool("VeroryAccountBillingEnabled")
    }
    Constant("accountAiVerificationEnabled") {
      Self.verificationClientAllowed && Self.infoBool("VeroryAccountAiVerificationEnabled")
    }
    Constant("localFastDevelopmentEnabled") {
      false
    }
    Constant("transferWorkspaceEnabled") {
      false
    }
    Constant("localLearningMetadataPreviewEnabled") {
      false
    }
    Constant("developmentAccountVaultEnabled") {
      Self.infoBool("VeroryAccountVaultEnabled")
    }
    Constant("developmentGoogleAuthEnabled") {
      Self.infoBool("VeroryGoogleAuthEnabled")
    }
    Constant("developmentAppleAuthEnabled") {
      Self.infoBool("VeroryAppleAuthEnabled")
    }
    Constant("developmentAccountCanaryEnabled") {
      false
    }
    Constant("internalPlayAccountCanaryEnabled") {
      false
    }

    AsyncFunction("accountRequestId") { () -> String in
      return "areq_" + UUID().uuidString.lowercased()
    }

    AsyncFunction("accountVerificationDigest") { (kind: String, value: String, promise: Promise) in
      guard Self.verificationClientAllowed, value.count <= 1024 else {
        promise.reject("VERIFICATION_DIGEST_INVALID", "Verification code unavailable")
        return
      }
      if kind == "identity" {
        guard let data = value.data(using: .utf8),
              let parsed = try? JSONSerialization.jsonObject(with: data) as? [Any],
              parsed.count == 2,
              let issuer = parsed[0] as? String,
              let subject = parsed[1] as? String,
              issuer == "https://securetoken.google.com/verory",
              (1...128).contains(subject.count) else {
          promise.reject("VERIFICATION_DIGEST_INVALID", "Verification code unavailable")
          return
        }
      } else if kind != "installation" || !Self.matchesRegex(value, pattern: "^install_[a-f0-9-]{36}$") {
        promise.reject("VERIFICATION_DIGEST_INVALID", "Verification code unavailable")
        return
      }
      promise.resolve(Self.sha256Hex(value))
    }
  }
}
