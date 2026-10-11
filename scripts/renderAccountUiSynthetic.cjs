'use strict';
// Offline source-based layout reproduction. Synthetic fixtures only; not a
// device capture or a substitute for Android font/IME/accessibility QA.
const fs=require('fs'),path=require('path'),vm=require('vm'),cp=require('child_process');
const ts=require('typescript'),React=require('react');
const root=path.resolve(__dirname,'..'),baseline='7b9a6cda2abba9f3ab7b187ac6de40fb51280f81';
const output=path.join(root,'artifacts/verification-20261011/bedtime-ui-v31');fs.mkdirSync(output,{recursive:true});
let scenario,activeName,stateIndex,cache,before;
const react={...React,useEffect:()=>{},useRef:value=>({current:value}),useSyncExternalStore:()=>{},
  useState:value=>{const slot=stateIndex++;const override=scenario.states?.[activeName];return [override&&slot<override.length?override[slot]:value,()=>{}];}};
const native={Platform:{OS:'android'},Keyboard:{isVisible:()=>!!scenario.keyboard,dismiss:()=>{},addListener:()=>({remove:()=>{}})},
  useWindowDimensions:()=>({width:scenario.width,height:scenario.height,fontScale:scenario.scale}),StyleSheet:{create:v=>v,hairlineWidth:.5},
  AppState:{addEventListener:()=>({remove:()=>{}})},Linking:{openURL:()=>Promise.reject(Error('SYNTHETIC_ONLY'))}};
