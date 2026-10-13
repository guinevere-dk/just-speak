import { readFileSync } from 'fs';
import { resolve } from 'path';
import ts from 'typescript';
import { VAULT_ENTRYPOINT_INVENTORY } from '../../src/accounts/entrypointInventory';
import { ScopedLearningRepository } from '../../src/data/scopedLearningRepository';

test('every exported learning-storage/service callable remains explicitly scoped, pure or blocked',()=>{
  for(const [file,mapping] of Object.entries(VAULT_ENTRYPOINT_INVENTORY)) {
    const source=ts.createSourceFile(file,readFileSync(resolve(__dirname,'../..',file),'utf8'),ts.ScriptTarget.Latest,true);
    const names:string[]=[];
    for(const statement of source.statements) {
      if(!ts.canHaveModifiers(statement) || !ts.getModifiers(statement)?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword))continue;
      if(ts.isFunctionDeclaration(statement)&&statement.name)names.push(statement.name.text);
      if(ts.isVariableStatement(statement))for(const d of statement.declarationList.declarations)
        if(ts.isIdentifier(d.name)&&d.initializer&&(ts.isArrowFunction(d.initializer)||ts.isFunctionExpression(d.initializer)))names.push(d.name.text);
    }
    expect({file,names:names.sort()}).toEqual({file,names:Object.keys(mapping).sort()});
    for(const target of Object.values(mapping))if(!['pure','blocked_admin','blocked_remote','session_lifecycle'].includes(target))
      expect(typeof ScopedLearningRepository.prototype[target as keyof ScopedLearningRepository]).toBe('function');
  }
});
test('account activation remains gated and mobile app never imports Node fixture adapters',()=>{
  expect(readFileSync(resolve(__dirname,'../../src/accounts/contracts.ts'),'utf8')).toMatch(/ACCOUNT_VAULT_ENABLED = false/);
  for(const file of ['App.tsx','AppMain.tsx','src/accounts/AccountAppBoundary.tsx','src/server/gatewayServer.ts'])
    expect(readFileSync(resolve(__dirname,'../..',file),'utf8')).not.toMatch(/from\s+['"][^'"]*(?:nodeVaultStorage|nodeDatabase)/);
});

test('disabled account flag checks ownership metadata before legacy database startup and preview reauthorizes drafts',()=>{
  const app=readFileSync(resolve(__dirname,'../../AppMain.tsx'),'utf8');
  expect(app.indexOf('await hasNativeVaultOwnershipMetadata()')).toBeLessThan(app.indexOf('const database = vault?'));
  expect(app).toContain("throw Error('VAULT_ACTIVATION_REQUIRED')");
  const panel=readFileSync(resolve(__dirname,'../../src/ui/RecorderPanel.tsx'),'utf8');
  expect(panel).toContain('<AudioPlayback authorize={draft.authorizePlayback}');
});
