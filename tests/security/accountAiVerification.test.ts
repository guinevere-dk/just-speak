
import {randomUUID} from 'crypto';
let mockNative:any={};jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{get AppBuildInfo(){return mockNative;}}}));
import {resolveAccountAiVerification,ACCOUNT_VERIFICATION_ORIGIN} from '../../src/config/accountVerificationClient';
import {assertCanaryAiUnavailable} from '../../src/config/accountCanaryBoundary';
import {AccountExperience} from '../../src/accounts/accountExperience';
import {GatewayTransport} from '../../src/ai/adapters/gatewayTransport';
import {bindAccountGateway,activateGatewaySession} from '../../src/accounts/gatewaySession';
import {getSpeakingAllowance} from '../../src/services/speakingAllowanceService';
import {vaultFixture,accountA} from '../accounts/fixture';
const flags={isDebugBuild:false,internalPlayAccountCanaryEnabled:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true,transferWorkspaceEnabled:true,accountVerificationClientEnabled:true,accountAiVerificationEnabled:true};
let f:Awaited<ReturnType<typeof vaultFixture>>,experience:AccountExperience|undefined;
beforeEach(async()=>{mockNative={...flags};f=await vaultFixture();await f.claim();});afterEach(()=>{experience?.dispose();experience=undefined;activateGatewaySession(null);f.close();jest.restoreAllMocks();});
test.each([{}, {...flags,isDebugBuild:true,developmentAccountCanaryEnabled:true},{...flags,accountAiVerificationEnabled:'true'},{...flags,accountAiVerificationEnabled:false},{...flags,accountVerificationClientEnabled:false},{...flags,transferWorkspaceEnabled:false},{...flags,developmentGoogleAuthEnabled:false}])('incomplete native approval cannot dispatch even with the dedicated destination: %p',native=>{mockNative=native;expect(resolveAccountAiVerification(native)).toBe(false);if((native as any).internalPlayAccountCanaryEnabled)expect(()=>assertCanaryAiUnavailable(ACCOUNT_VERIFICATION_ORIGIN)).toThrow();});
test('native AI verification allows only account-bound exact origin, leaving install/old-live/unbound paths closed',async()=>{
 expect(resolveAccountAiVerification(flags)).toBe(true);for(const origin of [undefined,ACCOUNT_VERIFICATION_ORIGIN+'/', 'https://just-speak-beta-gateway.onrender.com','https://example.invalid'])expect(()=>assertCanaryAiUnavailable(origin)).toThrow();
 const fetchSpy=jest.spyOn(global,'fetch').mockResolvedValue(new Response('{}',{status:200}));
 const session=f.coordinator.current,transport=new GatewayTransport({session,gatewayBaseUrl:ACCOUNT_VERIFICATION_ORIGIN});
 await expect(transport.json('/api/v1/access')).rejects.toMatchObject({code:'SERVICE_NOT_READY'});expect(fetchSpy).not.toHaveBeenCalled();
 const allowance=jest.fn(async()=>({remaining:3,total:3} as any)),headers=jest.fn(async()=>({'X-Verory-Account-Session':'synthetic-session'}));
 const unbind=bindAccountGateway(session,{sessionKey:()=> 'synthetic-session',gatewayOrigin:()=>ACCOUNT_VERIFICATION_ORIGIN,gatewayHeaders:headers,allowance});
 await expect(transport.json('/api/v1/access')).resolves.toEqual({});expect(fetchSpy).toHaveBeenCalledTimes(1);expect(String(fetchSpy.mock.calls[0][0])).toBe(ACCOUNT_VERIFICATION_ORIGIN+'/api/v1/access');
 activateGatewaySession(session);await expect(getSpeakingAllowance()).resolves.toMatchObject({remaining:3});
 unbind();await expect(transport.json('/api/v1/access')).rejects.toMatchObject({code:'SERVICE_NOT_READY'});expect(fetchSpy).toHaveBeenCalledTimes(1);
});
test('approved verification opens AI preflight but leaves checkout/deletion closed despite requested booleans',async()=>{
 const install=jest.fn(async()=>null),network=jest.fn(),store=jest.fn();experience=new AccountExperience(f.coordinator.current,{...accountA,email:null,emailVerified:true},async()=>'',{endpoint:{mode:'connection-canary',baseUrl:ACCOUNT_VERIFICATION_ORIGIN,getInstallToken:install,newRequestId:()=> 'areq_'+randomUUID(),fetch:network},aiEnabled:true,billingEnabled:true,deletionRequestsEnabled:true,createStore:store});
 const connect=jest.spyOn(experience.connection,'refresh').mockResolvedValue(undefined);jest.spyOn(experience.connection,'snapshot').mockReturnValue({phase:'ready',allowance:{remaining:3,total:3,exhausted:false}} as any);
 await expect(experience.beforeAnswer()).resolves.toBeUndefined();expect(connect).toHaveBeenCalledTimes(1);expect(experience.snapshot().aiReady).toBe(true);expect(experience.snapshot().connectionOnly).toBe(false);
 await expect(experience.restore()).rejects.toThrow('BILLING_UNAVAILABLE');await expect(experience.requestDeletion()).rejects.toThrow('ACCOUNT_DELETION_UNAVAILABLE');expect(store).not.toHaveBeenCalled();expect(network).not.toHaveBeenCalled();expect(install).not.toHaveBeenCalled();
});

