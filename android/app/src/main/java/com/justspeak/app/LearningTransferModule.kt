package com.justspeak.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Process
import android.system.Os
import android.system.OsConstants
import com.facebook.react.bridge.*
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.Executors

/** User-picked local document only. Private stages are generated here, never
 * copied registry/marker/auth stores. Cipher authentication precedes any restore
 * file. Only the freshly authenticated same owner can resume a staged archive. */
class LearningTransferModule(private val context:ReactApplicationContext):ReactContextBaseJavaModule(context) {
  private val io=Executors.newSingleThreadExecutor()
  private fun submit(promise:Promise,onRejected:()->Unit={},work:()->Unit){
    fun rejected(){try{onRejected()}finally{busy.set(false);promise.reject("TRANSFER_CANCELLED","TRANSFER_CANCELLED")}}
    if(closed){rejected();return}
    try{io.execute{work()}}catch(_:java.util.concurrent.RejectedExecutionException){rejected()}
  }
  private data class Pending(val export:Boolean,val owner:String,val password:CharArray,val encrypted:File?,val promise:Promise,val selectOnly:Boolean=false)
  private data class Selected(val id:String,val owner:String,val uri:Uri,val expires:Long)
  @Volatile private var selected:Selected?=null
  private var pending:Pending?=null
  private val busy=java.util.concurrent.atomic.AtomicBoolean(false)
  @Volatile private var closed=false
  @Volatile private var opened:LearningStreamingArchive.Opened?=null
  @Volatile private var openedFile:File?=null
  @Volatile private var openedDigest:String?=null
  private val requestCode=59231
  private val maxAudio=LearningTransferArchiveCodec.MAX_AUDIO
  private fun fail():Nothing=throw IllegalStateException("TRANSFER_INVALID")
  private fun reject(promise:Promise,error:Exception){
    var cause:Throwable?=error
    repeat(8){
      val current=cause
      if(current is android.system.ErrnoException && current.errno==OsConstants.ENOSPC){promise.reject("TRANSFER_STORAGE_LOW","TRANSFER_STORAGE_LOW");return}
      cause=current?.cause
    }
    val code=LearningTransferFailure.code(error);promise.reject(code,code)
  }
  private fun hash(bytes:ByteArray)=LearningTransferArchiveCodec.hash(bytes)
  private fun checkOwner(owner:String):String {
    if(closed||Build.VERSION.SDK_INT<26)fail()
    val app=FirebaseApp.getApps(context).firstOrNull{it.name=="VERORY_ACCOUNT_AUTH"}?:fail()
    if(app.options.projectId!="verory")fail()
    val user=FirebaseAuth.getInstance(app).currentUser?:fail()
    if(!user.isEmailVerified||user.isAnonymous||!LearningTransferOwnerKey.matches(owner,user.uid))fail()
    return hash(owner.toByteArray(Charsets.UTF_8))
  }
  private fun safe(file:File):File {
    val stat=Os.lstat(file.path)
    if(!OsConstants.S_ISREG(stat.st_mode)||stat.st_nlink!=1L||stat.st_uid!=Process.myUid()||file.canonicalFile!=file)fail()
    return file
  }
  private fun directory(parent:File,name:String):File {
    val file=File(parent.canonicalFile,name)
    if(!file.exists()&&!file.mkdir())fail()
    val stat=Os.lstat(file.path)
    if(file.canonicalFile!=file||!OsConstants.S_ISDIR(stat.st_mode)||stat.st_uid!=Process.myUid())fail()
    return file
  }
  private fun read(file:File,max:Int):ByteArray {
    safe(file);if(file.length()>max)fail()
    val fd=Os.open(file.path,OsConstants.O_RDONLY or OsConstants.O_NOFOLLOW,0)
    return FileInputStream(fd).use{stream->
      val before=Os.fstat(fd);val buffer=java.io.ByteArrayOutputStream();val block=ByteArray(65536);var n=stream.read(block)
      if(!OsConstants.S_ISREG(before.st_mode)||before.st_nlink!=1L)fail()
      while(n>=0){if(buffer.size().toLong()+n>max)fail();buffer.write(block,0,n);n=stream.read(block)}
      val bytes=buffer.toByteArray()
      val after=Os.fstat(fd)
      if(bytes.size>max||before.st_ino!=after.st_ino||before.st_size!=after.st_size||before.st_mtime!=after.st_mtime||bytes.size.toLong()!=after.st_size)fail()
      bytes
    }
  }
  private fun writeNew(file:File,bytes:ByteArray) {
    val fd=Os.open(file.path,OsConstants.O_WRONLY or OsConstants.O_CREAT or OsConstants.O_EXCL or OsConstants.O_NOFOLLOW,384)
    FileOutputStream(fd).use{it.write(bytes);it.flush();it.fd.sync()}
  }
  private fun checkpoint(file:File,value:JSONObject) {
    if(file.exists())safe(file)
    val temp=File(file.parentFile,"checkpoint-${UUID.randomUUID()}.pending")
    writeNew(temp,value.toString().toByteArray(Charsets.UTF_8));Os.rename(temp.path,file.path)
    val fd=Os.open(file.parentFile!!.path,OsConstants.O_RDONLY or OsConstants.O_NOFOLLOW,0)
    try{Os.fsync(fd)}finally{Os.close(fd)}
  }
  private fun checkedStream(file:File,owner:String?,complete:Boolean=true):java.io.InputStream {
    safe(file);if(file.length()>LearningStreamingCipher.MAX_PLAIN)fail()
    val fd=Os.open(file.path,OsConstants.O_RDONLY or OsConstants.O_NOFOLLOW,0)
    val stream=FileInputStream(fd);val before=Os.fstat(fd);var consumed=0L
    if(!OsConstants.S_ISREG(before.st_mode)||before.st_nlink!=1L){stream.close();fail()}
    return object:java.io.FilterInputStream(stream){
      override fun read():Int{owner?.let{checkOwner(it)};val n=stream.read();if(n>=0)consumed++;return n}
      override fun read(bytes:ByteArray,offset:Int,length:Int):Int{owner?.let{checkOwner(it)};val n=stream.read(bytes,offset,length);if(n>0)consumed+=n;return n}
      override fun skip(count:Long):Long{owner?.let{checkOwner(it)};val n=stream.skip(count);consumed+=n;return n}
      override fun close(){try{owner?.let{checkOwner(it)};val after=Os.fstat(fd)
        if(before.st_dev!=after.st_dev||before.st_ino!=after.st_ino||before.st_size!=after.st_size||before.st_mtime!=after.st_mtime||(complete&&consumed!=after.st_size))fail()
      }finally{stream.close()}}
    }
  }
  private fun requireSpace(){if(android.os.StatFs(context.filesDir.path).availableBytes<80L*1024*1024)throw IllegalStateException("TRANSFER_STORAGE_LOW")}
  private fun scratchDirectory(owner:String,cleanup:Boolean):File {
    val ownerHash=checkOwner(owner)
    val scratchRoot=directory(directory(context.noBackupFilesDir,"learning_transfer_io"),ownerHash)
    if(cleanup)LearningTransferScratch.sweep(scratchRoot,object:LearningTransferScratch.Checks {
      override fun validate(file:File){safe(file)}
      override fun delete(file:File)=file.delete()
    }){checkOwner(owner)}
    return scratchRoot
  }
  private fun ioFile(owner:String,cleanup:Boolean=false,checkSpace:Boolean=true):File{val root=scratchDirectory(owner,cleanup);if(checkSpace)requireSpace();return File(root,"io-${UUID.randomUUID()}.pending")}
  private fun discard(file:File?){if(file==null||!file.exists())return
    val parent=File(context.noBackupFilesDir.canonicalFile,"learning_transfer_io")
    val actual=file.parentFile?:fail()
    if((actual!=parent&&(actual.parentFile!=parent||!actual.name.matches(Regex("[a-f0-9]{64}"))))||!LearningTransferScratch.NAME.matcher(file.name).matches())fail()
    // Best-effort cleanup of this module's generated I/O files only. A failed
    // cleanup leaves private residue and must not strand the operation's busy flag.
    try{safe(file);file.delete()}catch(_:Exception){}
  }
  private fun clearOpened(){val file=openedFile;opened=null;openedDigest=null;openedFile=null;discard(file)}
  private fun publish(file:File,archive:File,audio:LearningStreamingArchive.Audio,owner:String){
    if(file.exists())fail()
    val temp=ioFile(owner,checkSpace=false)
    try {
    val fd=Os.open(temp.path,OsConstants.O_WRONLY or OsConstants.O_CREAT or OsConstants.O_EXCL or OsConstants.O_NOFOLLOW,384)
    FileOutputStream(fd).use{output->
      LearningStreamingArchive.slice(checkedStream(archive,owner,false),audio).use{input->
        val hash=java.security.MessageDigest.getInstance("SHA-256");val block=ByteArray(LearningStreamingCipher.CHUNK);var total=0;var n=input.read(block)
        while(n>=0){checkOwner(owner);if(n==0)fail();output.write(block,0,n);hash.update(block,0,n);total+=n;n=input.read(block)}
        if(total!=audio.size||LearningTransferArchiveCodec.hashHex(hash.digest())!=audio.sha256)fail()
      };output.flush();output.fd.sync()
    }
    checkOwner(owner);if(file.exists())fail();Os.rename(temp.path,file.path)
    val dirFd=Os.open(file.parentFile!!.path,OsConstants.O_RDONLY or OsConstants.O_NOFOLLOW,0)
    try{Os.fsync(dirFd)}finally{Os.close(dirFd)}
    val sourceDirFd=Os.open(temp.parentFile!!.path,OsConstants.O_RDONLY or OsConstants.O_NOFOLLOW,0)
    try{Os.fsync(sourceDirFd)}finally{Os.close(sourceDirFd)}
    } finally {discard(temp)}
  }
  private fun json(bytes:ByteArray)=LearningTransferArchiveCodec.json(bytes)
  private fun audioFile(uri:String):File {
    val value=Uri.parse(uri);if(value.scheme!="file"||!value.authority.isNullOrEmpty()||value.query!=null||value.fragment!=null)fail()
    val declared=context.filesDir.absoluteFile;val canonical=declared.canonicalFile
    val base=Os.lstat(declared.path)
    if(!OsConstants.S_ISDIR(base.st_mode)||OsConstants.S_ISLNK(base.st_mode)||base.st_uid!=Process.myUid())fail()
    val result=LearningMetadataReferencePaths(declared,canonical){it.canonicalFile}.resolve(value.path)
    if(result.reason!=null)fail();val file=result.file?:fail()
    safe(file)
    val roots=listOf(File(canonical,"Audio"),File(canonical,"just_speak_recordings"))
    val inventory=LearningMetadataFiles(object:LearningMetadataFiles.Backend{
      override fun stat(file:File):LearningMetadataFiles.Stat? {
        val s=try{Os.lstat(file.path)}catch(e:android.system.ErrnoException){if(e.errno==OsConstants.ENOENT)return null else throw e}
        return LearningMetadataFiles.Stat(OsConstants.S_ISDIR(s.st_mode),OsConstants.S_ISREG(s.st_mode),OsConstants.S_ISLNK(s.st_mode),s.st_uid.toLong(),s.st_nlink,s.st_size)
      }
      override fun list(directory:File):Array<File> = fail()
      override fun canonical(file:File)=file.canonicalFile
    },Process.myUid().toLong(),roots.toTypedArray())
    val checked=inventory.referencedResolved(listOf(result));if(checked.files!=1L||checked.missing!=0L||checked.unsafe!=0L)fail()
    return file
  }
  private fun localDocument(uri:Uri){
    if(uri.scheme!="content"||uri.authority !in listOf("com.android.externalstorage.documents","com.android.providers.downloads.documents"))fail()
  }
  private fun preview(file:File,owner:String):WritableMap{
    checkOwner(owner);val value=checkedStream(file,owner).use{LearningStreamingArchive.open(it,owner)}
    checkOwner(owner);opened=value;openedFile=file;openedDigest=value.digest
    return Arguments.createMap().apply{putString("data",value.data);putString("digest",value.digest)}
  }
  private fun prepare(value:LearningStreamingArchive.Opened,digest:String,owner:String):WritableMap{
    val ownerHash=checkOwner(owner);requireSpace();val archive=openedFile?:fail()
    val root=directory(directory(context.noBackupFilesDir,"learning_transfer"),ownerHash+"-"+digest)
    val stateFile=File(root,"stage.json");val state=if(stateFile.exists())json(read(stateFile,1024*1024))else JSONObject().put("ownerSha256",ownerHash).put("digest",digest).put("files",JSONObject())
    if(state.getString("ownerSha256")!=ownerHash||state.getString("digest")!=digest)fail()
    val files=state.getJSONObject("files");val output=Arguments.createArray()
    for(audio in value.audio){
      checkOwner(owner);val id=audio.id;val extension=LearningTransferArchiveCodec.extension(audio.mime);val destination=directory(context.filesDir,"Audio")
      if(!files.has(id)){files.put(id,JSONObject().put("fileUri",Uri.fromFile(File(destination,"transfer-${UUID.randomUUID()}.$extension")).toString()));checkpoint(stateFile,state)}
      val staged=files.getJSONObject(id);val uri=Uri.parse(staged.getString("fileUri"))
      if(uri.scheme!="file"||!uri.authority.isNullOrEmpty()||uri.query!=null||uri.fragment!=null)fail()
      val file=File(uri.path?:fail())
      if(file.parentFile!=destination||file.canonicalFile!=file||!file.name.matches(Regex("transfer-[a-f0-9-]{36}\\.$extension")))fail()
      LearningStreamingAudioStage.materialize(object:LearningStreamingAudioStage.Storage{
        override fun exists()=file.exists()
        override fun digest()=checkedStream(safe(file),owner).use{LearningStreamingArchive.digest(it,audio.size)}
        override fun identity():String{safe(file);val stat=Os.lstat(file.path);return "inode:${stat.st_dev}:${stat.st_ino}"}
        override fun publish(){this@LearningTransferModule.publish(file,archive,audio,owner)}
        override fun complete(identity:String){checkOwner(owner);staged.put("identity",identity);checkpoint(stateFile,state)}
      },audio.sha256,if(staged.has("identity"))staged.getString("identity")else null)
      output.pushMap(Arguments.createMap().apply{putString("id",id);putString("fileUri",Uri.fromFile(file).toString());putDouble("size",audio.size.toDouble())})
    }
    checkOwner(owner);return Arguments.createMap().apply{putString("data",value.data);putString("digest",digest);putArray("audio",output)}
  }
  private val listener=object:BaseActivityEventListener(){
    override fun onActivityResult(activity:Activity,request:Int,result:Int,data:Intent?){
      if(request!=requestCode)return
      val work=pending?:return;pending=null
      if(result!=Activity.RESULT_OK||data?.data==null){work.password.fill('\u0000');discard(work.encrypted);busy.set(false);work.promise.reject("TRANSFER_CANCELLED","TRANSFER_CANCELLED");return}
      val uri=data.data!!
      submit(work.promise,{work.password.fill('\u0000');discard(work.encrypted)}){var quarantine:File?=null;try{
        localDocument(uri);checkOwner(work.owner)
        if(work.selectOnly){
          val value=Selected(UUID.randomUUID().toString(),work.owner,uri,android.os.SystemClock.elapsedRealtime()+10*60*1000)
          selected=value;work.promise.resolve(Arguments.createMap().apply{putString("selection",value.id)})
        }else if(work.export){
          val content=work.encrypted?:fail()
          context.contentResolver.openFileDescriptor(uri,"wt")?.use{descriptor->
            android.os.ParcelFileDescriptor.AutoCloseOutputStream(descriptor).use{output->
              checkedStream(content,work.owner).use{input->val block=ByteArray(LearningStreamingCipher.CHUNK);var n=input.read(block)
                while(n>=0){checkOwner(work.owner);if(n==0)fail();output.write(block,0,n);n=input.read(block)}}
              output.flush();output.fd.sync()
            }
          }?:fail();checkOwner(work.owner);work.promise.resolve(true)
        }else{
          work.promise.resolve(decryptDocument(uri,work.owner,work.password))
        }
      }catch(error:Exception){reject(work.promise,error)}
      finally{work.password.fill('\u0000');discard(quarantine);discard(work.encrypted);busy.set(false)}}
    }
  }
  init{context.addActivityEventListener(listener)}
  override fun getName()="LearningTransfer"
  private fun launch(export:Boolean,owner:String,password:String,encrypted:File?,promise:Promise,selectOnly:Boolean=false){
    context.runOnUiQueueThread{
      try{
        checkOwner(owner);if(pending!=null||(!selectOnly&&password.length !in 12..128))fail()
        val activity=context.currentActivity?:fail()
        pending=Pending(export,owner,password.toCharArray(),encrypted,promise,selectOnly)
        val intent=LearningBackupDocuments.pickerIntent(export)
        activity.startActivityForResult(intent,requestCode)
      }catch(error:Exception){discard(encrypted);pending?.password?.fill('\u0000');pending=null;busy.set(false);reject(promise,error)}
    }
  }
  @ReactMethod fun fingerprintSources(data:String,assets:String,owner:String,promise:Promise){
    submit(promise){try{
      checkOwner(owner)
      val digest=java.security.MessageDigest.getInstance("SHA-256")
      val sink=object:java.io.OutputStream(){override fun write(value:Int){};override fun write(bytes:ByteArray,offset:Int,length:Int){}}
      java.security.DigestOutputStream(sink,digest).use{output->LearningStreamingArchive.write(output,data,assets,owner){uri->checkOwner(owner);checkedStream(audioFile(uri),owner)}}
      checkOwner(owner);promise.resolve(digest.digest().joinToString(""){"%02x".format(it.toInt() and 255)})
    }catch(error:Exception){reject(promise,error)}}
  }
  @ReactMethod fun exportFile(data:String,assets:String,owner:String,password:String,promise:Promise){
    if(!busy.compareAndSet(false,true)){promise.reject("TRANSFER_BUSY","TRANSFER_BUSY");return}
    submit(promise){var encrypted:File?=null;try{
      checkOwner(owner);clearOpened();selected=null;val file=ioFile(owner,true);encrypted=file;val secret=password.toCharArray()
      val fd=Os.open(file.path,OsConstants.O_WRONLY or OsConstants.O_CREAT or OsConstants.O_EXCL or OsConstants.O_NOFOLLOW,384)
      try{FileOutputStream(fd).use{output->val writer=LearningStreamingCipher.encrypt(output,secret)
        try{LearningStreamingArchive.write(writer,data,assets,owner){uri->checkOwner(owner);checkedStream(audioFile(uri),owner)};writer.finish();output.flush();output.fd.sync()}finally{writer.abort()}
      }}finally{secret.fill('\u0000')}
      checkOwner(owner)
      if(Build.VERSION.SDK_INT>=29){saveToVerory(file,owner);discard(file);encrypted=null;promise.resolve(true);busy.set(false)}
      else{launch(true,owner,password,file,promise);encrypted=null}
    }catch(error:Exception){discard(encrypted);busy.set(false);reject(promise,error)}}
  }
  @ReactMethod fun prepareImport(owner:String,password:String,promise:Promise){
    if(!busy.compareAndSet(false,true)){promise.reject("TRANSFER_BUSY","TRANSFER_BUSY");return}
    submit(promise){try{clearOpened();launch(false,owner,password,null,promise)}catch(error:Exception){busy.set(false);reject(promise,error)}}
  }
  @android.annotation.TargetApi(29)
  private fun saveToVerory(file:File,owner:String){
    LearningBackupDocuments.save(context.contentResolver,object:LearningBackupDocuments.Source{
      override fun check(){checkOwner(owner)}
      override fun open():java.io.InputStream=checkedStream(file,owner)
    })
  }
  private fun decryptDocument(uri:Uri,owner:String,password:CharArray):WritableMap{
    localDocument(uri);checkOwner(owner);var quarantine:File?=null
    try{
      val file=ioFile(owner,true);quarantine=file
      val fd=Os.open(file.path,OsConstants.O_WRONLY or OsConstants.O_CREAT or OsConstants.O_EXCL or OsConstants.O_NOFOLLOW,384)
      FileOutputStream(fd).use{output->context.contentResolver.openInputStream(uri)?.use{input->
        LearningStreamingCipher.decrypt(input,output,password)
      }?:fail();output.flush();output.fd.sync()}
      // Only authenticated final + EOF permits parsing; no restore is done here.
      return preview(file,owner).also{quarantine=null}
    }finally{discard(quarantine)}
  }
  @ReactMethod fun selectImport(owner:String,promise:Promise){
    if(!busy.compareAndSet(false,true)){promise.reject("TRANSFER_BUSY","TRANSFER_BUSY");return}
    submit(promise){try{checkOwner(owner);clearOpened();selected=null;launch(false,owner,"",null,promise,true)}catch(error:Exception){busy.set(false);reject(promise,error)}}
  }
  @ReactMethod fun prepareSelectedImport(owner:String,selection:String,password:String,promise:Promise){
    if(!busy.compareAndSet(false,true)){promise.reject("TRANSFER_BUSY","TRANSFER_BUSY");return}
    submit(promise){val secret=password.toCharArray();try{
      checkOwner(owner);val value=selected?:fail()
      if(value.id!=selection||value.owner!=owner||password.length !in 12..128||android.os.SystemClock.elapsedRealtime()>=value.expires)fail()
      clearOpened();val result=decryptDocument(value.uri,owner,secret);checkOwner(owner);selected=null;promise.resolve(result)
    }catch(error:Exception){reject(promise,error)}finally{secret.fill('\u0000');busy.set(false)}}
  }
  @ReactMethod fun cancelSelectedImport(selection:String,promise:Promise){
    submit(promise){if(selected?.id==selection)selected=null;promise.resolve(null)}
  }
  @ReactMethod fun materializeImport(owner:String,digest:String,promise:Promise){
    if(!busy.compareAndSet(false,true)){promise.reject("TRANSFER_BUSY","TRANSFER_BUSY");return}
    submit(promise){try{checkOwner(owner);if(digest!=openedDigest||!digest.matches(Regex("[a-f0-9]{64}")))fail();val frame=opened?:fail();promise.resolve(prepare(frame,digest,owner))}
      catch(error:Exception){reject(promise,error)}finally{busy.set(false)}}
  }
  @ReactMethod fun verifyImportSources(assets:String,owner:String,digest:String,promise:Promise){
    if(!busy.compareAndSet(false,true)){promise.reject("TRANSFER_BUSY","TRANSFER_BUSY");return}
    submit(promise){try{
      checkOwner(owner);if(digest!=openedDigest||!digest.matches(Regex("[a-f0-9]{64}")))fail()
      val frame=opened?:fail();val audio=frame.audio.associateBy{it.id};val entries=JSONArray(assets)
      if(entries.length()!=audio.size||entries.length()>1024)fail();val seen=mutableSetOf<String>()
      for(i in 0 until entries.length()){
        checkOwner(owner);val entry=entries.getJSONObject(i);val id=entry.getString("id");val archived=audio[id]?:fail()
        if(!seen.add(id)||entry.getLong("size")!=archived.size.toLong())fail()
        val digest=checkedStream(audioFile(entry.getString("fileUri")),owner).use{LearningStreamingArchive.digest(it,archived.size)}
        if(digest!=archived.sha256)fail()
      }
      checkOwner(owner);promise.resolve(true)
    }catch(error:Exception){reject(promise,error)}finally{busy.set(false)}}
  }
  @ReactMethod fun forgetImport(digest:String,promise:Promise){submit(promise){try{if(digest==openedDigest)clearOpened();promise.resolve(null)}catch(error:Exception){reject(promise,error)}}}
  override fun invalidate(){closed=true;selected=null;clearOpened();pending?.let{it.password.fill('\u0000');discard(it.encrypted);it.promise.reject("TRANSFER_CANCELLED","TRANSFER_CANCELLED")};pending=null;busy.set(false);context.removeActivityEventListener(listener);io.shutdown();super.invalidate()}
}
