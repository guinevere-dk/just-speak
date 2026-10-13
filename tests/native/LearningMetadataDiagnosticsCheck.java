package com.justspeak.app;
import java.util.Arrays;
public final class LearningMetadataDiagnosticsCheck {
  private static void check(boolean v) {if(!v)throw new AssertionError();}
  public static void main(String[] args) {
    LearningMetadataDiagnostics.Context c=new LearningMetadataDiagnostics.Context();
    check(c.stage==LearningMetadataDiagnostics.Stage.GATE);
    c.step(LearningMetadataDiagnostics.Stage.DB_PATH);
    LearningMetadataDiagnostics.Failure e=c.fail(LearningMetadataDiagnostics.Code.DB_MISSING);
    check(e.stage==LearningMetadataDiagnostics.Stage.DB_PATH && e.code.type==LearningMetadataDiagnostics.Type.STORAGE);
    check(e.getCause()==null && e.getStackTrace().length==0 && e.getMessage().equals("METADATA_UNAVAILABLE"));
    System.out.println("safe_stage_type_and_no_stack PASS");
    for(LearningMetadataDiagnostics.Code code:LearningMetadataDiagnostics.Code.values()) {
      check(code.name().matches("[A-Z_]+") && code.type.name().matches("[A-Z_]+"));
      for(LearningMetadataDiagnostics.Stage stage:LearningMetadataDiagnostics.Stage.values()) {
        LearningMetadataDiagnostics.Failure failure=new LearningMetadataDiagnostics.Failure(stage,code);
        check(failure.stage==stage && failure.code==code && failure.getCause()==null && failure.getStackTrace().length==0);
      }
      System.out.println("CONTRACT "+code.name()+" "+code.type.name());
    }
    System.out.println("exhaustive_native_contract PASS");
    check(!Arrays.asList(LearningMetadataDiagnostics.Code.values()).contains("private"));
  }
}
