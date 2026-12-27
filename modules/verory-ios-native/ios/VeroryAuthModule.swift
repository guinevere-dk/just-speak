import AuthenticationServices
import CryptoKit
import ExpoModulesCore
import FirebaseAuth
import FirebaseCore
import Foundation
import GoogleSignIn
import Security
import UIKit

private final class VeroryAppleSignInCoordinator: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
  private let onComplete: (Result<ASAuthorizationAppleIDCredential, Error>) -> Void

  init(onComplete: @escaping (Result<ASAuthorizationAppleIDCredential, Error>) -> Void) {
    self.onComplete = onComplete
    super.init()
  }

  func start(hashedNonce: String, requestProfile: Bool) {
    let provider = ASAuthorizationAppleIDProvider()
    let request = provider.createRequest()
    request.requestedScopes = requestProfile ? [.fullName, .email] : []
    request.nonce = hashedNonce
    let controller = ASAuthorizationController(authorizationRequests: [request])
    controller.delegate = self
    controller.presentationContextProvider = self
    controller.performRequests()
  }

  func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let activeScene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first
    if let window = activeScene?.windows.first(where: { $0.isKeyWindow }) ?? activeScene?.windows.first {
      return window
    }
    if let scene = activeScene {
      return UIWindow(windowScene: scene)
    }
    return UIWindow()
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
    guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential else {
      onComplete(.failure(NSError(domain: "VeroryAuth", code: -1, userInfo: ["code": "AUTH_FAILED"])))
      return
    }
    onComplete(.success(credential))
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
    onComplete(.failure(error))
  }
}

public class VeroryAuthModule: Module {
  private static let firebaseAppName = "VERORY_ACCOUNT_AUTH"
  private static let allowedProviders: Set<String> = ["password", "google.com", "apple.com"]

  private var auth: Auth?
  private var projectId: String?
  private var generation: Int64 = 0
  private var observedUid: String?
  private var pendingSignIn = false
  private var observers = 0
  private var authListenerHandle: AuthStateDidChangeListenerHandle?
  private var invalidated = false
  private var appleCoordinator: VeroryAppleSignInCoordinator?

  private static func infoBool(_ key: String) -> Bool {
    guard let value = Bundle.main.object(forInfoDictionaryKey: key) else { return false }
    if let flag = value as? Bool { return flag }
    if let number = value as? NSNumber { return number.boolValue }
    if let text = value as? String { return text == "1" || text.lowercased() == "true" }
    return false
  }

  private static func infoString(_ key: String) -> String? {
    guard let text = Bundle.main.object(forInfoDictionaryKey: key) as? String else { return nil }
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmed.isEmpty ? nil : trimmed
  }

  private static func matchesRegex(_ text: String, pattern: String) -> Bool {
    guard let regex = try? NSRegularExpression(pattern: pattern) else { return false }
    let range = NSRange(location: 0, length: text.utf16.count)
    return regex.firstMatch(in: text, options: [], range: range) != nil
  }

  private static func randomNonceString(length: Int = 32) throws -> String {
    precondition(length > 0)
    var randomBytes = [UInt8](repeating: 0, count: length)
    let errorCode = SecRandomCopyBytes(kSecRandomDefault, randomBytes.count, &randomBytes)
    if errorCode != errSecSuccess {
      throw NSError(domain: "VeroryAuth", code: Int(errorCode), userInfo: ["code": "AUTH_FAILED"])
    }
    let charset: [Character] = Array("0123456789ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvwxyz-._")
    return String(randomBytes.map { charset[Int($0) % charset.count] })
  }

  private static func sha256Hex(_ input: String) -> String {
    let hashedData = SHA256.hash(data: Data(input.utf8))
    return hashedData.map { String(format: "%02x", $0) }.joined()
  }

