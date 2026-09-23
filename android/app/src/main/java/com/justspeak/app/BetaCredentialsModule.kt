package com.justspeak.app

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** AES-GCM ciphertext in noBackupFilesDir; non-exportable encryption key in Android Keystore. */
class BetaCredentialsModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val alias = "com.justspeak.beta.access.v1"
  private val file get() = AtomicFile(File(context.noBackupFilesDir, "beta_access.enc"))
  private val metadata get() = context.getSharedPreferences("beta_access_status", 0)
  override fun getName() = "BetaCredentials"
  private fun key(): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (store.getKey(alias, null) as? SecretKey)?.let { return it }
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    generator.init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setRandomizedEncryptionRequired(true).setKeySize(256).build())
    return generator.generateKey()
  }
  @ReactMethod @Synchronized
  fun saveToken(token: String, promise: Promise) {
    if (!Regex("^jmb_[A-Za-z0-9_-]{43}$").matches(token)) { promise.reject("ACCESS_INVALID", "접속 코드를 확인해 주세요."); return }
    try {
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.ENCRYPT_MODE, key())
      val encrypted = cipher.iv + cipher.doFinal(token.toByteArray(Charsets.UTF_8))
      val output = file.startWrite()
      try { output.write(encrypted); file.finishWrite(output) } catch (error: Exception) { file.failWrite(output); throw error }
      metadata.edit().putString("status", "configured").commit()
      promise.resolve(null)
    } catch (_: Exception) { promise.reject("ACCESS_STORAGE", "접속 코드를 저장하지 못했어요.") }
  }
  @ReactMethod @Synchronized
  fun getToken(promise: Promise) {
    if (!file.baseFile.exists()) { promise.resolve(null); return }
    try {
      val bytes = file.readFully()
      if (bytes.size < 29) throw IllegalStateException()
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes.copyOfRange(0,12)))
      val token = String(cipher.doFinal(bytes.copyOfRange(12,bytes.size)), Charsets.UTF_8)
      if (!Regex("^jmb_[A-Za-z0-9_-]{43}$").matches(token)) throw IllegalStateException()
      promise.resolve(token)
    } catch (_: Exception) {
      metadata.edit().putString("status", "invalid").commit()
      promise.reject("ACCESS_INVALID", "접속 코드를 다시 입력해 주세요.")
    }
  }
  @ReactMethod fun getStatus(promise: Promise) {
    promise.resolve(if (file.baseFile.exists()) metadata.getString("status", "configured") else "not_configured")
  }
  @ReactMethod fun markInvalid(status: String, promise: Promise) {
    if (status == "invalid" || status == "revoked") metadata.edit().putString("status", status).commit()
    promise.resolve(null)
  }
  @ReactMethod @Synchronized fun clearToken(promise: Promise) {
    try { file.delete(); if (file.baseFile.exists()) throw IllegalStateException(); metadata.edit().clear().commit(); promise.resolve(null) }
    catch (_: Exception) { promise.reject("ACCESS_STORAGE", "접속 코드를 지우지 못했어요.") }
  }
}
