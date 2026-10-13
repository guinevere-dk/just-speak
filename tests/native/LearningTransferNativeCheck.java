package com.justspeak.app;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Comparator;
import java.util.UUID;

/** Synthetic JVM tests of the actual cipher and staging state machine.
 * Android SAF, Os no-follow operations, Firebase and directory fsync are not
 * replaced by these checks and still need approved device QA. */
public final class LearningTransferNativeCheck {
  static int cipher = 0, stage = 0;
  interface Action { void run() throws Exception; }
  static void yes(boolean value) { if (!value) throw new AssertionError(); }
  static void rejects(Action action) throws Exception {
    try { action.run(); throw new AssertionError("expected rejection"); }
    catch (AssertionError e) { throw e; }
    catch (Exception expected) { }
  }
  static final class Disk implements LearningTransferAudioStage.Storage {
    final Path root, asset, journal;
    boolean interruptBeforePublish, interruptAfterPublish, interruptCheckpoint;
    int publications;
    Disk(Path root) { this.root=root; asset=root.resolve("synthetic.m4a"); journal=root.resolve("identity.txt"); }
    public boolean exists() { return Files.exists(asset); }
    public byte[] read() throws Exception { return Files.readAllBytes(asset); }
    public String identity() throws Exception { return String.valueOf(Files.readAttributes(asset,java.nio.file.attribute.BasicFileAttributes.class).fileKey()); }
    public void publish(byte[] bytes) throws Exception {
      Path pending=root.resolve(UUID.randomUUID()+".pending");
      if (interruptBeforePublish) { Files.write(pending,new byte[]{1}); throw new Exception("synthetic partial temporary write"); }
      Files.write(pending,bytes); Files.move(pending,asset,StandardCopyOption.ATOMIC_MOVE); publications++;
      if (interruptAfterPublish) throw new Exception("synthetic process death before journal completion");
    }
    public void complete(String identity) throws Exception {
      if (interruptCheckpoint) throw new Exception("synthetic checkpoint failure");
      Files.writeString(journal,identity);
    }
    String completed() throws Exception { return Files.exists(journal)?Files.readString(journal):null; }
  }
  public static void main(String[] args) throws Exception {
    char[] password="synthetic-file-password".toCharArray();
    byte[] plain="{\"notes\":[\"합성 답변과 단어 😀\"],\"owner\":\"synthetic-only\"}".getBytes(StandardCharsets.UTF_8);
    byte[] file=LearningArchiveCipher.encrypt(plain,password);
    yes(Arrays.equals(plain,LearningArchiveCipher.decrypt(file,password))); cipher++;
    yes(!Arrays.equals(file,LearningArchiveCipher.encrypt(plain,password))); cipher++;
    rejects(()->LearningArchiveCipher.decrypt(file,"different-password".toCharArray())); cipher++;
    byte[] corrupt=file.clone(); corrupt[corrupt.length-1]^=1; rejects(()->LearningArchiveCipher.decrypt(corrupt,password)); cipher++;
    byte[] header=file.clone(); header[7]^=1; rejects(()->LearningArchiveCipher.decrypt(header,password)); cipher++;
    rejects(()->LearningArchiveCipher.decrypt(Arrays.copyOf(file,file.length-2),password)); cipher++;
    rejects(()->LearningArchiveCipher.encrypt(plain,"short".toCharArray())); cipher++;
    rejects(()->LearningArchiveCipher.encrypt(new byte[LearningArchiveCipher.MAX_BYTES+1],password)); cipher++;
    yes(!new String(file,StandardCharsets.ISO_8859_1).contains("synthetic-only")); cipher++;
    Path temporary=Files.createTempDirectory("verory-transfer-synthetic-");
    try {
      byte[] audio="synthetic audio, never a personal recording".getBytes(StandardCharsets.UTF_8);
      Disk partial=new Disk(Files.createDirectory(temporary.resolve("partial"))); partial.interruptBeforePublish=true;
      rejects(()->LearningTransferAudioStage.materialize(partial,audio,null)); yes(!partial.exists());
      Disk resumed=new Disk(partial.root); LearningTransferAudioStage.materialize(resumed,audio,null);
      yes(Arrays.equals(resumed.read(),audio)); yes(resumed.publications==1); stage++;
      Disk published=new Disk(Files.createDirectory(temporary.resolve("published"))); published.interruptAfterPublish=true;
      rejects(()->LearningTransferAudioStage.materialize(published,audio,null)); String original=published.identity();
      Disk restarted=new Disk(published.root); LearningTransferAudioStage.materialize(restarted,audio,null);
      yes(restarted.publications==0); yes(original.equals(restarted.completed())); stage++;
      Disk checkpoint=new Disk(Files.createDirectory(temporary.resolve("checkpoint"))); checkpoint.interruptCheckpoint=true;
      rejects(()->LearningTransferAudioStage.materialize(checkpoint,audio,null));
      Disk retry=new Disk(checkpoint.root); LearningTransferAudioStage.materialize(retry,audio,null);
      yes(retry.publications==0); stage++;
      String identity=restarted.completed(); LearningTransferAudioStage.materialize(restarted,audio,identity);
      yes(restarted.publications==0); stage++;
      Files.write(restarted.asset,new byte[]{2}); rejects(()->LearningTransferAudioStage.materialize(restarted,audio,identity)); stage++;
      rejects(()->LearningTransferAudioStage.materialize(resumed,audio,"foreign-inode")); stage++;
      Disk missing=new Disk(Files.createDirectory(temporary.resolve("missing")));
      rejects(()->LearningTransferAudioStage.materialize(missing,audio,"completed-but-missing")); yes(!missing.exists()); stage++;
    } finally {
      try (java.util.stream.Stream<Path> paths=Files.walk(temporary)) {
        for(Path path:paths.sorted(Comparator.reverseOrder()).toList()) Files.delete(path);
      }
      Arrays.fill(password,'\0'); Arrays.fill(plain,(byte)0);
    }
    System.out.println("NATIVE_ARCHIVE_CIPHER_CHECKS_PASS="+cipher);
    System.out.println("NATIVE_AUDIO_STAGE_CHECKS_PASS="+stage);
  }
}
