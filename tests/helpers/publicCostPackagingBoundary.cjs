// Executed after the narrow packaging guard, before product tests. These calls
// must fail synchronously before any process/file/network operation occurs.
const assert=require('node:assert/strict');
const denied=/^Error: PACKAGING_EXTERNAL_IO_BLOCKED$/;
assert.throws(()=>require('node:child_process').execFileSync(process.execPath,['-e','process.exit(0)']),denied);
assert.throws(()=>require('node:child_process').spawn('npm',['install']),denied);
assert.throws(()=>require('node:tls').connect({host:'example.invalid',port:443}),denied);
assert.throws(()=>require('node:dgram').createSocket('udp4'),denied);
assert.throws(()=>require('node:fs').readFileSync('synthetic-protected.p12'),denied);
assert.throws(()=>require('node:fs').readFileSync('.env'),denied);
