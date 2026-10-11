package com.justspeak.app

import android.Manifest
import android.content.pm.PackageManager
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.common.LifecycleState
import org.json.JSONObject
import org.json.JSONTokener
import java.io.File
import java.io.FileDescriptor
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.URI
import java.util.UUID

/** App-private ownership metadata and real recorder. No identity/authentication or deletion. */
class AccountVaultModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context), LifecycleEventListener {
  private val queue = Handler(Looper.getMainLooper())
  private var foreground = context.lifecycleState == LifecycleState.RESUMED
  private val registryName = "verory_local_vaults_v1.db"
  private val markerName = "verory_local_vaults_v1.marker.json"
  private data class Allocation(val file: File?, var state: String)
  // Keep terminal tokens for this bridge lifetime: cancel-before-allocate/start must stay cancelled.
  private val allocations = mutableMapOf<String, Allocation>()
  private data class Recording(
    val ownerId: String, val file: File, val descriptor: FileDescriptor,
    val identity: String, val recorder: MediaRecorder,
    var elapsed: Long = 0, var startedAt: Long = SystemClock.elapsedRealtime(),
    var paused: Boolean = false, var failed: Boolean = false
  )
  private var active: Recording? = null
  init { context.addLifecycleEventListener(this) }
  override fun getName() = "AccountVault"

  private fun fail(code: String): Nothing = throw IllegalStateException(code)
  private fun run(promise: Promise, action: () -> Any?) {
    queue.post {
      try { promise.resolve(action()) }
      catch (error: Exception) {
        // No file paths, identity/account details or recording content in errors/logs.
        val code = (error as? IllegalStateException)?.message?.takeIf { it.startsWith("VAULT_") }
          ?: "VAULT_NATIVE_OPERATION_FAILED"
        promise.reject(code, code)
      }
    }
  }
  private fun contained(root: File, child: File) = child.path.startsWith(root.path + File.separator)
  private fun existingDirectory(parent: File, name: String): File? {
    val trusted = parent.canonicalFile
    if (!trusted.isDirectory) fail("VAULT_STORAGE_ROOT_UNSAFE")
    val file = File(trusted, name)
    val stat = try { Os.lstat(file.path) } catch (error: ErrnoException) {
      if (error.errno == OsConstants.ENOENT) return null else throw error
    }
    if (!OsConstants.S_ISDIR(stat.st_mode) || file.canonicalFile != file) fail("VAULT_STORAGE_ROOT_UNSAFE")
    return file
  }
  private fun directory(parent: File, name: String): File {
    val trusted = parent.canonicalFile
    if (!trusted.isDirectory) fail("VAULT_STORAGE_ROOT_UNSAFE")
    val file = File(trusted, name)
    if (!file.exists()) {
      if (!file.mkdir()) fail("VAULT_STORAGE_ROOT_UNSAFE")
      syncDirectory(trusted)
    }
    val stat = Os.lstat(file.path)
    if (!OsConstants.S_ISDIR(stat.st_mode) || file.canonicalFile != file) fail("VAULT_STORAGE_ROOT_UNSAFE")
    return file
  }
  private fun registryRoot() = directory(context.noBackupFilesDir, "verory_local_vaults")
  // Expo's existing DOCUMENT recordings are context.filesDir/Audio. Preserve that directory.
  private fun audioRoot() = directory(context.filesDir, "Audio")
  // Identity reads never create recording directories. The explicit legacy directory is read-only.
  private fun audioIdentityRoots() = listOfNotNull(
    existingDirectory(context.filesDir, "Audio"), existingDirectory(context.filesDir, "just_speak_recordings")
  )
  private fun fileUri(file: File) = Uri.fromFile(file).toString() // file:///; Java File.toURI emits incompatible file:/
  private fun safeStoreFile(file: File) {
    val stat = try { Os.lstat(file.path) } catch (error: ErrnoException) {
      if (error.errno == OsConstants.ENOENT) return else throw error
    }
    if (!OsConstants.S_ISREG(stat.st_mode) || stat.st_nlink != 1L || file.canonicalFile != file)
      fail("VAULT_STORAGE_PATH_UNSAFE")
  }
  private fun validateStore(root: File) {
    listOf("", "-wal", "-shm", "-journal").forEach { safeStoreFile(File(root, registryName + it)) }
    safeStoreFile(File(root, markerName))
    if (File(root, markerName).exists() && !File(root, registryName).exists())
      fail("VAULT_REGISTRY_MISSING_OR_INTERRUPTED")
  }
  private fun marker(root: File): String? {
    val file = File(root, markerName)
    safeStoreFile(file)
    if (!file.exists()) return null
    if (file.length() > 512) fail("VAULT_MARKER_INVALID")
    val fd = Os.open(file.path, OsConstants.O_RDONLY or OsConstants.O_NOFOLLOW, 0)
    val text = FileInputStream(fd).use { it.readBytes().toString(Charsets.UTF_8) }
    val json = JSONTokener(text)
    val value = json.nextValue() as? JSONObject ?: fail("VAULT_MARKER_INVALID")
    if (json.nextClean() != '\u0000') fail("VAULT_MARKER_INVALID")
    if (value.length() != 1 || !value.has("installationId")) fail("VAULT_MARKER_INVALID")
    val id = value.get("installationId")
    if (id !is String || !id.matches(Regex("[a-zA-Z0-9_-]{1,128}"))) fail("VAULT_MARKER_INVALID")
    return id
  }
  private fun syncDirectory(root: File) {
    val expected = Os.lstat(root.path)
    if (!OsConstants.S_ISDIR(expected.st_mode) || root.canonicalFile != root)
      fail("VAULT_STORAGE_ROOT_UNSAFE")
    // O_DIRECTORY is not exposed by the public Android OsConstants API.
    // Keep no-follow protection and verify the opened descriptor before fsync.
    val fd = Os.open(root.path, OsConstants.O_RDONLY or OsConstants.O_NOFOLLOW or OsConstants.O_CLOEXEC, 0)
    try {
      val opened = Os.fstat(fd)
      if (!OsConstants.S_ISDIR(opened.st_mode) || opened.st_dev != expected.st_dev || opened.st_ino != expected.st_ino)
        fail("VAULT_STORAGE_ROOT_UNSAFE")
      Os.fsync(fd)
    } finally { Os.close(fd) }
  }

