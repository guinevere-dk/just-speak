package com.justspeak.app;
import android.annotation.TargetApi;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.provider.DocumentsContract;
import android.net.Uri;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.UUID;

/** Only creates a new encrypted, app-owned Download item. No storage grant,
 * directory listing, plaintext, existing-file replacement or credential access. */
public final class LearningBackupDocuments {
 public interface Source {void check() throws Exception;InputStream open() throws Exception;}
 public static String filename(){return "매일 오픽-"+new SimpleDateFormat("yyyyMMdd-HHmmss",Locale.US).format(new Date())+"-"+UUID.randomUUID().toString().substring(0,8)+".verorybackup";}
 @TargetApi(26) public static Intent pickerIntent(boolean export){
  Intent intent=new Intent(export?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream");
  intent.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
  intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI,DocumentsContract.buildDocumentUri("com.android.externalstorage.documents","primary:Download/VERORY"));
  if(export)intent.putExtra(Intent.EXTRA_TITLE,filename());return intent;
 }
 @TargetApi(29) public static Uri save(ContentResolver resolver,Source source)throws Exception {
  source.check();ContentValues values=new ContentValues();
  values.put(MediaStore.MediaColumns.DISPLAY_NAME,filename());values.put(MediaStore.MediaColumns.MIME_TYPE,"application/octet-stream");
  values.put(MediaStore.MediaColumns.RELATIVE_PATH,Environment.DIRECTORY_DOWNLOADS+"/VERORY/");values.put(MediaStore.MediaColumns.IS_PENDING,1);
  Uri created=resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI,values);if(created==null)throw new java.io.IOException("TRANSFER_IO");
  boolean published=false;
  try {
   ParcelFileDescriptor descriptor=resolver.openFileDescriptor(created,"w");if(descriptor==null)throw new java.io.IOException("TRANSFER_IO");
   try(ParcelFileDescriptor.AutoCloseOutputStream output=new ParcelFileDescriptor.AutoCloseOutputStream(descriptor);InputStream input=source.open()){
    byte[] block=new byte[65536];int n;long bytes=0;
    while((n=input.read(block))>=0){source.check();if(n==0)throw new java.io.IOException("TRANSFER_IO");bytes+=n;if(bytes>LearningStreamingCipher.MAX_CIPHER)throw new java.io.IOException("TRANSFER_INVALID");output.write(block,0,n);}
    output.flush();output.getFD().sync();
   }
   source.check();ContentValues ready=new ContentValues();ready.put(MediaStore.MediaColumns.IS_PENDING,0);
   if(resolver.update(created,ready,null,null)!=1)throw new java.io.IOException("TRANSFER_IO");source.check();published=true;return created;
  }finally{if(!published)try{resolver.delete(created,null,null);}catch(Exception ignored){}}
 }
 private LearningBackupDocuments(){}
}
