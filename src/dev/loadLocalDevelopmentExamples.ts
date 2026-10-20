import {Asset} from 'expo-asset';
import {File} from 'expo-file-system';
import {NativeModules} from 'react-native';
import type {VaultSession} from '../accounts/localVaultCoordinator';
import {getNativeAccountVault} from '../accounts/nativeVaultStorage';
import type {AudioAsset} from '../domain/types';

const PREFIX='dev-ui-';
const stories=[
  {family:'fam_home_change',key:'home',story:'[개발용 예시] 집이 바뀐 경험을 확인하는 테스트 자료입니다.',
   script:'[DEV SAMPLE] My current home is close to work. I walk to my office every morning. My old home was much farther away.',
   expression:'close to work',meaning:'직장에서 가까운'},
  {family:'fam_travel_desc',key:'travel',story:'[개발용 예시] 여행지 묘사 화면을 확인하는 테스트 자료입니다.',
   script:'[DEV SAMPLE] I visited a quiet island last autumn. The sea was bright blue and the breeze was refreshing. I walked along the coast with my friends. We stopped at a small cafe and talked about our plans. I would love to visit that peaceful place again.',
   expression:'walk along the coast',meaning:'해안을 따라 걷다'},
];
/** Only explicit use of the DEV toolbar may call this. Never a normal startup seed.
 * Two notes, three saved example answers and two generated tones; no AI output claim. */
export async function loadLocalDevelopmentExamples(session:VaultSession){
  if(!__DEV__||NativeModules?.AppBuildInfo?.isDebugBuild!==true||
     NativeModules?.AppBuildInfo?.localFastDevelopmentEnabled!==true||session.snapshot.ownerKey!=='guest')
    throw Error('LOCAL_DEVELOPMENT_EXAMPLES_FORBIDDEN');
  session.assertActive();
  const rows=await session.learning.getAnswerItems();
  const allowedIds=new Set(['dev-ui-home-1','dev-ui-home-2','dev-ui-travel-1']);
  if(rows.some(row=>!allowedIds.has(row.id)))throw Error('LOCAL_DEVELOPMENT_EXAMPLES_REQUIRE_SEPARATE_DATA');
  const expectedFamilies=new Set(stories.map(story=>story.family));
  const notes=await session.learning.getAllUserNotesWithSummary();
  if(notes.some(note=>!expectedFamilies.has(note.note.family_id)))throw Error('LOCAL_DEVELOPMENT_EXAMPLES_REQUIRE_SEPARATE_DATA');
  const completed=rows.length===3;
  if(completed)return {notes:2,answers:3,created:false};
  const source=Asset.fromModule(require('./fixtures/synthetic-tone.m4a'));
  await source.downloadAsync();session.assertActive();
  if(!source.localUri)throw Error('LOCAL_DEVELOPMENT_AUDIO_UNAVAILABLE');
  for(const example of stories){
    const variants=await session.learning.getQuestionVariantsByFamily(example.family);
    const variant=variants[0];if(!variant)throw Error('LOCAL_DEVELOPMENT_CATALOG_UNAVAILABLE');
    let note=await session.learning.getUserNoteByFamily(example.family);
    let story=note?await session.learning.getInitialStoryByNote(note.id):null;
    if(note&&(!story?.story_text?.startsWith('[개발용 예시]')||!story.audio_asset_id))
      throw Error('LOCAL_DEVELOPMENT_EXAMPLES_WOULD_REPLACE_DATA');
    if(!note){
      const native=getNativeAccountVault();
      const uri=await native.allocateRecordingUri('dev_fixture_'+example.key+'_'+Date.now().toString(36));
      const reservation=await session.learning.beginRecordingDraft(uri);session.assertActive();
      const target=new File(uri);if(target.exists)throw Error('LOCAL_DEVELOPMENT_FILE_EXISTS');
      target.create({overwrite:false});target.write(await new File(source.localUri).bytes());
      const asset:AudioAsset={id:PREFIX+example.key+'-tone',file_uri:uri,relative_path:uri.split('/').pop()!,
        duration_ms:8000,file_size_bytes:target.size,mime_type:'audio/m4a',category:'initial_story',state:'verified',created_at:new Date().toISOString()};
      const recording=await session.learning.finishRecordingDraft(reservation,asset);
      const saved=await session.learning.saveInitialStoryAndNote({familyId:example.family,questionVariantId:variant.id,
        promptSnapshot:variant.prompt_en,variantVersion:variant.variant_version,inputType:'both',storyText:example.story,
        initialScriptContent:example.script,scriptSourceType:'development_fixture',recording});
      note=saved.note;story=saved.story;
    }
    const versions=await session.learning.getAnswerVersionsByNote(note.id);
    const first=versions.find(version=>version.source_type==='development_fixture');
    if(!first||!story?.audio_asset_id)throw Error('LOCAL_DEVELOPMENT_EXAMPLES_INCOMPLETE');
    const total=example.key==='home'?2:1;
    for(let index=1;index<=total;index++){
      const id=PREFIX+example.key+'-'+index;
      if(rows.some(row=>row.id===id))continue;
      const script=index===1?first:await session.learning.createAnswerVersion(note.id,
        '[DEV SAMPLE] My new home is convenient because I can walk to work. I enjoy the quiet neighborhood.','development_fixture','simple',false);
      const selected=variants[index-1]||variant;
      const now=new Date(Date.now()+(index-1)*1000).toISOString();
      const record=await session.learning.saveQuestionLearningRecord({id,note_id:note.id,question_variant_id:selected.id,
        audio_asset_id:story.audio_asset_id,answer_version_id:script.id,practice_session_id:null,practice_attempt_id:null,
        transcript_raw:'[DEV SAMPLE] Generated tone; this text is an explicit UI fixture, not a transcript.',
        answer_generation_json:JSON.stringify({schema_version:'1.1',status:'ready',answer:script.content,feedback_cards:[],
          expressions:[{english_expression:example.expression,meaning_ko:example.meaning,usage_example:example.script,source_type:'answer'}],
          provider_metadata:{provider:'gateway_mock'}}),practice_analysis_json:'{}',created_at:now,completed_at:now});
      await session.learning.registerAnswerScript(record.id);
      await session.learning.completeFeedbackReveal(record.id,2);
    }
  }
  session.assertActive();return {notes:2,answers:3,created:true};
}