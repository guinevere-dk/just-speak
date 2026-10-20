package com.justspeak.app;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Base64;
import org.json.JSONArray;

/** Runs against the unmodified Android SDK org.json sources with fake subjects.
 * Compile-only annotation stubs do not implement or replace JSON behavior. */
public final class LearningTransferOwnerKeyCheck {
  static int checks, oldRejected;
  static void yes(boolean value) { if (!value) throw new AssertionError("owner comparison regression"); checks++; }
  static String decode(String value) { return new String(Base64.getDecoder().decode(value), StandardCharsets.UTF_8); }
  public static void main(String[] args) throws Exception {
    String issuer = "https://securetoken.google.com/verory";
    for (String line : Files.readAllLines(Path.of(args[0]), StandardCharsets.UTF_8)) {
      String[] fields = line.split("\t");
      String subject = decode(fields[0]), expectedJsOwner = decode(fields[1]);
      String androidOwner = new JSONArray(Arrays.asList(issuer, subject)).toString();
      yes(!androidOwner.equals(expectedJsOwner)); oldRejected++;
      yes(LearningTransferOwnerKey.matches(expectedJsOwner, subject));
    }
    String owner = "[\"https://securetoken.google.com/verory\",\"synthetic-owner\"]";
    yes(!LearningTransferOwnerKey.matches(owner, "different-owner"));
    yes(!LearningTransferOwnerKey.matches(owner.replace("verory", "different-project"), "synthetic-owner"));
    yes(!LearningTransferOwnerKey.matches(owner.replace("]", ",\"extra\"]"), "synthetic-owner"));
    yes(!LearningTransferOwnerKey.matches(owner.replace(",", ", "), "synthetic-owner"));
    yes(!LearningTransferOwnerKey.matches("guest", "synthetic-owner"));
    yes(!LearningTransferOwnerKey.matches(new JSONArray(Arrays.asList(issuer,"synthetic-owner")).toString(), "synthetic-owner"));
    yes(!LearningTransferOwnerKey.matches("[\"synthetic-owner\",\"https://securetoken.google.com/verory\"]", "synthetic-owner"));
    yes(!LearningTransferOwnerKey.matches(null, "synthetic-owner"));
    yes(!LearningTransferOwnerKey.matches(owner, null));
    yes(!LearningTransferOwnerKey.matches(owner, ""));
    System.out.println("{\"passed\":"+checks+",\"preFixCanonicalOwnerRejected\":"+oldRejected+",\"actualFirebase\":false,\"personalDataRead\":false}");
  }
}