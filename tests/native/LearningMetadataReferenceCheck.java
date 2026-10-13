package com.justspeak.app;
import java.io.File;
import java.util.*;
public final class LearningMetadataReferenceCheck {
  static void check(boolean v){if(!v)throw new AssertionError();}
  static File base(String name){return new File("/synthetic-namespace/"+name).getAbsoluteFile();}
  static class Backend implements LearningMetadataFiles.Backend {
    final Map<String,LearningMetadataFiles.Stat> stats=new HashMap<>();final Map<String,File[]> children=new HashMap<>();
    final File canonical,declared,root;File denied;
    Backend(File declared,File canonical){this.declared=declared;this.canonical=canonical;root=new File(canonical,"Audio");stats.put(root.getPath(),new LearningMetadataFiles.Stat(true,false,false,101,1,0));}
    File add(int i){File f=new File(root,"fixture-"+i);stats.put(f.getPath(),new LearningMetadataFiles.Stat(false,true,false,101,1,100));return f;}
    public LearningMetadataFiles.Stat stat(File f) throws Exception {if(f.equals(denied))throw new java.io.IOException("synthetic access refusal");return stats.get(f.getPath());}
    public File[] list(File f){return children.getOrDefault(f.getPath(),new File[0]);}
    public File canonical(File f){if(f.equals(declared))return canonical;return f;}
  }
  static void layout(File declared,File canonical) throws Exception {
    Backend b=new Backend(declared,canonical);List<File> stored=new ArrayList<>(),oldRefs=new ArrayList<>();List<LearningMetadataReferencePaths.Result> corrected=new ArrayList<>();
    LearningMetadataReferencePaths resolver=new LearningMetadataReferencePaths(declared,canonical,b::canonical);
    // Production's former hardcoded, unrelated alias cannot normalize this trusted Context layout.
    File previousExplicitAlias=base("canonical-b");
    for(int i=0;i<30;i++){File target=b.add(i);stored.add(target);if(i<21){File source=new File(new File(declared,"Audio"),target.getName());File old=source.getPath().startsWith(previousExplicitAlias.getPath()+File.separator)?new File(canonical,source.getPath().substring(previousExplicitAlias.getPath().length()+1)):source;oldRefs.add(old);corrected.add(resolver.resolve(source.getPath()));}}
    b.children.put(b.root.getPath(),stored.toArray(new File[0]));LearningMetadataFiles p=new LearningMetadataFiles(b,101,new File[]{b.root});
    LearningMetadataFiles.Totals before=p.referenced(oldRefs),after=p.referencedResolved(corrected),physical=p.stored();
    if(declared.equals(previousExplicitAlias))check(before.files==21&&before.unsafe==0);else check(before.unsafe==21&&before.files==0);
    check(physical.files==30&&physical.unsafe==0);check(after.files==21&&after.unsafe==0&&after.totalBytes==2100&&physical.totalBytes==3000);
    check(after.reasons.values().stream().mapToLong(Long::longValue).sum()==after.unsafe);
  }
  public static void main(String[] args) throws Exception {
    layout(base("declared-a"),base("canonical-b"));layout(base("declared-b"),base("canonical-a"));System.out.println("both_alias_layouts_21_of_30 PASS");
    File declared=base("current-user-context"),canonical=base("current-user-canonical");Backend b=new Backend(declared,canonical);
    LearningMetadataReferencePaths p=new LearningMetadataReferencePaths(declared,canonical,b::canonical);File f=b.add(1);
    check(p.resolve(new File(new File(declared,"Audio"),f.getName()).getPath()).file.equals(f));
    for(File outside:new File[]{base("other-user/Audio/file"),base("other-package/Audio/file"),new File(declared,"cache/Audio/file"),new File(declared,"no_backup/registry"),new File(declared,"not-recordings/file"),new File(declared.getPath()+"-prefix-confusion/Audio/file")})check(p.resolve(outside.getPath()).reason==LearningMetadataFiles.Reason.OUTSIDE_ALLOWED_ROOT);
    System.out.println("other_user_package_cache_registry_denied PASS");
    check(p.resolve(new File(declared,"Audio/../not-recordings/file").getPath()).reason==LearningMetadataFiles.Reason.PATH_TRAVERSAL);check(p.resolve("relative-file").reason==LearningMetadataFiles.Reason.URI_INVALID);check(p.resolve("bad\0path").reason==LearningMetadataFiles.Reason.URI_INVALID);System.out.println("traversal_relative_nul_denied PASS");
    try{new LearningMetadataReferencePaths(declared,canonical,file->base("untrusted-target"));throw new AssertionError();}catch(IllegalStateException expected){}System.out.println("alias_identity_must_be_proven PASS");
    LearningMetadataFiles files=new LearningMetadataFiles(b,101,new File[]{b.root});List<LearningMetadataReferencePaths.Result> input=Arrays.asList(p.resolve(f.getPath()),p.resolve(f.getPath()),LearningMetadataReferencePaths.rejected(LearningMetadataFiles.Reason.ASSET_MISSING),LearningMetadataReferencePaths.rejected(LearningMetadataFiles.Reason.URI_INVALID));
    LearningMetadataFiles.Totals result=files.referencedResolved(input);check(result.files==1&&result.unsafe==3&&result.reasons.get(LearningMetadataFiles.Reason.DUPLICATE_REFERENCE)==1&&result.reasons.get(LearningMetadataFiles.Reason.ASSET_MISSING)==1);System.out.println("fixed_reason_bins_and_duplicate PASS");
    b.denied=f;try{files.referencedResolved(Arrays.asList(p.resolve(f.getPath())));throw new AssertionError();}catch(java.io.IOException expected){}System.out.println("access_refusal_aborts_without_fallback PASS");
  }
}
