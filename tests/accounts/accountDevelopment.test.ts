import {resolveAccountDevelopmentFlags} from '../../src/config/accountDevelopment';
import {ACCOUNT_VAULT_ENABLED} from '../../src/accounts/contracts';

test('production defaults remain closed; no build/string/config value alone activates ownership',()=>{
  expect(ACCOUNT_VAULT_ENABLED).toBe(false);
  for(const value of [null,undefined,{},true,'true',
    {developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true},
    {isDebugBuild:false,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true},
    {isDebugBuild:'true',developmentAccountVaultEnabled:true},
    {isDebugBuild:true,developmentAccountVaultEnabled:'true',developmentGoogleAuthEnabled:true}])
    expect(resolveAccountDevelopmentFlags(value)).toEqual({vaultEnabled:false,googleEnabled:false});
});
test('Google requires the independent strict boolean and approved native debug vault gate',()=>{
  expect(resolveAccountDevelopmentFlags({isDebugBuild:true,developmentAccountVaultEnabled:true}))
    .toEqual({vaultEnabled:true,googleEnabled:false});
  expect(resolveAccountDevelopmentFlags({isDebugBuild:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:'true'}))
    .toEqual({vaultEnabled:true,googleEnabled:false});
  expect(resolveAccountDevelopmentFlags({isDebugBuild:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true}))
    .toEqual({vaultEnabled:true,googleEnabled:true});
});
