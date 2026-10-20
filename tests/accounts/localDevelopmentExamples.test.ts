import {NativeModules} from 'react-native';
import {Asset} from 'expo-asset';
import {loadLocalDevelopmentExamples} from '../../src/dev/loadLocalDevelopmentExamples';
jest.mock('react-native',()=>({NativeModules:{AppBuildInfo:{}}}));
jest.mock('expo-asset',()=>({Asset:{fromModule:jest.fn()}}));
jest.mock('expo-file-system',()=>({File:jest.fn(()=>{throw Error('UNEXPECTED_FILE_WRITE');})}));
jest.mock('../../src/dev/fixtures/synthetic-tone.m4a',()=>1);
jest.mock('../../src/accounts/nativeVaultStorage',()=>({getNativeAccountVault:jest.fn(()=>{throw Error('UNEXPECTED_NATIVE_WRITE');})}));
const make=()=>({snapshot:{ownerKey:'guest'},assertActive:jest.fn(),learning:{getAnswerItems:jest.fn(async()=>[]),
  getAllUserNotesWithSummary:jest.fn(async()=>[]),getQuestionVariantsByFamily:jest.fn(async()=>[{id:'variant',family_id:'fam_home_change'}]),
  getUserNoteByFamily:jest.fn(async()=>null),getInitialStoryByNote:jest.fn(async()=>null)}});
beforeEach(()=>{
  jest.clearAllMocks();(globalThis as any).__DEV__=true;
  NativeModules.AppBuildInfo={isDebugBuild:true,localFastDevelopmentEnabled:true};
});
test.each(['production','native-flag','account'])('explicit DEV loader refuses %s before opening any data',async(mode)=>{
  const session=make();
  if(mode==='production')(globalThis as any).__DEV__=false;
  if(mode==='native-flag')NativeModules.AppBuildInfo.localFastDevelopmentEnabled=false;
  if(mode==='account')session.snapshot.ownerKey='real-account';
  await expect(loadLocalDevelopmentExamples(session as any)).rejects.toThrow('FORBIDDEN');
  expect(session.learning.getAnswerItems).not.toHaveBeenCalled();expect(Asset.fromModule).not.toHaveBeenCalled();
});
test('existing non-fixture records are preserved and prevent fixture/file work',async()=>{
  const session=make();session.learning.getAnswerItems.mockResolvedValue([{id:'user-record'}] as never);
  await expect(loadLocalDevelopmentExamples(session as any)).rejects.toThrow('SEPARATE_DATA');expect(Asset.fromModule).not.toHaveBeenCalled();
});
test('existing non-fixture family notes prevent fixture/file work',async()=>{
  const session=make();session.learning.getAllUserNotesWithSummary.mockResolvedValue([{note:{family_id:'another-family'}}] as never);
  await expect(loadLocalDevelopmentExamples(session as any)).rejects.toThrow('SEPARATE_DATA');expect(Asset.fromModule).not.toHaveBeenCalled();
});
test('repeating an already-complete explicit load performs no file or record mutation',async()=>{
  const session=make();session.learning.getAnswerItems.mockResolvedValue([{id:'dev-ui-home-1'},{id:'dev-ui-home-2'},{id:'dev-ui-travel-1'}] as never);
  expect(await loadLocalDevelopmentExamples(session as any)).toEqual({notes:2,answers:3,created:false});expect(Asset.fromModule).not.toHaveBeenCalled();
});
test('a user story under a fixture family is never overwritten or supplied a fixture recording',async()=>{
  const session=make();session.learning.getAllUserNotesWithSummary.mockResolvedValue([{note:{family_id:'fam_home_change'}}] as never);
  session.learning.getUserNoteByFamily.mockResolvedValue({id:'user-note'} as never);
  session.learning.getInitialStoryByNote.mockResolvedValue({story_text:'My actual story',audio_asset_id:'user-audio'} as never);
  (Asset.fromModule as jest.Mock).mockReturnValue({downloadAsync:async()=>{},localUri:'file:///cache/explicit-example.m4a'});
  await expect(loadLocalDevelopmentExamples(session as any)).rejects.toThrow('WOULD_REPLACE_DATA');
});