package com.justspeak.app

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.Promise
import java.util.UUID

class AppBuildInfoModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "AppBuildInfo"
  private fun accountFlag(name: String): Boolean {
    val id = context.resources.getIdentifier(name, "bool", context.packageName)
    return (BuildConfig.DEBUG || BuildConfig.VERORY_INTERNAL_PLAY_ACCOUNT_CANARY) && id != 0 && context.resources.getBoolean(id)
  }
  override fun getConstants(): Map<String, Any> = mapOf(
    "versionName" to BuildConfig.VERSION_NAME,
    "versionCode" to BuildConfig.VERSION_CODE,
    "isDebugBuild" to BuildConfig.DEBUG,
    "transferWorkspaceEnabled" to ((BuildConfig.DEBUG || BuildConfig.VERORY_INTERNAL_PLAY_ACCOUNT_CANARY) && BuildConfig.VERORY_TRANSFER_WORKSPACE),
    "localLearningMetadataPreviewEnabled" to (BuildConfig.DEBUG && BuildConfig.VERORY_OFFLINE_LEARNING_METADATA),
    "developmentAccountVaultEnabled" to accountFlag("verory_account_vault_enabled"),
    "developmentGoogleAuthEnabled" to accountFlag("verory_google_auth_enabled"),
    "developmentAccountCanaryEnabled" to (BuildConfig.DEBUG && accountFlag("verory_account_canary_enabled")),
    "internalPlayAccountCanaryEnabled" to (!BuildConfig.DEBUG && BuildConfig.VERORY_INTERNAL_PLAY_ACCOUNT_CANARY && accountFlag("verory_internal_play_account_canary_enabled"))
  )
  @ReactMethod fun accountRequestId(promise: Promise) { promise.resolve("areq_" + UUID.randomUUID().toString()) }
}