for(const name of ['View','Text','TextInput','ScrollView','KeyboardAvoidingView','ActivityIndicator','TouchableOpacity','Pressable','Modal'])native[name]=name;
const uiFiles=new Set(['src/ui/theme.ts','src/ui/primitives.tsx','src/features/settings/AccountSection.tsx','src/features/billing/SubscriptionSection.tsx','src/accounts/AccountAppBoundary.tsx']);
function load(file){
  if(cache[file])return cache[file].exports;const module={exports:{}};cache[file]=module;
  const source=before?cp.execFileSync('git',['show',`${baseline}:${file}`],{cwd:root,encoding:'utf8'}):fs.readFileSync(path.join(root,file),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
  const requireUi=id=>{
    if(id==='react')return {...react,__esModule:true,default:react};if(id==='react-native')return native;
    if(id==='react-native-safe-area-context')return {SafeAreaView:'SafeAreaView'};
    if(id==='@expo/vector-icons/Feather')return {__esModule:true,default:'Feather'};
    if(id.endsWith('accountDevelopment'))return {getAccountDevelopmentFlags:()=>({vaultEnabled:true,googleEnabled:true})};
    const relative=path.relative(root,path.resolve(path.dirname(path.join(root,file)),id)).replaceAll('\\','/');
    const dependency=[relative+'.ts',relative+'.tsx'].find(p=>uiFiles.has(p));if(dependency)return load(dependency);
    return {}; // Auth/storage/billing effects are never invoked in this renderer.
  };
  vm.runInNewContext(`(function(require,module,exports){${code}\n})`,{console})(requireUi,module,module.exports);return module.exports;
}
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const flatten=style=>Array.isArray(style)?Object.assign({},...style.map(flatten)):style||{};
function css(style){return Object.entries(flatten(style)).filter(([,v])=>v!==undefined&&typeof v!=='object').map(([k,v])=>{
  if(k==='paddingHorizontal')return `padding-left:${v}px;padding-right:${v}px`;if(k==='paddingVertical')return `padding-top:${v}px;padding-bottom:${v}px`;
  if(k==='marginVertical')return `margin-top:${v}px;margin-bottom:${v}px`;if(k==='marginHorizontal')return `margin-left:${v}px;margin-right:${v}px`;
  if(k==='fontVariant')return '';if(k==='flex')return `flex:${v} 1 0%`;
  if(['fontSize','lineHeight'].includes(k))v=Number(v)*scenario.scale;
  const unitless=['flexGrow','flexShrink','fontWeight','opacity','zIndex'];
  return `${k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}:${typeof v==='number'&&!unitless.includes(k)?v+'px':v}`;
}).join(';');}
function elements(node){if(!node||typeof node!=='object')return [];if(Array.isArray(node))return node.flatMap(elements);return [node,...elements(node.props?.children)];}
function render(node){
  if(node===null||node===undefined||typeof node==='boolean')return '';if(Array.isArray(node))return node.map(render).join('');if(typeof node!=='object')return esc(node);
  if(node.type===React.Fragment)return render(node.props.children);
  if(typeof node.type==='function'){
    const parent=activeName,parentIndex=stateIndex;activeName=node.type.name;stateIndex=0;let tree=node.type(node.props);
    if(activeName==='AccountSection'){const modal=elements(tree).find(n=>n.type==='Modal'&&n.props.visible);if(modal)tree=modal;}
    const result=render(tree);activeName=parent;stateIndex=parentIndex;return result;
  }
  const {children,style,testID}=node.props||{},tag=node.type;
  if(tag==='Modal'&&!node.props.visible)return '';if(tag==='Feather')return '<span aria-hidden="true" class="icon">□</span>';
  if(tag==='ActivityIndicator')return '<span role="progressbar" class="spinner"></span>';
  if(tag==='TextInput')return `<input aria-label="${esc(node.props.accessibilityLabel)}" data-testid="${esc(testID||'')}" style="${esc(css(style))}" value="${esc(node.props.secureTextEntry?'●'.repeat(node.props.value?.length||0):node.props.value||'')}" placeholder="${esc(node.props.placeholder||'')}" ${node.props.editable===false?'disabled':''}>`;
  if(tag==='Text')return `<div class="text" style="${esc(css(style))}">${render(children)}</div>`;
  if(tag==='ScrollView')return `<div class="scroll"><div class="view" style="${esc(css(node.props.contentContainerStyle))}">${render(children)}</div></div>`;
  const button=['TouchableOpacity','Pressable'].includes(tag),type=button?'button':'div';
  return `<${type} class="view ${button?'button':''}" ${button&&node.props.disabled?'disabled':''} data-testid="${esc(testID||'')}" style="${esc(css(style))}">${render(children)}</${type}>`;
}
function inertTree(node){
  if(node===null||node===undefined||typeof node==='boolean')return null;if(Array.isArray(node))return node.map(inertTree).flat().filter(n=>n!==null);if(typeof node!=='object')return String(node);
  if(node.type===React.Fragment)return inertTree(node.props.children);
  if(typeof node.type==='function'){
    const parent=activeName,parentIndex=stateIndex;activeName=node.type.name;stateIndex=0;let tree=node.type(node.props);
    if(activeName==='AccountSection'){const modal=elements(tree).find(n=>n.type==='Modal'&&n.props.visible);if(modal)tree=modal;}
    const result=inertTree(tree);activeName=parent;stateIndex=parentIndex;return result;
  }
  if(node.type==='Modal'&&!node.props.visible)return null;
  const children=inertTree(node.props.children);
  return {type:node.type,style:flatten(node.props.style),contentStyle:flatten(node.props.contentContainerStyle),testID:node.props.testID,
    value:node.props.secureTextEntry?'●'.repeat(node.props.value?.length||0):node.props.value,placeholder:node.props.placeholder,disabled:node.props.disabled||node.props.editable===false,
    children:Array.isArray(children)?children:children===null?[]:[children]};
}
const account={issuer:'https://securetoken.google.com/verory',subject:'synthetic-ui-only',email:'synthetic.long.account.display@example.invalid',emailVerified:false,providers:['password']};
const cases=[
  {id:'verification-320',title:'인증 화면 · 작은 화면 320px',width:320,height:640,scale:1,kind:'guard',state:{phase:'verification',configured:true,account,session:null,generation:0}},
  {id:'form-840',title:'로그인 폼 · 넓은 화면 840px',width:840,height:690,scale:1,kind:'form',state:{phase:'ready',configured:true,account:null,session:null,generation:0},states:{AccountSection:['login','synthetic@example.invalid','fixture-secret','',false]}},
  {id:'keyboard-320-scale2',title:'로그인 오류 · 320px / 글자 200% / 합성 키보드',width:320,height:640,scale:2,keyboard:true,kind:'form',state:{phase:'ready',configured:true,account:null,session:null,generation:0},states:{AccountSection:['login','synthetic@example.invalid','','요청이 많아요. 잠시 뒤 다시 시도해 주세요.',false]}},
  {id:'busy-412',title:'진행 중 · 412px / 글자 150%',width:412,height:730,scale:1.5,kind:'form',state:{phase:'ready',configured:true,account:null,session:null,generation:0},states:{AccountSection:['login','synthetic@example.invalid','','',true]}},
  {id:'error-320-scale2',title:'계정 오류 · 320px / 글자 200%',width:320,height:640,scale:2,kind:'guard',state:{phase:'error',configured:true,account,session:null,generation:0,authError:'AUTH_SESSION_STALE'}},
  {id:'subscription-pending-320',title:'구독 pending · 320px / 글자 150% (합성)',width:320,height:680,scale:1.5,kind:'billing',states:{SubscriptionSection:[{status:{available:true,obfuscatedAccountId:'a'.repeat(64),products:[],subscriptions:[{productId:'synthetic-subscription',basePlanId:'synthetic-monthly',state:'pending',eligible:false,expiresAtMs:0,acknowledgementPending:false}]},offers:[],pending:true},false,null]}},
];
const baseCss=`*{box-sizing:border-box}body{margin:0;padding:24px;background:#f4f4f5;color:#1a1a1a;font-family:'Malgun Gothic',sans-serif}h1{font-size:20px;margin:0 0 8px}p.note{font-size:13px;margin:0 0 20px;color:#4a4a4a}.gallery{display:flex;gap:24px;align-items:flex-start}.panel h2{font-size:16px;margin:0 0 10px}.device{border:1px solid #d0d0d2;border-radius:18px;overflow:hidden;background:#fbfbfb}.status{height:28px;padding:6px 16px;font-size:12px;display:flex;justify-content:space-between}.content{display:flex;flex-direction:column;overflow:hidden}.view{display:flex;flex-direction:column;min-width:0;min-height:0;flex-shrink:0}.scroll{flex:1;min-height:0;overflow:auto}.text{font-size:14px;line-height:22px;overflow-wrap:anywhere;min-width:0}.button{border:0;font-family:inherit;cursor:default;flex-shrink:0}.button:disabled{cursor:default}input{width:100%;background:#fff;font-family:inherit}input:disabled{background:#f4f4f5}.spinner{display:inline-block;flex-shrink:0;width:18px;height:18px;border:2px solid #737373;border-top-color:transparent;border-radius:50%}.icon{font-size:22px;line-height:24px;width:22px;flex-shrink:0}.keyboard{height:216px;background:#dddde1;padding:18px 10px;font-size:13px;text-align:center;letter-spacing:6px;line-height:42px}.footer{height:30px;display:flex;justify-content:center;align-items:center}.footer:after{content:'';width:88px;height:4px;border-radius:2px;background:#1a1a1a}`;
const results=[];
for(scenario of cases){
  const panels=[],trees={};for(before of [true,false]){
    cache={};activeName='';stateIndex=0;const primitives=load('src/ui/primitives.tsx');let tree;
    if(scenario.kind==='billing')tree=React.createElement(primitives.Screen,{focus:true},React.createElement(primitives.PageScroll,null,React.createElement(load('src/features/billing/SubscriptionSection.tsx').SubscriptionSection,{client:{},accountSessionKey:'synthetic-session'})));
    else{const section=React.createElement(load('src/features/settings/AccountSection.tsx').AccountSection,{controller:{},state:scenario.state});tree=scenario.kind==='guard'&&!before?React.createElement(load('src/accounts/AccountAppBoundary.tsx').AccountStatePage,null,section):section;}
    trees[before?'before':'after']=inertTree(tree);const content=render(tree),height=scenario.height-58-(scenario.keyboard?216:0);
    panels.push(`<section class="panel"><h2>${before?'수정 전':'수정 후'} · 합성 UI</h2><div class="device" style="width:${scenario.width}px"><div class="status"><span>VERORY · 합성</span><span>100%</span></div><div class="content" style="height:${height}px">${content}</div>${scenario.keyboard?'<div class="keyboard">합성 키보드 영역<br>Q W E R T Y U I O P<br>A S D F G H J K L</div>':''}<div class="footer"></div></div></section>`);
  }
  const html=`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(scenario.title)}</title><style>${baseCss}</style><h1>${esc(scenario.title)}</h1><p class="note">소스 기반 합성 레이아웃 비교 · 실제 계정/기기 캡처 아님 · 결제/로그인/자료 저장 없음 · Android IME/접근성은 별도 실기기 검증 필요</p><main class="gallery">${panels.join('')}</main></html>`;
  fs.writeFileSync(path.join(output,scenario.id+'.html'),html,'utf8');results.push({file:scenario.id+'.html',width:scenario.width,height:scenario.height,fontScale:scenario.scale,syntheticKeyboard:!!scenario.keyboard});
  fs.writeFileSync(path.join(output,scenario.id+'.json'),JSON.stringify({synthetic:true,scenario:{id:scenario.id,title:scenario.title,width:scenario.width,height:scenario.height,fontScale:scenario.scale,keyboard:!!scenario.keyboard},trees},null,2));
}
fs.writeFileSync(path.join(output,'synthetic-layout-manifest.json'),JSON.stringify({synthetic:true,baseline,sourceRevision:cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),workingTreeUiChanges:!!cp.execFileSync('git',['diff','--name-only','HEAD','--',...uiFiles],{cwd:root,encoding:'utf8'}).trim(),method:'React component source transpilation with inert hooks and synthetic fixtures into approximate HTML layout; not native rendering',cases:results},null,2));
console.log(JSON.stringify({synthetic:true,cases:results.length,directory:path.relative(root,output)}));
