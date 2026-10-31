import fs from 'fs';
import path from 'path';
import {NativeModules} from 'react-native';
import {LocalDevelopmentApp} from '../../src/dev/LocalDevelopmentApp';
let mockSlots:any[]=[],mockCursor=0;
const mockDatabase=jest.fn(()=>{throw Error('DB_NOT_ALLOWED');});
jest.mock('react',()=>({...jest.requireActual('react'),useState:(initial:any)=>{const i=mockCursor++;return [i in mockSlots?mockSlots[i]:initial,(v:any)=>{mockSlots[i]=typeof v==='function'?v(mockSlots[i]):v;}];},useRef:(v:any)=>({current:v}),useEffect:()=>{}}));
jest.mock('react-native',()=>({NativeModules:{AppBuildInfo:{}},ActivityIndicator:'Spinner',Text:'Text',View:'View',TouchableOpacity:'TouchableOpacity'}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('../../src/ui/primitives',()=>({SafeWindow:'SafeWindow'}));
jest.mock('../../src/data/database',()=>({getDatabase:()=>mockDatabase()}));
jest.mock('../../src/accounts/nativeVaultStorage',()=>({openNativeVaultRegistry:()=>{throw Error('VAULT_NOT_ALLOWED');}}));
jest.mock('../../src/accounts/localVaultCoordinator',()=>({LocalVaultCoordinator:class{constructor(){throw Error('COORDINATOR_NOT_ALLOWED');}}}));
jest.mock('../../AppMain',()=>({AppContent:'AppContent'}));
jest.mock('../../src/dev/SyntheticAccountPreview',()=>({SyntheticAccountPreview:'SyntheticAccountPreview'}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)];
const render=()=>{mockCursor=0;return LocalDevelopmentApp();};
beforeEach(()=>{mockSlots=[];jest.clearAllMocks();(globalThis as any).__DEV__=true;NativeModules.AppBuildInfo={isDebugBuild:true,localFastDevelopmentEnabled:true};});
test.each([[false,true,true],[true,false,true],[true,true,false],[undefined,true,true]])('even retained session/preview state cannot open under a closed gate %s/%s/%s',(dev,debug,local)=>{
 (globalThis as any).__DEV__=dev;NativeModules.AppBuildInfo={isDebugBuild:debug,localFastDevelopmentEnabled:local};
 mockSlots[0]={};mockSlots[7]=true;const tree=render();expect(nodes(tree).some(n=>n.type==='SyntheticAccountPreview'||n.props?.testID==='dev-preview-synthetic')).toBe(false);expect(mockDatabase).not.toHaveBeenCalled();
});
test('requires an existing guest session and explicit click; close returns the same vault, restart starts closed',()=>{
 let tree=render();expect(nodes(tree).some(n=>n.props?.testID==='dev-preview-synthetic')).toBe(false);
 const vault=Object.freeze({learning:Object.freeze({}),audio:Object.freeze({})});mockSlots[0]=vault;tree=render();expect(nodes(tree).some(n=>n.type==='SyntheticAccountPreview')).toBe(false);
 nodes(tree).find(n=>n.props?.testID==='dev-preview-synthetic').props.onPress();tree=render();const preview=nodes(tree).find(n=>n.type==='SyntheticAccountPreview');expect(preview.props.vault).toBeUndefined();preview.props.onClose();tree=render();expect(nodes(tree).find(n=>n.type==='AppContent').props.vault).toBe(vault);
 mockSlots=[vault];tree=render();expect(nodes(tree).some(n=>n.type==='SyntheticAccountPreview')).toBe(false);expect(mockDatabase).not.toHaveBeenCalled();
});
test('production relative import graph excludes all dev previews; new fixture has no persistence/client/network capabilities',()=>{
 const root=path.resolve(__dirname,'../..'),seen=new Set<string>();
 function visit(file:string){if(seen.has(file))return;seen.add(file);const source=fs.readFileSync(file,'utf8');
  for(const m of source.matchAll(/(?:from\s*|require\s*\(|import\s*\()\s*['"](\.[^'"]+)['"]/g)){
   const base=path.resolve(path.dirname(file),m[1]),target=['.ts','.tsx','.js','/index.ts','/index.tsx'].map(s=>base+s).find(f=>fs.existsSync(f));if(target)visit(target);
  }
 }
 visit(path.join(root,'index.ts'));expect([...seen].filter(f=>f.includes(path.sep+'dev'+path.sep))).toEqual([]);
 for(const name of ['syntheticPresentation.ts','SyntheticAccountPreview.tsx']){
  const source=fs.readFileSync(path.join(root,'src/dev',name),'utf8');
  expect(source).not.toMatch(/\b(fetch|XMLHttpRequest|NativeModules|getDatabase|AsyncStorage|openURL|useAiDisclosure)\s*[.(]/);
  expect(source).not.toMatch(/from ['"].*(nativeVault|database|sqlite|file-system|firebase|creditPackClient)/);
 }
 const prod=fs.readFileSync(path.join(root,'android/app/build.gradle'),'utf8');expect(prod).not.toContain('SyntheticAccountPreview');
});
