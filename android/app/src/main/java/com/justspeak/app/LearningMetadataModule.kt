package com.justspeak.app

import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteException
import android.database.DatabaseErrorHandler
import android.net.Uri
import android.os.Build
import android.os.Process
import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import com.facebook.react.bridge.*
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

/** Read-only aggregate preview. Constructor does not touch files or SDKs. */
class LearningMetadataModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val worker = Executors.newSingleThreadExecutor()
  override fun getName() = "LearningMetadata"
  override fun getConstants(): Map<String,Any> = mapOf("previewEnabled" to (BuildConfig.DEBUG && BuildConfig.VERORY_OFFLINE_LEARNING_METADATA))
  override fun invalidate() { worker.shutdown(); super.invalidate() }
  private fun fail(): Nothing = throw IllegalStateException("METADATA_UNAVAILABLE")
  private fun flag(name: String): Boolean {
    val id = context.resources.getIdentifier(name,"bool",context.packageName)
    return id != 0 && context.resources.getBoolean(id)
  }
  private fun allowed() = BuildConfig.DEBUG && BuildConfig.VERORY_OFFLINE_LEARNING_METADATA && Build.VERSION.SDK_INT >= 26 &&
    flag("verory_account_vault_enabled") && flag("verory_google_auth_enabled") && flag("verory_account_canary_enabled")
  private fun scalar(db: SQLiteDatabase, sql: String): Long = db.rawQuery(sql,null).use {
    if(!it.moveToFirst() || it.isNull(0)) fail()
    it.getLong(0).also { n -> if(n < 0 || n > 9007199254740991L) fail() }
  }
  private fun LearningMetadataFiles.Totals.map(): WritableMap = Arguments.createMap().apply {
    putDouble("files",files.toDouble());putDouble("totalBytes",totalBytes.toDouble());putDouble("maxFileBytes",maxFileBytes.toDouble())
    putDouble("missing",missing.toDouble());putDouble("unsafe",unsafe.toDouble())
  }
  private fun stat(file: File): android.system.StructStat? = try { Os.lstat(file.path) } catch(e: ErrnoException) {
    if(e.errno == OsConstants.ENOENT) null else fail()
  }
  private fun regular(file: File, root: File): Boolean {
    var current: File? = file
    while(current != null && current.path != root.parentFile?.path) {
      val s=stat(current) ?: return false
      if(s.st_uid != Process.myUid() || OsConstants.S_ISLNK(s.st_mode)) return false
      current=current.parentFile
    }
    return file.canonicalFile.path == file.absoluteFile.path
  }
  private fun inspectExisting(): WritableMap {
    val files=context.filesDir.canonicalFile
    val dbFile=File(files,"SQLite/just_speak_v1.db")
    // Do not create directories, initialize schema, or open the ownership registry.
    val dbStat=stat(dbFile) ?: fail()
    if(!regular(dbFile,files) || !OsConstants.S_ISREG(dbStat.st_mode) || dbStat.st_nlink != 1L) fail()
    val roots=listOf(File(files,"Audio"),File(files,"just_speak_recordings"))
    val inventory=LearningMetadataFiles(object: LearningMetadataFiles.Backend {
      override fun stat(file: File): LearningMetadataFiles.Stat? {
        val s=this@LearningMetadataModule.stat(file) ?: return null
        return LearningMetadataFiles.Stat(OsConstants.S_ISDIR(s.st_mode),OsConstants.S_ISREG(s.st_mode),OsConstants.S_ISLNK(s.st_mode),s.st_uid.toLong(),s.st_nlink,s.st_size)
      }
      override fun list(directory: File): Array<File> = directory.listFiles() ?: fail()
      override fun canonical(file: File): File = file.canonicalFile
    },Process.myUid().toLong(),roots.toTypedArray())
    val referenceFiles=mutableListOf<File?>();var references=0L
    val counts=Arguments.createMap()
    var profiles=0L;var families=0L;var vocabulary:Long?=null
    // Android's default corruption handler can delete an existing database,
    // even for read-only opens. Fail closed instead of invoking that handler.
    SQLiteDatabase.openDatabase(dbFile.path,null,SQLiteDatabase.OPEN_READONLY or SQLiteDatabase.NO_LOCALIZED_COLLATORS,DatabaseErrorHandler { fail() }).use { db ->
      if(!db.isReadOnly) fail()
      db.execSQL("PRAGMA query_only=ON")
      db.execSQL("BEGIN")
      try {
        if(scalar(db,"PRAGMA user_version") != 8L) fail()
        for(table in LearningMetadataQueries.TABLES) counts.putDouble(table,scalar(db,"SELECT COUNT(*) FROM $table").toDouble())
        profiles=scalar(db,"SELECT COUNT(DISTINCT user_id) FROM user_question_notes")
        families=scalar(db,"SELECT COUNT(*) FROM (SELECT user_id,family_id FROM user_question_notes GROUP BY user_id,family_id)")
        // Unsupported JSON functions are reported as unknown, never as zero.
        vocabulary=try { scalar(db,LearningMetadataQueries.VOCABULARY) } catch(e: SQLiteException) {
          if(e.message?.contains("no such function",ignoreCase=true)==true) null else fail()
        }
        db.rawQuery(LearningMetadataQueries.REFERENCES,null).use { cursor ->
          while(cursor.moveToNext()) {
            if(++references > 20000) fail()
            val uri=if(cursor.isNull(0)) null else Uri.parse(cursor.getString(0))
            if(uri==null || uri.scheme!="file" || !uri.authority.isNullOrEmpty() || uri.query!=null || uri.fragment!=null || uri.path==null) {referenceFiles.add(null);continue}
            val original=File(uri.path!!).absoluteFile
            // Normalize only the platform's own /data/data alias, not arbitrary symlinks.
            val alias="/data/data/${context.packageName}/files/"
            val file=if(original.path.startsWith(alias)) File(files,original.path.removePrefix(alias)) else original
            val root=roots.firstOrNull { file.path.startsWith(it.path+File.separator) }
            if(root==null || file.path.contains("/../") || file.path.contains("/./")) {referenceFiles.add(null);continue}
            referenceFiles.add(file)
          }
        }
      } finally { db.execSQL("ROLLBACK") }
    }
    val referenced=inventory.referenced(referenceFiles)
    val stored=inventory.stored()
    return Arguments.createMap().apply {
      putInt("schema",8);putMap("counts",counts);putDouble("noteProfiles",profiles.toDouble());putDouble("noteFamilies",families.toDouble())
      if(vocabulary==null) putNull("wordbook") else putDouble("wordbook",vocabulary!!.toDouble())
      putDouble("referencedAssets",references.toDouble());putMap("referencedAudio",referenced.map());putMap("storedAudio",stored.map())
    }
  }
  @ReactMethod fun inspect(promise: Promise) {
    if(!allowed()) {promise.reject("METADATA_UNAVAILABLE","숫자 확인 기능을 사용할 수 없습니다.");return}
    try { worker.execute {
      try {promise.resolve(inspectExisting())} catch(e: Exception) {promise.reject("METADATA_UNAVAILABLE","기존 자료의 숫자를 확인하지 못했습니다.")}
    }} catch(e: RejectedExecutionException) {promise.reject("METADATA_UNAVAILABLE","숫자 확인 기능을 사용할 수 없습니다.")}
  }
}
