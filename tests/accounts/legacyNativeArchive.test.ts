import crypto from 'crypto';
const {verifyBuffers}=require('../../scripts/recovery/verifyLegacyNativeArchive.cjs');
const archive=Buffer.from('synthetic public archive');
const integrity='sha512-'+crypto.createHash('sha512').update(archive).digest('base64');
test('archive SRI and native installed bytes must both match',()=>{
 const b=Buffer.from('synthetic binary');
 expect(verifyBuffers(archive,integrity,b,b)).toMatchObject({archiveSRI:true,installedBinaryMatchesArchive:true,nativeBytes:b.length});
});
test('observed-only archive hash cannot replace a trusted SRI',()=>expect(()=>verifyBuffers(Buffer.from('changed'),integrity,archive,archive)).toThrow('SRI'));
test('matching archive does not approve a different installed native binary',()=>expect(()=>verifyBuffers(archive,integrity,archive,Buffer.from('other'))).toThrow('BINARY_MISMATCH'));
test('missing binary or wrong integrity algorithm is rejected',()=>{
 expect(()=>verifyBuffers(archive,integrity,Buffer.alloc(0),Buffer.alloc(0))).toThrow('BINARY');
 expect(()=>verifyBuffers(archive,'sha256-observed',archive,archive)).toThrow('INPUT');
});
