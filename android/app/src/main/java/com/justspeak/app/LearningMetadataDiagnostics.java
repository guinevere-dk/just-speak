package com.justspeak.app;

/** Closed vocabulary only. No paths, messages, errno numbers, causes or payloads. */
public final class LearningMetadataDiagnostics {
  private LearningMetadataDiagnostics() {}
  public enum Stage { GATE, DB_PATH, DB_OPEN, READ_SNAPSHOT, SCHEMA, TABLES, VOCABULARY, REFERENCES, REFERENCED_AUDIO, STORED_AUDIO, OUTPUT, CLEANUP, LIFECYCLE }
  public enum Type { CONFIGURATION, STORAGE, DATABASE, FORMAT, LIFECYCLE, INTERNAL }
  public enum Code {
    GATE_CLOSED(Type.CONFIGURATION), SDK_UNSUPPORTED(Type.CONFIGURATION),
    DB_MISSING(Type.STORAGE), PATH_UNSAFE(Type.STORAGE), ACCESS_DENIED(Type.STORAGE), IO_FAILED(Type.STORAGE), DIRECTORY_UNREADABLE(Type.STORAGE),
    DB_OPEN_FAILED(Type.DATABASE), DB_CORRUPT(Type.DATABASE), READONLY_VIOLATION(Type.DATABASE), SQLITE_FAILED(Type.DATABASE),
    SCHEMA_UNSUPPORTED(Type.FORMAT), TABLES_UNSUPPORTED(Type.FORMAT), VALUE_INVALID(Type.FORMAT), INVENTORY_LIMIT(Type.FORMAT),
    EXECUTOR_CLOSED(Type.LIFECYCLE), INTERNAL_FAILURE(Type.INTERNAL);
    public final Type type;
    Code(Type type) {this.type=type;}
  }
  public static final class Failure extends RuntimeException {
    public final Stage stage;
    public final Code code;
    public Failure(Stage stage,Code code) {super("METADATA_UNAVAILABLE",null,false,false);this.stage=stage;this.code=code;}
  }
  public static final class Context {
    public Stage stage=Stage.GATE;
    public void step(Stage next) {stage=next;}
    public Failure fail(Code code) {return new Failure(stage,code);}
  }
}
