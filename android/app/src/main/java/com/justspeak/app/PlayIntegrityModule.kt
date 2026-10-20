package com.justspeak.app

import android.util.Base64
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.android.play.core.integrity.IntegrityManagerFactory
import com.google.android.play.core.integrity.IntegrityTokenRequest
import java.security.SecureRandom

/** Play-distribution attestation only. No authorization decision is made on the device. */
class PlayIntegrityModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val identityStore get() = context.getSharedPreferences("play_install_identity", 0)
  override fun getName() = "PlayIntegrity"

  @ReactMethod @Synchronized
  fun getInstallId(promise: Promise) { resolveInstallId(identityStore, promise) }

  @ReactMethod @Synchronized
  fun getVerificationInstallId(promise: Promise) {
    if (BuildConfig.DEBUG || !BuildConfig.VERORY_INTERNAL_PLAY_ACCOUNT_CANARY || !BuildConfig.VERORY_TRANSFER_WORKSPACE || !BuildConfig.VERORY_ACCOUNT_VERIFICATION_CLIENT) {
      promise.reject("SERVICE_NOT_READY", "Verification client unavailable"); return
    }
    resolveInstallId(context.getSharedPreferences("verory_account_verification_install_identity", 0), promise)
  }
  private fun resolveInstallId(store: android.content.SharedPreferences, promise: Promise) {
    try {
      val existing = store.getString("install_id", null)
      if (existing != null && Regex("^jmi_[A-Za-z0-9_-]{43}$").matches(existing)) { promise.resolve(existing); return }
      val bytes = ByteArray(32).also { SecureRandom().nextBytes(it) }
      val created = "jmi_" + Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
      if (!store.edit().putString("install_id", created).commit()) throw IllegalStateException()
      promise.resolve(created)
    } catch (_: Exception) { promise.reject("PLAY_IDENTITY_UNAVAILABLE", "Play identity unavailable") }
  }

  @ReactMethod
  fun requestToken(nonce: String, promise: Promise) {
    if (!Regex("^[A-Za-z0-9_-]{43}$").matches(nonce)) { promise.reject("PLAY_NONCE_INVALID", "Play nonce invalid"); return }
    try {
      val request = IntegrityTokenRequest.builder().setNonce(nonce).build()
      IntegrityManagerFactory.create(context).requestIntegrityToken(request)
        .addOnSuccessListener { response -> promise.resolve(response.token()) }
        .addOnFailureListener { promise.reject("PLAY_INTEGRITY_FAILED", "Play verification unavailable") }
    } catch (_: Exception) { promise.reject("PLAY_INTEGRITY_FAILED", "Play verification unavailable") }
  }
}
