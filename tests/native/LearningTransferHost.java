package com.justspeak.app;
import java.nio.file.*;
import java.nio.channels.FileChannel;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.net.URI;
import java.util.UUID;
import org.json.JSONObject;
import org.json.JSONArray;

/** Synthetic SDK/SAF/Os adapter. Production cipher, archive codec and stage
 * state machine execute unchanged. All paths are test-owned. No real identity.
 * Every request is stdin-only; fixture passwords are never command arguments. */
public final class LearningTransferHost {
  static Path forbidden;static int attempts=0,published=0;
  static void check(Path path)throws Exception{
    if(forbidden!=null&&path.toAbsolutePath().normalize().startsWith(forbidden)){attempts++;throw new NoSuchFileException("synthetic source ENOENT");}
    if(Files.exists(path,LinkOption.NOFOLLOW_LINKS)&&Files.isSymbolicLink(path))throw new Exception("TRANSFER_INVALID");
  }
  static byte[] read(Path path,int max)throws Exception{check(path);if(Files.size(path)>max)throw new Exception("TRANSFER_INVALID");return Files.readAllBytes(path);}
  static void writeNew(Path path,byte[] bytes)throws Exception{
    check(path);try(FileChannel stream=FileChannel.open(path,StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE)){
      ByteBuffer buffer=ByteBuffer.wrap(bytes);while(buffer.hasRemaining())stream.write(buffer);stream.force(true);
    }
  }
  static void checkpoint(Path path,JSONObject state)throws Exception{
    Path temp=path.resolveSibling(UUID.randomUUID()+".checkpoint");writeNew(temp,state.toString().getBytes(StandardCharsets.UTF_8));
    Files.move(temp,path,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
    // Directory fsync is unavailable on Windows. Android Os.fsync remains a
    // separate device gate, not a guarantee supplied by this host adapter.
  }
  public static void main(String[] args)throws Exception{
    JSONObject request=new JSONObject(new String(System.in.readAllBytes(),StandardCharsets.UTF_8));
    if(request.has("forbiddenSource"))forbidden=Path.of(request.getString("forbiddenSource")).toAbsolutePath().normalize();
    String mode=request.getString("mode"),owner=request.getString("owner");char[] password=request.getString("password").toCharArray();
    Path backup=Path.of(request.getString("backup"));JSONObject output=new JSONObject();
    if(mode.equals("export")){
      Path sourceRoot=Path.of(request.getString("sourceRoot")).toRealPath();
      byte[] plain=LearningTransferArchiveCodec.create(request.getString("data"),request.getString("audio"),owner,(uri,max)->{
        Path path=Path.of(URI.create(uri));if(!path.toRealPath().startsWith(sourceRoot))throw new Exception("TRANSFER_INVALID");return read(path,max);
      });writeNew(backup,LearningArchiveCipher.encrypt(plain,password));output.put("saved",true);
    }else{
      byte[] plain=LearningArchiveCipher.decrypt(read(backup,LearningArchiveCipher.MAX_BYTES+50),password);
      JSONObject frame=LearningTransferArchiveCodec.open(plain,owner);String digest=LearningTransferArchiveCodec.hash(plain);
      output.put("data",frame.getJSONObject("data").toString()).put("digest",digest);
      if(mode.equals("stage")){
        Path root=Path.of(request.getString("targetRoot")).toRealPath();Path stateFile=root.resolve(digest+".stage.json");check(stateFile);
        JSONObject state=Files.exists(stateFile)?LearningTransferArchiveCodec.json(read(stateFile,1024*1024)):new JSONObject().put("owner",owner).put("digest",digest).put("files",new JSONObject());
        if(!state.getString("owner").equals(owner)||!state.getString("digest").equals(digest))throw new Exception("TRANSFER_INVALID");
        JSONObject files=state.getJSONObject("files");JSONArray plans=new JSONArray(),expected=frame.getJSONObject("data").getJSONObject("rows").getJSONArray("audio_assets");
        for(int i=0;i<expected.length();i++){
          JSONObject metadata=expected.getJSONObject(i);String id=metadata.getString("id"),extension=LearningTransferArchiveCodec.extension(metadata.getString("mime_type"));
          byte[] content=LearningTransferArchiveCodec.audio(frame,id);
          if(!files.has(id)){files.put(id,new JSONObject().put("fileUri",root.resolve("transfer-"+UUID.randomUUID()+"."+extension).toUri().toString()));checkpoint(stateFile,state);}
          JSONObject record=files.getJSONObject(id);Path path=Path.of(URI.create(record.getString("fileUri"))).normalize();
          if(!path.getParent().equals(root)||!path.getFileName().toString().matches("transfer-[a-f0-9-]{36}\\."+extension))throw new Exception("TRANSFER_INVALID");
          final int index=i;
          LearningTransferAudioStage.materialize(new LearningTransferAudioStage.Storage(){
            public boolean exists()throws Exception{check(path);return Files.exists(path);}
            public byte[] read()throws Exception{return LearningTransferHost.read(path,LearningTransferArchiveCodec.MAX_AUDIO);}
            public String identity()throws Exception{check(path);return String.valueOf(Files.readAttributes(path,java.nio.file.attribute.BasicFileAttributes.class,LinkOption.NOFOLLOW_LINKS).fileKey());}
            public void publish(byte[] body)throws Exception{
              Path temp=root.resolve(UUID.randomUUID()+".pending");writeNew(temp,body);Files.move(temp,path,StandardCopyOption.ATOMIC_MOVE);published++;
              if(request.optInt("interruptAfterPublish",-1)==index)throw new Exception("SYNTHETIC_INTERRUPTION");
            }
            public void complete(String identity)throws Exception{record.put("identity",identity);checkpoint(stateFile,state);}
          },content,record.has("identity")?record.getString("identity"):null);
          plans.put(new JSONObject().put("id",id).put("fileUri",path.toUri().toString()).put("size",content.length));
        }
        output.put("audio",plans).put("newPublications",published);
      }
    }
    java.util.Arrays.fill(password,'\0');output.put("sourceReadAttempts",attempts);System.out.write(output.toString().getBytes(StandardCharsets.UTF_8));
  }
}
