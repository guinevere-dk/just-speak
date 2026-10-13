/** Aggregate-only bridge. Never opens Expo SQLite, restores auth, or accepts paths. */
import {LearningMetadataError,nativeMetadataFailure} from './learningMetadataDiagnostics';
export const METADATA_TABLES = ['audio_assets','user_question_notes','initial_stories','answer_versions','note_current_answers','practice_sessions','practice_attempts','question_learning_records','practice_attempt_analyses','submitted_answer_scripts','submitted_answer_selections','answer_practice_sessions','answer_practice_attempts','feedback_reveal_state','quality_signals','topic_preferences'] as const;
export type AudioMetadata = {files:number;totalBytes:number;maxFileBytes:number;missing:number;unsafe:number};
export const REFERENCE_ISSUES=['ASSET_MISSING','URI_MISSING','URI_INVALID','PATH_TRAVERSAL','OUTSIDE_ALLOWED_ROOT','DUPLICATE_REFERENCE','ROOT_INVALID','OWNER_MISMATCH','SYMBOLIC_LINK','NOT_REGULAR','HARD_LINK','CANONICAL_MISMATCH'] as const;
export type LearningMetadata = {schema:8;counts:Record<typeof METADATA_TABLES[number],number>;noteProfiles:number;noteFamilies:number;wordbook:number|null;referencedAssets:number;referencedAudio:AudioMetadata;storedAudio:AudioMetadata;referenceIssues?:Record<typeof REFERENCE_ISSUES[number],number>};
const object = (v:unknown):v is Record<string,unknown> => !!v&&typeof v==='object'&&!Array.isArray(v);
const keys = (v:Record<string,unknown>,expected:readonly string[]) => Object.keys(v).sort().join('|')===[...expected].sort().join('|');
const number = (v:unknown):v is number => typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function validateLearningMetadata(v:unknown):asserts v is LearningMetadata {
  if(!object(v)||!keys(v,['schema','counts','noteProfiles','noteFamilies','wordbook','referencedAssets','referencedAudio','storedAudio',...(Object.hasOwn(v,'referenceIssues')?['referenceIssues']:[])])||v.schema!==8||!object(v.counts)||!keys(v.counts,METADATA_TABLES)||!Object.values(v.counts).every(number)||![v.noteProfiles,v.noteFamilies,v.referencedAssets].every(number)||(v.wordbook!==null&&!number(v.wordbook)))throw Error('METADATA_UNAVAILABLE');
  for(const audio of [v.referencedAudio,v.storedAudio]){
    if(!object(audio)||!keys(audio,['files','totalBytes','maxFileBytes','missing','unsafe'])||!Object.values(audio).every(number)||Number(audio.maxFileBytes)>Number(audio.totalBytes)||Number(audio.totalBytes)>Number(audio.files)*Number(audio.maxFileBytes)||audio.files===0&&audio.totalBytes!==0)throw Error('METADATA_UNAVAILABLE');
  }
  const a=v.referencedAudio as AudioMetadata;
  if(Number(v.noteProfiles)>Number(v.noteFamilies)||Number(v.noteFamilies)>Number(v.counts.user_question_notes)||a.files+a.missing+a.unsafe!==v.referencedAssets)throw Error('METADATA_UNAVAILABLE');
  if(Object.hasOwn(v,'referenceIssues')){
    const reasons=v.referenceIssues;
    if(!object(reasons)||!keys(reasons,REFERENCE_ISSUES)||!Object.values(reasons).every(number)||Object.values(reasons).reduce<number>((n,v)=>n+Number(v),0)!==a.unsafe)throw Error('METADATA_UNAVAILABLE');
  }
}
export function metadataPreviewRequested(native:unknown) {
  return object(native)&&native.localLearningMetadataPreviewEnabled===true;
}
export function metadataPreviewAllowed(native:unknown) {
  return object(native)&&metadataPreviewRequested(native)&&native.isDebugBuild===true&&native.developmentAccountVaultEnabled===true&&native.developmentGoogleAuthEnabled===true&&native.developmentAccountCanaryEnabled===true;
}
export async function readLearningMetadata():Promise<LearningMetadata> {
  const rn=require('react-native') as typeof import('react-native');
  if(rn.Platform.OS!=='android'||!metadataPreviewAllowed(rn.NativeModules?.AppBuildInfo)||typeof rn.NativeModules?.LearningMetadata?.inspect!=='function')throw new LearningMetadataError('BRIDGE_UNAVAILABLE','BRIDGE');
  let value:unknown;
  try{value=await rn.NativeModules.LearningMetadata.inspect();}catch{throw new LearningMetadataError('NATIVE_FAILURE_UNCLASSIFIED','BRIDGE');}
  let failure:LearningMetadataError|null;
  try{failure=nativeMetadataFailure(value);}catch{throw new LearningMetadataError('DIAGNOSTIC_INVALID','BRIDGE');}
  if(failure)throw failure;
  try{validateLearningMetadata(value);}catch{throw new LearningMetadataError('SNAPSHOT_INVALID','BRIDGE');}
  return value;
}
/** Numeric size checks alone do not prove a complete, restorable backup. */
export function audioTransferSizeStatus(value:LearningMetadata):'unknown'|'exceeds'|'within' {
  const a=value.referencedAudio;
  if(a.missing||a.unsafe||a.files!==value.referencedAssets)return 'unknown';
  return value.referencedAssets>1024||a.totalBytes>12*1024*1024||a.maxFileBytes>8*1024*1024?'exceeds':'within';
}
