package com.justspeak.app;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.lang.management.ManagementFactory;
import java.lang.management.MemoryUsage;
import java.util.*;
import java.util.concurrent.atomic.*;
import org.json.*;

/** Legacy v1 attribution. Checkpoints use explicit GC solely to distinguish
 * reachable state from uncollected temporary allocations, never as an app fix. */
public final class LearningTransferMemoryProfile {
  static final JSONArray phases=new JSONArray();static final AtomicLong peak=new AtomicLong();
  static final Runtime runtime=Runtime.getRuntime();static long baseline;
  static long used(){return runtime.totalMemory()-runtime.freeMemory();}
  static void checkpoint(String name,Object keep)throws Exception{
    long before=used();System.gc();Thread.sleep(100);
    MemoryUsage heap=ManagementFactory.getMemoryMXBean().getHeapMemoryUsage();
    phases.put(new JSONObject().put("phase",name).put("sampledUsedPeakBytes",peak.get()).put("usedBeforeGcBytes",before)
      .put("postGcUsedBytes",heap.getUsed()).put("postGcDeltaFromFixtureBytes",heap.getUsed()-baseline)
      .put("committedHeapBytes",heap.getCommitted()).put("maxHeapBytes",heap.getMax()));
    java.lang.ref.Reference.reachabilityFence(keep);peak.set(used());
  }
  static String[] fixture(String path,int count)throws Exception{
    JSONObject data=new JSONObject(Files.readString(Path.of(path),StandardCharsets.UTF_8));JSONArray old=data.getJSONObject("rows").getJSONArray("audio_assets"),rows=new JSONArray(),entries=new JSONArray();
    for(int i=0;i<count;i++){int size=count==2?(i==0?8:4)*1024*1024:12*1024*1024/count;
      JSONObject row=new JSONObject(old.getJSONObject(0).toString()).put("id","memory_"+i).put("file_uri","AUDIO:memory_"+i).put("relative_path","AUDIO:memory_"+i).put("file_size_bytes",size);
      rows.put(row);entries.put(new JSONObject().put("id","memory_"+i).put("fileUri","synthetic:"+i).put("size",size));}
    Set<String> originalIds=new HashSet<>();for(int i=0;i<old.length();i++)originalIds.add(old.getJSONObject(i).getString("id"));
    data.getJSONObject("rows").put("audio_assets",rows);
    for(Iterator<String> keys=data.getJSONObject("rows").keys();keys.hasNext();){JSONArray records=data.getJSONObject("rows").getJSONArray(keys.next());for(int i=0;i<records.length();i++){JSONObject row=records.getJSONObject(i);if(originalIds.contains(row.optString("audio_asset_id")))row.put("audio_asset_id","memory_0");}}
    JSONObject story=data.getJSONObject("rows").getJSONArray("initial_stories").getJSONObject(0);story.put("story_text","");story.put("story_text","a".repeat(4*1024*1024-data.toString().getBytes(StandardCharsets.UTF_8).length));
    return new String[]{data.toString(),entries.toString(),data.getString("owner")};
  }
  public static void main(String[] args)throws Exception{
    int count=Integer.parseInt(args[1]);String[] input=fixture(args[0],count);
    LearningArchiveCipher.decrypt(LearningArchiveCipher.encrypt(new byte[]{1},"synthetic-profile-password".toCharArray()),"synthetic-profile-password".toCharArray());
    System.gc();Thread.sleep(100);baseline=ManagementFactory.getMemoryMXBean().getHeapMemoryUsage().getUsed();peak.set(used());
    AtomicBoolean run=new AtomicBoolean(true);Thread sampler=new Thread(()->{while(run.get()){peak.accumulateAndGet(used(),Math::max);try{Thread.sleep(1);}catch(Exception ignored){}}});sampler.setDaemon(true);sampler.start();
    phases.put(new JSONObject().put("phase","fixture_baseline_after_warmup_gc").put("usedBytes",baseline).put("committedHeapBytes",runtime.totalMemory()).put("maxHeapBytes",runtime.maxMemory()));
    byte[] plain=LearningTransferArchiveCodec.create(input[0],input[1],input[2],(uri,max)->{int i=Integer.parseInt(uri.substring(uri.indexOf(':')+1));int n=count==2?(i==0?8:4)*1024*1024:12*1024*1024/count;byte[] bytes=new byte[n];new Random(i+13).nextBytes(bytes);return bytes;});
    checkpoint("export_frame_created",plain);
    byte[] encrypted=LearningArchiveCipher.encrypt(plain,"synthetic-profile-password".toCharArray());Arrays.fill(plain,(byte)0);plain=null;checkpoint("encrypted_pending_picker_plain_released",encrypted);
    byte[] decoded=LearningArchiveCipher.decrypt(encrypted,"synthetic-profile-password".toCharArray());encrypted=null;checkpoint("decrypted_before_parse",decoded);
    JSONObject opened=LearningTransferArchiveCodec.open(decoded,input[2]);Arrays.fill(decoded,(byte)0);decoded=null;checkpoint("opened_base64_frame_plain_released",opened);
    LearningTransferArchiveCodec.validate(opened,input[2]);checkpoint("materialize_prevalidation",opened);
    byte[] one=LearningTransferArchiveCodec.audio(opened,"memory_0");checkpoint("one_audio_decoded",new Object[]{opened,one});one=null;
    java.lang.ref.Reference.reachabilityFence(input);java.lang.ref.Reference.reachabilityFence(opened);run.set(false);sampler.join();
    JSONObject result=new JSONObject().put("format","legacy_v1").put("audioCount",count).put("audioBytes",12*1024*1024).put("logicalJsonBytes",4*1024*1024)
      .put("metric","sampled used heap and explicit-GC retained checkpoints; neither RSS nor reserved heap; excludes JS/Android bridge")
      .put("runtime",System.getProperty("java.runtime.version")).put("vm",System.getProperty("java.vm.name")).put("fixtureBaselineUsedBytes",baseline).put("phases",phases);
    System.out.write(result.toString().getBytes(StandardCharsets.UTF_8));
  }
}
