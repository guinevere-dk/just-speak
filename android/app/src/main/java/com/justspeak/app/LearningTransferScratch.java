package com.justspeak.app;

import java.io.File;
import java.util.Arrays;
import java.util.regex.Pattern;

/** Explicit-action cleanup only. Caller proves the current owner's private
 * directory and each regular/no-link/UID file; original Audio is never scanned. */
final class LearningTransferScratch {
  static final int MAX_FILES = 256;
  static final Pattern NAME = Pattern.compile("io-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\\.pending");
  interface Checks { void validate(File file); boolean delete(File file); }
  static int sweep(File directory, Checks checks, Runnable owner) {
    owner.run();
    File[] files = directory.listFiles();
    if (files == null || files.length > MAX_FILES) throw new IllegalStateException("TRANSFER_SCRATCH_INVALID");
    Arrays.sort(files, (a,b) -> a.getName().compareTo(b.getName()));
    // Validate the entire bounded set before deleting any generated file.
    for (File file : files) {
      owner.run();
      if (!directory.equals(file.getParentFile()) || !NAME.matcher(file.getName()).matches())
        throw new IllegalStateException("TRANSFER_SCRATCH_INVALID");
      checks.validate(file);
    }
    for (File file : files) {
      owner.run(); checks.validate(file);
      if (!checks.delete(file)) throw new IllegalStateException("TRANSFER_SCRATCH_INVALID");
    }
    owner.run(); return files.length;
  }
}
