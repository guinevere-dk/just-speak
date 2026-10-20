import {AppUpdateService,parsePlayUpdateInfo,updateOffer} from '../../src/services/appUpdateService';
import {parseUpdatePolicy,DEFAULT_UPDATE_POLICY as policy} from '../../src/config/appUpdate';
import {appUpdatePolicy} from '../../src/server/appUpdatePolicy';
const info={available:true,versionCode:68,priority:0,inProgress:false,downloaded:false,immediateAllowed:true};
const port=()=>({check:jest.fn(async()=>info),start:jest.fn(async()=>'accepted'),complete:jest.fn(async()=>null),openStore:jest.fn(async()=>null)});
test('only an actually offered newer version can trigger importance; staged/track gaps never force store loops',()=>{
 expect(updateOffer(info,67,policy)).toEqual({available:true,important:false,notify:false});
 expect(updateOffer(info,67,{...policy,importantVersionCode:69}).notify).toBe(false);
 expect(updateOffer(info,67,{...policy,importantVersionCode:68}).important).toBe(true);
 expect(updateOffer({...info,available:false},67,{...policy,importantVersionCode:68}).notify).toBe(false);
 expect(updateOffer(info,68,{...policy,notifyAll:true}).notify).toBe(false);
 expect(updateOffer({...info,priority:4},67,policy).notify).toBe(true);
 expect(updateOffer({...info,inProgress:true,available:false},67,policy).notify).toBe(true);
});
test('strict public policy and Play response parsing reject malformed inputs',()=>{
 for(const code of [-1,NaN,Infinity,1.5,2100000001])expect(()=>parseUpdatePolicy({...policy,importantVersionCode:code})).toThrow();
 expect(()=>parsePlayUpdateInfo({...info,available:'yes'})).toThrow();
 expect(appUpdatePolicy({})).toEqual(policy);expect(appUpdatePolicy({VERORY_UPDATE_NOTIFY_ALL:'1',VERORY_UPDATE_IMPORTANT_VERSION_CODE:'68'}).notifyAll).toBe(true);
 expect(()=>appUpdatePolicy({VERORY_UPDATE_NOTIFY_ALL:'yes'})).toThrow();
});
test('quiet foreground checks are coalesced and cached; explicit check bypasses cooldown',async()=>{
 const native=port();let now=0;const service=new AppUpdateService(native,67,async()=>policy,()=>now);
 await Promise.all([service.check(),service.check()]);expect(native.check).toHaveBeenCalledTimes(1);expect(service.snapshot().notify).toBe(false);
 now=1000;await service.check();expect(native.check).toHaveBeenCalledTimes(1);
 await service.check(true);expect(native.check).toHaveBeenCalledTimes(2);expect(service.snapshot().message).toBeNull();
 now=10*60*1000;await service.check();expect(native.check).toHaveBeenCalledTimes(2);
 now=10*60*1000+1000;await service.check();expect(native.check).toHaveBeenCalledTimes(3);
});
test('missing policy does not block Play updates; network failure never claims latest',async()=>{
 const native=port(),service=new AppUpdateService(native,67,async()=>{throw Error('offline');});await service.check(true);expect(service.snapshot().info?.versionCode).toBe(68);
 native.check.mockRejectedValue(Error('offline'));await service.check(true);expect(service.snapshot().phase).toBe('error');expect(service.snapshot().message).not.toContain('최신');
});
test('latest means no newer version for this Play account and device, not a remote global version',async()=>{
 const native=port();native.check.mockResolvedValue({...info,available:false,versionCode:0});const service=new AppUpdateService(native,67,async()=>policy);await service.check(true);
 expect(service.snapshot().message).toBe('현재 이용 가능한 최신 버전이에요.');expect(native.start).not.toHaveBeenCalled();
});
test('explicit update rechecks eligibility; cancellation does not launch store or automatically retry',async()=>{
 const native=port();native.start.mockResolvedValue('cancelled');const service=new AppUpdateService(native,67,async()=>policy);await service.check();await service.update();
 expect(native.check).toHaveBeenCalledTimes(2);expect(native.start).toHaveBeenCalledTimes(1);expect(native.openStore).not.toHaveBeenCalled();expect(service.snapshot().message).toContain('취소');await service.check();expect(native.start).toHaveBeenCalledTimes(1);
});
test('one update at a time; a downloaded package restarts only after explicit update action',async()=>{
 const native=port();native.check.mockResolvedValue({...info,downloaded:true});const service=new AppUpdateService(native,67,async()=>policy);await service.check();expect(native.complete).not.toHaveBeenCalled();await Promise.all([service.update(),service.update()]);expect(native.complete).toHaveBeenCalledTimes(1);expect(native.start).not.toHaveBeenCalled();
});
test('unsupported in-app flow uses fixed Play listing; a stale offer cannot start a vanished version',async()=>{
 const native=port();native.check.mockResolvedValue({...info,immediateAllowed:false});const service=new AppUpdateService(native,67,async()=>policy);await service.update();expect(native.openStore).toHaveBeenCalledTimes(1);expect(native.start).not.toHaveBeenCalled();
});
test('unmount/account boundary suppresses late state and install callbacks',async()=>{
 const native=port();let done!:(v:any)=>void;native.check.mockImplementation(()=>new Promise(r=>done=r));const service=new AppUpdateService(native,67,async()=>policy);const listener=jest.fn();service.subscribe(listener);const action=service.update();service.close();done(info);await action;expect(native.start).not.toHaveBeenCalled();expect(listener).toHaveBeenCalledTimes(1);
});
