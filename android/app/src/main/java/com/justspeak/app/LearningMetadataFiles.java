package com.justspeak.app;

import java.io.File;
import java.util.ArrayDeque;
import java.util.HashSet;
import java.util.Set;
import java.util.EnumMap;

/** Shared numeric inventory policy. Backend supplies lstat/list only, never file bytes. */
public final class LearningMetadataFiles {
  public enum Reason { ASSET_MISSING, URI_MISSING, URI_INVALID, PATH_TRAVERSAL, OUTSIDE_ALLOWED_ROOT, DUPLICATE_REFERENCE, ROOT_INVALID, OWNER_MISMATCH, SYMBOLIC_LINK, NOT_REGULAR, HARD_LINK, CANONICAL_MISMATCH }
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
    public final EnumMap<Reason,Long> reasons=new EnumMap<>(Reason.class);
    public void reject(Reason reason) {unsafe++;reasons.put(reason,reasons.getOrDefault(reason,0L)+1);}
  }
  private final Backend backend;
  private final long uid;
  private final File[] roots;
  public LearningMetadataFiles(Backend backend,long uid,File[] roots) { this.backend=backend;this.uid=uid;this.roots=roots.clone(); }
  private Reason unsafe(File file,File root) throws Exception {
    for(File current=file;current!=null&&!current.equals(root.getParentFile());current=current.getParentFile()) {
      Stat s=backend.stat(current);
      if(s==null) return Reason.ROOT_INVALID;
      if(s.uid!=uid) return Reason.OWNER_MISMATCH;
      if(s.symlink) return Reason.SYMBOLIC_LINK;
    }
    return backend.canonical(file).equals(file.getAbsoluteFile())?null:Reason.CANONICAL_MISMATCH;
  }
  private void add(File file,File root,Totals result,Set<String> seen) throws Exception {
    if(!seen.add(file.getPath())) {result.reject(Reason.DUPLICATE_REFERENCE);return;}
    Stat s=backend.stat(file);
    if(s==null) {result.missing++;return;}
    Reason reason=unsafe(file,root);
    if(reason==null&&!s.regular) reason=Reason.NOT_REGULAR;
    if(reason==null&&s.links!=1) reason=Reason.HARD_LINK;
    if(reason==null&&s.size<0) reason=Reason.NOT_REGULAR;
    if(reason!=null) {result.reject(reason);return;}
    result.files++;result.totalBytes=Math.addExact(result.totalBytes,s.size);result.maxFileBytes=Math.max(result.maxFileBytes,s.size);
    if(result.totalBytes>9007199254740991L) throw new InventoryLimit();
  }
  public Totals referenced(Iterable<File> files) throws Exception {
    Totals result=new Totals();Set<String> seen=new HashSet<>();int count=0;
    for(File file:files) {
      if(++count>20000) throw new InventoryLimit();
      File root=null;
      if(file!=null) for(File candidate:roots) if(file.getPath().startsWith(candidate.getPath()+File.separator)) {root=candidate;break;}
      if(root==null) {result.reject(Reason.OUTSIDE_ALLOWED_ROOT);continue;}
      if(file.getPath().contains(File.separator+".."+File.separator)||file.getPath().contains(File.separator+"."+File.separator)) {result.reject(Reason.PATH_TRAVERSAL);continue;}
      add(file,root,result,seen);
    }
    return result;
  }
  public Totals referencedResolved(Iterable<LearningMetadataReferencePaths.Result> input) throws Exception {
    java.util.ArrayList<File> accepted=new java.util.ArrayList<>();Totals rejected=new Totals();int count=0;
    for(LearningMetadataReferencePaths.Result result:input) {
      if(++count>20000) throw new InventoryLimit();
      if(result.reason!=null) rejected.reject(result.reason);else accepted.add(result.file);
    }
    Totals value=referenced(accepted);value.unsafe+=rejected.unsafe;
    for(Reason reason:Reason.values()) if(rejected.reasons.containsKey(reason))
      value.reasons.put(reason,value.reasons.getOrDefault(reason,0L)+rejected.reasons.get(reason));
    return value;
  }
  public Totals stored() throws Exception {
    Totals result=new Totals();Set<String> seen=new HashSet<>();int visited=0;
    for(File root:roots) {
      Stat rootStat=backend.stat(root);
      if(rootStat==null) continue;
      Reason rootReason=unsafe(root,root);
      if(!rootStat.directory||rootReason!=null) {result.reject(rootReason==null?Reason.ROOT_INVALID:rootReason);continue;}
      ArrayDeque<File> queue=new ArrayDeque<>();queue.add(root);
      while(!queue.isEmpty()) {
        File file=queue.removeFirst();
        if(++visited>20000) throw new InventoryLimit();
        Stat s=backend.stat(file);
        if(s==null) {result.missing++;continue;}
        Reason reason=unsafe(file,root);if(reason!=null) {result.reject(reason);continue;}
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
