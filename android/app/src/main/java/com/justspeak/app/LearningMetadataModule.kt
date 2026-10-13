package com.justspeak.app

import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteException
import android.database.DatabaseErrorHandler
import android.database.sqlite.SQLiteAccessPermException
import android.database.sqlite.SQLiteCantOpenDatabaseException
import android.database.sqlite.SQLiteDatabaseCorruptException
import android.database.sqlite.SQLiteReadOnlyDatabaseException
import java.io.IOException
import com.justspeak.app.LearningMetadataDiagnostics.Code
import com.justspeak.app.LearningMetadataDiagnostics.Stage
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
  private fun fail(d: LearningMetadataDiagnostics.Context,code: Code=Code.VALUE_INVALID): Nothing = throw d.fail(code)
  private fun flag(name: String): Boolean {
    val id = context.resources.getIdentifier(name,"bool",context.packageName)
    return id != 0 && context.resources.getBoolean(id)
  }
  private fun allowed() = BuildConfig.DEBUG && BuildConfig.VERORY_OFFLINE_LEARNING_METADATA &&
    flag("verory_account_vault_enabled") && flag("verory_google_auth_enabled") && flag("verory_account_canary_enabled")
  private fun scalar(db: SQLiteDatabase, sql: String,d: LearningMetadataDiagnostics.Context): Long = db.rawQuery(sql,null).use {
    if(!it.moveToFirst() || it.isNull(0)) fail(d)
    it.getLong(0).also { n -> if(n < 0 || n > 9007199254740991L) fail(d) }
  }
  private fun LearningMetadataFiles.Totals.map(): WritableMap = Arguments.createMap().apply {
    putDouble("files",files.toDouble());putDouble("totalBytes",totalBytes.toDouble());putDouble("maxFileBytes",maxFileBytes.toDouble())
    putDouble("missing",missing.toDouble());putDouble("unsafe",unsafe.toDouble())
  }
  private fun stat(file: File): android.system.StructStat? = try { Os.lstat(file.path) } catch(e: ErrnoException) {
    if(e.errno == OsConstants.ENOENT) null else throw e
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
  @android.annotation.TargetApi(35)
  private fun inspectExisting(d: LearningMetadataDiagnostics.Context): WritableMap {
    d.step(Stage.DB_PATH)
    val declaredFiles=context.filesDir.absoluteFile
    val files=declaredFiles.canonicalFile
    val declaredStat=stat(declaredFiles) ?: fail(d,Code.PATH_UNSAFE)
    if(!OsConstants.S_ISDIR(declaredStat.st_mode)||OsConstants.S_ISLNK(declaredStat.st_mode)||declaredStat.st_uid!=Process.myUid()) fail(d,Code.PATH_UNSAFE)
    val referencePaths=try {LearningMetadataReferencePaths(declaredFiles,files) {it.canonicalFile}} catch(e: IllegalStateException) {fail(d,Code.PATH_UNSAFE)}
    val dbFile=File(files,"SQLite/just_speak_v1.db")
    // Do not create directories, initialize schema, or open the ownership registry.
    val dbStat=stat(dbFile) ?: fail(d,Code.DB_MISSING)
    if(!regular(dbFile,files) || !OsConstants.S_ISREG(dbStat.st_mode) || dbStat.st_nlink != 1L) fail(d,Code.PATH_UNSAFE)
    val roots=listOf(File(files,"Audio"),File(files,"just_speak_recordings"))
    val inventory=LearningMetadataFiles(object: LearningMetadataFiles.Backend {
      override fun stat(file: File): LearningMetadataFiles.Stat? {
        val s=this@LearningMetadataModule.stat(file) ?: return null
        return LearningMetadataFiles.Stat(OsConstants.S_ISDIR(s.st_mode),OsConstants.S_ISREG(s.st_mode),OsConstants.S_ISLNK(s.st_mode),s.st_uid.toLong(),s.st_nlink,s.st_size)
      }
      override fun list(directory: File): Array<File> = directory.listFiles() ?: fail(d,Code.DIRECTORY_UNREADABLE)
      override fun canonical(file: File): File = file.canonicalFile
    },Process.myUid().toLong(),roots.toTypedArray())
    val referenceFiles=mutableListOf<LearningMetadataReferencePaths.Result>();var references=0L
    val counts=Arguments.createMap()
    var profiles=0L;var families=0L;var vocabulary:Long?=null
    // Android's default corruption handler can delete an existing database,
    // even for read-only opens. Fail closed instead of invoking that handler.
    d.step(Stage.DB_OPEN)
    SQLiteDatabase.openDatabase(dbFile.path,null,SQLiteDatabase.OPEN_READONLY or SQLiteDatabase.NO_LOCALIZED_COLLATORS,DatabaseErrorHandler { fail(d,Code.DB_CORRUPT) }).use { db ->
      if(!db.isReadOnly) fail(d,Code.READONLY_VIOLATION)
      d.step(Stage.READ_SNAPSHOT)
      db.execSQL("PRAGMA query_only=ON")
      // execSQL("BEGIN") is reinterpreted as EXCLUSIVE by Android SQLiteSession.
      // API35+ explicitly supports a DEFERRED read-only transaction. No fallback.
      try {db.beginTransactionReadOnly()} catch(e: NoSuchMethodError) {fail(d,Code.SDK_UNSUPPORTED)}
      var primary: Exception?=null
      try {
        d.step(Stage.SCHEMA)
        if(scalar(db,"PRAGMA user_version",d) != 8L) fail(d,Code.SCHEMA_UNSUPPORTED)
        d.step(Stage.TABLES)
        val required=LearningMetadataQueries.TABLES.toSet()+setOf("question_families","question_variants")
        val present=mutableSetOf<String>()
        db.rawQuery("SELECT name FROM sqlite_master WHERE type='table'",null).use { cursor -> while(cursor.moveToNext()) { val name=cursor.getString(0);if(name in required)present.add(name) } }
        if(present!=required) fail(d,Code.TABLES_UNSUPPORTED)
        for(table in LearningMetadataQueries.TABLES) counts.putDouble(table,scalar(db,"SELECT COUNT(*) FROM $table",d).toDouble())
        profiles=scalar(db,"SELECT COUNT(DISTINCT user_id) FROM user_question_notes",d)
        families=scalar(db,"SELECT COUNT(*) FROM (SELECT user_id,family_id FROM user_question_notes GROUP BY user_id,family_id)",d)
        d.step(Stage.VOCABULARY)
        // Unsupported JSON functions are reported as unknown, never as zero.
        vocabulary=try { scalar(db,LearningMetadataQueries.VOCABULARY,d) } catch(e: SQLiteException) {
          if(e.message?.contains("no such function",ignoreCase=true)==true) null else throw e
        }
        d.step(Stage.REFERENCES)
        db.rawQuery(LearningMetadataQueries.REFERENCES,null).use { cursor ->
          while(cursor.moveToNext()) {
            if(++references > 20000) fail(d,Code.INVENTORY_LIMIT)
            if(cursor.getInt(1)!=0) {referenceFiles.add(LearningMetadataReferencePaths.rejected(LearningMetadataFiles.Reason.ASSET_MISSING));continue}
            if(cursor.isNull(0)) {referenceFiles.add(LearningMetadataReferencePaths.rejected(LearningMetadataFiles.Reason.URI_MISSING));continue}
            val uri=Uri.parse(cursor.getString(0))
            if(uri.scheme!="file" || !uri.authority.isNullOrEmpty() || uri.query!=null || uri.fragment!=null || uri.path==null) {
              referenceFiles.add(LearningMetadataReferencePaths.rejected(LearningMetadataFiles.Reason.URI_INVALID));continue
            }
            referenceFiles.add(referencePaths.resolve(uri.path))
          }
        }
      } catch(e: Exception) {primary=e;throw e} finally {
        // Preserve the first failing stage if cleanup also fails. Never log either error.
        try {db.endTransaction()} catch(e: Exception) {if(primary==null) {d.step(Stage.CLEANUP);throw e}}
      }
    }
    d.step(Stage.REFERENCED_AUDIO)
    val referenced=inventory.referencedResolved(referenceFiles)
    d.step(Stage.STORED_AUDIO)
    val stored=inventory.stored()
    d.step(Stage.OUTPUT)
    return Arguments.createMap().apply {
      putInt("schema",8);putMap("counts",counts);putDouble("noteProfiles",profiles.toDouble());putDouble("noteFamilies",families.toDouble())
      if(vocabulary==null) putNull("wordbook") else putDouble("wordbook",vocabulary!!.toDouble())
      putDouble("referencedAssets",references.toDouble());putMap("referencedAudio",referenced.map());putMap("storedAudio",stored.map())
      putMap("referenceIssues",Arguments.createMap().apply {for(reason in LearningMetadataFiles.Reason.values()) putDouble(reason.name,(referenced.reasons[reason]?:0L).toDouble())})
    }
  }
  private fun code(error: Exception): Code = when(error) {
    is LearningMetadataDiagnostics.Failure -> error.code
    is ErrnoException -> if(error.errno==OsConstants.EACCES || error.errno==OsConstants.EPERM) Code.ACCESS_DENIED else Code.IO_FAILED
    is SecurityException, is SQLiteAccessPermException -> Code.ACCESS_DENIED
    is SQLiteReadOnlyDatabaseException -> Code.READONLY_VIOLATION
    is SQLiteDatabaseCorruptException -> Code.DB_CORRUPT
    is SQLiteCantOpenDatabaseException -> Code.DB_OPEN_FAILED
    is SQLiteException -> Code.SQLITE_FAILED
    is IOException -> Code.IO_FAILED
    is ArithmeticException, is LearningMetadataFiles.InventoryLimit -> Code.INVENTORY_LIMIT
    else -> Code.INTERNAL_FAILURE
  }
  private fun report(promise: Promise,d: LearningMetadataDiagnostics.Context,error: Exception) {
    val safeCode=code(error);val stage=(error as? LearningMetadataDiagnostics.Failure)?.stage ?: d.stage
    // Resolve a closed envelope instead of React Native reject(error), which can add stacks.
    promise.resolve(Arguments.createMap().apply {putMap("failure",Arguments.createMap().apply {
      putInt("version",1);putString("type",safeCode.type.name);putString("stage",stage.name);putString("code",safeCode.name)
    })})
  }
  @ReactMethod fun inspect(promise: Promise) {
    val d=LearningMetadataDiagnostics.Context()
    if(!allowed()) {report(promise,d,d.fail(Code.GATE_CLOSED));return}
    if(Build.VERSION.SDK_INT<35) {report(promise,d,d.fail(Code.SDK_UNSUPPORTED));return}
    try { worker.execute {
      try {promise.resolve(inspectExisting(d))} catch(e: Exception) {report(promise,d,e)}
    }} catch(e: RejectedExecutionException) {d.step(Stage.LIFECYCLE);report(promise,d,d.fail(Code.EXECUTOR_CLOSED))}
    catch(e: Exception) {d.step(Stage.LIFECYCLE);report(promise,d,e)}
  }
}
