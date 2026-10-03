// Fixture-only separate-process driver. Existing TypeScript transpilation; no network/provider/env credentials.
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'), {
  compilerOptions: { module:ts.ModuleKind.CommonJS, esModuleInterop:true },
}).outputText,filename);
const { SqliteCommerceRepository } = require('../../src/commerce/storage/sqliteCommerceRepository.ts');
const [file, jobId, receiptFile, action = 'reserve', resultId = 'res_' + 'a'.repeat(32)] = process.argv.slice(2);
const receipt = { resultId,resultSha256:'b'.repeat(64) };
const Database = require('better-sqlite3');
if (action === 'crash-migration') {
  const original = Database.prototype.exec;
  Database.prototype.exec = function(sql) {
    const result = original.call(this,sql);
    if (sql.startsWith('CREATE TABLE commerce_result_receipts')) {
      fs.writeFileSync(receiptFile,JSON.stringify({ stage:'migration-tables-before-version-commit' }));
      process.kill(process.pid,'SIGKILL');
    }
    return result;
  };
}
if (action === 'crash-before-commit') {
  const original = Database.prototype.prepare;
  Database.prototype.prepare = function(sql) {
    const statement = original.call(this,sql);
    if (sql.startsWith('INSERT INTO commerce_credit_events')) {
      const run = statement.run.bind(statement);
      statement.run = (...args) => {
        const result = run(...args);
        if (args[2] === 'committed') {
          fs.writeFileSync(receiptFile,JSON.stringify({ stage:'receipt-ledger-event-before-commit' }));
          process.kill(process.pid,'SIGKILL');
        }
        return result;
      };
    }
    return statement;
  };
}
const repo = new SqliteCommerceRepository(file,path.dirname(file),{
  packageName:'com.justspeak.app',productIds:['fixture-product'],maxVerificationAgeMs:5000,
},()=>1000);
const account = { kind:'signed_in',identity:{ accountId:'a',provider:'google',subject:'fixture-subject' },
  session:{ sessionId:'fixture-session-a',accountId:'a',expiresAtMs:10000,revoked:false } };
try {
  const result = action === 'complete' || action === 'crash-before-commit' ? repo.completeResult(account,jobId,receipt)
    : action === 'acknowledge' ? repo.acknowledgeResult(account,jobId,receipt)
    : action === 'refund' ? repo.refund('a',jobId)
    : action === 'release' ? repo.release('a',jobId)
    : action === 'reconcile' ? repo.reconcileResult(account,jobId)
    : repo.reserve(account,{ accountId:'a',allocationId:'allocation-a',jobId,fingerprint:'fixture-digest',credits:1 });
  fs.writeFileSync(receiptFile,JSON.stringify(result));
} catch (error) { fs.writeFileSync(receiptFile,JSON.stringify({ status:error.message })); }
finally { repo.close(); }
