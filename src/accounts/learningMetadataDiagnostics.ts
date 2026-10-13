/** Diagnostic values are selected from these constants; never from error messages. */
export const DIAGNOSTIC_TYPES = {
  GATE_CLOSED:'CONFIGURATION',SDK_UNSUPPORTED:'CONFIGURATION',BRIDGE_UNAVAILABLE:'CONFIGURATION',
  DB_MISSING:'STORAGE',PATH_UNSAFE:'STORAGE',ACCESS_DENIED:'STORAGE',IO_FAILED:'STORAGE',DIRECTORY_UNREADABLE:'STORAGE',
  DB_OPEN_FAILED:'DATABASE',DB_CORRUPT:'DATABASE',READONLY_VIOLATION:'DATABASE',SQLITE_FAILED:'DATABASE',
  SCHEMA_UNSUPPORTED:'FORMAT',TABLES_UNSUPPORTED:'FORMAT',VALUE_INVALID:'FORMAT',INVENTORY_LIMIT:'FORMAT',SNAPSHOT_INVALID:'FORMAT',DIAGNOSTIC_INVALID:'FORMAT',
  EXECUTOR_CLOSED:'LIFECYCLE',INTERNAL_FAILURE:'INTERNAL',NATIVE_FAILURE_UNCLASSIFIED:'INTERNAL',
} as const;
export const NATIVE_STAGES=['GATE','DB_PATH','DB_OPEN','READ_SNAPSHOT','SCHEMA','TABLES','VOCABULARY','REFERENCES','REFERENCED_AUDIO','STORED_AUDIO','OUTPUT','CLEANUP','LIFECYCLE'] as const;
export type MetadataDiagnosticCode=keyof typeof DIAGNOSTIC_TYPES;
export type MetadataDiagnostic={version:1;type:typeof DIAGNOSTIC_TYPES[MetadataDiagnosticCode];stage:typeof NATIVE_STAGES[number]|'BRIDGE';code:MetadataDiagnosticCode};
const BRIDGE_CODES=new Set<MetadataDiagnosticCode>(['BRIDGE_UNAVAILABLE','SNAPSHOT_INVALID','DIAGNOSTIC_INVALID','NATIVE_FAILURE_UNCLASSIFIED']);
export class LearningMetadataError extends Error {
  readonly diagnostic:MetadataDiagnostic;
  constructor(code:MetadataDiagnosticCode,stage:MetadataDiagnostic['stage']){
    super('METADATA_UNAVAILABLE');this.name='LearningMetadataError';
    this.diagnostic=Object.freeze({version:1,type:DIAGNOSTIC_TYPES[code],stage,code});
  }
}
export function nativeMetadataFailure(value:unknown):LearningMetadataError|null {
  if(!value||typeof value!=='object'||Array.isArray(value)||!Object.hasOwn(value,'failure'))return null;
  const invalid=()=>new LearningMetadataError('DIAGNOSTIC_INVALID','BRIDGE');
  if(Object.keys(value).join('|')!=='failure')return invalid();
  const d=(value as {failure:unknown}).failure;
  if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).sort().join('|')!=='code|stage|type|version')return invalid();
  const r=d as Record<string,unknown>,code=r.code;
  if(typeof code!=='string'||!Object.hasOwn(DIAGNOSTIC_TYPES,code)||BRIDGE_CODES.has(code as MetadataDiagnosticCode)||r.version!==1||r.type!==DIAGNOSTIC_TYPES[code as MetadataDiagnosticCode]||!NATIVE_STAGES.includes(r.stage as any))return invalid();
  return new LearningMetadataError(code as MetadataDiagnosticCode,r.stage as MetadataDiagnostic['stage']);
}
/** Untrusted errors (including legacy native rejection stacks) become constants. */
export function learningMetadataDiagnostic(error:unknown):MetadataDiagnostic {
  return error instanceof LearningMetadataError?error.diagnostic:new LearningMetadataError('NATIVE_FAILURE_UNCLASSIFIED','BRIDGE').diagnostic;
}