  /** Downgrade guard only: do not use getNoBackupFilesDir(), which may mkdir on a read. */
  @ReactMethod fun hasOwnershipMetadata(promise: Promise) = run(promise) {
    val noBackup = existingDirectory(File(context.applicationInfo.dataDir), "no_backup")
    val root = noBackup?.let { existingDirectory(it, "verory_local_vaults") }
    if (root == null) false else {
      var present = false
      (listOf("", "-wal", "-shm", "-journal").map { registryName + it } + markerName).forEach { name ->
        val file = File(root, name)
        safeStoreFile(file)
        if (file.exists()) present = true
      }
      present
    }
  }

  @ReactMethod fun storagePaths(promise: Promise) = run(promise) {
    val root = registryRoot(); validateStore(root)
    Arguments.createMap().apply {
      putString("directory", root.path)
      putString("registryPath", File(root, registryName).path)
      putString("databaseName", registryName)
    }
  }
  @ReactMethod fun validateStorage(promise: Promise) = run(promise) { validateStore(registryRoot()); null }
  @ReactMethod fun readMarker(promise: Promise) = run(promise) { marker(registryRoot()) }
  @ReactMethod fun writeMarkerOnce(installationId: String, promise: Promise) = run(promise) {
    if (!installationId.matches(Regex("[a-zA-Z0-9_-]{1,128}"))) fail("VAULT_MARKER_INVALID")
    val root = registryRoot(); val file = File(root, markerName)
    val fd = Os.open(file.path, OsConstants.O_WRONLY or OsConstants.O_CREAT or OsConstants.O_EXCL or OsConstants.O_NOFOLLOW, 384)
    FileOutputStream(fd).use { stream ->
      stream.write(JSONObject().put("installationId", installationId).toString().toByteArray(Charsets.UTF_8))
      stream.flush(); stream.fd.sync()
    }
    syncDirectory(root)
    null
  }

