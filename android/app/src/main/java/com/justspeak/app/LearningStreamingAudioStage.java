package com.justspeak.app;

/** Streaming counterpart of the original production stage state machine. */
public final class LearningStreamingAudioStage {
  public interface Storage {
    boolean exists()throws Exception;
    String digest()throws Exception;
    String identity()throws Exception;
    void publish()throws Exception;
    void complete(String identity)throws Exception;
  }
  public static void materialize(Storage storage,String expected,String recorded)throws Exception{
    if(!storage.exists()){if(recorded!=null)throw new Exception("TRANSFER_INVALID");storage.publish();}
    String before=storage.identity();if(recorded!=null&&!recorded.equals(before))throw new Exception("TRANSFER_INVALID");
    if(!expected.equals(storage.digest())||!before.equals(storage.identity()))throw new Exception("TRANSFER_INVALID");
    if(recorded==null)storage.complete(before);
  }
}
