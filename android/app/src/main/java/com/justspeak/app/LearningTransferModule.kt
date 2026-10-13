package com.justspeak.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.system.Os
import android.system.OsConstants
import android.util.Base64
import com.facebook.react.bridge.*
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.Executors

/** User-picked local document only. Private stages are generated here, never
 * copied registry/marker/auth stores. Cipher authentication precedes any restore
 * file. Only the freshly authenticated same owner can resume a staged archive. */
class LearningTransferModule(private val context:ReactApplicationContext):ReactContextBaseJavaModule(context) {
  private val io=Executors.newSingleThreadExecutor()
  private data class Pending(val export:Boolean,val owner:String,val password:CharArray,val encrypted:ByteArray?,val promise:Promise)
  private var pending:Pending?=null
  private val busy=java.util.concurrent.atomic.AtomicBoolean(false)
  @Volatile private var closed=false
  @Volatile private var opened:JSONObject?=null
  @Volatile private var openedDigest:String?=null
  private val requestCode=59231
  private val maxAudio=8*1024*1024
  private val maxTotalAudio=12*1024*1024
  private fun fail():Nothing=throw IllegalStateException("TRANSFER_INVALID")
  private fun hash(bytes:ByteArray)=MessageDigest.getInstance("SHA-256").digest(bytes).joinToString(""){"%02x".format(it)}
  private fun checkOwner(owner:String):String {
    if(closed||Build.VERSION.SDK_INT<26)fail()
    val app=FirebaseApp.getApps(context).firstOrNull{it.name=="VERORY_ACCOUNT_AUTH"}?:fail()
    if(app.options.projectId!="verory")fail()
    val user=FirebaseAuth.getInstance(app).currentUser?:fail()
    if(!user.isEmailVerified||user.isAnonymous||owner!=JSONArray(listOf("https://securetoken.google.com/verory",user.uid)).toString())fail()
    return hash(owner.toByteArray(Charsets.UTF_8))
  }
  private fun safe(file:File):File {
    val stat=Os.lstat(file.path)
    if(!OsConstants.S_ISREG(stat.st_mode)||stat.st_nlink!=1L||file.canonicalFile!=file)fail()
    return file
  }
  private fun directory(parent:File,name:String):File {
    val file=File(parent.canonicalFile,name)
    if(!file.exists()&&!file.mkdir())fail()
    if(file.canonicalFile!=file||!OsConstants.S_ISDIR(Os.lstat(file.path).st_mode))fail()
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
  private fun publish(file:File,bytes:ByteArray) {
    // Only a generated, durably reserved absent destination reaches this path.
    // An interrupted temporary write is never mistaken for a completed asset.
    if(file.exists())fail()
    val temp=File(file.parentFile,"transfer-${UUID.randomUUID()}.pending")
    writeNew(temp,bytes);if(file.exists())fail();Os.rename(temp.path,file.path)
    val fd=Os.open(file.parentFile!!.path,OsConstants.O_RDONLY or OsConstants.O_NOFOLLOW,0)
    try{Os.fsync(fd)}finally{Os.close(fd)}
  }
  private fun json(bytes:ByteArray):JSONObject {
    if(bytes.size>LearningArchiveCipher.MAX_BYTES)fail()
    val text=Charsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bytes)).toString()
    var depth=0;var quoted=false;var escaped=false
    for(c in text){if(quoted){if(escaped)escaped=false else if(c=='\\')escaped=true else if(c=='"')quoted=false}
      else if(c=='"')quoted=true else if(c=='{'||c=='['){depth++;if(depth>32)fail()}else if(c=='}'||c==']'){depth--;if(depth<0)fail()}}
    if(depth!=0||quoted)fail()
    val parser=JSONTokener(text);val value=parser.nextValue() as? JSONObject?:fail();if(parser.nextClean()!='\u0000')fail();return value
  }
  private fun audioFile(uri:String):File {
    val value=Uri.parse(uri);if(value.scheme!="file"||!value.authority.isNullOrEmpty()||value.query!=null||value.fragment!=null)fail()
    val file=File(value.path?:fail());safe(file)
    val roots=listOf(File(context.filesDir,"Audio"),File(context.filesDir,"just_speak_recordings")).filter{it.exists()}.map{it.canonicalFile}
    if(roots.none{file.path.startsWith(it.path+File.separator)})fail()
    return file
  }
  private fun frame(data:String,assets:String,owner:String):ByteArray {
    val ownerHash=checkOwner(owner);val dataBytes=data.toByteArray(Charsets.UTF_8);if(dataBytes.size>4*1024*1024)fail()
    val payload=json(dataBytes);val entries=JSONArray(assets)
    if(payload.getString("owner")!=owner)fail()
    if(entries.length()>1024||data.length>4*1024*1024)fail()
    val expected=payload.getJSONObject("rows").getJSONArray("audio_assets");if(expected.length()!=entries.length())fail()
    val audio=JSONObject();var total=0L
    for(i in 0 until entries.length()){
      checkOwner(owner);val entry=entries.getJSONObject(i);val id=entry.getString("id")
      if(!id.matches(Regex("[A-Za-z0-9_-]{1,128}"))||audio.has(id))fail()
      val metadata=(0 until expected.length()).map{expected.getJSONObject(it)}.singleOrNull{it.getString("id")==id}?:fail()
      val bytes=read(audioFile(entry.getString("fileUri")),maxAudio)
      if(bytes.size.toLong()!=entry.getLong("size")||bytes.size.toLong()!=metadata.getLong("file_size_bytes")||bytes.isEmpty())fail()
      total+=bytes.size;if(total>maxTotalAudio)fail()
      audio.put(id,JSONObject().put("sha256",hash(bytes)).put("size",bytes.size).put("base64",Base64.encodeToString(bytes,Base64.NO_WRAP)))
    }
    return JSONObject().put("format",1).put("ownerSha256",ownerHash).put("data",payload).put("audio",audio).toString().toByteArray(Charsets.UTF_8)
  }
  private fun localDocument(uri:Uri){
    if(uri.scheme!="content"||uri.authority !in listOf("com.android.externalstorage.documents","com.android.providers.downloads.documents"))fail()
  }
  private fun preview(bytes:ByteArray,owner:String):WritableMap {
    val value=json(bytes);val ownerHash=checkOwner(owner)
    if(value.length()!=4||value.getInt("format")!=1||value.getString("ownerSha256")!=ownerHash)fail()
    val payload=value.getJSONObject("data")
    if(payload.getInt("format")!=1||payload.getInt("schema")!=8||payload.getString("owner")!=owner)fail()
    val audio=value.getJSONObject("audio");val expected=payload.getJSONObject("rows").getJSONArray("audio_assets")
    if(audio.length()!=expected.length()||expected.length()>1024)fail()
    val seen=mutableSetOf<String>();var total=0L
    for(i in 0 until expected.length()){
      val metadata=expected.getJSONObject(i);val id=metadata.getString("id")
      if(!id.matches(Regex("[A-Za-z0-9_-]{1,128}"))||!seen.add(id)||metadata.getString("mime_type") !in listOf("audio/mp4","audio/x-m4a","audio/mpeg","audio/wav","audio/aac"))fail()
      val entry=audio.getJSONObject(id);val encoded=entry.getString("base64")
      if(entry.length()!=3||encoded.length>((maxAudio+2)/3)*4||!encoded.matches(Regex("[A-Za-z0-9+/]*={0,2}")))fail()
      val content=Base64.decode(encoded,Base64.NO_WRAP);total+=content.size
      if(content.isEmpty()||content.size>maxAudio||total>maxTotalAudio||Base64.encodeToString(content,Base64.NO_WRAP)!=encoded||content.size.toLong()!=entry.getLong("size")||content.size.toLong()!=metadata.getLong("file_size_bytes")||hash(content)!=entry.getString("sha256"))fail()
    }
    val digest=hash(bytes);opened=value;openedDigest=digest
    return Arguments.createMap().apply{putString("data",payload.toString());putString("digest",digest)}
  }
  private fun prepare(value:JSONObject,digest:String,owner:String):WritableMap {
    val ownerHash=checkOwner(owner)
    if(value.length()!=4||value.getInt("format")!=1||value.getString("ownerSha256")!=ownerHash)fail()
    val payload=value.getJSONObject("data")
    val audio=value.getJSONObject("audio")
    val expected=payload.getJSONObject("rows").getJSONArray("audio_assets")
    if(audio.length()!=expected.length()||audio.length()>1024)fail()
    if(android.os.StatFs(context.filesDir.path).availableBytes < 50L*1024*1024)throw IllegalStateException("TRANSFER_STORAGE_LOW")
    val root=directory(directory(context.noBackupFilesDir,"learning_transfer"),ownerHash+"-"+digest)
    val stateFile=File(root,"stage.json");val state=if(stateFile.exists())json(read(stateFile,1024*1024))else JSONObject().put("ownerSha256",ownerHash).put("digest",digest).put("files",JSONObject())
    if(state.getString("ownerSha256")!=ownerHash||state.getString("digest")!=digest)fail()
    val files=state.getJSONObject("files");val output=Arguments.createArray();var total=0L
    for(i in 0 until expected.length()){
      checkOwner(owner);val metadata=expected.getJSONObject(i);val id=metadata.getString("id")
      if(!id.matches(Regex("[A-Za-z0-9_-]{1,128}")))fail()
      val entry=audio.getJSONObject(id);val encoded=entry.getString("base64")
      if(encoded.length>((maxAudio+2)/3)*4||!encoded.matches(Regex("[A-Za-z0-9+/]*={0,2}")))fail()
      val content=Base64.decode(encoded,Base64.NO_WRAP)
      if(content.isEmpty()||content.size>maxAudio||Base64.encodeToString(content,Base64.NO_WRAP)!=encoded||content.size.toLong()!=entry.getLong("size")||content.size.toLong()!=metadata.getLong("file_size_bytes")||hash(content)!=entry.getString("sha256"))fail()
      total+=content.size;if(total>maxTotalAudio)fail()
      val extension=when(metadata.getString("mime_type")){"audio/mp4","audio/x-m4a"->"m4a";"audio/mpeg"->"mp3";"audio/wav"->"wav";"audio/aac"->"aac";else->fail()}
      val destination=directory(context.filesDir,"Audio")
      if(!files.has(id)){
        val reserved=File(destination,"transfer-${UUID.randomUUID()}.$extension")
        files.put(id,JSONObject().put("fileUri",Uri.fromFile(reserved).toString()));checkpoint(stateFile,state)
      }
      val staged=files.getJSONObject(id);val uri=Uri.parse(staged.getString("fileUri"))
      if(uri.scheme!="file"||!uri.authority.isNullOrEmpty()||uri.query!=null||uri.fragment!=null)fail()
      val file=File(uri.path?:fail())
      if(file.parentFile!=destination||file.canonicalFile!=file||!file.name.matches(Regex("transfer-[a-f0-9-]{36}\\.$extension")))fail()
      LearningTransferAudioStage.materialize(object:LearningTransferAudioStage.Storage{
        override fun exists()=file.exists()
        override fun read()=this@LearningTransferModule.read(safe(file),maxAudio)
        override fun identity():String{safe(file);val stat=Os.lstat(file.path);return "inode:${stat.st_dev}:${stat.st_ino}"}
        override fun publish(bytes:ByteArray){checkOwner(owner);this@LearningTransferModule.publish(file,bytes)}
        override fun complete(identity:String){checkOwner(owner);staged.put("identity",identity);checkpoint(stateFile,state)}
      },content,if(staged.has("identity"))staged.getString("identity")else null)
      output.pushMap(Arguments.createMap().apply{putString("id",id);putString("fileUri",Uri.fromFile(file).toString());putDouble("size",content.size.toDouble())})
    }
    checkOwner(owner)
    return Arguments.createMap().apply{putString("data",payload.toString());putString("digest",digest);putArray("audio",output)}
  }
  private val listener=object:BaseActivityEventListener(){
    override fun onActivityResult(activity:Activity,request:Int,result:Int,data:Intent?){
      if(request!=requestCode)return
      val work=pending?:return;pending=null
      if(result!=Activity.RESULT_OK||data?.data==null){work.password.fill('\u0000');work.encrypted?.fill(0);busy.set(false);work.promise.reject("TRANSFER_CANCELLED","TRANSFER_CANCELLED");return}
      val uri=data.data!!
      io.execute{try{
        localDocument(uri);checkOwner(work.owner)
        if(work.export){
          val content=work.encrypted?:fail()
          context.contentResolver.openOutputStream(uri,"w")?.use{it.write(content);it.flush()}?:fail()
          checkOwner(work.owner);work.promise.resolve(true)
        }else{
          val encrypted=context.contentResolver.openInputStream(uri)?.use{stream->
            val buffer=java.io.ByteArrayOutputStream();val block=ByteArray(65536);var n=stream.read(block)
            while(n>=0){buffer.write(block,0,n);if(buffer.size()>LearningArchiveCipher.MAX_BYTES+50)fail();n=stream.read(block)};buffer.toByteArray()
          }?:fail()
          val plain=LearningArchiveCipher.decrypt(encrypted,work.password)
          try{work.promise.resolve(preview(plain,work.owner))}finally{plain.fill(0)}
        }
      }catch(_:Exception){work.promise.reject("TRANSFER_INVALID","TRANSFER_INVALID")}
      finally{work.password.fill('\u0000');work.encrypted?.fill(0);busy.set(false)}}
    }
  }
  init{context.addActivityEventListener(listener)}
  override fun getName()="LearningTransfer"
  private fun launch(export:Boolean,owner:String,password:String,encrypted:ByteArray?,promise:Promise){
    context.runOnUiQueueThread{
      try{
        checkOwner(owner);if(pending!=null||password.length !in 12..128)fail()
        val activity=context.currentActivity?:fail()
        pending=Pending(export,owner,password.toCharArray(),encrypted,promise)
        val intent=Intent(if(export)Intent.ACTION_CREATE_DOCUMENT else Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream")
        if(export)intent.putExtra(Intent.EXTRA_TITLE,"VERORY-learning.verorybackup")
        activity.startActivityForResult(intent,requestCode)
      }catch(_:Exception){encrypted?.fill(0);pending?.password?.fill('\u0000');pending=null;busy.set(false);promise.reject("TRANSFER_INVALID","TRANSFER_INVALID")}
    }
  }
  @ReactMethod fun exportFile(data:String,assets:String,owner:String,password:String,promise:Promise){
    if(!busy.compareAndSet(false,true)){promise.reject("TRANSFER_BUSY","TRANSFER_BUSY");return}
    io.execute{try{checkOwner(owner);val plain=frame(data,assets,owner)
      val secret=password.toCharArray()
      val encrypted=try{LearningArchiveCipher.encrypt(plain,secret)}finally{plain.fill(0);secret.fill('\u0000')}
      launch(true,owner,password,encrypted,promise)
    }catch(_:Exception){busy.set(false);promise.reject("TRANSFER_INVALID","TRANSFER_INVALID")}}
  }
  @ReactMethod fun prepareImport(owner:String,password:String,promise:Promise){
    if(!busy.compareAndSet(false,true)){promise.reject("TRANSFER_BUSY","TRANSFER_BUSY");return};opened=null;openedDigest=null;launch(false,owner,password,null,promise)
  }
  @ReactMethod fun materializeImport(owner:String,digest:String,promise:Promise){
    if(!busy.compareAndSet(false,true)){promise.reject("TRANSFER_BUSY","TRANSFER_BUSY");return}
    io.execute{try{checkOwner(owner);if(digest!=openedDigest||!digest.matches(Regex("[a-f0-9]{64}")))fail();val frame=opened?:fail();promise.resolve(prepare(frame,digest,owner))}
      catch(_:Exception){promise.reject("TRANSFER_INVALID","TRANSFER_INVALID")}finally{busy.set(false)}}
  }
  @ReactMethod fun verifyImportSources(assets:String,owner:String,digest:String,promise:Promise){
    if(!busy.compareAndSet(false,true)){promise.reject("TRANSFER_BUSY","TRANSFER_BUSY");return}
    io.execute{try{
      checkOwner(owner);if(digest!=openedDigest||!digest.matches(Regex("[a-f0-9]{64}")))fail()
      val frame=opened?:fail();val audio=frame.getJSONObject("audio");val entries=JSONArray(assets)
      if(entries.length()!=audio.length()||entries.length()>1024)fail()
      val seen=mutableSetOf<String>()
      for(i in 0 until entries.length()){
        checkOwner(owner);val entry=entries.getJSONObject(i);val id=entry.getString("id")
        if(!seen.add(id)||!audio.has(id))fail()
        val bytes=read(audioFile(entry.getString("fileUri")),maxAudio);val archived=audio.getJSONObject(id)
        if(bytes.size.toLong()!=entry.getLong("size")||bytes.size.toLong()!=archived.getLong("size")||hash(bytes)!=archived.getString("sha256"))fail()
      }
      checkOwner(owner);promise.resolve(true)
    }catch(_:Exception){promise.reject("TRANSFER_INVALID","TRANSFER_INVALID")}finally{busy.set(false)}}
  }
  @ReactMethod fun forgetImport(digest:String,promise:Promise){if(digest==openedDigest){opened=null;openedDigest=null};promise.resolve(null)}
  override fun invalidate(){closed=true;opened=null;openedDigest=null;pending?.let{it.password.fill('\u0000');it.encrypted?.fill(0);it.promise.reject("TRANSFER_CANCELLED","TRANSFER_CANCELLED")};pending=null;busy.set(false);context.removeActivityEventListener(listener);io.shutdown();super.invalidate()}
}
