package com.justspeak.app;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import org.json.*;

/** Bounded logical JSON plus raw, streamed audio. No Base64 or whole file array.
 * open() may only receive the completely authenticated quarantine plaintext. */
public final class LearningStreamingArchive {
  private static final byte[] MAGIC={86,82,89,84,68,50};
  public interface Source { InputStream open(String uri)throws Exception; }
  public static final class Audio {
    public final String id,mime,sha256;public final int size;public final long offset;
    Audio(String id,String mime,int size,long offset,String hash){this.id=id;this.mime=mime;this.size=size;this.offset=offset;this.sha256=hash;}
  }
  public static final class Opened {
    public final String data,digest;public final List<Audio> audio;
    Opened(String data,String digest,List<Audio> audio){this.data=data;this.digest=digest;this.audio=Collections.unmodifiableList(audio);}
  }
  private static void require(boolean yes)throws IOException{if(!yes)throw new IOException("TRANSFER_INVALID");}
  private static String hex(byte[] bytes){char[] chars=new char[bytes.length*2],alphabet="0123456789abcdef".toCharArray();for(int i=0;i<bytes.length;i++){int b=bytes[i]&255;chars[i*2]=alphabet[b>>>4];chars[i*2+1]=alphabet[b&15];}return new String(chars);}
  private static LinkedHashMap<String,JSONObject> metadata(JSONObject data,String owner)throws Exception{
    require(data.getInt("format")==1&&data.getInt("schema")==8&&data.getString("owner").equals(owner));
    JSONArray rows=data.getJSONObject("rows").getJSONArray("audio_assets");if(rows.length()>1024)throw new IOException("TRANSFER_LIMIT_EXCEEDED");long total=0;
    LinkedHashMap<String,JSONObject> result=new LinkedHashMap<>();
    for(int i=0;i<rows.length();i++){JSONObject row=rows.getJSONObject(i);String id=row.getString("id");long size=row.getLong("file_size_bytes");
      require(id.matches("[A-Za-z0-9_-]{1,128}")&&!result.containsKey(id));LearningTransferArchiveCodec.extension(row.getString("mime_type"));
      require(size>0);if(size>LearningTransferArchiveCodec.MAX_AUDIO)throw new IOException("TRANSFER_LIMIT_EXCEEDED");total+=size;if(total>LearningTransferArchiveCodec.MAX_TOTAL_AUDIO)throw new IOException("TRANSFER_LIMIT_EXCEEDED");result.put(id,row);}
    return result;
  }
  public static void write(OutputStream output,String data,String assets,String owner,Source source)throws Exception{
    byte[] json=data.getBytes(StandardCharsets.UTF_8);if(json.length>4*1024*1024)throw new IOException("TRANSFER_LIMIT_EXCEEDED");
    LinkedHashMap<String,JSONObject> expected=metadata(LearningTransferArchiveCodec.json(json),owner);JSONArray entries=new JSONArray(assets);require(entries.length()==expected.size());
    // All descriptors are checked before opening any source.
    Set<String> ids=new HashSet<>();for(int i=0;i<entries.length();i++){JSONObject entry=entries.getJSONObject(i);String id=entry.getString("id");require(expected.containsKey(id)&&ids.add(id)&&entry.getLong("size")==expected.get(id).getLong("file_size_bytes"));}
    DataOutputStream out=new DataOutputStream(output);out.write(MAGIC);out.writeInt(json.length);out.write(json);out.writeInt(entries.length());
    byte[] buffer=new byte[LearningStreamingCipher.CHUNK];
    for(int i=0;i<entries.length();i++){JSONObject entry=entries.getJSONObject(i);String id=entry.getString("id");int size=expected.get(id).getInt("file_size_bytes");byte[] name=id.getBytes(StandardCharsets.UTF_8);
      out.writeInt(name.length);out.write(name);out.writeInt(size);MessageDigest hash=MessageDigest.getInstance("SHA-256");int remaining=size;
      try(InputStream in=source.open(entry.getString("fileUri"))){while(remaining>0){int n=in.read(buffer,0,Math.min(buffer.length,remaining));require(n>0);out.write(buffer,0,n);hash.update(buffer,0,n);remaining-=n;}require(in.read()==-1);}
      out.write(hash.digest());
    }
    Arrays.fill(buffer,(byte)0);out.flush();
  }
  private static final class Counting extends FilterInputStream {
    long count;Counting(InputStream in){super(in);}
    @Override public int read()throws IOException{int n=in.read();if(n>=0)count++;require(count<=LearningStreamingCipher.MAX_PLAIN);return n;}
    @Override public int read(byte[] bytes,int offset,int length)throws IOException{int n=in.read(bytes,offset,length);if(n>0)count+=n;require(count<=LearningStreamingCipher.MAX_PLAIN);return n;}
  }
  public static Opened open(InputStream input,String owner)throws Exception{
    MessageDigest full=MessageDigest.getInstance("SHA-256");Counting count=new Counting(new DigestInputStream(input,full));DataInputStream in=new DataInputStream(count);
    byte[] magic=new byte[6];in.readFully(magic);require(Arrays.equals(magic,MAGIC));int length=in.readInt();require(length>0&&length<=4*1024*1024);
    byte[] json=new byte[length];in.readFully(json);JSONObject parsed=LearningTransferArchiveCodec.json(json);LinkedHashMap<String,JSONObject> expected=metadata(parsed,owner);
    int number=in.readInt();require(number==expected.size());List<Audio> audio=new ArrayList<>();Set<String> ids=new HashSet<>();byte[] buffer=new byte[LearningStreamingCipher.CHUNK];
    for(int i=0;i<number;i++){int nameLength=in.readInt();require(nameLength>0&&nameLength<=128);byte[] name=new byte[nameLength];in.readFully(name);String id=new String(name,StandardCharsets.UTF_8);
      require(id.matches("[A-Za-z0-9_-]{1,128}")&&expected.containsKey(id)&&ids.add(id));int size=in.readInt();require(size==expected.get(id).getInt("file_size_bytes"));long offset=count.count;MessageDigest hash=MessageDigest.getInstance("SHA-256");int remaining=size;
      while(remaining>0){int n=in.read(buffer,0,Math.min(buffer.length,remaining));require(n>0);hash.update(buffer,0,n);remaining-=n;}
      byte[] saved=new byte[32];in.readFully(saved);require(MessageDigest.isEqual(saved,hash.digest()));audio.add(new Audio(id,expected.get(id).getString("mime_type"),size,offset,hex(saved)));
    }
    require(in.read()==-1);Arrays.fill(buffer,(byte)0);
    return new Opened(new String(json,StandardCharsets.UTF_8),hex(full.digest()),audio);
  }
  public static String digest(InputStream input,int size)throws Exception{
    MessageDigest hash=MessageDigest.getInstance("SHA-256");byte[] buffer=new byte[LearningStreamingCipher.CHUNK];int remaining=size;
    while(remaining>0){int n=input.read(buffer,0,Math.min(buffer.length,remaining));require(n>0);hash.update(buffer,0,n);remaining-=n;}require(input.read()==-1);Arrays.fill(buffer,(byte)0);return hex(hash.digest());
  }
  /** Restrict a fresh private-file stream to a validated audio's offset/length. */
  public static InputStream slice(InputStream input,Audio audio)throws Exception{
    long left=audio.offset;while(left>0){long n=input.skip(left);if(n<=0){require(input.read()!=-1);n=1;}left-=n;}
    return new FilterInputStream(input){int remaining=audio.size;
      @Override public int read()throws IOException{if(remaining==0)return -1;int n=in.read();require(n>=0);remaining--;return n;}
      @Override public int read(byte[] bytes,int offset,int length)throws IOException{if(length==0)return 0;if(remaining==0)return -1;int n=in.read(bytes,offset,Math.min(length,remaining));require(n>0);remaining-=n;return n;}
    };
  }
}
