const mockBridge={exportFile:jest.fn(),prepareImport:jest.fn(),materializeImport:jest.fn(),forgetImport:jest.fn()};
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{get LearningTransfer(){return mockBridge;}}}));
import {exportLocalLearning,restoreLocalLearning} from '../../src/accounts/learningTransferService';
let session:any,state:any,controller:any;
beforeEach(()=>{jest.clearAllMocks();mockBridge.forgetImport.mockResolvedValue(undefined);session={assertActive:jest.fn(),snapshot:{ownerKey:'["synthetic","ownerA"]'},learning:{captureTransfer:jest.fn(async()=>({data:{synthetic:true},audio:[]})),previewTransfer:jest.fn(),restoreTransfer:jest.fn()}};
  state={phase:'ready',session,generation:1,account:{emailVerified:true}};controller={snapshot:()=>state,getIdToken:jest.fn(async()=>'synthetic-token-excluded')};});
const password='synthetic-file-passphrase';
test('guest/unverified login is blocked before SDK token or document selector',async()=>{
  for(const invalid of [{...state,account:null},{...state,account:{emailVerified:false}},{...state,phase:'loading'}]){state=invalid;await expect(exportLocalLearning(controller,password)).rejects.toThrow('TRANSFER_OWNER_REQUIRED');}
  expect(controller.getIdToken).not.toHaveBeenCalled();expect(mockBridge.exportFile).not.toHaveBeenCalled();
});

function emptyArchive(){return {format:1,schema:8,owner:session.snapshot.ownerKey,catalog:{question_families:[],question_variants:[]},rows:Object.fromEntries(require('../../src/accounts/learningTransfer').TRANSFER_TABLES.map((name:string)=>[name,[]]))};}

test('completed archive retry checks SQL receipt and never materializes or inserts again',async()=>{
  mockBridge.prepareImport.mockResolvedValue({data:JSON.stringify(emptyArchive()),digest:'a'.repeat(64)});
  session.learning.previewTransfer.mockResolvedValue({repeated:true,counts:{user_question_notes:7}});
  expect((await restoreLocalLearning(controller,password)).repeated).toBe(true);
  expect(mockBridge.materializeImport).not.toHaveBeenCalled();expect(session.learning.restoreTransfer).not.toHaveBeenCalled();
  expect(controller.getIdToken).toHaveBeenCalledTimes(2);expect(mockBridge.forgetImport).toHaveBeenCalledTimes(1);
});

test('account switch during picker clears decrypted RAM and prevents preflight/files/rows',async()=>{
  mockBridge.prepareImport.mockImplementation(async()=>{state={...state,generation:2,session:null};return {data:JSON.stringify(emptyArchive()),digest:'a'.repeat(64)};});
  await expect(restoreLocalLearning(controller,password)).rejects.toThrow('VAULT_SESSION_STALE');
  expect(session.learning.previewTransfer).not.toHaveBeenCalled();expect(mockBridge.materializeImport).not.toHaveBeenCalled();
  expect(mockBridge.forgetImport).toHaveBeenCalledTimes(1);
});

test('cleanup failure never hides the original validation failure',async()=>{
  mockBridge.prepareImport.mockResolvedValue({data:'{"format":99}',digest:'a'.repeat(64)});
  mockBridge.forgetImport.mockRejectedValueOnce(Error('synthetic bridge closed'));
  await expect(restoreLocalLearning(controller,password)).rejects.toThrow('TRANSFER_INVALID');
});
test('export force-checks existing identity and never places authentication token in payload',async()=>{
  await exportLocalLearning(controller,password);expect(controller.getIdToken).toHaveBeenCalledWith(true);
  expect(mockBridge.exportFile).toHaveBeenCalledWith('{"synthetic":true}','[]',session.snapshot.ownerKey,password);
  expect(JSON.stringify(mockBridge.exportFile.mock.calls)).not.toContain('synthetic-token-excluded');
});
test('account change during fresh identity check prevents any record read or document write',async()=>{
  controller.getIdToken.mockImplementation(async()=>{state={...state,generation:2,session:null};return 'synthetic';});
  await expect(exportLocalLearning(controller,password)).rejects.toThrow('VAULT_SESSION_STALE');expect(session.learning.captureTransfer).not.toHaveBeenCalled();expect(mockBridge.exportFile).not.toHaveBeenCalled();
});
test('invalid archive shape is discarded before materializing any audio or learning rows',async()=>{
  mockBridge.prepareImport.mockResolvedValue({data:'{"format":99}',digest:'a'.repeat(64)});
  await expect(restoreLocalLearning(controller,password)).rejects.toThrow('TRANSFER_INVALID');
  expect(mockBridge.materializeImport).not.toHaveBeenCalled();expect(session.learning.restoreTransfer).not.toHaveBeenCalled();expect(mockBridge.forgetImport).toHaveBeenCalledTimes(1);
});
