package com.justspeak.app;

import java.io.File;
import java.util.ArrayDeque;
import java.util.HashSet;
import java.util.Set;

/** Shared numeric inventory policy. Backend supplies lstat/list only, never file bytes. */
public final class LearningMetadataFiles {
  public static final class InventoryLimit extends IllegalStateException {
    public InventoryLimit() {super("METADATA_UNAVAILABLE");}
  }
  public static final class Stat {
    public final boolean directory, regular, symlink;
    public final long uid, links, size;
    public Stat(boolean directory, boolean regular, boolean symlink,long uid,long links,long size) {
      this.directory=directory;this.regular=regular;this.symlink=symlink;this.uid=uid;this.links=links;this.size=size;
    }
  }
  public interface Backend {
    // null means ENOENT exclusively. Permission/I/O errors must throw.
    Stat stat(File file) throws Exception;
    File[] list(File directory) throws Exception;
    File canonical(File file) throws Exception;
  }
  public static final class Totals {
    public long files,totalBytes,maxFileBytes,missing,unsafe;
  }
  private final Backend backend;
  private final long uid;
  private final File[] roots;
  public LearningMetadataFiles(Backend backend,long uid,File[] roots) { this.backend=backend;this.uid=uid;this.roots=roots.clone(); }
  private boolean safe(File file,File root) throws Exception {
    for(File current=file;current!=null&&!current.equals(root.getParentFile());current=current.getParentFile()) {
      Stat s=backend.stat(current);
      if(s==null||s.uid!=uid||s.symlink) return false;
    }
    return backend.canonical(file).equals(file.getAbsoluteFile());
  }
  private void add(File file,File root,Totals result,Set<String> seen) throws Exception {
    if(!seen.add(file.getPath())) {result.unsafe++;return;}
    Stat s=backend.stat(file);
    if(s==null) {result.missing++;return;}
    if(!safe(file,root)||!s.regular||s.links!=1||s.size<0) {result.unsafe++;return;}
    result.files++;result.totalBytes=Math.addExact(result.totalBytes,s.size);result.maxFileBytes=Math.max(result.maxFileBytes,s.size);
    if(result.totalBytes>9007199254740991L) throw new InventoryLimit();
  }
  public Totals referenced(Iterable<File> files) throws Exception {
    Totals result=new Totals();Set<String> seen=new HashSet<>();int count=0;
    for(File file:files) {
      if(++count>20000) throw new InventoryLimit();
      File root=null;
      if(file!=null) for(File candidate:roots) if(file.getPath().startsWith(candidate.getPath()+File.separator)) {root=candidate;break;}
      if(root==null||file.getPath().contains(File.separator+".."+File.separator)||file.getPath().contains(File.separator+"."+File.separator)) {result.unsafe++;continue;}
      add(file,root,result,seen);
    }
    return result;
  }
  public Totals stored() throws Exception {
    Totals result=new Totals();Set<String> seen=new HashSet<>();int visited=0;
    for(File root:roots) {
      Stat rootStat=backend.stat(root);
      if(rootStat==null) continue;
      if(!rootStat.directory||!safe(root,root)) {result.unsafe++;continue;}
      ArrayDeque<File> queue=new ArrayDeque<>();queue.add(root);
      while(!queue.isEmpty()) {
        File file=queue.removeFirst();
        if(++visited>20000) throw new InventoryLimit();
        Stat s=backend.stat(file);
        if(s==null) {result.missing++;continue;}
        if(!safe(file,root)) {result.unsafe++;continue;}
        if(s.directory) {
          File[] children=backend.list(file);
          if(children==null||children.length>20000-visited-queue.size()) throw new InventoryLimit();
          for(File child:children) {
            if(!file.equals(child.getParentFile())) throw new IllegalStateException("METADATA_UNAVAILABLE");
            queue.add(child);
          }
        } else add(file,root,result,seen);
      }
    }
    return result;
  }
}
