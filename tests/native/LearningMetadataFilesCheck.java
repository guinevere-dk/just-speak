package com.justspeak.app;
import java.io.File;
import java.util.*;

/** Synthetic stat/list backend, never reads device files or audio bytes. */
public final class LearningMetadataFilesCheck {
  static final long UID=100;
  static final File ROOT=new File("/synthetic/Audio").getAbsoluteFile();
  static class Backend implements LearningMetadataFiles.Backend {
    final Map<String,LearningMetadataFiles.Stat> files=new HashMap<>();
    final Map<String,File[]> children=new HashMap<>();
    String denied;
    Backend(){files.put(ROOT.getPath(),LearningMetadataFilesCheck.stat(true,false,false,UID,1,0));}
    public LearningMetadataFiles.Stat stat(File f) throws Exception {if(f.getPath().equals(denied))throw new java.io.IOException("synthetic EACCES");return files.get(f.getPath());}
    public File[] list(File f){return children.getOrDefault(f.getPath(),new File[0]);}
    public File canonical(File f){return f;}
    File add(String name,long size,long links,long uid,boolean symlink){File f=new File(ROOT,name);files.put(f.getPath(),LearningMetadataFilesCheck.stat(false,true,symlink,uid,links,size));return f;}
  }
  static LearningMetadataFiles.Stat stat(boolean d,boolean r,boolean s,long u,long l,long n){return new LearningMetadataFiles.Stat(d,r,s,u,l,n);}
  static void check(boolean v){if(!v)throw new AssertionError();}
  public static void main(String[] args) throws Exception {
    Backend b=new Backend();File a=b.add("a.m4a",1024,1,UID,false),c=b.add("c.m4a",2048,1,UID,false);
    LearningMetadataFiles policy=new LearningMetadataFiles(b,UID,new File[]{ROOT});
    LearningMetadataFiles.Totals n=policy.referenced(Arrays.asList(a,c));check(n.files==2&&n.totalBytes==3072&&n.maxFileBytes==2048);System.out.println("sum_max PASS");
    n=policy.referenced(Arrays.asList(a,a,new File(ROOT,"missing"),null,new File("/foreign/secret")));check(n.files==1&&n.missing==1&&n.unsafe==3);System.out.println("duplicate_missing_foreign PASS");
    File link=b.add("link",1,1,UID,true),hard=b.add("hard",1,2,UID,false),owner=b.add("owner",1,1,UID+1,false);
    n=policy.referenced(Arrays.asList(link,hard,owner));check(n.files==0&&n.unsafe==3);System.out.println("symlink_hardlink_owner PASS");
    b.denied=a.getPath();try{policy.referenced(Arrays.asList(a));throw new AssertionError();}catch(java.io.IOException expected){}b.denied=null;System.out.println("permission_is_not_zero PASS");
    b.children.put(ROOT.getPath(),new File[]{a,c,link,hard,owner});n=policy.stored();check(n.files==2&&n.totalBytes==3072&&n.unsafe==3);System.out.println("stored_orphans PASS");
    b.children.put(ROOT.getPath(),new File[]{new File("/foreign/outside")});try{policy.stored();throw new AssertionError();}catch(IllegalStateException expected){}System.out.println("directory_escape PASS");
    b.children.put(ROOT.getPath(),new File[20001]);try{policy.stored();throw new AssertionError();}catch(IllegalStateException expected){}System.out.println("bounded_inventory PASS");
    File huge=b.add("huge",9007199254740991L,1,UID,false);try{policy.referenced(Arrays.asList(huge,a));throw new AssertionError();}catch(IllegalStateException expected){}System.out.println("safe_integer_overflow PASS");
    b.files.put(ROOT.getPath(),stat(false,true,false,UID,1,1024));n=policy.stored();check(n.files==0&&n.unsafe==1);System.out.println("root_must_be_directory PASS");
  }
}
