package com.justspeak.app

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.Promise
import java.util.UUID

class AppBuildInfoModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "AppBuildInfo"
  private fun developmentFlag(name: String): Boolean {
    val id = context.resources.getIdentifier(name, "bool", context.packageName)
    return BuildConfig.DEBUG && id != 0 && context.resources.getBoolean(id)
  }
  override fun getConstants(): Map<String, Any> = mapOf(
    "versionName" to BuildConfig.VERSION_NAME,
    "versionCode" to BuildConfig.VERSION_CODE,
    "isDebugBuild" to BuildConfig.DEBUG,
    "developmentAccountVaultEnabled" to developmentFlag("verory_account_vault_enabled"),
    "developmentGoogleAuthEnabled" to developmentFlag("verory_google_auth_enabled"),
    "developmentAccountCanaryEnabled" to developmentFlag("verory_account_canary_enabled")
  )
  @ReactMethod fun accountRequestId(promise: Promise) { promise.resolve("areq_" + UUID.randomUUID().toString()) }
}
