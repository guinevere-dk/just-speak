package com.justspeak.app;
import java.nio.ByteBuffer;
import java.util.Arrays;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/** Password-protected local learning file only. No application/auth keys. */
public final class LearningArchiveCipher {
  private static final byte[] MAGIC = new byte[]{86,82,89,84,82,49};
  public static final int MAX_BYTES = 24*1024*1024;
  private static byte[] crypt(int mode, byte[] data, char[] password, byte[] header) throws Exception {
    if(password.length<12||password.length>128||data.length>MAX_BYTES+16)throw new Exception("TRANSFER_INVALID");
    byte[] salt=Arrays.copyOfRange(header,6,22),iv=Arrays.copyOfRange(header,22,34);
    PBEKeySpec spec=new PBEKeySpec(password,salt,210000,256);byte[] key=null;
    try {
      key=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
      Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(mode,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,iv));cipher.updateAAD(header);
      return cipher.doFinal(data);
    } finally {spec.clearPassword();if(key!=null)Arrays.fill(key,(byte)0);}
  }
  public static byte[] encrypt(byte[] plain,char[] password) throws Exception {
    if(plain.length>MAX_BYTES)throw new Exception("TRANSFER_TOO_LARGE");
    byte[] header=new byte[34];new SecureRandom().nextBytes(header);System.arraycopy(MAGIC,0,header,0,6);
    byte[] encrypted=crypt(Cipher.ENCRYPT_MODE,plain,password,header);
    return ByteBuffer.allocate(header.length+encrypted.length).put(header).put(encrypted).array();
  }
  public static byte[] decrypt(byte[] input,char[] password) throws Exception {
    if(input.length<50||input.length>MAX_BYTES+50||!Arrays.equals(Arrays.copyOf(input,6),MAGIC))throw new Exception("TRANSFER_INVALID");
    return crypt(Cipher.DECRYPT_MODE,Arrays.copyOfRange(input,34,input.length),password,Arrays.copyOf(input,34));
  }
}
