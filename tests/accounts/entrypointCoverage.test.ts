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
test('account foundation stays disabled and is not imported by app, gateway or legacy storage/services',()=>{
  const files=['App.tsx','src/server/gatewayServer.ts',...Object.keys(VAULT_ENTRYPOINT_INVENTORY)];
  for(const file of files)expect(readFileSync(resolve(__dirname,'../..',file),'utf8')).not.toMatch(/from\s+['"][^'"]*(?:accounts\/|scopedLearningRepository)/);
});
