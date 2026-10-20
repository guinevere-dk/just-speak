import {inspectLocalLearning,exportLocalLearning,transferErrorCopy} from '../../src/accounts/learningTransferService';
const mockBridge={exportFile:jest.fn(async()=>true)};
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{LearningTransfer:mockBridge}}));
beforeEach(()=>jest.clearAllMocks());
function fixture(sizes:number[]){let active=true;const session={snapshot:{ownerKey:'synthetic-owner'},assertActive:()=>{if(!active)throw Error('VAULT_SESSION_STALE');},learning:{captureTransfer:jest.fn(async()=>({data:{rows:{user_question_notes:Array(7).fill({})}},audio:sizes.map((size,i)=>({id:String(i),size,fileUri:'synthetic-'+i}))}))}};
 const state={phase:'ready',generation:1,session,account:{emailVerified:true}};const controller={snapshot:()=>state,getIdToken:jest.fn(async()=> 'synthetic')};return {controller:controller as any,session,invalidate:()=>active=false};}
test('explicit backup summary returns counts and bytes only without a password, bridge operation or source change',async()=>{
 const f=fixture([100,200]);expect(await inspectLocalLearning(f.controller)).toEqual({notes:7,recordings:2,bytes:300,requiredFreeBytes:80*1024*1024,withinLimits:true});expect(f.controller.getIdToken).toHaveBeenCalledWith(true);expect(mockBridge.exportFile).not.toHaveBeenCalled();
});
test.each([{sizes:[8*1024*1024+1]},{sizes:[7*1024*1024,7*1024*1024]}])('over-limit backup never opens the file writer',async ({sizes})=>{const f=fixture(sizes);expect((await inspectLocalLearning(f.controller)).withinLimits).toBe(false);await expect(exportLocalLearning(f.controller,'synthetic-test-password')).rejects.toThrow('TRANSFER_LIMIT_EXCEEDED');expect(mockBridge.exportFile).not.toHaveBeenCalled();});
test('account invalidation during auth prevents even metadata capture',async()=>{const f=fixture([100]);f.controller.getIdToken.mockImplementation(async()=>{f.invalidate();return 'synthetic';});await expect(inspectLocalLearning(f.controller)).rejects.toThrow('VAULT_SESSION_STALE');expect(f.session.learning.captureTransfer).not.toHaveBeenCalled();});
test.each(['TRANSFER_STORAGE_LOW','TRANSFER_LIMIT_EXCEEDED','TRANSFER_IO','TRANSFER_FILE_ACCESS','TRANSFER_CANCELLED','TRANSFER_UNSUPPORTED_FORMAT','TRANSFER_SOURCE_CHANGED','TRANSFER_OWNER_REQUIRED'])('fixed backup error %s has distinct action guidance and never exposes raw fields',code=>{
 const copy=transferErrorCopy({code,message:'secret-path-token-password'},'export');expect(copy).not.toContain('secret');expect(copy).not.toBe(transferErrorCopy(Error('unknown'),'export'));
});
test('unknown save errors do not ask for a backup password, and unknown open errors do not claim corruption',()=>{expect(transferErrorCopy(Error('private'),'export')).not.toContain('비밀번호');expect(transferErrorCopy(Error('private'),'verify')).toContain('비밀번호');expect(transferErrorCopy(Error('private'),'verify')).not.toContain('손상되었');});

test('non-string native error codes cannot break the fallback message',()=>{expect(transferErrorCopy({code:123,message:'private'},'export')).toContain('저장하지 못했어요');});

test.each([undefined,123,'short','x'.repeat(129)])('export rejects missing or invalid password before auth or local reads: %s',async value=>{const f=fixture([100]);await expect(exportLocalLearning(f.controller,value as any)).rejects.toThrow('TRANSFER_OWNER_REQUIRED');expect(f.controller.getIdToken).not.toHaveBeenCalled();expect(f.session.learning.captureTransfer).not.toHaveBeenCalled();expect(mockBridge.exportFile).not.toHaveBeenCalled();});
