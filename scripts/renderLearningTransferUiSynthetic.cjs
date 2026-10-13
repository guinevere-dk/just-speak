'use strict';
// Source-derived inert React layout. No auth/storage effects or private data.
const fs=require('fs'),path=require('path'),vm=require('vm'),ts=require('typescript'),React=require('react');
const root=path.resolve(__dirname,'..'),output=path.join(root,'artifacts/verification-20261013/learning-transfer-ui');
fs.mkdirSync(output,{recursive:true});let scenario,component,cursor,cache;
const inert={...React,useEffect:()=>{},useRef:v=>({current:v}),useState:v=>{const i=cursor++;return [component==='LearningTransferSection'?scenario.slots[i]:v,()=>{}];}};
const native={StyleSheet:{create:v=>v,hairlineWidth:.5},Platform:{OS:'android'},useWindowDimensions:()=>({width:scenario.width,height:1200,fontScale:scenario.scale}),Keyboard:{isVisible:()=>false},View:'View',Text:'Text',TextInput:'TextInput',TouchableOpacity:'TouchableOpacity',ActivityIndicator:'ActivityIndicator',ScrollView:'ScrollView'};
const allowed=new Set(['src/ui/theme.ts','src/ui/primitives.tsx','src/features/settings/LearningTransferSection.tsx']);
function load(file){if(cache[file])return cache[file].exports;const module={exports:{}};cache[file]=module;
  const code=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
  function localRequire(id){if(id==='react')return {...inert,__esModule:true,default:inert};if(id==='react-native')return native;
    if(id==='react-native-safe-area-context')return {};if(id==='@expo/vector-icons/Feather')return {__esModule:true,default:'Icon'};
    const prefix=path.relative(root,path.resolve(path.dirname(path.join(root,file)),id)).replaceAll('\\','/');
    const dependency=[prefix+'.ts',prefix+'.tsx'].find(f=>allowed.has(f));return dependency?load(dependency):{};
  }
  vm.runInNewContext(`(function(require,module,exports){${code}\n})`,{})(localRequire,module,module.exports);return module.exports;
}
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const flatten=s=>Array.isArray(s)?Object.assign({},...s.map(flatten)):s||{};
function css(style){return Object.entries(flatten(style)).filter(([,v])=>v!==undefined&&typeof v!=='object').map(([k,v])=>{
  if(k==='paddingHorizontal'||k==='marginHorizontal'){const p=k.startsWith('padding')?'padding':'margin';return `${p}-left:${v}px;${p}-right:${v}px`;}
  if(k==='paddingVertical'||k==='marginVertical'){const p=k.startsWith('padding')?'padding':'margin';return `${p}-top:${v}px;${p}-bottom:${v}px`;}
  if(k==='fontSize'||k==='lineHeight')v*=scenario.scale;
  return `${k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}:${typeof v==='number'&&!['fontWeight','opacity','flex','flexGrow','flexShrink'].includes(k)?v+'px':v}`;
}).join(';');}
function render(node){if(node==null||typeof node==='boolean')return '';if(Array.isArray(node))return node.map(render).join('');if(typeof node!=='object')return esc(node);
  if(node.type===React.Fragment)return render(node.props.children);
  if(typeof node.type==='function'){const previous=component,index=cursor;component=node.type.name;cursor=0;const result=render(node.type(node.props));component=previous;cursor=index;return result;}
  const p=node.props||{},style=esc(css(p.style));
  if(node.type==='ScrollView')return `<div class="view" style="${esc(css(p.contentContainerStyle))}">${render(p.children)}</div>`;
  if(node.type==='TextInput')return `<input type="password" aria-label="${esc(p.accessibilityLabel)}" style="${style}" value="${'x'.repeat(p.value?.length||0)}" placeholder="${esc(p.placeholder)}" ${p.editable===false?'disabled':''}>`;
  if(node.type==='ActivityIndicator')return '<span>⏳</span>';
  const button=node.type==='TouchableOpacity',tag=button?'button':'div';
  return `<${tag} class="${node.type==='Text'?'text':'view'}" style="${style}" ${button&&p.disabled?'disabled':''}>${render(p.children)}</${tag}>`;
}
const cases=[{id:'guest-320',title:'로그인 전 · 합성',width:320,scale:1,guest:true,slots:['',false,'']},{id:'ready-412',title:'파일 저장·복원 · 합성',width:412,scale:1,slots:['synthetic-passphrase',false,'']},{id:'repeat-320-scale2',title:'재복원 안내 · 글자 200% · 합성',width:320,scale:2,slots:['',false,'이미 복원한 파일이에요. 기록을 추가하지 않았어요.']}];
for(scenario of cases){cache={};component='';cursor=0;const ui=load('src/ui/primitives.tsx');
  const state={phase:'ready',generation:1,account:scenario.guest?null:{emailVerified:true},session:{snapshot:{ownerKey:scenario.guest?'guest':'synthetic-owner'}}};
  const node=React.createElement(ui.PageScroll,null,React.createElement(load('src/features/settings/LearningTransferSection.tsx').LearningTransferSection,{controller:{snapshot:()=>state},state}));
  const html=`<!doctype html><html lang="ko"><meta charset="utf-8"><title>${esc(scenario.title)}</title><style>*{box-sizing:border-box}body{margin:0;padding:20px;background:#eee;font-family:'Malgun Gothic',sans-serif}h1{font-size:18px}.note{font-size:12px;color:#555}.device{width:${scenario.width}px;background:#fff;border:1px solid #bbb}.view{display:flex;flex-direction:column;flex-shrink:0;min-width:0}.text{overflow-wrap:anywhere}button{font-family:inherit;border:0}input{width:100%;font-family:inherit;border-style:solid;background:#fff}</style><h1>${esc(scenario.title)}</h1><p class="note">소스 기반 합성 캡처 · 실제 기기/계정 아님 · 인증/저장 동작 없음</p><main class="device">${render(node)}</main></html>`;
  fs.writeFileSync(path.join(output,scenario.id+'.html'),html);
}
fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify({synthetic:true,method:'inert React source to approximate HTML; no native SAF/font/IME claim',cases:cases.map(({slots,...c})=>c)},null,2));
console.log(JSON.stringify({synthetic:true,directory:output,cases:cases.length}));
