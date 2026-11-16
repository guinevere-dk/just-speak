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
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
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
            else { firebase.signOut(); emit(null) }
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
    auth?.let { return it }
    if (!enabled("verory_auth_enabled")) return null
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
  private fun finishSignIn(sdk: FirebaseAuth, captured: Long, promise: Promise, successful: Boolean) {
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
    if (!successful || user == null || !allowed(user)) { reject(promise); return }
    observedUid = user.uid
    promise.resolve(identity(user))
    emit(identity(user))
  }

  @ReactMethod fun configured(promise: Promise) = onMain { promise.resolve(configuredAuth() != null) }
  @ReactMethod fun current(promise: Promise) = onMain {
    val sdk = ready(promise) ?: return@onMain
    if (pendingSignIn) { reject(promise, "AUTH_BUSY"); return@onMain }
    val user = sdk.currentUser
    if (user == null) { promise.resolve(null); return@onMain }
    val captured = generation
    user.getIdToken(true).addOnCompleteListener(executor) { task ->
      if (captured != generation || sdk.currentUser?.uid != user.uid || pendingSignIn || invalidated) reject(promise, "AUTH_SESSION_STALE")
      else if (task.isSuccessful && allowed(user)) promise.resolve(identity(user))
      else { sdk.signOut(); reject(promise, "AUTH_REQUIRED") }
    }
  }
  @ReactMethod fun signInEmail(email: String, password: String, promise: Promise) = onMain {
    if (email.isBlank() || email.length > 320 || password.isEmpty()) { reject(promise); return@onMain }
    val sdk = beginSignIn(promise) ?: return@onMain
    val captured = generation
    try {
      sdk.signInWithEmailAndPassword(email.trim(), password).addOnCompleteListener(executor) { task ->
        finishSignIn(sdk, captured, promise, task.isSuccessful)
      }
    } catch (_: Exception) { finishSignIn(sdk, captured, promise, false) }
  }
  @ReactMethod fun signInGoogle(promise: Promise) = onMain {
    val sdk = ready(promise) ?: return@onMain
    val clientId = text("default_web_client_id")
    if (!enabled("verory_google_auth_enabled") || clientId == null || !clientId.endsWith(".apps.googleusercontent.com")) {
      reject(promise, "AUTH_GOOGLE_NOT_CONFIGURED"); return@onMain
    }
    val activity = context.currentActivity
    if (activity == null) { reject(promise); return@onMain }
    if (beginSignIn(promise) == null) return@onMain
    val captured = generation
    val signal = CancellationSignal().also { googleCancellation = it }
    try {
      val option = GetGoogleIdOption.Builder().setServerClientId(clientId)
        .setFilterByAuthorizedAccounts(false).setAutoSelectEnabled(false).build()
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
              sdk.signInWithCredential(GoogleAuthProvider.getCredential(token, null))
                .addOnCompleteListener(executor) { task -> finishSignIn(sdk, captured, promise, task.isSuccessful) }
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
    val captured = generation
    user.getIdToken(forceRefresh).addOnCompleteListener(executor) { task ->
      if (captured != generation || sdk.currentUser?.uid != user.uid || pendingSignIn || invalidated) reject(promise, "AUTH_SESSION_STALE")
      else if (task.isSuccessful && !task.result?.token.isNullOrBlank()) promise.resolve(task.result!!.token)
      else { sdk.signOut(); reject(promise, "AUTH_REQUIRED") }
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
    handler.post { ++generation; invalidated = true; googleCancellation?.cancel(); auth?.removeAuthStateListener(authListener); observers = 0 }
    super.invalidate()
  }
}
