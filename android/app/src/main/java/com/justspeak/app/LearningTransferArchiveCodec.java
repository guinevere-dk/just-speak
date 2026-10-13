package com.justspeak.app;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.HashSet;
import java.util.Set;

/** Shared Android/host archive validation. Android verifies SDK ownership and
 * supplies contained no-follow reads before calling this API (API26+ only).
 * Opening a backup takes no source-file reader: restored bytes are embedded. */
public final class LearningTransferArchiveCodec {
  public static final int MAX_AUDIO=8*1024*1024, MAX_TOTAL_AUDIO=12*1024*1024;
  public interface Source { byte[] read(String uri,int max) throws Exception; }
  private static void require(boolean valid) throws Exception { if(!valid)throw new Exception("TRANSFER_INVALID"); }
  public static String hash(byte[] bytes) throws Exception {
    return hashHex(MessageDigest.getInstance("SHA-256").digest(bytes));
  }
  public static String hashHex(byte[] digest) {
    char[] value=new char[digest.length*2];
    char[] hex="0123456789abcdef".toCharArray();
    for(int i=0;i<digest.length;i++){int b=digest[i]&255;value[i*2]=hex[b>>>4];value[i*2+1]=hex[b&15];}
    return new String(value);
  }
  public static JSONObject json(byte[] bytes) throws Exception {
    require(bytes.length<=LearningArchiveCipher.MAX_BYTES);
    String text=StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
    int depth=0;boolean quoted=false,escaped=false;
    for(int position=0;position<text.length();position++){char c=text.charAt(position);
      if(quoted){if(escaped)escaped=false;else if(c=='\\')escaped=true;else if(c=='"')quoted=false;}
      else if(c=='"')quoted=true;
      else if(c=='{'||c=='['){depth++;require(depth<=32);}
      else if(c=='}'||c==']'){depth--;require(depth>=0);}
    }
    require(depth==0&&!quoted);JSONTokener parser=new JSONTokener(text);Object value=parser.nextValue();
    require(value instanceof JSONObject&&parser.nextClean()=='\0');return (JSONObject)value;
  }
  public static String extension(String mime) throws Exception {
    switch(mime){case "audio/m4a":case "audio/mp4":case "audio/x-m4a":return "m4a";
      case "audio/mpeg":return "mp3";case "audio/wav":return "wav";case "audio/aac":return "aac";default:throw new Exception("TRANSFER_INVALID");}
  }
  public static byte[] create(String data,String assets,String owner,Source source) throws Exception {
    byte[] dataBytes=data.getBytes(StandardCharsets.UTF_8);require(dataBytes.length<=4*1024*1024);
    JSONObject payload=json(dataBytes);JSONArray entries=new JSONArray(assets);
    require(payload.getString("owner").equals(owner)&&entries.length()<=1024);
    JSONArray expected=payload.getJSONObject("rows").getJSONArray("audio_assets");require(expected.length()==entries.length());
    JSONObject audio=new JSONObject();long total=0;
    for(int i=0;i<entries.length();i++){
      JSONObject entry=entries.getJSONObject(i);String id=entry.getString("id");require(id.matches("[A-Za-z0-9_-]{1,128}")&&!audio.has(id));
      JSONObject metadata=null;
      for(int j=0;j<expected.length();j++)if(expected.getJSONObject(j).getString("id").equals(id)){require(metadata==null);metadata=expected.getJSONObject(j);}
      require(metadata!=null);extension(metadata.getString("mime_type"));
      byte[] body=source.read(entry.getString("fileUri"),MAX_AUDIO);total+=body.length;
      require(body.length>0&&body.length<=MAX_AUDIO&&total<=MAX_TOTAL_AUDIO&&body.length==entry.getLong("size")&&body.length==metadata.getLong("file_size_bytes"));
      audio.put(id,new JSONObject().put("sha256",hash(body)).put("size",body.length).put("base64",Base64.getEncoder().encodeToString(body)));
    }
    byte[] frame=new JSONObject().put("format",1).put("ownerSha256",hash(owner.getBytes(StandardCharsets.UTF_8))).put("data",payload).put("audio",audio).toString().getBytes(StandardCharsets.UTF_8);
    require(frame.length<=LearningArchiveCipher.MAX_BYTES);return frame;
  }
  public static byte[] audio(JSONObject frame,String id) throws Exception {
    JSONObject entry=frame.getJSONObject("audio").getJSONObject(id);String encoded=entry.getString("base64");
    require(entry.length()==3&&encoded.length()<=((MAX_AUDIO+2)/3)*4&&encoded.matches("[A-Za-z0-9+/]*={0,2}"));
    byte[] bytes=Base64.getDecoder().decode(encoded);
    require(bytes.length>0&&bytes.length<=MAX_AUDIO&&Base64.getEncoder().encodeToString(bytes).equals(encoded)&&bytes.length==entry.getLong("size")&&hash(bytes).equals(entry.getString("sha256")));
    return bytes;
  }
  public static JSONObject open(byte[] plain,String owner) throws Exception {JSONObject frame=json(plain);validate(frame,owner);return frame;}
  public static void validate(JSONObject frame,String owner) throws Exception {
    require(frame.length()==4&&frame.getInt("format")==1&&frame.getString("ownerSha256").equals(hash(owner.getBytes(StandardCharsets.UTF_8))));
    JSONObject data=frame.getJSONObject("data");require(data.getInt("format")==1&&data.getInt("schema")==8&&data.getString("owner").equals(owner));
    require(data.toString().getBytes(StandardCharsets.UTF_8).length<=4*1024*1024);
    JSONArray expected=data.getJSONObject("rows").getJSONArray("audio_assets");JSONObject audio=frame.getJSONObject("audio");
    require(audio.length()==expected.length()&&expected.length()<=1024);Set<String> seen=new HashSet<>();long total=0;
    for(int i=0;i<expected.length();i++){
      JSONObject metadata=expected.getJSONObject(i);String id=metadata.getString("id");
      require(id.matches("[A-Za-z0-9_-]{1,128}")&&seen.add(id));extension(metadata.getString("mime_type"));
      byte[] bytes=audio(frame,id);total+=bytes.length;
      require(total<=MAX_TOTAL_AUDIO&&bytes.length==metadata.getLong("file_size_bytes"));
    }
  }
}