  private fun uriFile(uri: String): File {
    val value = try { URI(uri) } catch (_: Exception) { fail("VAULT_AUDIO_PATH_UNSAFE") }
    if (value.scheme != "file" || !value.rawAuthority.isNullOrEmpty() || value.rawQuery != null || value.rawFragment != null)
      fail("VAULT_AUDIO_PATH_UNSAFE")
    val file = try { File(value) } catch (_: Exception) { fail("VAULT_AUDIO_PATH_UNSAFE") }
    if (!file.isAbsolute) fail("VAULT_AUDIO_PATH_UNSAFE")
    return file
  }
  private data class AudioFile(val file: File, val identity: String, val recorded: Boolean)
  private fun inspectAudio(uri: String): AudioFile {
    val roots = audioIdentityRoots(); val requested = uriFile(uri)
    val leaf = try { Os.lstat(requested.path) } catch (error: ErrnoException) {
      if (error.errno != OsConstants.ENOENT) throw error
      null
    }
    if (leaf == null) {
      // Only an absent leaf in an existing canonical contained parent is harmless.
      val parent = requested.parentFile?.canonicalFile ?: fail("VAULT_AUDIO_PATH_UNSAFE")
      if (!parent.isDirectory || roots.none { parent == it || contained(it, parent) }) fail("VAULT_AUDIO_PATH_UNSAFE")
      val missing = File(parent, requested.name)
      if (roots.none { contained(it, missing) }) fail("VAULT_AUDIO_PATH_UNSAFE")
      return AudioFile(missing, "absent:${missing.path}", false)
    }
    val file = requested.canonicalFile
    if (roots.none { contained(it, file) }) fail("VAULT_AUDIO_PATH_UNSAFE")
    val stat = Os.stat(file.path) // resolves contained symlink aliases; dev/inode also detects hardlinks
    if (!OsConstants.S_ISREG(stat.st_mode)) fail("VAULT_AUDIO_NOT_FILE")
    return AudioFile(file, "inode:${stat.st_dev}:${stat.st_ino}", true)
  }
  @ReactMethod fun audioIdentity(uri: String, promise: Promise) = run(promise) {
    val file = inspectAudio(uri)
    Arguments.createMap().apply { putString("identity", file.identity); putBoolean("recorded", file.recorded) }
  }

