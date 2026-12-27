import CryptoKit
import DeviceCheck
import ExpoModulesCore
import Foundation
import Security

public class VeroryAppAttestModule: Module {
  private static let keychainService = "com.justspeak.app.appattest"
  private static let installIdAccount = "verification_install_id"
  private static let keyIdAccount = "attest_key_id"

  private static func readKeychainString(account: String) -> String? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: keychainService,
      kSecAttrAccount as String: account,
      kSecReturnData as String: true,
      kSecMatchLimit as String: kSecMatchLimitOne,
    ]
    var item: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &item)
    guard status == errSecSuccess, let data = item as? Data else { return nil }
    return String(data: data, encoding: .utf8)
  }

  private static func saveKeychainString(account: String, value: String) -> Bool {
    guard let data = value.data(using: .utf8) else { return false }
    let matchQuery: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: keychainService,
      kSecAttrAccount as String: account,
    ]
    let updateAttributes: [String: Any] = [
      kSecValueData as String: data,
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
    ]
    let updateStatus = SecItemUpdate(matchQuery as CFDictionary, updateAttributes as CFDictionary)
    if updateStatus == errSecSuccess {
      return true
    }
    var addQuery = matchQuery
    addQuery[kSecValueData as String] = data
    addQuery[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    return SecItemAdd(addQuery as CFDictionary, nil) == errSecSuccess
  }

  private static func base64Url(_ data: Data) -> String {
    return data.base64EncodedString()
      .replacingOccurrences(of: "+", with: "-")
      .replacingOccurrences(of: "/", with: "_")
      .replacingOccurrences(of: "=", with: "")
  }

  private static func matchesRegex(_ text: String, pattern: String) -> Bool {
    guard let regex = try? NSRegularExpression(pattern: pattern) else { return false }
    let range = NSRange(location: 0, length: text.utf16.count)
    return regex.firstMatch(in: text, options: [], range: range) != nil
  }

  private static func getOrCreateInstallId() throws -> String {
    if let existing = readKeychainString(account: installIdAccount),
       matchesRegex(existing, pattern: "^jmi_[A-Za-z0-9_-]{43}$") {
      return existing
    }
    var bytes = [UInt8](repeating: 0, count: 32)
    let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
    guard status == errSecSuccess else {
      throw NSError(domain: "VeroryAppAttest", code: Int(status))
    }
    let installId = "jmi_" + base64Url(Data(bytes))
    guard saveKeychainString(account: installIdAccount, value: installId) else {
      throw NSError(domain: "VeroryAppAttest", code: -1)
    }
    return installId
  }

  public func definition() -> ModuleDefinition {
    Name("VeroryAppAttest")

    AsyncFunction("isSupported") { () -> Bool in
      return DCAppAttestService.shared.isSupported
    }

    AsyncFunction("getVerificationInstallId") { (promise: Promise) in
      do {
        promise.resolve(try Self.getOrCreateInstallId())
      } catch {
        promise.reject("APP_ATTEST_INSTALL_ID_FAILED", "APP_ATTEST_INSTALL_ID_FAILED")
      }
    }

    AsyncFunction("attestKey") { (nonce: String, promise: Promise) in
      guard Self.matchesRegex(nonce, pattern: "^[A-Za-z0-9_-]{43}$") else {
        promise.reject("APP_ATTEST_INVALID_NONCE", "APP_ATTEST_INVALID_NONCE")
        return
      }
      let service = DCAppAttestService.shared
      guard service.isSupported else {
        promise.reject("APP_ATTEST_UNSUPPORTED", "APP_ATTEST_UNSUPPORTED")
        return
      }
      let clientDataHash = Data(SHA256.hash(data: Data(nonce.utf8)))
      service.generateKey { keyId, keyError in
        guard keyError == nil, let keyId, !keyId.isEmpty else {
          promise.reject("APP_ATTEST_KEY_FAILED", "APP_ATTEST_KEY_FAILED")
          return
        }
        service.attestKey(keyId, clientDataHash: clientDataHash) { attestationObject, attestError in
          guard attestError == nil, let attestationObject else {
            promise.reject("APP_ATTEST_ATTESTATION_FAILED", "APP_ATTEST_ATTESTATION_FAILED")
            return
          }
          _ = Self.saveKeychainString(account: Self.keyIdAccount, value: keyId)
          promise.resolve([
            "keyId": keyId,
            "attestation": attestationObject.base64EncodedString(),
          ])
        }
      }
    }
  }
}
