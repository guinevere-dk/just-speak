const mockBridge={selectImport:jest.fn(),prepareSelectedImport:jest.fn(),cancelSelectedImport:jest.fn(async()=>{}),exportFile:jest.fn(),prepareImport:jest.fn(),verifyImportSources:jest.fn(),materializeImport:jest.fn(),forgetImport:jest.fn()};
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{get LearningTransfer(){return mockBridge;}}}));
import {exportLocalLearning,restoreLocalLearning,verifyLocalLearning,selectLocalLearningFile,forgetLocalLearningSelection} from '../../src/accounts/learningTransferService';
let session:any,state:any,controller:any;
beforeEach(()=>{jest.clearAllMocks();mockBridge.exportFile.mockResolvedValue(true);mockBridge.forgetImport.mockResolvedValue(undefined);session={assertActive:jest.fn(),snapshot:{ownerKey:'["synthetic","ownerA"]'},learning:{captureTransfer:jest.fn(async()=>({data:emptyArchive(),audio:[]})),previewTransfer:jest.fn(),restoreTransfer:jest.fn()}};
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

test('single-device verification compares current records and original audio without preflight/restore/file copies',async()=>{
  const data=emptyArchive();session.learning.captureTransfer.mockResolvedValue({data,audio:[]});
  mockBridge.prepareImport.mockResolvedValue({data:JSON.stringify(data),digest:'b'.repeat(64)});mockBridge.verifyImportSources.mockResolvedValue(true);
  expect((await verifyLocalLearning(controller,password)).counts.user_question_notes).toBe(0);
  expect(mockBridge.verifyImportSources).toHaveBeenCalledWith('[]',session.snapshot.ownerKey,'b'.repeat(64));
  expect(session.learning.captureTransfer).toHaveBeenCalledTimes(2);
  expect(session.learning.previewTransfer).not.toHaveBeenCalled();expect(session.learning.restoreTransfer).not.toHaveBeenCalled();
  expect(mockBridge.materializeImport).not.toHaveBeenCalled();expect(mockBridge.forgetImport).toHaveBeenCalledTimes(1);
});

test('single-device verification rejects changed records or audio and clears plaintext RAM',async()=>{
  const data=emptyArchive();mockBridge.prepareImport.mockResolvedValue({data:JSON.stringify(data),digest:'b'.repeat(64)});
  session.learning.captureTransfer.mockResolvedValue({data:{...data,owner:'changed'},audio:[]});
  await expect(verifyLocalLearning(controller,password)).rejects.toThrow('TRANSFER_SOURCE_CHANGED');expect(mockBridge.verifyImportSources).not.toHaveBeenCalled();
  session.learning.captureTransfer.mockResolvedValue({data,audio:[]});mockBridge.verifyImportSources.mockResolvedValue(false);
  await expect(verifyLocalLearning(controller,password)).rejects.toThrow('TRANSFER_SOURCE_CHANGED');
  expect(mockBridge.materializeImport).not.toHaveBeenCalled();expect(mockBridge.forgetImport).toHaveBeenCalledTimes(2);
});

test('records edited during the audio comparison invalidate the pre-deletion verification result',async()=>{
  const data=emptyArchive();mockBridge.prepareImport.mockResolvedValue({data:JSON.stringify(data),digest:'b'.repeat(64)});
  session.learning.captureTransfer.mockResolvedValueOnce({data,audio:[]}).mockResolvedValueOnce({data:{...data,owner:'changed'},audio:[]});
  mockBridge.verifyImportSources.mockResolvedValue(true);
  await expect(verifyLocalLearning(controller,password)).rejects.toThrow('TRANSFER_SOURCE_CHANGED');expect(mockBridge.materializeImport).not.toHaveBeenCalled();
});
test('export force-checks existing identity and never places authentication token in payload',async()=>{
  await exportLocalLearning(controller,password);expect(controller.getIdToken).toHaveBeenCalledWith(true);
  expect(mockBridge.exportFile).toHaveBeenCalledWith(JSON.stringify(emptyArchive()),'[]',session.snapshot.ownerKey,password);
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
test('user document selection cancellation performs no restore/preflight/write and never becomes a successful backup',async()=>{
 mockBridge.exportFile.mockRejectedValue({code:'TRANSFER_CANCELLED'});await expect(exportLocalLearning(controller,password)).rejects.toMatchObject({code:'TRANSFER_CANCELLED'});
 expect(session.learning.restoreTransfer).not.toHaveBeenCalled();expect(mockBridge.materializeImport).not.toHaveBeenCalled();
 mockBridge.prepareImport.mockRejectedValue({code:'TRANSFER_CANCELLED'});await expect(restoreLocalLearning(controller,password)).rejects.toMatchObject({code:'TRANSFER_CANCELLED'});
 expect(session.learning.previewTransfer).not.toHaveBeenCalled();expect(session.learning.restoreTransfer).not.toHaveBeenCalled();expect(mockBridge.forgetImport).not.toHaveBeenCalled();
});

test('a non-success bridge response never becomes a confirmed file save',async()=>{mockBridge.exportFile.mockResolvedValueOnce(false);await expect(exportLocalLearning(controller,password)).rejects.toThrow('TRANSFER_SAVE_UNCONFIRMED');});

test('file-first selection neither decrypts nor restores until its password is supplied; restore uses the exact selected file once',async()=>{
 mockBridge.selectImport.mockResolvedValue({selection:'12345678-1234-1234-1234-123456789abc'});const ticket=await selectLocalLearningFile(controller);
 expect(mockBridge.prepareSelectedImport).not.toHaveBeenCalled();expect(mockBridge.prepareImport).not.toHaveBeenCalled();expect(session.learning.restoreTransfer).not.toHaveBeenCalled();
 mockBridge.prepareSelectedImport.mockResolvedValue({data:JSON.stringify(emptyArchive()),digest:'c'.repeat(64)});session.learning.previewTransfer.mockResolvedValue({repeated:true,counts:{user_question_notes:0}});
 await restoreLocalLearning(controller,password,ticket);expect(mockBridge.prepareSelectedImport).toHaveBeenCalledWith(session.snapshot.ownerKey,'12345678-1234-1234-1234-123456789abc',password);expect(mockBridge.prepareImport).not.toHaveBeenCalled();expect(mockBridge.cancelSelectedImport).toHaveBeenCalledTimes(1);
 await expect(restoreLocalLearning(controller,password,ticket)).rejects.toThrow('VAULT_SESSION_STALE');expect(mockBridge.prepareSelectedImport).toHaveBeenCalledTimes(1);
});
test('cancelled selected file cannot be replayed and an account change during decrypt clears private staging',async()=>{
 mockBridge.selectImport.mockResolvedValue({selection:'12345678-1234-1234-1234-123456789abc'});const ticket=await selectLocalLearningFile(controller);await forgetLocalLearningSelection(ticket);await expect(restoreLocalLearning(controller,password,ticket)).rejects.toThrow('VAULT_SESSION_STALE');expect(mockBridge.prepareSelectedImport).not.toHaveBeenCalled();
 const next=await selectLocalLearningFile(controller);mockBridge.prepareSelectedImport.mockImplementationOnce(async()=>{state={...state,generation:2};return {data:JSON.stringify(emptyArchive()),digest:'d'.repeat(64)};});await expect(restoreLocalLearning(controller,password,next)).rejects.toThrow('VAULT_SESSION_STALE');expect(mockBridge.forgetImport).toHaveBeenCalledWith('d'.repeat(64));expect(session.learning.previewTransfer).not.toHaveBeenCalled();
});
