package com.justspeak.app;
import java.util.Arrays;

/** A reserved destination is journaled before entry. Atomic publication keeps
 * partial writes out of the final path; restart after publication reuses bytes.
 * Android supplies contained, no-follow, single-link file operations. */
public final class LearningTransferAudioStage {
  public interface Storage {
    boolean exists() throws Exception;
    byte[] read() throws Exception;
    String identity() throws Exception;
    void publish(byte[] content) throws Exception;
    void complete(String identity) throws Exception;
  }
  public static void materialize(Storage storage, byte[] content, String completedIdentity) throws Exception {
    if (completedIdentity != null && !storage.exists()) throw new Exception("TRANSFER_INVALID");
    if (!storage.exists()) storage.publish(content);
    if (!Arrays.equals(storage.read(), content)) throw new Exception("TRANSFER_INVALID");
    String identity = storage.identity();
    if (identity == null || identity.isEmpty() || completedIdentity != null && !completedIdentity.equals(identity))
      throw new Exception("TRANSFER_INVALID");
    if (completedIdentity == null) storage.complete(identity);
  }
}
