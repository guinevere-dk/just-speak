package com.justspeak.app;

import java.util.Arrays;
import org.json.JSONArray;
import org.json.JSONException;

/** The registry uses JavaScript JSON.stringify([issuer, subject]). Android's
 * JSONStringer additionally escapes every slash. Normalize that encoding only;
 * keep the complete canonical owner string and exact current subject check. */
public final class LearningTransferOwnerKey {
  private static final String ISSUER = "https://securetoken.google.com/verory";
  private LearningTransferOwnerKey() { }

  static boolean matches(String owner, String currentSubject) throws JSONException {
    if (owner == null || currentSubject == null || currentSubject.isEmpty()) return false;
    String canonical = new JSONArray(Arrays.asList(ISSUER, currentSubject)).toString()
        .replace("\\/", "/");
    return canonical.equals(owner);
  }
}