  private fun token(ownerId: String) {
    if (!ownerId.matches(Regex("[a-zA-Z0-9_-]{1,128}"))) fail("VAULT_RECORDER_OWNER_INVALID")
  }
  @ReactMethod fun allocateRecordingUri(ownerId: String, promise: Promise) = run(promise) {
    token(ownerId)
    if (allocations.containsKey(ownerId)) fail("VAULT_RECORDER_OWNER_USED")
    val file = File(audioRoot(), "vault-recording-${UUID.randomUUID()}.m4a")
    if (inspectAudio(fileUri(file)).recorded) fail("VAULT_RECORDER_PATH_NOT_FRESH")
    allocations[ownerId] = Allocation(file, "allocated")
    fileUri(file)
  }
  @ReactMethod fun startRecording(uri: String, ownerId: String, promise: Promise) = run(promise) {
    token(ownerId)
    if (!foreground || context.lifecycleState != LifecycleState.RESUMED) fail("VAULT_RECORDER_BACKGROUND")
    val allocation = allocations[ownerId] ?: fail("VAULT_RECORDER_RESERVATION_REQUIRED")
    if (allocation.state != "allocated") fail("VAULT_RECORDER_OWNER_USED")
    val inspected = inspectAudio(uri)
    if (inspected.recorded || allocation.file != inspected.file || active != null) fail("VAULT_RECORDER_PATH_NOT_FRESH")
    if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
      fail("VAULT_MIC_PERMISSION_REQUIRED")
    // O_EXCL and descriptor output prohibit overwriting a legacy/other-owner file, including a raced alias.
    val fd = Os.open(inspected.file.path, OsConstants.O_WRONLY or OsConstants.O_CREAT or OsConstants.O_EXCL or OsConstants.O_NOFOLLOW, 384)
    val physical = Os.fstat(fd)
    val identity = "inode:${physical.st_dev}:${physical.st_ino}"
    @Suppress("DEPRECATION")
    val recorder = try {
      if (Build.VERSION.SDK_INT >= 31) MediaRecorder(context) else MediaRecorder()
    } catch (error: Exception) {
      allocation.state = "failed"
      try { Os.close(fd) } catch (_: Exception) { }
      throw error
    }
    val owned = Recording(ownerId, inspected.file, fd, identity, recorder)
    allocation.state = "starting"
    try {
      recorder.setAudioSource(MediaRecorder.AudioSource.MIC)
      recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
      recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
      recorder.setAudioSamplingRate(44100)
      recorder.setAudioChannels(1)
      recorder.setAudioEncodingBitRate(128000)
      recorder.setOutputFile(fd)
      recorder.setOnErrorListener { _, _, _ -> queue.post { if (active === owned) owned.failed = true } }
      recorder.prepare(); recorder.start()
      owned.startedAt = SystemClock.elapsedRealtime(); active = owned; allocation.state = "recording"
      null
    } catch (error: Exception) {
      allocation.state = "failed"
      try { recorder.release() } catch (_: Exception) { }
      try { Os.close(fd) } catch (_: Exception) { }
      // Retain failed bytes/reservation; never delete or retry this URI under a new owner.
      throw error
    }
  }
  private fun owned(ownerId: String): Recording {
    token(ownerId)
    val record = active ?: fail("VAULT_NO_ACTIVE_RECORDER")
    if (record.ownerId != ownerId) fail("VAULT_RECORDER_OWNER_MISMATCH")
    return record
  }
  private fun duration(record: Recording) = record.elapsed + if (record.paused) 0 else SystemClock.elapsedRealtime() - record.startedAt
  private fun status(record: Recording): WritableMap = Arguments.createMap().apply {
    putDouble("durationMillis", duration(record).toDouble())
    putBoolean("isRecording", !record.paused && !record.failed)
    putBoolean("canRecord", !record.failed && foreground)
    putBoolean("hasError", record.failed)
    if (!record.failed && !record.paused) {
      val peak = try { record.recorder.maxAmplitude } catch (_: Exception) { 0 }
      putDouble("metering", if (peak > 0) 20 * kotlin.math.log10(peak.toDouble() / 32767) else -160.0)
    }
  }
  @ReactMethod fun recordingStatus(ownerId: String, promise: Promise) = run(promise) { status(owned(ownerId)) }
  @ReactMethod fun pauseRecording(ownerId: String, promise: Promise) = run(promise) {
    val record = owned(ownerId)
    if (!record.paused && !record.failed) {
      record.recorder.pause(); record.elapsed = duration(record); record.paused = true
    }
    status(record)
  }
  @ReactMethod fun resumeRecording(ownerId: String, promise: Promise) = run(promise) {
    val record = owned(ownerId)
    if (!foreground || context.lifecycleState != LifecycleState.RESUMED) fail("VAULT_RECORDER_BACKGROUND")
    if (record.failed || context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
      fail("VAULT_MIC_PERMISSION_REQUIRED")
    if (record.paused) { record.recorder.resume(); record.startedAt = SystemClock.elapsedRealtime(); record.paused = false }
    status(record)
  }
  private fun release(record: Recording): Boolean {
    var success = !record.failed
    try { record.recorder.stop() } catch (_: Exception) { success = false }
    try { record.recorder.release() } catch (_: Exception) { success = false }
    try { Os.fsync(record.descriptor) } catch (_: Exception) { success = false }
    try { Os.close(record.descriptor) } catch (_: Exception) { success = false }
    if (active === record) active = null
    return success
  }
  @ReactMethod fun stopRecording(ownerId: String, promise: Promise) = run(promise) {
    val record = owned(ownerId); val elapsed = duration(record)
    val success = release(record); allocations[ownerId]?.state = "stopped"
    val file = inspectAudio(fileUri(record.file))
    if (!success || elapsed <= 0 || !file.recorded || file.identity != record.identity || file.file.length() <= 0)
      fail("VAULT_RECORDING_INVALID")
    Arguments.createMap().apply {
      putString("fileUri", fileUri(record.file))
      putDouble("durationMillis", elapsed.toDouble())
      putDouble("sizeBytes", file.file.length().toDouble())
    }
  }
  @ReactMethod fun cancelRecording(ownerId: String, promise: Promise) = run(promise) {
    token(ownerId)
    allocations[ownerId]?.state = "cancelled"
    if (!allocations.containsKey(ownerId)) allocations[ownerId] = Allocation(null, "cancelled")
    active?.takeIf { it.ownerId == ownerId }?.let { release(it) }
    // Other recorder owners and all existing/partial files remain untouched.
    null
  }
  private fun lifecycle(action: () -> Unit) {
    if (Looper.myLooper() == queue.looper) action() else queue.post { action() }
  }
  override fun onHostPause() = lifecycle {
    foreground = false
    // All recorder operations share this queue. Capture the exact current owner only.
    // An allocation awaiting the microphone permission dialog is untouched.
    val record = active
    if (record != null && (!record.paused || record.failed)) {
      try {
        if (record.failed) fail("VAULT_RECORDING_INVALID")
        val elapsed = duration(record)
        record.recorder.pause(); record.elapsed = elapsed; record.paused = true
      } catch (_: Exception) {
        allocations[record.ownerId]?.state = "cancelled"
        release(record) // failure still retains all bytes; never advances a practice counter
      }
    }
  }
  override fun onHostResume() = lifecycle {
    foreground = true
    // Deliberately no recorder.resume(): foreground does not resume recording automatically.
  }
  override fun onHostDestroy() = lifecycle {
    foreground = false
    active?.let { record -> allocations[record.ownerId]?.state = "cancelled"; release(record) }
  }
  override fun invalidate() {
    context.removeLifecycleEventListener(this)
    queue.post { foreground = false; active?.let { release(it) }; allocations.clear() }
    super.invalidate()
  }
}
