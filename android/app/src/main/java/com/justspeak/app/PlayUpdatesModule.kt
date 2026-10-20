package com.justspeak.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import com.facebook.react.bridge.*
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability

/** Play owns eligibility, consent, download, installation and restart. No APK downloads. */
class PlayUpdatesModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val manager = AppUpdateManagerFactory.create(context)
  private val main = Handler(Looper.getMainLooper())
  private var destroyed = false
  private var starting = false
  override fun getName() = "PlayUpdates"
  private fun failed(promise: Promise) = promise.reject("PLAY_UPDATE_UNAVAILABLE", "PLAY_UPDATE_UNAVAILABLE")
  @ReactMethod fun check(promise: Promise) { main.post {
    if (destroyed) { failed(promise); return@post }
    var settled = false
    val timeout = Runnable { if (!settled) { settled = true; failed(promise) } }
    main.postDelayed(timeout, 12000)
    manager.appUpdateInfo.addOnSuccessListener { info ->
      if (!settled) {
        settled = true; main.removeCallbacks(timeout)
        if (destroyed) { failed(promise) } else promise.resolve(Arguments.createMap().apply {
          putBoolean("available", info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE)
          putInt("versionCode", info.availableVersionCode().coerceAtLeast(0))
          putInt("priority", info.updatePriority())
          putBoolean("inProgress", info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS)
          putBoolean("downloaded", info.installStatus() == InstallStatus.DOWNLOADED)
          putBoolean("immediateAllowed", info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE))
        })
      }
    }.addOnFailureListener { if (!settled) { settled = true; main.removeCallbacks(timeout); failed(promise) } }
  } }
  @ReactMethod fun start(promise: Promise) { main.post {
    val activity = context.currentActivity
    if (destroyed || starting || activity == null || activity.isFinishing) { failed(promise); return@post }
    starting = true
    var settled = false
    val timeout = Runnable { if (!settled) { settled = true; starting = false; failed(promise) } }
    main.postDelayed(timeout, 12000)
    manager.appUpdateInfo.addOnSuccessListener { info ->
      if (!settled) {
        settled = true; main.removeCallbacks(timeout)
        if (destroyed || activity.isFinishing || !info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) { starting = false; failed(promise) }
        else try {
          // startUpdateFlow returns the Play consent Activity result, without custom Activity hooks.
          manager.startUpdateFlow(info, activity, AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build())
            .addOnSuccessListener { result -> starting = false; promise.resolve(if (result == Activity.RESULT_OK) "accepted" else if (result == Activity.RESULT_CANCELED) "cancelled" else "failed") }
            .addOnFailureListener { starting = false; failed(promise) }
        } catch (_: Exception) { starting = false; failed(promise) }
      }
    }.addOnFailureListener { if (!settled) { settled = true; main.removeCallbacks(timeout); starting = false; failed(promise) } }
  } }
  @ReactMethod fun complete(promise: Promise) { main.post {
    if (destroyed) { failed(promise); return@post }
    manager.appUpdateInfo.addOnSuccessListener { info ->
      if (destroyed || info.installStatus() != InstallStatus.DOWNLOADED) failed(promise)
      else manager.completeUpdate().addOnSuccessListener { promise.resolve(null) }.addOnFailureListener { failed(promise) }
    }.addOnFailureListener { failed(promise) }
  } }
  @ReactMethod fun openStore(promise: Promise) { main.post {
    if (destroyed) { failed(promise); return@post }
    try {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.justspeak.app")).setPackage("com.android.vending").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try { context.startActivity(intent) } catch (_: android.content.ActivityNotFoundException) {
        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.justspeak.app")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      promise.resolve(null)
    } catch (_: Exception) { failed(promise) }
  } }
  override fun invalidate() { destroyed = true; super.invalidate() }
}