  private static func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let activeScene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first
    guard var controller = activeScene?.windows.first(where: { $0.isKeyWindow })?.rootViewController
            ?? activeScene?.windows.first?.rootViewController else {
      return nil
    }
    while let presented = controller.presentedViewController {
      controller = presented
    }
    return controller
  }

  private func onMain(_ action: @escaping () -> Void) {
    if Thread.isMainThread {
      if !invalidated { action() }
    } else {
      DispatchQueue.main.async { [weak self] in
        guard let self, !self.invalidated else { return }
        action()
      }
    }
  }

  private func configuredAuth() -> Auth? {
    guard Self.infoBool("VeroryAuthEnabled") else { return nil }
    if let existing = auth { return existing }
    guard let expected = Self.infoString("VeroryAuthProjectId"),
          Self.matchesRegex(expected, pattern: "^[a-z][a-z0-9-]{4,28}[a-z0-9]$"),
          let plistPath = Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist"),
          let options = FirebaseOptions(contentsOfFile: plistPath),
          options.projectID == expected,
          let apiKey = options.apiKey, !apiKey.isEmpty,
          !options.googleAppID.isEmpty else {
      return nil
    }

    let app: FirebaseApp
    if let existingApp = FirebaseApp.app(name: Self.firebaseAppName) {
      app = existingApp
    } else {
      FirebaseApp.configure(name: Self.firebaseAppName, options: options)
      guard let configured = FirebaseApp.app(name: Self.firebaseAppName) else { return nil }
      app = configured
    }
    guard app.options.projectID == expected,
          app.options.googleAppID == options.googleAppID else {
      return nil
    }

    let sdk = Auth.auth(app: app)
    projectId = expected
    auth = sdk
    if observers > 0 && authListenerHandle == nil {
      attachAuthListener(sdk)
    }
    return sdk
  }

  private func attachAuthListener(_ sdk: Auth) {
    authListenerHandle = sdk.addStateDidChangeListener { [weak self] firebase, user in
      guard let self, self.observers > 0, !self.invalidated, !self.pendingSignIn else { return }
      if self.observedUid != nil && self.observedUid != user?.uid {
        self.generation += 1
      }
      self.observedUid = user?.uid
      guard let user else {
        self.emitAccount(nil)
        return
      }
      let captured = self.generation
      user.getIDTokenResult(forcingRefresh: true) { result, error in
        self.onMain {
          guard captured == self.generation,
                firebase.currentUser?.uid == user.uid,
                !self.invalidated,
                !self.pendingSignIn else { return }
          if error == nil, result != nil, self.allowed(user) {
            self.emitAccount(self.identityPayload(user))
          } else {
            if error == nil || self.invalidSession(error) {
              try? firebase.signOut()
            }
            self.emitAccount(nil)
          }
        }
      }
    }
  }

  private func allowed(_ user: User) -> Bool {
    guard !user.isAnonymous, !user.uid.isEmpty else { return false }
    return user.providerData.contains { Self.allowedProviders.contains($0.providerID) }
  }

  private func identityPayload(_ user: User) -> [String: Any?] {
    var seen = Set<String>()
    var providers: [String] = []
    for provider in user.providerData {
      if Self.allowedProviders.contains(provider.providerID), seen.insert(provider.providerID).inserted {
        providers.append(provider.providerID)
      }
    }
    return [
      "hasAccount": true,
      "issuer": "https://securetoken.google.com/\(projectId ?? "")",
      "subject": user.uid,
      "email": user.email,
      "displayName": user.displayName,
      "emailVerified": user.isEmailVerified,
      "providers": providers,
    ]
  }

  private func emitAccount(_ value: [String: Any?]?) {
    guard observers > 0, !invalidated else { return }
    if let value {
      self.emit(event: "AccountAuthStateChanged", payload: value)
    } else {
      self.emit(event: "AccountAuthStateChanged", payload: ["hasAccount": false])
    }
  }

  private func reject(_ promise: Promise, _ code: String = "AUTH_FAILED") {
    promise.reject(code, code)
  }

  private func ready(_ promise: Promise) -> Auth? {
    guard let sdk = configuredAuth() else {
      reject(promise, "AUTH_NOT_CONFIGURED")
      return nil
    }
    return sdk
  }

  private func beginSignIn(_ promise: Promise) -> Auth? {
    guard let sdk = ready(promise) else { return nil }
    if pendingSignIn {
      reject(promise, "AUTH_BUSY")
      return nil
    }
    generation += 1
    pendingSignIn = true
    return sdk
  }

  private func invalidSession(_ error: Error?) -> Bool {
    guard let nsError = error as NSError?, nsError.domain == AuthErrorDomain else { return false }
    switch nsError.code {
    case AuthErrorCode.userDisabled.rawValue,
         AuthErrorCode.userNotFound.rawValue,
         AuthErrorCode.invalidUserToken.rawValue,
         AuthErrorCode.userTokenExpired.rawValue:
      return true
    default:
      return false
    }
  }

  private func mapErrorCode(_ error: Error?) -> String {
    guard let nsError = error as NSError? else { return "AUTH_FAILED" }
    if nsError.domain == ASAuthorizationError.errorDomain,
       nsError.code == ASAuthorizationError.canceled.rawValue {
      return "AUTH_CANCELLED"
    }
    if nsError.domain == "com.google.GIDSignIn" && nsError.code == -5 {
      return "AUTH_CANCELLED"
    }
    if let explicit = nsError.userInfo["code"] as? String {
      return explicit
    }
    if nsError.domain == AuthErrorDomain {
      switch nsError.code {
      case AuthErrorCode.networkError.rawValue:
        return "AUTH_NETWORK_ERROR"
      case AuthErrorCode.accountExistsWithDifferentCredential.rawValue,
           AuthErrorCode.emailAlreadyInUse.rawValue,
           AuthErrorCode.credentialAlreadyInUse.rawValue,
           AuthErrorCode.providerAlreadyLinked.rawValue:
        return "AUTH_ACCOUNT_CONFLICT"
      case AuthErrorCode.requiresRecentLogin.rawValue:
        return "AUTH_REAUTH_REQUIRED"
      case AuthErrorCode.weakPassword.rawValue:
        return "AUTH_WEAK_PASSWORD"
      case AuthErrorCode.tooManyRequests.rawValue:
        return "AUTH_RATE_LIMITED"
      default:
        return "AUTH_FAILED"
      }
    }
    return "AUTH_FAILED"
  }

  private func sameUser(_ sdk: Auth, _ user: User, _ captured: Int64) -> Bool {
    return captured == generation && sdk.currentUser?.uid == user.uid && !pendingSignIn && !invalidated
  }

  private func finishSignIn(
    _ sdk: Auth,
    captured: Int64,
    promise: Promise,
    successful: Bool,
    error: Error? = nil,
    extra: ((User, [String: Any?]) -> [String: Any?])? = nil
  ) {
    pendingSignIn = false
    appleCoordinator = nil
    if captured != generation || invalidated {
      try? sdk.signOut()
      reject(promise, "AUTH_SESSION_STALE")
      return
    }
    guard successful, let user = sdk.currentUser, allowed(user) else {
      reject(promise, mapErrorCode(error))
      return
    }
    observedUid = user.uid
    let payload = identityPayload(user)
    if let extra {
      promise.resolve(extra(user, payload))
    } else {
      promise.resolve(payload)
    }
    emitAccount(payload)
  }

  private func googleFlow(promise: Promise, link: Bool) {
    guard let sdk = ready(promise) else { return }
    let original = sdk.currentUser
    if link {
      guard let original, original.isEmailVerified else {
        reject(promise, "AUTH_EMAIL_UNVERIFIED")
        return
      }
      let lastSignIn = original.metadata.lastSignInDate ?? Date.distantPast
      if Date().timeIntervalSince(lastSignIn) > 300 {
        reject(promise, "AUTH_REAUTH_REQUIRED")
        return
      }
    }
    guard Self.infoBool("VeroryGoogleAuthEnabled"),
          let clientId = Self.infoString("GIDClientID")
            ?? FirebaseApp.app(name: Self.firebaseAppName)?.options.clientID,
          clientId.hasSuffix(".apps.googleusercontent.com") else {
      reject(promise, "AUTH_GOOGLE_NOT_CONFIGURED")
      return
    }
    guard let presentingVC = Self.topViewController() else {
      reject(promise, "AUTH_FAILED")
      return
    }
    guard beginSignIn(promise) != nil else { return }
    let captured = generation
    GIDSignIn.sharedInstance.configuration = GIDConfiguration(clientID: clientId)
    GIDSignIn.sharedInstance.signIn(withPresenting: presentingVC) { [weak self] result, error in
      self?.onMain {
        guard let self else { return }
        if captured != self.generation || self.invalidated {
          self.finishSignIn(sdk, captured: captured, promise: promise, successful: false)
          return
        }
        if let error {
          self.pendingSignIn = false
          self.reject(promise, self.mapErrorCode(error))
          return
        }
        guard let idToken = result?.user.idToken?.tokenString,
              let accessToken = result?.user.accessToken.tokenString else {
          self.finishSignIn(sdk, captured: captured, promise: promise, successful: false)
          return
        }
        let credential = GoogleAuthProvider.credential(withIDToken: idToken, accessToken: accessToken)
        if link, let original {
          original.link(with: credential) { _, linkError in
            self.onMain {
              if sdk.currentUser?.uid != original.uid {
                try? sdk.signOut()
              }
              self.finishSignIn(
                sdk,
                captured: captured,
                promise: promise,
                successful: linkError == nil && sdk.currentUser?.uid == original.uid,
                error: linkError
              )
            }
          }
        } else {
          sdk.signIn(with: credential) { _, signInError in
            self.onMain {
              self.finishSignIn(
                sdk,
                captured: captured,
                promise: promise,
                successful: signInError == nil,
                error: signInError
              )
            }
          }
        }
      }
    }
  }

  private func appleFlow(promise: Promise, reauthenticate: Bool) {
    guard let sdk = ready(promise) else { return }
    guard Self.infoBool("VeroryAppleAuthEnabled") else {
      reject(promise, "AUTH_APPLE_NOT_CONFIGURED")
      return
    }
    let original = sdk.currentUser
    if reauthenticate {
      guard let original, original.providerData.contains(where: { $0.providerID == "apple.com" }) else {
        reject(promise, "AUTH_REQUIRED")
        return
      }
    }
    let rawNonce: String
    do {
      rawNonce = try Self.randomNonceString()
    } catch {
      reject(promise, "AUTH_FAILED")
      return
    }
    guard beginSignIn(promise) != nil else { return }
    let captured = generation
    let coordinator = VeroryAppleSignInCoordinator { [weak self] outcome in
      self?.onMain {
        guard let self else { return }
        if captured != self.generation || self.invalidated {
          self.finishSignIn(sdk, captured: captured, promise: promise, successful: false)
          return
        }
        switch outcome {
        case .failure(let error):
          self.pendingSignIn = false
          self.appleCoordinator = nil
          self.reject(promise, self.mapErrorCode(error))
        case .success(let appleCredential):
          guard let tokenData = appleCredential.identityToken,
                let idToken = String(data: tokenData, encoding: .utf8),
                !idToken.isEmpty else {
            self.finishSignIn(sdk, captured: captured, promise: promise, successful: false)
            return
          }
          let authorizationCode: String? = appleCredential.authorizationCode.flatMap {
            let code = String(data: $0, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines)
            return (code?.isEmpty == false) ? code : nil
          }
          let credential = OAuthProvider.appleCredential(
            withIDToken: idToken,
            rawNonce: rawNonce,
            fullName: appleCredential.fullName
          )
          if reauthenticate, let original {
            original.reauthenticate(with: credential) { _, reauthError in
              self.onMain {
                guard let authorizationCode, reauthError == nil, sdk.currentUser?.uid == original.uid else {
                  self.finishSignIn(sdk, captured: captured, promise: promise, successful: false, error: reauthError)
                  return
                }
                self.finishSignIn(
                  sdk,
                  captured: captured,
                  promise: promise,
                  successful: true,
                  extra: { _, identity in
                    return [
                      "identity": identity,
                      "authorizationCode": authorizationCode,
                    ]
                  }
                )
              }
            }
          } else {
            sdk.signIn(with: credential) { _, signInError in
              self.onMain {
                self.finishSignIn(
                  sdk,
                  captured: captured,
                  promise: promise,
                  successful: signInError == nil,
                  error: signInError
                )
              }
            }
          }
        }
      }
    }
    appleCoordinator = coordinator
    coordinator.start(hashedNonce: Self.sha256Hex(rawNonce), requestProfile: !reauthenticate)
  }

  public func definition() -> ModuleDefinition {
    Name("VeroryAuth")

    Events("AccountAuthStateChanged")

    OnStartObserving("AccountAuthStateChanged") {
      self.onMain {
        self.observers += 1
        if self.observers == 1, let sdk = self.auth, self.authListenerHandle == nil {
          self.attachAuthListener(sdk)
        }
      }
    }

    OnStopObserving("AccountAuthStateChanged") {
      self.onMain {
        self.observers = max(0, self.observers - 1)
        if self.observers == 0, let handle = self.authListenerHandle {
          self.auth?.removeStateDidChangeListener(handle)
          self.authListenerHandle = nil
        }
      }
    }

    OnDestroy {
      self.onMain {
        self.generation += 1
        self.invalidated = true
        self.appleCoordinator = nil
        if let handle = self.authListenerHandle {
          self.auth?.removeStateDidChangeListener(handle)
          self.authListenerHandle = nil
        }
        self.observers = 0
      }
    }

    AsyncFunction("configured") { (promise: Promise) in
      self.onMain { promise.resolve(self.configuredAuth() != nil) }
    }

    AsyncFunction("current") { (promise: Promise) in
      self.onMain {
        guard let sdk = self.ready(promise) else { return }
        if self.pendingSignIn {
          self.reject(promise, "AUTH_BUSY")
          return
        }
        guard let user = sdk.currentUser else {
          promise.resolve(nil)
          return
        }
        let captured = self.generation
        user.getIDTokenResult(forcingRefresh: false) { result, error in
          self.onMain {
            if captured != self.generation || sdk.currentUser?.uid != user.uid || self.pendingSignIn || self.invalidated {
              self.reject(promise, "AUTH_SESSION_STALE")
            } else if error == nil, let result, self.allowed(user),
                      (!user.isEmailVerified || (result.claims["email_verified"] as? Bool) == true) {
              promise.resolve(self.identityPayload(user))
            } else if error == nil || self.invalidSession(error) {
              try? sdk.signOut()
              self.reject(promise, "AUTH_REQUIRED")
            } else {
              self.reject(promise, self.mapErrorCode(error))
            }
          }
        }
      }
    }

    AsyncFunction("currentIdentity") { (promise: Promise) in
      self.onMain {
        guard let sdk = self.ready(promise) else { return }
        if self.pendingSignIn {
          self.reject(promise, "AUTH_BUSY")
          return
        }
        guard let user = sdk.currentUser else {
          promise.resolve(nil)
          return
        }
        if self.allowed(user) {
          promise.resolve(self.identityPayload(user))
        } else {
          self.reject(promise, "AUTH_REQUIRED")
        }
      }
    }

    AsyncFunction("signInEmail") { (email: String, password: String, promise: Promise) in
      self.onMain {
        let trimmed = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed.count <= 320, !password.isEmpty else {
          self.reject(promise)
          return
        }
        guard let sdk = self.beginSignIn(promise) else { return }
        let captured = self.generation
        sdk.signIn(withEmail: trimmed, password: password) { _, error in
          self.onMain {
            self.finishSignIn(sdk, captured: captured, promise: promise, successful: error == nil, error: error)
          }
        }
      }
    }

    AsyncFunction("signUpEmail") { (email: String, password: String, promise: Promise) in
      self.onMain {
        let trimmed = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed.count <= 320, (8...128).contains(password.count) else {
          self.reject(promise, "AUTH_WEAK_PASSWORD")
          return
        }
        guard let sdk = self.beginSignIn(promise) else { return }
        let captured = self.generation
        sdk.createUser(withEmail: trimmed, password: password) { _, error in
          self.onMain {
            self.finishSignIn(sdk, captured: captured, promise: promise, successful: error == nil, error: error)
          }
        }
      }
    }

    AsyncFunction("sendEmailVerification") { (promise: Promise) in
      self.onMain {
        guard let sdk = self.ready(promise) else { return }
        guard let user = sdk.currentUser, self.allowed(user) else {
          self.reject(promise, "AUTH_REQUIRED")
          return
        }
        if self.pendingSignIn {
          self.reject(promise, "AUTH_BUSY")
          return
        }
        if user.isEmailVerified {
          promise.resolve(nil)
          return
        }
        let captured = self.generation
        user.sendEmailVerification { error in
          self.onMain {
            if !self.sameUser(sdk, user, captured) {
              self.reject(promise, "AUTH_SESSION_STALE")
            } else if error == nil {
              promise.resolve(nil)
            } else {
              self.reject(promise, self.mapErrorCode(error))
            }
          }
        }
      }
    }

    AsyncFunction("reloadCurrent") { (promise: Promise) in
      self.onMain {
        guard let sdk = self.ready(promise) else { return }
        if self.pendingSignIn {
          self.reject(promise, "AUTH_BUSY")
          return
        }
        guard let user = sdk.currentUser else {
          promise.resolve(nil)
          return
        }
        let captured = self.generation
        user.reload { reloadError in
          self.onMain {
            if !self.sameUser(sdk, user, captured) {
              self.reject(promise, "AUTH_SESSION_STALE")
            } else if let reloadError {
              self.reject(promise, self.mapErrorCode(reloadError))
            } else {
              user.getIDTokenResult(forcingRefresh: true) { result, tokenError in
                self.onMain {
                  if !self.sameUser(sdk, user, captured) {
                    self.reject(promise, "AUTH_SESSION_STALE")
                  } else if tokenError == nil, result != nil, self.allowed(user) {
                    promise.resolve(self.identityPayload(user))
                  } else {
                    self.reject(promise, "AUTH_REQUIRED")
                  }
                }
              }
            }
          }
        }
      }
    }

    AsyncFunction("sendPasswordResetEmail") { (email: String, promise: Promise) in
      self.onMain {
        let trimmed = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed.count <= 320 else {
          self.reject(promise)
          return
        }
        guard let sdk = self.ready(promise) else { return }
        let captured = self.generation
        sdk.sendPasswordReset(withEmail: trimmed) { error in
          self.onMain {
            if captured != self.generation || self.invalidated {
              self.reject(promise, "AUTH_SESSION_STALE")
            } else if error == nil {
              promise.resolve(nil)
            } else if let nsError = error as NSError?,
                      nsError.domain == AuthErrorDomain,
                      nsError.code == AuthErrorCode.userNotFound.rawValue {
              promise.resolve(nil)
            } else {
              self.reject(promise, self.mapErrorCode(error))
            }
          }
        }
      }
    }

    AsyncFunction("reauthenticateEmail") { (password: String, promise: Promise) in
      self.onMain {
        guard let sdk = self.ready(promise) else { return }
        guard let user = sdk.currentUser,
              let email = user.email,
              !password.isEmpty,
              user.providerData.contains(where: { $0.providerID == "password" }) else {
          self.reject(promise, "AUTH_REQUIRED")
          return
        }
        guard self.beginSignIn(promise) != nil else { return }
        let captured = self.generation
        let credential = EmailAuthProvider.credential(withEmail: email, password: password)
        user.reauthenticate(with: credential) { _, error in
          self.onMain {
            self.finishSignIn(
              sdk,
              captured: captured,
              promise: promise,
              successful: error == nil && sdk.currentUser?.uid == user.uid,
              error: error
            )
          }
        }
      }
    }

    AsyncFunction("signInGoogle") { (promise: Promise) in
      self.onMain { self.googleFlow(promise: promise, link: false) }
    }

    AsyncFunction("signInGoogleAuthorized") { (promise: Promise) in
      self.onMain { self.googleFlow(promise: promise, link: false) }
    }

    AsyncFunction("linkGoogle") { (promise: Promise) in
      self.onMain { self.googleFlow(promise: promise, link: true) }
    }

    AsyncFunction("signInApple") { (promise: Promise) in
      self.onMain { self.appleFlow(promise: promise, reauthenticate: false) }
    }

    AsyncFunction("reauthenticateApple") { (promise: Promise) in
      self.onMain { self.appleFlow(promise: promise, reauthenticate: true) }
    }

    AsyncFunction("getIdToken") { (forceRefresh: Bool, promise: Promise) in
      self.onMain {
        guard let sdk = self.ready(promise) else { return }
        if self.pendingSignIn {
          self.reject(promise, "AUTH_BUSY")
          return
        }
        guard let user = sdk.currentUser, self.allowed(user) else {
          self.reject(promise, "AUTH_REQUIRED")
          return
        }
        if !user.isEmailVerified {
          self.reject(promise, "AUTH_EMAIL_UNVERIFIED")
          return
        }
        let captured = self.generation
        user.getIDTokenResult(forcingRefresh: forceRefresh) { result, error in
          self.onMain {
            if captured != self.generation || sdk.currentUser?.uid != user.uid || self.pendingSignIn || self.invalidated {
              self.reject(promise, "AUTH_SESSION_STALE")
            } else if error == nil,
                      let result,
                      (result.claims["email_verified"] as? Bool) == true,
                      !result.token.isEmpty {
              promise.resolve(result.token)
            } else if error == nil || self.invalidSession(error) {
              try? sdk.signOut()
              self.reject(promise, "AUTH_REQUIRED")
            } else {
              self.reject(promise, self.mapErrorCode(error))
            }
          }
        }
      }
    }

    AsyncFunction("signOut") { (promise: Promise) in
      self.onMain {
        self.generation += 1
        self.appleCoordinator = nil
        try? self.auth?.signOut()
        GIDSignIn.sharedInstance.signOut()
        self.emitAccount(nil)
        promise.resolve(nil)
      }
    }
  }
}
