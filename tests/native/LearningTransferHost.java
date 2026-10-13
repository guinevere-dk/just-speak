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
  static final java.util.concurrent.atomic.AtomicLong heapPeak=new java.util.concurrent.atomic.AtomicLong();
  static final java.util.concurrent.atomic.AtomicBoolean sampling=new java.util.concurrent.atomic.AtomicBoolean();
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
    java.io.BufferedReader stdin=new java.io.BufferedReader(new java.io.InputStreamReader(System.in,StandardCharsets.UTF_8));
    JSONObject request=new JSONObject(stdin.readLine());
    if(request.has("forbiddenSource"))forbidden=Path.of(request.getString("forbiddenSource")).toAbsolutePath().normalize();
    String mode=request.getString("mode"),owner=request.getString("owner");char[] password=request.getString("password").toCharArray();
    Path backup=Path.of(request.getString("backup"));JSONObject output=new JSONObject();boolean delivered=false;
    long baseline=Runtime.getRuntime().totalMemory()-Runtime.getRuntime().freeMemory();
    if(mode.equals("stageHold")){sampling.set(true);Thread sample=new Thread(()->{while(sampling.get()){heapPeak.accumulateAndGet(Runtime.getRuntime().totalMemory()-Runtime.getRuntime().freeMemory(),Math::max);try{Thread.sleep(1);}catch(Exception ignored){}}});sample.setDaemon(true);sample.start();}
    Path quarantine=backup.resolveSibling(UUID.randomUUID()+".quarantine");
    try{
    if(mode.equals("export")){
      Path sourceRoot=Path.of(request.getString("sourceRoot")).toRealPath();check(backup);
      try(FileChannel channel=FileChannel.open(backup,StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE)){
        java.io.OutputStream stream=java.nio.channels.Channels.newOutputStream(channel);LearningStreamingCipher.Writer writer=LearningStreamingCipher.encrypt(stream,password);
        try{LearningStreamingArchive.write(writer,request.getString("data"),request.getString("audio"),owner,uri->{
          Path path=Path.of(URI.create(uri));check(path);if(!path.toRealPath().startsWith(sourceRoot))throw new Exception("TRANSFER_INVALID");return Files.newInputStream(path);
        });writer.finish();channel.force(true);}finally{writer.abort();}
      };output.put("saved",true);
    }else{
      check(backup);check(quarantine);
      try(java.io.InputStream input=Files.newInputStream(backup);FileChannel channel=FileChannel.open(quarantine,StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE)){
        LearningStreamingCipher.decrypt(input,java.nio.channels.Channels.newOutputStream(channel),password);channel.force(true);
      }
      LearningStreamingArchive.Opened frame;try(java.io.InputStream input=Files.newInputStream(quarantine)){frame=LearningStreamingArchive.open(input,owner);}
      if(request.optBoolean("tamperQuarantine",false)){try(java.nio.channels.FileChannel file=java.nio.channels.FileChannel.open(quarantine,StandardOpenOption.WRITE)){file.position(frame.audio.get(0).offset);file.write(ByteBuffer.wrap(new byte[]{77}));file.force(true);}}
      String digest=frame.digest;output.put("data",frame.data).put("digest",digest);
      if(mode.equals("stage")||mode.equals("stageHold")){
        Path root=Path.of(request.getString("targetRoot")).toRealPath();Path stateFile=root.resolve(digest+".stage.json");check(stateFile);
        JSONObject state=Files.exists(stateFile)?LearningTransferArchiveCodec.json(read(stateFile,1024*1024)):new JSONObject().put("owner",owner).put("digest",digest).put("files",new JSONObject());
        if(!state.getString("owner").equals(owner)||!state.getString("digest").equals(digest))throw new Exception("TRANSFER_INVALID");
        JSONObject files=state.getJSONObject("files");JSONArray plans=new JSONArray();int current=0;
        for(LearningStreamingArchive.Audio audio:frame.audio){
          String id=audio.id,extension=LearningTransferArchiveCodec.extension(audio.mime);
          if(!files.has(id)){files.put(id,new JSONObject().put("fileUri",root.resolve("transfer-"+UUID.randomUUID()+"."+extension).toUri().toString()));checkpoint(stateFile,state);}
          JSONObject record=files.getJSONObject(id);Path path=Path.of(URI.create(record.getString("fileUri"))).normalize();
          if(!path.getParent().equals(root)||!path.getFileName().toString().matches("transfer-[a-f0-9-]{36}\\."+extension))throw new Exception("TRANSFER_INVALID");final int index=current++;
          LearningStreamingAudioStage.materialize(new LearningStreamingAudioStage.Storage(){
            public boolean exists()throws Exception{check(path);return Files.exists(path);}
            public String digest()throws Exception{check(path);try(java.io.InputStream in=Files.newInputStream(path)){return LearningStreamingArchive.digest(in,audio.size);}}
            public String identity()throws Exception{check(path);return String.valueOf(Files.readAttributes(path,java.nio.file.attribute.BasicFileAttributes.class,LinkOption.NOFOLLOW_LINKS).fileKey());}
            public void publish()throws Exception{
              Path temp=root.resolve(UUID.randomUUID()+".pending");check(temp);java.security.MessageDigest hash=java.security.MessageDigest.getInstance("SHA-256");
              try(java.io.InputStream in=LearningStreamingArchive.slice(Files.newInputStream(quarantine),audio);FileChannel out=FileChannel.open(temp,StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE)){
                byte[] block=new byte[LearningStreamingCipher.CHUNK];int n;
                while((n=in.read(block))>=0){if(n==0)throw new Exception("TRANSFER_INVALID");hash.update(block,0,n);ByteBuffer bytes=ByteBuffer.wrap(block,0,n);while(bytes.hasRemaining())out.write(bytes);}
                if(!LearningTransferArchiveCodec.hashHex(hash.digest()).equals(audio.sha256))throw new Exception("TRANSFER_INVALID");out.force(true);
              }
              Files.move(temp,path,StandardCopyOption.ATOMIC_MOVE);published++;
              if(request.optInt("interruptAfterPublish",-1)==index)throw new Exception("SYNTHETIC_INTERRUPTION");
            }
            public void complete(String identity)throws Exception{record.put("identity",identity);checkpoint(stateFile,state);}
          },audio.sha256,record.has("identity")?record.getString("identity"):null);
          plans.put(new JSONObject().put("id",id).put("fileUri",path.toUri().toString()).put("size",audio.size));
        }
        output.put("audio",plans).put("newPublications",published);
        if(mode.equals("stageHold")){
          output.put("sourceReadAttempts",attempts).put("nativeOpenedHeldAcrossDbCommit",true);
          System.out.write((output.toString()+"\n").getBytes(StandardCharsets.UTF_8));System.out.flush();
          if(!"COMMIT_FINISHED".equals(stdin.readLine()))throw new Exception("SYNTHETIC_HOLD_CANCELLED");
          sampling.set(false);long postOperationUsed=Runtime.getRuntime().totalMemory()-Runtime.getRuntime().freeMemory();System.gc();Thread.sleep(100);
          long retained=java.lang.management.ManagementFactory.getMemoryMXBean().getHeapMemoryUsage().getUsed();java.lang.ref.Reference.reachabilityFence(frame);java.lang.ref.Reference.reachabilityFence(output);
          JSONObject metric=new JSONObject().put("fixtureBaselineUsedHeapBytes",baseline).put("sampledPeakUsedHeapBytes",heapPeak.get()).put("peakDeltaFromBaselineBytes",heapPeak.get()-baseline).put("heapMaxBytes",Runtime.getRuntime().maxMemory()).put("postOperationUsedBytes",postOperationUsed).put("postGcRetainedUsedBytes",retained).put("postGcRetainedDeltaFromBaselineBytes",retained-baseline).put("postGcOnlyAfterDbCommit",true).put("sourceReadAttempts",attempts).put("gcInsideTransfer",false).put("nativeOpenedHeldAcrossDbCommit",true);
          System.out.write((metric.toString()+"\n").getBytes(StandardCharsets.UTF_8));System.out.flush();delivered=true;
        }
      }
    }
    }finally{Files.deleteIfExists(quarantine);}
    java.util.Arrays.fill(password,'\0');output.put("sourceReadAttempts",attempts);if(!delivered)System.out.write(output.toString().getBytes(StandardCharsets.UTF_8));
  }
}