test.each([false,true])('signed checkout requires available server journal; journal failure=%s leaves free AI ready',async failed=>{
 mockNative={...flags,accountBillingEnabled:true};const offer={productId:'verory_monthly_33',basePlanId:'monthly-33',offerToken:'synthetic-offer',formattedPrice:'12,900원',currencyCode:'KRW',billingPeriod:'P1M',priceAmountMicros:'12900000000'};
 const store={subscribe:jest.fn(()=>({remove:jest.fn()})),cancelPendingPurchase:jest.fn(),getSubscriptionOffers:jest.fn(async()=>[offer]),querySubscriptions:jest.fn(async()=>[]),purchaseSubscription:jest.fn(async()=>[])};
 const {syntheticSubscriptionSale}=require('../helpers/subscriptionLegalFixture');
 experience=new AccountExperience(f.coordinator.current,{...accountA,email:null,emailVerified:true},async()=>'',{endpoint:{mode:'connection-canary',baseUrl:ACCOUNT_VERIFICATION_ORIGIN,getInstallToken:async()=>null,newRequestId:()=> 'areq_'+randomUUID()},aiEnabled:true,billingEnabled:true,saleReadiness:syntheticSubscriptionSale,createStore:()=>store});
 jest.spyOn(experience.connection,'connect').mockResolvedValue(undefined);jest.spyOn(experience.connection,'snapshot').mockReturnValue({phase:'ready',allowance:{plan:'free',remaining:3,total:3,exhausted:false},service:{ageDeclaration:{band:'19_plus'}}} as any);
 jest.spyOn(experience.connection.client,'sessionKey').mockReturnValue('synthetic-session');
 const receipts=jest.spyOn(experience.connection.client,'subscriptionReceipts').mockImplementation(async()=>{if(failed)throw Error('SYNTHETIC_STORAGE_UNAVAILABLE');return [];});
 jest.spyOn(experience.connection.client,'request').mockResolvedValue({available:true,products:[{productId:offer.productId,basePlanId:offer.basePlanId}],obfuscatedAccountId:'synthetic_binding_12345678',subscriptions:[]} as any);
 await experience.connect();expect(receipts).toHaveBeenCalledTimes(1);expect(experience.snapshot()).toMatchObject({phase:'ready',aiReady:true,billingReady:!failed,purchaseReady:!failed,billingError:failed});
 if(failed){expect(store.getSubscriptionOffers).not.toHaveBeenCalled();expect(()=>experience!.reviewPurchase(offer)).toThrow('BILLING_UNAVAILABLE');}
 else{await expect(experience.purchase(offer)).rejects.toThrow('PURCHASE_TERMS_REQUIRED');const ticket=experience.reviewPurchase(offer);await experience.purchase(offer,ticket);expect(store.purchaseSubscription).toHaveBeenCalledTimes(1);}
});
test('the signed billing flag cannot enable a different server origin',async()=>{
 mockNative={...flags,accountBillingEnabled:true};experience=new AccountExperience(f.coordinator.current,{...accountA,email:null,emailVerified:true},async()=>'',{endpoint:{mode:'connection-canary',baseUrl:'https://other.invalid',getInstallToken:async()=>null,newRequestId:()=> 'areq_'+randomUUID()},billingEnabled:true});
 await expect(experience.restore()).rejects.toThrow('BILLING_UNAVAILABLE');
});
