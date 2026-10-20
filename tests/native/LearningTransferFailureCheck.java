package com.justspeak.app;
import java.io.*;
public final class LearningTransferFailureCheck {
 static void check(Throwable error,String code){if(!LearningTransferFailure.code(error).equals(code))throw new AssertionError(code);}
 public static void main(String[] args){
  check(new Exception("TRANSFER_STORAGE_LOW"),"TRANSFER_STORAGE_LOW");check(new Exception(new IOException("TRANSFER_LIMIT_EXCEEDED")),"TRANSFER_LIMIT_EXCEEDED");check(new IOException("TRANSFER_UNSUPPORTED_FORMAT"),"TRANSFER_UNSUPPORTED_FORMAT");
  check(new FileNotFoundException("private file path"),"TRANSFER_IO");check(new Exception(new SecurityException("secret")),"TRANSFER_FILE_ACCESS");check(new IOException("TRANSFER_INVALID"),"TRANSFER_INVALID");check(new EOFException("secret"),"TRANSFER_INVALID");check(new Exception("private-password-token"),"TRANSFER_INVALID");check(new Exception("TRANSFER_OWNER_REQUIRED"),"TRANSFER_OWNER_REQUIRED");System.out.print("9");
 }
}
