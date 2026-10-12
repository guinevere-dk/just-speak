import {resolveAccountDevelopmentFlags,resolveInternalPlayAccountCanary} from '../../src/config/accountDevelopment';
import {ACCOUNT_VAULT_ENABLED} from '../../src/accounts/contracts';

test('production defaults remain closed; no build/string/config value alone activates ownership',()=>{
  expect(ACCOUNT_VAULT_ENABLED).toBe(false);
  for(const value of [null,undefined,{},true,'true',
    {developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true},
    {isDebugBuild:false,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true},
    {isDebugBuild:'true',developmentAccountVaultEnabled:true},
    {isDebugBuild:true,developmentAccountVaultEnabled:'true',developmentGoogleAuthEnabled:true}])
    expect(resolveAccountDevelopmentFlags(value)).toEqual({vaultEnabled:false,googleEnabled:false,canaryEnabled:false});
});
test('internal Play needs exact native non-Debug build, independent internal boolean, vault and Google gates',()=>{
  const internal={isDebugBuild:false,internalPlayAccountCanaryEnabled:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true};
  expect(resolveInternalPlayAccountCanary(internal)).toBe(true);
  expect(resolveAccountDevelopmentFlags(internal)).toEqual({vaultEnabled:true,googleEnabled:true,canaryEnabled:true});
  for(const invalid of [{...internal,isDebugBuild:true},{...internal,isDebugBuild:'false'},
    {...internal,internalPlayAccountCanaryEnabled:'true'},{...internal,internalPlayAccountCanaryEnabled:false},
    {...internal,developmentAccountVaultEnabled:false},{...internal,developmentGoogleAuthEnabled:false}]){
    expect(resolveInternalPlayAccountCanary(invalid)).toBe(false);
    expect(resolveAccountDevelopmentFlags(invalid).canaryEnabled).toBe(false);
  }
});
test('Google requires the independent strict boolean and approved native debug vault gate',()=>{
  expect(resolveAccountDevelopmentFlags({isDebugBuild:true,developmentAccountVaultEnabled:true}))
    .toEqual({vaultEnabled:true,googleEnabled:false,canaryEnabled:false});
  expect(resolveAccountDevelopmentFlags({isDebugBuild:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:'true'}))
    .toEqual({vaultEnabled:true,googleEnabled:false,canaryEnabled:false});
  expect(resolveAccountDevelopmentFlags({isDebugBuild:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true}))
    .toEqual({vaultEnabled:true,googleEnabled:true,canaryEnabled:false});
});
test('canary requires independent exact native debug and vault opt-in; old builds, strings and release stay closed',()=>{
  for(const value of [null,{},
    {isDebugBuild:false,developmentAccountVaultEnabled:true,developmentAccountCanaryEnabled:true},
    {isDebugBuild:true,developmentAccountVaultEnabled:false,developmentAccountCanaryEnabled:true},
    {isDebugBuild:true,developmentAccountVaultEnabled:true,developmentAccountCanaryEnabled:'true'}])
    expect(resolveAccountDevelopmentFlags(value).canaryEnabled).toBe(false);
  expect(resolveAccountDevelopmentFlags({isDebugBuild:true,developmentAccountVaultEnabled:true,developmentAccountCanaryEnabled:true}).canaryEnabled).toBe(true);
});
