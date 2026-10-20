package com.justspeak.app

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.Promise
import java.util.UUID
import java.security.MessageDigest
import org.json.JSONArray

class AppBuildInfoModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "AppBuildInfo"
  private fun accountFlag(name: String): Boolean {
    val id = context.resources.getIdentifier(name, "bool", context.packageName)
    return (BuildConfig.DEBUG || BuildConfig.VERORY_INTERNAL_PLAY_ACCOUNT_CANARY) && id != 0 && context.resources.getBoolean(id)
  }
  override fun getConstants(): Map<String, Any> = mapOf(
    "versionName" to BuildConfig.VERSION_NAME,
    "accountVerificationClientEnabled" to verificationClientAllowed(),
    "accountBillingEnabled" to (verificationClientAllowed() && BuildConfig.VERORY_ACCOUNT_BILLING),
    "accountAiVerificationEnabled" to (verificationClientAllowed() && BuildConfig.VERORY_ACCOUNT_AI_VERIFICATION),
    "localFastDevelopmentEnabled" to (BuildConfig.DEBUG && BuildConfig.VERORY_LOCAL_FAST_DEV && context.packageName == "com.justspeak.app.dev"),
    "versionCode" to BuildConfig.VERSION_CODE,
    "isDebugBuild" to BuildConfig.DEBUG,
    "transferWorkspaceEnabled" to ((BuildConfig.DEBUG || BuildConfig.VERORY_INTERNAL_PLAY_ACCOUNT_CANARY) && BuildConfig.VERORY_TRANSFER_WORKSPACE),
    "localLearningMetadataPreviewEnabled" to (BuildConfig.DEBUG && BuildConfig.VERORY_OFFLINE_LEARNING_METADATA),
    "developmentAccountVaultEnabled" to accountFlag("verory_account_vault_enabled"),
    "developmentGoogleAuthEnabled" to accountFlag("verory_google_auth_enabled"),
    "developmentAccountCanaryEnabled" to (BuildConfig.DEBUG && accountFlag("verory_account_canary_enabled")),
    "internalPlayAccountCanaryEnabled" to (!BuildConfig.DEBUG && BuildConfig.VERORY_INTERNAL_PLAY_ACCOUNT_CANARY && accountFlag("verory_internal_play_account_canary_enabled"))
  )
  private fun verificationClientAllowed() = !BuildConfig.DEBUG && BuildConfig.VERORY_INTERNAL_PLAY_ACCOUNT_CANARY && BuildConfig.VERORY_TRANSFER_WORKSPACE && BuildConfig.VERORY_ACCOUNT_VERIFICATION_CLIENT
  @ReactMethod fun accountVerificationDigest(kind: String, value: String, promise: Promise) {
    try {
      if (!verificationClientAllowed() || value.length > 1024) throw IllegalArgumentException()
      if (kind == "identity") {
        val identity = JSONArray(value)
        if (identity.length() != 2 || identity.getString(0) != "https://securetoken.google.com/verory" || identity.getString(1).length !in 1..128) throw IllegalArgumentException()
      } else if (kind != "installation" || !Regex("^install_[a-f0-9-]{36}$").matches(value)) throw IllegalArgumentException()
      promise.resolve(MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it.toInt() and 0xff) })
    } catch (_: Exception) { promise.reject("VERIFICATION_DIGEST_INVALID", "Verification code unavailable") }
  }
  @ReactMethod fun accountRequestId(promise: Promise) { promise.resolve("areq_" + UUID.randomUUID().toString()) }
}
