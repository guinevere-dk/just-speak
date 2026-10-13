package com.justspeak.app;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Random;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;
import org.json.JSONArray;

/** Boundary stress, not a proof of maximum heap over every JSON shape and not
 * an ART/Flip5 benchmark. Production codec/cipher execute on the local JVM. */
public final class LearningTransferMemoryCheck {
  public static void main(String[] args)throws Exception{
    int count=Integer.parseInt(args[1]);JSONObject data=new JSONObject(Files.readString(Path.of(args[0]),StandardCharsets.UTF_8));
    JSONArray previous=data.getJSONObject("rows").getJSONArray("audio_assets"),metadata=new JSONArray(),entries=new JSONArray();
    String first="memory_0",old=previous.getJSONObject(0).getString("id");
    for(int i=0;i<count;i++){
      String id="memory_"+i;int size=count==2?(i==0?8:4)*1024*1024:LearningTransferArchiveCodec.MAX_TOTAL_AUDIO/count;
      JSONObject row=new JSONObject(previous.getJSONObject(0).toString());row.put("id",id).put("file_uri","AUDIO:"+id).put("relative_path","AUDIO:"+id).put("file_size_bytes",size);
      metadata.put(row);entries.put(new JSONObject().put("id",id).put("fileUri","synthetic:"+id).put("size",size));
    }
    data.getJSONObject("rows").put("audio_assets",metadata);
    for(java.util.Iterator<String> keys=data.getJSONObject("rows").keys();keys.hasNext();){JSONArray rows=data.getJSONObject("rows").getJSONArray(keys.next());
      for(int i=0;i<rows.length();i++)if(rows.getJSONObject(i).optString("audio_asset_id").equals(old))rows.getJSONObject(i).put("audio_asset_id",first);}
    JSONObject story=data.getJSONObject("rows").getJSONArray("initial_stories").getJSONObject(0);story.put("story_text","");
    int room=4*1024*1024-data.toString().getBytes(StandardCharsets.UTF_8).length;story.put("story_text","a".repeat(room));
    String text=data.toString(),assetText=entries.toString(),owner=data.getString("owner");
    if(text.getBytes(StandardCharsets.UTF_8).length!=4*1024*1024)throw new AssertionError("JSON boundary");
    AtomicLong peak=new AtomicLong();AtomicBoolean running=new AtomicBoolean(true);Runtime runtime=Runtime.getRuntime();
    long baseline=runtime.totalMemory()-runtime.freeMemory();
    Thread sample=new Thread(()->{while(running.get()){peak.accumulateAndGet(runtime.totalMemory()-runtime.freeMemory(),Math::max);try{Thread.sleep(1);}catch(Exception ignored){}}});sample.setDaemon(true);sample.start();
    long started=System.nanoTime();byte[] plain=LearningTransferArchiveCodec.create(text,assetText,owner,(uri,max)->{
      int index=Integer.parseInt(uri.substring(uri.indexOf('_')+1)),size=metadata.getJSONObject(index).getInt("file_size_bytes");byte[] audio=new byte[size];new Random(index+13).nextBytes(audio);return audio;
    });
    int exported=plain.length;
    // Exercise the largest accepted authenticated plaintext as well: trailing
    // JSON whitespace is valid v1 input although our exporter does not add it.
    byte[] padded=Arrays.copyOf(plain,LearningArchiveCipher.MAX_BYTES);Arrays.fill(padded,plain.length,padded.length,(byte)' ');plain=null;
    char[] password="synthetic-memory-only-password".toCharArray();byte[] encrypted=LearningArchiveCipher.encrypt(padded,password);padded=null;
    byte[] decoded=LearningArchiveCipher.decrypt(encrypted,password);JSONObject opened=LearningTransferArchiveCodec.open(decoded,owner);
    LearningTransferArchiveCodec.validate(opened,owner);
    for(int i=0;i<count;i++)if(LearningTransferArchiveCodec.audio(opened,"memory_"+i).length!=metadata.getJSONObject(i).getInt("file_size_bytes"))throw new AssertionError();
    peak.accumulateAndGet(runtime.totalMemory()-runtime.freeMemory(),Math::max);running.set(false);sample.join();
    JSONObject result=new JSONObject().put("passed",true).put("runtime","local JVM; not Android/Flip5").put("audioCount",count).put("audioBytes",12*1024*1024).put("logicalJsonBytes",4*1024*1024).put("exportedFrameBytes",exported).put("authenticatedPlaintextBytes",decoded.length).put("ciphertextBytes",encrypted.length).put("heapMaxBytes",runtime.maxMemory()).put("baselineUsedHeapBytes",baseline).put("sampledPeakUsedHeapBytes",peak.get()).put("samplingIntervalMs",1).put("elapsedMs",(System.nanoTime()-started)/1000000);
    Arrays.fill(password,'\0');System.out.write(result.toString().getBytes(StandardCharsets.UTF_8));
  }
}
