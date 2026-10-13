package com.justspeak.app;
import java.io.File;
import java.nio.file.*;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
public final class LearningTransferScratchCheck {
  static Path root; static int passed;
  static String name(){return "io-"+UUID.randomUUID()+".pending";}
  static void check(boolean good){if(!good)throw new AssertionError("SCRATCH_CHECK_FAILED");passed++;}
  static LearningTransferScratch.Checks files=new LearningTransferScratch.Checks(){
    public void validate(File file){try{if(!Files.isRegularFile(file.toPath(),LinkOption.NOFOLLOW_LINKS)||Files.isSymbolicLink(file.toPath())||!file.getCanonicalFile().equals(file))throw new IllegalStateException();}catch(Exception e){throw new IllegalStateException("FIXTURE_INVALID");}}
    public boolean delete(File file){return file.delete();}
  };
  static void denied(Runnable action){try{action.run();throw new AssertionError("NOT_DENIED");}catch(IllegalStateException expected){passed++;}}
  public static void main(String[] args)throws Exception{
    root=Files.createTempDirectory("verory-scratch-check-");try{
      Path a=Files.createDirectory(root.resolve("owner-a")),b=Files.createDirectory(root.resolve("owner-b")),audio=Files.createDirectory(root.resolve("Audio"));
      Path original=audio.resolve("original.m4a");Files.writeString(original,"synthetic-original");Path other=b.resolve(name());Files.writeString(other,"synthetic-other-owner");
      Path stale=a.resolve(name());Files.writeString(stale,"synthetic-partial-after-process-death");
      check(LearningTransferScratch.sweep(a.toFile(),files,()->{})==1);check(!Files.exists(stale));check(Files.readString(original).equals("synthetic-original"));check(Files.readString(other).equals("synthetic-other-owner"));
      Path valid=a.resolve(name()),unknown=a.resolve("must-preserve.user-record");Files.writeString(valid,"synthetic");Files.writeString(unknown,"do-not-touch");denied(()->LearningTransferScratch.sweep(a.toFile(),files,()->{}));check(Files.exists(valid)&&Files.exists(unknown));Files.delete(unknown);
      AtomicInteger guards=new AtomicInteger();denied(()->LearningTransferScratch.sweep(a.toFile(),files,()->{if(guards.incrementAndGet()==3)throw new IllegalStateException("OWNER_CHANGED");}));check(Files.exists(valid));Files.delete(valid);
      for(int n=0;n<257;n++)Files.writeString(a.resolve(name()),"synthetic");denied(()->LearningTransferScratch.sweep(a.toFile(),files,()->{}));check(a.toFile().listFiles().length==257);
      for(File f:a.toFile().listFiles())Files.delete(f.toPath());Path refusal=a.resolve(name());Files.writeString(refusal,"synthetic");
      denied(()->LearningTransferScratch.sweep(a.toFile(),new LearningTransferScratch.Checks(){public void validate(File f){files.validate(f);}public boolean delete(File f){return false;}},()->{}));check(Files.exists(refusal));
      System.out.println("{\"passed\":"+passed+",\"actualAndroidProcessKill\":false}");
    }finally{try(java.util.stream.Stream<Path> paths=Files.walk(root)){paths.sorted(java.util.Comparator.reverseOrder()).forEach(p->{try{Files.deleteIfExists(p);}catch(Exception e){throw new RuntimeException(e);}});}}
  }
}
