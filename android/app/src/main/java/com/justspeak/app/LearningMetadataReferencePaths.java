package com.justspeak.app;
import java.io.File;

/** Only the actual current Context's files base and its proven canonical base.
 * No package-name guess, other-user alias, cache/root search or registry access. */
public final class LearningMetadataReferencePaths {
  public interface Canonical { File resolve(File file) throws Exception; }
  public static final class Result {
    public final File file;
    public final LearningMetadataFiles.Reason reason;
    private Result(File file,LearningMetadataFiles.Reason reason) {this.file=file;this.reason=reason;}
  }
  private final File declared,canonical;
  public LearningMetadataReferencePaths(File declared,File canonical,Canonical resolver) throws Exception {
    this.declared=declared.getAbsoluteFile();this.canonical=canonical.getAbsoluteFile();
    if(!resolver.resolve(this.declared).equals(this.canonical)||!resolver.resolve(this.canonical).equals(this.canonical))
      throw new IllegalStateException("METADATA_UNAVAILABLE");
  }
  public Result resolve(String decodedPath) {
    if(decodedPath==null||decodedPath.indexOf('\0')>=0) return rejected(LearningMetadataFiles.Reason.URI_INVALID);
    // Inspect the decoded spelling before File can collapse any separator segments.
    for(String part:decodedPath.replace('\\','/').split("/",-1))
      if(part.equals(".")||part.equals("..")) return rejected(LearningMetadataFiles.Reason.PATH_TRAVERSAL);
    File original=new File(decodedPath);
    if(!original.isAbsolute()) return rejected(LearningMetadataFiles.Reason.URI_INVALID);
    String value=original.getPath();String suffix;
    if(value.startsWith(canonical.getPath()+File.separator)) suffix=value.substring(canonical.getPath().length()+1);
    else if(value.startsWith(declared.getPath()+File.separator)) suffix=value.substring(declared.getPath().length()+1);
    else return rejected(LearningMetadataFiles.Reason.OUTSIDE_ALLOWED_ROOT);
    File mapped=new File(canonical,suffix);
    boolean allowed=false;
    for(String directory:new String[]{"Audio","just_speak_recordings"})
      if(mapped.getPath().startsWith(new File(canonical,directory).getPath()+File.separator)) allowed=true;
    return allowed?new Result(mapped,null):rejected(LearningMetadataFiles.Reason.OUTSIDE_ALLOWED_ROOT);
  }
  public static Result rejected(LearningMetadataFiles.Reason reason) {return new Result(null,reason);}
}
