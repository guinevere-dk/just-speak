import type {VaultSession} from './localVaultCoordinator';

/** Reuse the selected owner capability. Opening this view never authenticates,
 * opens a guest database, creates learning rows, or contacts the gateway. */
export async function loadTransferReviewNote(session:VaultSession,noteId:string,recordId:string|null){
  session.assertActive();
  const rows=await session.learning.getAnswerItems();
  const answer=rows.find(row=>row.note_id===noteId&&(recordId===null||row.id===recordId));
  if(!answer){
    if(recordId!==null||!(await session.learning.getLegacyNotes()).some(row=>row.id===noteId))throw Error('VAULT_ACCESS_DENIED');
    session.assertActive();return {answer:null,script:null,audio:null};
  }
  const script=await session.learning.getDefaultPracticeScript(answer.id);
  const audio=answer.audio_asset_id?await session.learning.getAudioAssetById(answer.audio_asset_id):null;
  session.assertActive();return {answer,script,audio};
}
