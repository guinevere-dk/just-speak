package com.justspeak.app;
import java.io.*;
import java.util.*;
import org.json.*;

/** Negative-format checks use only generated small arrays and discard output.
 * Large bounds use a null sink, never a full-size in-memory test archive. */
public final class LearningStreamingCheck {
  static char[] password="synthetic-stream-check-password".toCharArray();static JSONArray passed=new JSONArray();
  interface Action {void run()throws Exception;}
  static void rejects(String name,Action action)throws Exception{boolean failed=false;try{action.run();}catch(Exception expected){failed=true;}if(!failed)throw new AssertionError(name);passed.put(name);}
  static byte[] encrypt(byte[] plain)throws Exception{ByteArrayOutputStream out=new ByteArrayOutputStream();LearningStreamingCipher.Writer writer=LearningStreamingCipher.encrypt(out,password);try{writer.write(plain);writer.finish();}finally{writer.abort();}return out.toByteArray();}
  static byte[] decrypt(byte[] bytes,char[] secret)throws Exception{ByteArrayOutputStream out=new ByteArrayOutputStream();LearningStreamingCipher.decrypt(new ByteArrayInputStream(bytes),out,secret);return out.toByteArray();}
  static void flipped(String name,byte[] original,int position)throws Exception{byte[] changed=original.clone();changed[position]^=1;rejects(name,()->decrypt(changed,password));}
  public static void main(String[] args)throws Exception{
    byte[] plain=new byte[LearningStreamingCipher.CHUNK*2+137];new Random(14).nextBytes(plain);byte[] encrypted=encrypt(plain);
    if(!Arrays.equals(plain,decrypt(encrypted,password)))throw new AssertionError();passed.put("multi_chunk_round_trip");
    if(Arrays.equals(encrypted,encrypt(plain)))throw new AssertionError();passed.put("fresh_salt_nonce_on_every_export");
    rejects("wrong_password",()->decrypt(encrypted,"wrong-synthetic-password".toCharArray()));
    flipped("authenticated_header",encrypted,10);flipped("data_tag",encrypted,34+100);flipped("authenticated_final_tag",encrypted,encrypted.length-1);
    rejects("missing_final_record",()->decrypt(Arrays.copyOf(encrypted,encrypted.length-20),password));
    rejects("truncated_body",()->decrypt(Arrays.copyOf(encrypted,encrypted.length-31),password));
    byte[] appended=Arrays.copyOf(encrypted,encrypted.length+1);rejects("bytes_after_final",()->decrypt(appended,password));
    int record=LearningStreamingCipher.CHUNK+20;byte[] reordered=encrypted.clone();System.arraycopy(encrypted,30+record,reordered,30,record);System.arraycopy(encrypted,30,reordered,30+record,record);rejects("reordered_chunks",()->decrypt(reordered,password));
    for(int length:new int[]{-1,LearningStreamingCipher.CHUNK+1}){byte[] changed=encrypted.clone();java.nio.ByteBuffer.wrap(changed,30,4).putInt(length);rejects("invalid_length_"+length,()->decrypt(changed,password));}
    byte[] old=LearningArchiveCipher.encrypt(new byte[]{1},password);rejects("unpublished_v1_explicitly_unsupported",()->decrypt(old,password));
    LearningStreamingCipher.Writer bound=LearningStreamingCipher.encrypt(OutputStream.nullOutputStream(),password);
    try{byte[] block=new byte[LearningStreamingCipher.CHUNK];for(int i=0;i<LearningStreamingCipher.MAX_PLAIN/block.length;i++)bound.write(block);rejects("plaintext_cap_before_overflow_write",()->bound.write(1));}finally{bound.abort();}
    JSONObject data=new JSONObject().put("format",1).put("schema",8).put("owner","synthetic-owner").put("rows",new JSONObject().put("audio_assets",new JSONArray().put(new JSONObject().put("id","audio").put("mime_type","audio/m4a").put("file_size_bytes",8))));
    String assets=new JSONArray().put(new JSONObject().put("id","audio").put("fileUri","synthetic:audio").put("size",8)).toString();ByteArrayOutputStream archive=new ByteArrayOutputStream();
    LearningStreamingArchive.write(archive,data.toString(),assets,"synthetic-owner",uri->new ByteArrayInputStream("12345678".getBytes(java.nio.charset.StandardCharsets.UTF_8)));byte[] frame=archive.toByteArray();
    LearningStreamingArchive.Opened opened=LearningStreamingArchive.open(new ByteArrayInputStream(frame),"synthetic-owner");if(opened.audio.size()!=1||opened.audio.get(0).size!=8)throw new AssertionError();passed.put("raw_audio_archive_round_trip");
    rejects("foreign_encrypted_metadata_owner",()->LearningStreamingArchive.open(new ByteArrayInputStream(frame),"other-owner"));
    byte[] footer=frame.clone();footer[footer.length-1]^=1;rejects("audio_hash_footer",()->LearningStreamingArchive.open(new ByteArrayInputStream(footer),"synthetic-owner"));
    byte[] extra=Arrays.copyOf(frame,frame.length+1);rejects("trailing_plaintext",()->LearningStreamingArchive.open(new ByteArrayInputStream(extra),"synthetic-owner"));
    Arrays.fill(password,'\0');System.out.write(new JSONObject().put("passed",passed.length()).put("checks",passed).toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
  }
}
