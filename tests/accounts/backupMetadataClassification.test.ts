import {mkdtempSync, mkdirSync, writeFileSync, lstatSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
const {inspectDirectoryMetadata, inspectClassifiedServiceMetadata} = require('../../scripts/recovery/inspectBackupMetadata.cjs');
const root = mkdtempSync(join(tmpdir(), 'just-speak-metadata-classification-'));
let sequence = 0;
function fixture() {const dir=join(root,String(sequence++)); mkdirSync(dir); writeFileSync(join(dir,'gateway.sqlite'),'SYNTHETIC_DB'); return dir;}

test('Account exact secrets directory is protected, never entered or approved', () => {
  const dir=fixture(); mkdirSync(join(dir,'secrets')); writeFileSync(join(dir,'secrets','sensitive-name.key'),'SYNTHETIC_SECRET');
  const fs=require('node:fs'), real=fs.opendirSync;
  const spy=jest.spyOn(fs,'opendirSync').mockImplementation((p: unknown)=>{if(p!==dir)throw Error('DESCENT_FORBIDDEN');return real(p);});
  try {
    const result=inspectDirectoryMetadata(dir,'account');
    expect(result).toMatchObject({status:'BLOCKED',contentsRead:false,unexpected:{directories:0},
      classification:{protectedDirectories:[{name:'secrets',category:'PROTECTED_SECRET_CONTAINER',preserve:true,contentsInspected:false}],classifiedContentsComplete:false}});
    expect(JSON.stringify(result)).not.toMatch(/SYNTHETIC_SECRET|sensitive-name|just-speak-metadata-classification/);
  } finally {spy.mockRestore();}
});
test.each(['gateway',undefined])('secrets name does not broaden non-Account classification %s', role => {
  const dir=fixture(); mkdirSync(join(dir,'secrets'));
  const result=inspectDirectoryMetadata(dir,role); expect(result.unexpected.directories).toBe(1);
  expect(result.classification?.protectedDirectories ?? []).toEqual([]);
});
test('unknown files disclose aggregate size only and remain preserved/incomplete', () => {
  const dir=fixture(); writeFileSync(join(dir,'personal-unreviewed.txt'),'12345'); mkdirSync(join(dir,'private-name'));
  const result=inspectDirectoryMetadata(dir,'account');
  expect(result).toMatchObject({status:'BLOCKED',unexpected:{files:1,directories:1},classification:{unexpectedRegularFileBytes:'5',preserveAllUnexpected:true,unknownNamesExposed:false}});
  expect(JSON.stringify(result)).not.toMatch(/personal-unreviewed|private-name/);
  expect(lstatSync(join(dir,'personal-unreviewed.txt')).size).toBe(5);
});
test('secrets as a regular file remains unknown rather than classified', () => {
  const dir=fixture();writeFileSync(join(dir,'secrets'),'123');
  const result=inspectDirectoryMetadata(dir,'account');expect(result.unexpected.files).toBe(1);expect(result.classification.protectedDirectories).toEqual([]);
});
test('classification rejects an unknown role', () => {
  expect(inspectDirectoryMetadata(fixture(),'other')).toMatchObject({code:'CLASSIFICATION_INVALID'});
});
test('deployed source and service binding are checked before reading any directory', () => {
  const env={RENDER:'true',RENDER_SERVICE_ID:'srv-db9j7ndg1s2s738ts8mg',BETA_PERSISTENT_ROOT:'/var/data',
    BETA_STORE_PATH:'/var/data/verory-account-verification/gateway.sqlite',RENDER_GIT_COMMIT:'0'.repeat(40)};
  const spy=jest.spyOn(require('node:fs'),'opendirSync');
  try {expect(inspectClassifiedServiceMetadata('account',env,'linux')).toMatchObject({code:'SERVICE_BINDING_MISMATCH'});expect(spy).not.toHaveBeenCalled();}
  finally {spy.mockRestore();}
});
