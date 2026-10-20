package com.justspeak.app;
import java.io.FileNotFoundException;
/** Only fixed categories cross the bridge; never expose paths or exception text. */
public final class LearningTransferFailure {
 public static String code(Throwable error){
  Throwable cause=error;
  for(int i=0;cause!=null&&i<8;i++,cause=cause.getCause()){
   String message=cause.getMessage();
   if("TRANSFER_STORAGE_LOW".equals(message)||"TRANSFER_LIMIT_EXCEEDED".equals(message)||"TRANSFER_UNSUPPORTED_FORMAT".equals(message)||"TRANSFER_OWNER_REQUIRED".equals(message))return message;
  }
  cause=error;
  for(int i=0;cause!=null&&i<8;i++,cause=cause.getCause()){
   if(cause instanceof SecurityException)return "TRANSFER_FILE_ACCESS";
   if(cause instanceof FileNotFoundException)return "TRANSFER_IO";
  }
  return "TRANSFER_INVALID";
 }
 private LearningTransferFailure(){}
}
