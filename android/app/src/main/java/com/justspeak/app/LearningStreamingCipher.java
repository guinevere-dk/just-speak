package com.justspeak.app;
import java.io.*;
import java.nio.ByteBuffer;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.*;

/** VRYTR2: independently bounded GCM chunks and an authenticated final record.
 * Decryption output is quarantine only, unusable until final record + EOF pass.
 * No CipherInputStream: authentication failures are never swallowed. */
public final class LearningStreamingCipher {
  public static final int CHUNK=64*1024, MAX_PLAIN=24*1024*1024;
  public static final int MAX_CIPHER=MAX_PLAIN+((MAX_PLAIN+CHUNK-1)/CHUNK+1)*20+30;
  private static final byte[] MAGIC={86,82,89,84,82,50};
  private static byte[] key(byte[] header,char[] password)throws Exception{
    if(password.length<12||password.length>128)throw new IOException("TRANSFER_INVALID");
    PBEKeySpec spec=new PBEKeySpec(password,Arrays.copyOfRange(header,6,22),210000,256);
    try{return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();}finally{spec.clearPassword();}
  }
  private static byte[] crypt(int mode,byte[] body,int length,byte[] header,byte[] key,int index,int plainLength,boolean end)throws Exception{
    byte[] iv=ByteBuffer.allocate(12).put(header,22,8).putInt(index).array();
    byte[] aad=ByteBuffer.allocate(39).put(header).putInt(index).putInt(plainLength).put((byte)(end?1:0)).array();
    Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(mode,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,iv));cipher.updateAAD(aad);
    return cipher.doFinal(body,0,length);
  }
  public static final class Writer extends OutputStream {
    private final DataOutputStream out;private final byte[] header=new byte[30],buffer=new byte[CHUNK];
    private byte[] key;private int buffered,index;private long total;private boolean finished;
    private Writer(OutputStream out,char[] password)throws Exception{
      this.out=new DataOutputStream(out);new SecureRandom().nextBytes(header);System.arraycopy(MAGIC,0,header,0,6);key=key(header,password);this.out.write(header);
    }
    private void record(boolean end)throws IOException{
      if(index==Integer.MAX_VALUE)throw new IOException("TRANSFER_INVALID");
      try{byte[] encrypted=crypt(Cipher.ENCRYPT_MODE,buffer,end?0:buffered,header,key,index++,end?0:buffered,end);
        out.writeInt(end?0:buffered);out.write(encrypted);buffered=0;
      }catch(IOException e){throw e;}catch(Exception e){throw new IOException("TRANSFER_INVALID",e);}
    }
    @Override public void write(int value)throws IOException{byte[] one={(byte)value};write(one,0,1);}
    @Override public void write(byte[] bytes,int offset,int length)throws IOException{
      if(finished||offset<0||length<0||offset>bytes.length-length)throw new IOException("TRANSFER_INVALID");
      if(total+length>MAX_PLAIN)throw new IOException("TRANSFER_TOO_LARGE");total+=length;
      while(length>0){int n=Math.min(length,CHUNK-buffered);System.arraycopy(bytes,offset,buffer,buffered,n);buffered+=n;offset+=n;length-=n;if(buffered==CHUNK)record(false);}
    }
    /** Caller syncs and closes its owned file after this succeeds. */
    public void finish()throws IOException{
      if(finished)throw new IOException("TRANSFER_INVALID");
      try{if(buffered>0)record(false);record(true);out.flush();finished=true;}finally{Arrays.fill(buffer,(byte)0);Arrays.fill(key,(byte)0);}
    }
    public void abort(){finished=true;Arrays.fill(buffer,(byte)0);if(key!=null)Arrays.fill(key,(byte)0);}
    @Override public void close()throws IOException{try{if(!finished)finish();}finally{out.close();}}
  }
  public static Writer encrypt(OutputStream output,char[] password)throws Exception{return new Writer(output,password);}
  public static void decrypt(InputStream input,OutputStream quarantine,char[] password)throws Exception{
    DataInputStream in=new DataInputStream(input);byte[] header=new byte[30];in.readFully(header);
    if(!Arrays.equals(Arrays.copyOf(header,6),MAGIC))throw new IOException("TRANSFER_UNSUPPORTED_FORMAT");
    byte[] key=key(header,password);int index=0;long total=0,cipherBytes=30;boolean shortSeen=false;
    try{while(true){
      int length=in.readInt();if(length<0||length>CHUNK||index==Integer.MAX_VALUE)throw new IOException("TRANSFER_INVALID");
      if(length>0&&shortSeen)throw new IOException("TRANSFER_INVALID");if(length>0&&length<CHUNK)shortSeen=true;
      total+=length;if(total>MAX_PLAIN)throw new IOException("TRANSFER_TOO_LARGE");
      cipherBytes+=length+20;if(cipherBytes>MAX_CIPHER)throw new IOException("TRANSFER_TOO_LARGE");
      byte[] encrypted=new byte[length+16];in.readFully(encrypted);
      byte[] plain=crypt(Cipher.DECRYPT_MODE,encrypted,encrypted.length,header,key,index++,length,length==0);
      try{if(plain.length!=length)throw new IOException("TRANSFER_INVALID");
        if(length==0){if(in.read()!=-1)throw new IOException("TRANSFER_INVALID");quarantine.flush();return;}
        quarantine.write(plain);
      }finally{Arrays.fill(plain,(byte)0);}
    }}finally{Arrays.fill(key,(byte)0);}
  }
}
