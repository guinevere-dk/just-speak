// Fixture-only separate-process driver. Existing TypeScript transpilation; no network/provider/env credentials.
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'), {
  compilerOptions: { module:ts.ModuleKind.CommonJS, esModuleInterop:true },
}).outputText,filename);
const { SqliteCommerceRepository } = require('../../src/commerce/storage/sqliteCommerceRepository.ts');
const [file, jobId, receiptFile] = process.argv.slice(2);
const repo = new SqliteCommerceRepository(file,path.dirname(file),{
  packageName:'com.justspeak.app',productIds:['fixture-product'],maxVerificationAgeMs:5000,
},()=>1000);
const account = { kind:'signed_in',identity:{ accountId:'a',provider:'google',subject:'fixture-subject' },
  session:{ sessionId:'fixture-session-a',accountId:'a',expiresAtMs:10000,revoked:false } };
try {
  const result = repo.reserve(account,{ accountId:'a',allocationId:'allocation-a',jobId,fingerprint:'fixture-digest',credits:1 });
  fs.writeFileSync(receiptFile,JSON.stringify({ status:result.status }));
} catch (error) { fs.writeFileSync(receiptFile,JSON.stringify({ status:error.message })); }
finally { repo.close(); }
