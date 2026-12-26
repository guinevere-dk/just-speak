package com.justspeak.app

import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.GoogleAuthProvider
import java.util.concurrent.Executor

/** Normal Firebase Authentication only. Missing explicit owner configuration
 * means no Firebase initialization, no network calls and no identity fallback.
 * Firebase SDK manages credentials. No password/token is logged or stored here.
 */
class AccountAuthModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val handler = Handler(Looper.getMainLooper())
  private val executor = Executor { handler.post(it) }
  private var auth: FirebaseAuth? = null
  private var projectId: String? = null
  private var generation = 0L
  private var observedUid: String? = null
  private var pendingSignIn = false
  private var googleCancellation: CancellationSignal? = null
  private var observers = 0
  private var transferObservers=0
  private var transferObservedUid:String?=null
  private val transferListener=FirebaseAuth.AuthStateListener { sdk ->
    val uid=sdk.currentUser?.uid
    if(transferObservers>0 && !invalidated && uid!=transferObservedUid){
      transferObservedUid=uid;++generation
      if(context.hasActiveReactInstance())context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("AccountTransferIdentityChanged",Arguments.createMap().apply{putBoolean("changed",true)})
    }
  }
  private var invalidated = false
  private val authListener = FirebaseAuth.AuthStateListener { firebase ->
    if (observers > 0 && !invalidated && !pendingSignIn) {
      val user = firebase.currentUser
      if (observedUid != null && observedUid != user?.uid) ++generation
      observedUid = user?.uid
      if (user == null) emit(null)
      else {
        val captured = generation
        user.getIdToken(true).addOnCompleteListener(executor) { task ->
          if (captured == generation && firebase.currentUser?.uid == user.uid && !invalidated && !pendingSignIn) {
            if (task.isSuccessful && allowed(user)) emit(identity(user))
            else {
              // A failed refresh revokes JS access, but a transient failure must
              // not erase the SDK account. current() exposes a closed retry gate.
              if (task.isSuccessful || invalidSession(task.exception)) firebase.signOut()
              emit(null)
            }
          }
        }
      }
    }
  }

  override fun getName() = "AccountAuth"
  private fun onMain(action: () -> Unit) { handler.post { if (!invalidated) action() } }
  private fun text(name: String): String? {
    val id = context.resources.getIdentifier(name, "string", context.packageName)
    return if (id == 0) null else context.getString(id).takeIf { it.isNotBlank() }
  }
  private fun enabled(name: String): Boolean {
    val id = context.resources.getIdentifier(name, "bool", context.packageName)
    return id != 0 && context.resources.getBoolean(id)
  }
  private fun configuredAuth(): FirebaseAuth? {
    if (!(BuildConfig.DEBUG || BuildConfig.VERORY_INTERNAL_PLAY_ACCOUNT_CANARY && enabled("verory_internal_play_account_canary_enabled")) || !enabled("verory_auth_enabled")) return null
    auth?.let { return it }
    val expected = text("verory_auth_project_id") ?: return null
    if (!Regex("^[a-z][a-z0-9-]{4,28}[a-z0-9]$").matches(expected)) return null
    val options = FirebaseOptions.fromResource(context) ?: return null
    if (options.projectId != expected || options.apiKey.isBlank() || options.applicationId.isBlank()) return null
    return try {
      val app = FirebaseApp.getApps(context).firstOrNull { it.name == "VERORY_ACCOUNT_AUTH" }
        ?: FirebaseApp.initializeApp(context, options, "VERORY_ACCOUNT_AUTH")
      if (app.options.projectId != expected || app.options.applicationId != options.applicationId) return null
      FirebaseAuth.getInstance(app).also { sdk ->
        projectId = expected
        auth = sdk
        if (observers > 0) sdk.addAuthStateListener(authListener)
      }
    } catch (_: Exception) { null }
  }
  private fun allowed(user: FirebaseUser): Boolean = !user.isAnonymous && user.uid.isNotBlank() &&
    user.providerData.any { it.providerId == "password" || it.providerId == "google.com" }
  private fun identity(user: FirebaseUser): WritableMap = Arguments.createMap().apply {
    putString("issuer", "https://securetoken.google.com/$projectId")
    putString("subject", user.uid)
    putString("email", user.email)
    putString("displayName", user.displayName)
    putBoolean("emailVerified", user.isEmailVerified)
    putArray("providers", Arguments.createArray().apply {
      user.providerData.map { it.providerId }.filter { it == "password" || it == "google.com" }.distinct().forEach { pushString(it) }
    })
  }
  private fun emit(value: WritableMap?) {
    if (observers > 0 && !invalidated && context.hasActiveReactInstance())
      context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("AccountAuthStateChanged", value)
  }
  private fun reject(promise: Promise, code: String = "AUTH_FAILED") { promise.reject(code, code) }
  private fun ready(promise: Promise): FirebaseAuth? {
    val sdk = configuredAuth()
    if (sdk == null) reject(promise, "AUTH_NOT_CONFIGURED")
    return sdk
  }
  private fun beginSignIn(promise: Promise): FirebaseAuth? {
    val sdk = ready(promise) ?: return null
    if (pendingSignIn) { reject(promise, "AUTH_BUSY"); return null }
    ++generation // Older restore/token requests cannot survive a new login.
    pendingSignIn = true
    return sdk
  }
  private fun invalidSession(error: Exception?): Boolean = (error as? FirebaseAuthException)?.errorCode in setOf(
    "ERROR_USER_DISABLED", "ERROR_USER_NOT_FOUND", "ERROR_INVALID_USER_TOKEN", "ERROR_USER_TOKEN_EXPIRED")
  private fun errorCode(error: Exception?): String = if (error is FirebaseNetworkException) "AUTH_NETWORK_ERROR" else when ((error as? FirebaseAuthException)?.errorCode) {
    "ERROR_ACCOUNT_EXISTS_WITH_DIFFERENT_CREDENTIAL", "ERROR_EMAIL_ALREADY_IN_USE", "ERROR_CREDENTIAL_ALREADY_IN_USE", "ERROR_PROVIDER_ALREADY_LINKED" -> "AUTH_ACCOUNT_CONFLICT"
    "ERROR_REQUIRES_RECENT_LOGIN" -> "AUTH_REAUTH_REQUIRED"
    "ERROR_WEAK_PASSWORD" -> "AUTH_WEAK_PASSWORD"
    "ERROR_TOO_MANY_REQUESTS" -> "AUTH_RATE_LIMITED"
    else -> "AUTH_FAILED"
  }
  private fun finishSignIn(sdk: FirebaseAuth, captured: Long, promise: Promise, successful: Boolean, error: Exception? = null) {
    pendingSignIn = false
    googleCancellation = null
    if (captured != generation || invalidated) {
      // A Firebase task cannot be cancelled. Keep new sign-ins blocked until the
      // old task finishes, then discard the late SDK session after local logout.
      sdk.signOut()
      reject(promise, "AUTH_SESSION_STALE")
      return
    }
    val user = sdk.currentUser
    if (!successful || user == null || !allowed(user)) { reject(promise, errorCode(error)); return }
    observedUid = user.uid
    promise.resolve(identity(user))
    emit(identity(user))
  }

  @ReactMethod fun configured(promise: Promise) = onMain { promise.resolve(configuredAuth() != null) }
  // Invalidation only: cached SDK identity changes never trigger token refresh.
  @ReactMethod fun startTransferObservation(promise:Promise)=onMain {
    val sdk=ready(promise)?:return@onMain
    if(transferObservers++==0){transferObservedUid=sdk.currentUser?.uid;sdk.addAuthStateListener(transferListener)}
    promise.resolve(true)
  }
  @ReactMethod fun stopTransferObservation(promise:Promise)=onMain {
    transferObservers=(transferObservers-1).coerceAtLeast(0)
    if(transferObservers==0){auth?.removeAuthStateListener(transferListener);transferObservedUid=null}
    promise.resolve(null)
  }
  @ReactMethod fun current(promise: Promise) = onMain {
    val sdk = ready(promise) ?: return@onMain
    if (pendingSignIn) { reject(promise, "AUTH_BUSY"); return@onMain }
    val user = sdk.currentUser
    if (user == null) { promise.resolve(null); return@onMain }
    val captured = generation
    user.getIdToken(false).addOnCompleteListener(executor) { task ->
      if (captured != generation || sdk.currentUser?.uid != user.uid || pendingSignIn || invalidated) reject(promise, "AUTH_SESSION_STALE")
      else if (task.isSuccessful && allowed(user) && (!user.isEmailVerified || task.result?.claims?.get("email_verified")==true)) promise.resolve(identity(user))
      else {
        if (task.isSuccessful || invalidSession(task.exception)) { sdk.signOut(); reject(promise, "AUTH_REQUIRED") }
        else reject(promise, errorCode(task.exception))
      }
    }
  }
  @ReactMethod fun currentIdentity(promise:Promise)=onMain {
    val sdk=ready(promise)?:return@onMain
    if(pendingSignIn){reject(promise,"AUTH_BUSY");return@onMain}
    val user=sdk.currentUser
    if(user==null)promise.resolve(null) else if(allowed(user))promise.resolve(identity(user)) else reject(promise,"AUTH_REQUIRED")
  }
  @ReactMethod fun signInEmail(email: String, password: String, promise: Promise) = onMain {
    if (email.isBlank() || email.length > 320 || password.isEmpty()) { reject(promise); return@onMain }
    val sdk = beginSignIn(promise) ?: return@onMain
    val captured = generation
    try {
      sdk.signInWithEmailAndPassword(email.trim(), password).addOnCompleteListener(executor) { task ->
        finishSignIn(sdk, captured, promise, task.isSuccessful, task.exception)
      }
    } catch (_: Exception) { finishSignIn(sdk, captured, promise, false) }
  }
  @ReactMethod fun signUpEmail(email: String, password: String, promise: Promise) = onMain {
    if (email.isBlank() || email.length > 320 || password.length < 8 || password.length > 128) { reject(promise, "AUTH_WEAK_PASSWORD"); return@onMain }
    val sdk = beginSignIn(promise) ?: return@onMain
    val captured = generation
    try {
      sdk.createUserWithEmailAndPassword(email.trim(), password).addOnCompleteListener(executor) { task ->
        finishSignIn(sdk, captured, promise, task.isSuccessful, task.exception)
      }
    } catch (error: Exception) { finishSignIn(sdk, captured, promise, false, error) }
  }
  private fun sameUser(sdk: FirebaseAuth, user: FirebaseUser, captured: Long): Boolean =
    captured == generation && sdk.currentUser?.uid == user.uid && !pendingSignIn && !invalidated
  @ReactMethod fun sendEmailVerification(promise: Promise) = onMain {
    val sdk = ready(promise) ?: return@onMain
    val user = sdk.currentUser
    if (user == null || !allowed(user)) { reject(promise, "AUTH_REQUIRED"); return@onMain }
    if (pendingSignIn) { reject(promise, "AUTH_BUSY"); return@onMain }
    val captured = generation
    if (user.isEmailVerified) { promise.resolve(null); return@onMain }
    user.sendEmailVerification().addOnCompleteListener(executor) { task ->
      if (!sameUser(sdk, user, captured)) reject(promise, "AUTH_SESSION_STALE")
      else if (task.isSuccessful) promise.resolve(null) else reject(promise, errorCode(task.exception))
    }
  }
  @ReactMethod fun reloadCurrent(promise: Promise) = onMain {
    val sdk = ready(promise) ?: return@onMain
    if (pendingSignIn) { reject(promise, "AUTH_BUSY"); return@onMain }
    val user = sdk.currentUser
    if (user == null) { promise.resolve(null); return@onMain }
    val captured = generation
    user.reload().addOnCompleteListener(executor) { reload ->
      if (!sameUser(sdk, user, captured)) reject(promise, "AUTH_SESSION_STALE")
      else if (!reload.isSuccessful) reject(promise, errorCode(reload.exception))
      else user.getIdToken(true).addOnCompleteListener(executor) { token ->
        if (!sameUser(sdk, user, captured)) reject(promise, "AUTH_SESSION_STALE")
        else if (token.isSuccessful && allowed(user)) promise.resolve(identity(user)) else reject(promise, "AUTH_REQUIRED")
      }
    }
  }
  @ReactMethod fun sendPasswordResetEmail(email: String, promise: Promise) = onMain {
    val sdk = ready(promise) ?: return@onMain
    if (email.isBlank() || email.length > 320) { reject(promise); return@onMain }
    val captured = generation
    sdk.sendPasswordResetEmail(email.trim()).addOnCompleteListener(executor) { task ->
      if (captured != generation || invalidated) reject(promise, "AUTH_SESSION_STALE")
      // Do not reveal whether an address exists.
      else if (task.isSuccessful || (task.exception as? FirebaseAuthException)?.errorCode == "ERROR_USER_NOT_FOUND") promise.resolve(null)
      else reject(promise, errorCode(task.exception))
    }
  }
  @ReactMethod fun reauthenticateEmail(password: String, promise: Promise) = onMain {
    val sdk = ready(promise) ?: return@onMain
    val user = sdk.currentUser
    val email = user?.email
    if (user == null || email == null || password.isEmpty() || !user.providerData.any { it.providerId == "password" }) { reject(promise, "AUTH_REQUIRED"); return@onMain }
    if (beginSignIn(promise) == null) return@onMain
    val captured = generation
    user.reauthenticate(EmailAuthProvider.getCredential(email, password)).addOnCompleteListener(executor) { task ->
      finishSignIn(sdk, captured, promise, task.isSuccessful && sdk.currentUser?.uid == user.uid, task.exception)
    }
  }
  @ReactMethod fun signInGoogle(promise: Promise) = onMain { google(promise, false) }
  // Legacy bridge name retained for existing JS clients. Explicit Google button
  // login must allow choosing another account, including a first-time account.
  @ReactMethod fun signInGoogleAuthorized(promise:Promise)=onMain {google(promise,false)}
  @ReactMethod fun linkGoogle(promise: Promise) = onMain { google(promise, true) }
  private fun google(promise: Promise, link: Boolean) {
    val sdk = ready(promise) ?: return
    val original = sdk.currentUser
    if (link && (original == null || !original.isEmailVerified)) { reject(promise, "AUTH_EMAIL_UNVERIFIED"); return }
    if (link && (System.currentTimeMillis() - (original?.metadata?.lastSignInTimestamp ?: 0L) > 300_000L)) { reject(promise, "AUTH_REAUTH_REQUIRED"); return }
    val clientId = text("default_web_client_id")
    if (!enabled("verory_google_auth_enabled") || clientId == null || !clientId.endsWith(".apps.googleusercontent.com")) {
      reject(promise, "AUTH_GOOGLE_NOT_CONFIGURED"); return
    }
    val activity = context.currentActivity
    if (activity == null) { reject(promise); return }
    if (beginSignIn(promise) == null) return
    val captured = generation
    val signal = CancellationSignal().also { googleCancellation = it }
    try {
      val option = GetSignInWithGoogleOption.Builder(clientId).build()
      val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
      CredentialManager.create(activity).getCredentialAsync(activity, request, signal, executor,
        object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
          override fun onResult(result: GetCredentialResponse) {
            if (captured != generation || invalidated) { finishSignIn(sdk, captured, promise, false); return }
            try {
              val credential = result.credential
              if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                finishSignIn(sdk, captured, promise, false); return
              }
              val token = GoogleIdTokenCredential.createFrom(credential.data).idToken
              val proof = GoogleAuthProvider.getCredential(token, null)
              val task = if (link) original!!.linkWithCredential(proof) else sdk.signInWithCredential(proof)
              task.addOnCompleteListener(executor) { result ->
                if (link && sdk.currentUser?.uid != original?.uid) sdk.signOut()
                finishSignIn(sdk, captured, promise, result.isSuccessful && (!link || sdk.currentUser?.uid == original?.uid), result.exception)
              }
            } catch (_: Exception) { finishSignIn(sdk, captured, promise, false) }
          }
          override fun onError(error: GetCredentialException) {
            pendingSignIn = false; googleCancellation = null
            reject(promise, if (captured != generation) "AUTH_SESSION_STALE"
              else if (error is GetCredentialCancellationException) "AUTH_CANCELLED" else "AUTH_FAILED")
          }
        })
    } catch (_: Exception) { finishSignIn(sdk, captured, promise, false) }
  }
  @ReactMethod fun getIdToken(forceRefresh: Boolean, promise: Promise) = onMain {
    val sdk = ready(promise) ?: return@onMain
    if (pendingSignIn) { reject(promise, "AUTH_BUSY"); return@onMain }
    val user = sdk.currentUser
    if (user == null || !allowed(user)) { reject(promise, "AUTH_REQUIRED"); return@onMain }
    if (!user.isEmailVerified) { reject(promise, "AUTH_EMAIL_UNVERIFIED"); return@onMain }
    val captured = generation
    user.getIdToken(forceRefresh).addOnCompleteListener(executor) { task ->
      if (captured != generation || sdk.currentUser?.uid != user.uid || pendingSignIn || invalidated) reject(promise, "AUTH_SESSION_STALE")
      else if (task.isSuccessful && task.result?.claims?.get("email_verified")==true && !task.result?.token.isNullOrBlank()) promise.resolve(task.result!!.token)
      else {
        if (task.isSuccessful || invalidSession(task.exception)) { sdk.signOut(); reject(promise, "AUTH_REQUIRED") }
        else reject(promise, errorCode(task.exception))
      }
    }
  }
  @ReactMethod fun signOut(promise: Promise) = onMain {
    ++generation
    googleCancellation?.cancel()
    auth?.signOut()
    emit(null)
    // Clears Credential Manager provider state without deleting an account,
    // purchase, subscription, learning row or recording.
    try {
      CredentialManager.create(context).clearCredentialStateAsync(ClearCredentialStateRequest(), null, executor,
        object : CredentialManagerCallback<Void?, ClearCredentialException> {
          override fun onResult(result: Void?) { promise.resolve(null) }
          override fun onError(error: ClearCredentialException) { reject(promise) }
        })
    } catch (_: Exception) { reject(promise) }
  }
  @ReactMethod fun addListener(eventName: String) = onMain {
    if (eventName == "AccountAuthStateChanged") {
      ++observers
      if (observers == 1) auth?.addAuthStateListener(authListener)
    }
  }
  @ReactMethod fun removeListeners(count: Double) = onMain {
    observers = (observers - count.toInt()).coerceAtLeast(0)
    if (observers == 0) auth?.removeAuthStateListener(authListener)
  }
  override fun invalidate() {
    handler.post { ++generation; invalidated = true; googleCancellation?.cancel(); auth?.removeAuthStateListener(authListener);auth?.removeAuthStateListener(transferListener);transferObservers=0; observers = 0 }
    super.invalidate()
  }
}
