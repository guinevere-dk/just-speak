package com.justspeak.app;
import java.io.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.lang.management.*;
import java.util.*;
import java.util.concurrent.atomic.*;
import org.json.*;

/** Uninterrupted fixed-heap run; GC is used only before sampling and afterward
 * for retained-state attribution. No GC calls inside transfer operations. */
public final class LearningStreamingMemoryProfile {
  static final Runtime runtime=Runtime.getRuntime();static final AtomicLong peak=new AtomicLong();static final JSONArray phases=new JSONArray();
  static long used(){return runtime.totalMemory()-runtime.freeMemory();}
  static void phase(String name){MemoryUsage heap=ManagementFactory.getMemoryMXBean().getHeapMemoryUsage();phases.put(new JSONObject().put("phase",name).put("usedHeapBytes",heap.getUsed()).put("sampledUsedPeakBytes",peak.get()).put("committedHeapBytes",heap.getCommitted()).put("maxHeapBytes",heap.getMax()));}
  static String[] fixture(String path,int count,int total)throws Exception{
    String[] original=LearningTransferMemoryProfile.fixture(path,count);JSONObject data=new JSONObject(original[0]);JSONArray rows=data.getJSONObject("rows").getJSONArray("audio_assets"),entries=new JSONArray();
    for(int i=0;i<count;i++){int size=count==2?(i==0?total*2/3:total-total*2/3):total/count;rows.getJSONObject(i).put("file_size_bytes",size);entries.put(new JSONObject().put("id","memory_"+i).put("fileUri","synthetic:"+i).put("size",size));}
    JSONObject story=data.getJSONObject("rows").getJSONArray("initial_stories").getJSONObject(0);story.put("story_text","");story.put("story_text","a".repeat(4*1024*1024-data.toString().getBytes(StandardCharsets.UTF_8).length));
    return new String[]{data.toString(),entries.toString(),data.getString("owner")};
  }
  public static void main(String[] args)throws Exception{
    int count=Integer.parseInt(args[1]),total=Integer.parseInt(args[2])*1024*1024;String[] input=fixture(args[0],count,total);Path root=Files.createTempDirectory("verory-stream-profile-"),backup=root.resolve("backup"),plain=root.resolve("quarantine");
    ByteArrayOutputStream warm=new ByteArrayOutputStream();LearningStreamingCipher.Writer w=LearningStreamingCipher.encrypt(warm,"synthetic-profile-password".toCharArray());w.write(1);w.finish();LearningStreamingCipher.decrypt(new ByteArrayInputStream(warm.toByteArray()),new ByteArrayOutputStream(),"synthetic-profile-password".toCharArray());warm=null;w=null;
    System.gc();Thread.sleep(100);long baseline=ManagementFactory.getMemoryMXBean().getHeapMemoryUsage().getUsed();peak.set(used());AtomicBoolean run=new AtomicBoolean(true);
    Thread sampler=new Thread(()->{while(run.get()){peak.accumulateAndGet(used(),Math::max);try{Thread.sleep(1);}catch(Exception ignored){}}});sampler.setDaemon(true);sampler.start();phase("fixture_baseline");
    try{
      try(OutputStream output=Files.newOutputStream(backup,StandardOpenOption.CREATE_NEW)){
        LearningStreamingCipher.Writer writer=LearningStreamingCipher.encrypt(output,"synthetic-profile-password".toCharArray());
        try{LearningStreamingArchive.write(writer,input[0],input[1],input[2],uri->{int index=Integer.parseInt(uri.substring(uri.indexOf(':')+1)),size=count==2?(index==0?total*2/3:total-total*2/3):total/count;
          return new InputStream(){int left=size;Random random=new Random(index+13);
            public int read(){if(left--<=0)return -1;return random.nextInt(256);}
            public int read(byte[] bytes,int offset,int length){if(length==0)return 0;if(left==0)return -1;int n=Math.min(length,left);byte[] bounded=new byte[n];random.nextBytes(bounded);System.arraycopy(bounded,0,bytes,offset,n);left-=n;return n;}};
        });writer.finish();}finally{writer.abort();}
      }phase("stream_export_complete");
      try(InputStream source=Files.newInputStream(backup);OutputStream output=Files.newOutputStream(plain,StandardOpenOption.CREATE_NEW)){LearningStreamingCipher.decrypt(source,output,"synthetic-profile-password".toCharArray());}phase("final_authenticated_quarantine");
      LearningStreamingArchive.Opened opened;try(InputStream source=Files.newInputStream(plain)){opened=LearningStreamingArchive.open(source,input[2]);}phase("all_archive_hashes_validated");
      for(LearningStreamingArchive.Audio audio:opened.audio){Path destination=root.resolve(audio.id+".m4a");LearningStreamingAudioStage.materialize(new LearningStreamingAudioStage.Storage(){
        public boolean exists(){return Files.exists(destination);}
        public String digest()throws Exception{try(InputStream source=Files.newInputStream(destination)){return LearningStreamingArchive.digest(source,audio.size);}}
        public String identity()throws Exception{return String.valueOf(Files.readAttributes(destination,java.nio.file.attribute.BasicFileAttributes.class).fileKey());}
        public void publish()throws Exception{try(InputStream source=LearningStreamingArchive.slice(Files.newInputStream(plain),audio);OutputStream output=Files.newOutputStream(destination,StandardOpenOption.CREATE_NEW)){byte[] buffer=new byte[LearningStreamingCipher.CHUNK];int n;while((n=source.read(buffer))>=0)output.write(buffer,0,n);}}
        public void complete(String identity){}
      },audio.sha256,null);}phase("all_audio_stream_staged");
      long uninterruptedPeak=peak.get();System.gc();Thread.sleep(100);long retained=ManagementFactory.getMemoryMXBean().getHeapMemoryUsage().getUsed();java.lang.ref.Reference.reachabilityFence(input);java.lang.ref.Reference.reachabilityFence(opened);
      run.set(false);sampler.join();JSONObject result=new JSONObject().put("format","streaming_v2").put("runtime","local JVM, not Android/Flip5; JS bridge/SQLite not measured here").put("audioCount",count).put("audioBytes",total).put("logicalJsonBytes",4*1024*1024).put("ciphertextBytes",Files.size(backup)).put("plaintextBytes",Files.size(plain)).put("chunkBytes",LearningStreamingCipher.CHUNK).put("fixtureBaselineUsedHeapBytes",baseline).put("uninterruptedSampledPeakUsedHeapBytes",uninterruptedPeak).put("sampledPeakDeltaFromFixtureBytes",uninterruptedPeak-baseline).put("postGcRetainedUsedBytes",retained).put("postGcRetainedDeltaFromFixtureBytes",retained-baseline).put("heapMaxBytes",runtime.maxMemory()).put("gcInsideTransfer",false).put("phases",phases).put("passed",true);
      System.out.write(result.toString().getBytes(StandardCharsets.UTF_8));
    }finally{run.set(false);try(java.util.stream.Stream<Path> files=Files.walk(root)){for(Path file:(Iterable<Path>)files.sorted(Comparator.reverseOrder())::iterator)Files.delete(file);}}
  }
}
