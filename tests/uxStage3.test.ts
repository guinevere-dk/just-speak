import React from 'react';
import {NotesListScreen} from '../src/features/notes/NotesListScreen';
import {CompactExpressionsList} from '../src/features/notes/FeedbackContent';
import {ExpressionsScreen,VocabularyRow} from '../src/features/expressions/ExpressionsScreen';
let mockSlots:any[]=[],mockCursor=0,mockEffects:Array<()=>any>=[];
jest.mock('react',()=>({...jest.requireActual('react'),useState:(initial:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=initial;return[mockSlots[i],(v:any)=>{mockSlots[i]=typeof v==='function'?v(mockSlots[i]):v;}];},useEffect:(fn:any)=>mockEffects.push(fn),useRef:(v:any)=>({current:v}),useCallback:(fn:any)=>fn}));
jest.mock('react-native',()=>({useWindowDimensions:()=>({width:320,height:640,fontScale:1.8}),View:'View',Text:'Text',TouchableOpacity:'TouchableOpacity',Pressable:'Pressable',TextInput:'TextInput',StyleSheet:{create:(s:any)=>s,hairlineWidth:.5},PanResponder:{create:()=>({panHandlers:{}})},ActivityIndicator:'ActivityIndicator',ScrollView:'ScrollView',FlatList:'FlatList',Platform:{OS:'android'},NativeModules:{}}));
jest.mock('expo-file-system',()=>({Paths:{},File:jest.fn(),Directory:jest.fn()}));
jest.mock('expo-audio',()=>({AudioModule:{AudioRecorder:jest.fn()},getRecordingPermissionsAsync:jest.fn(),requestRecordingPermissionsAsync:jest.fn(),setAudioModeAsync:jest.fn(),RecordingPresets:{HIGH_QUALITY:{extension:'.m4a',android:{outputFormat:'mpeg4',audioEncoder:'aac'}}}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:'SafeAreaView'}));
jest.mock('@expo/vector-icons/Feather',()=>'Feather');
const expandUiNames=new Set(['SegmentedToggle','FilterChip','UnderlineTabs','NavTrigger','AppButton','SurfaceCard','MetaTag','MetaDotLine']);
const nodes=(v:any):any[]=>{
 if(!v||typeof v!=='object')return[];
 if(Array.isArray(v))return v.flatMap(nodes);
 if(typeof v.type==='function'&&expandUiNames.has(v.type.name))return[v,...nodes(v.type(v.props))];
 if(v.type&&typeof v.type==='object'&&typeof v.type.render==='function'&&expandUiNames.has(v.type.render.name))return[v,...nodes(v.type.render(v.props,v.ref))];
 return[v,...nodes(v.props?.children)];
};
const id=(tree:any,value:string)=>nodes(tree).find(n=>n.props?.testID===value);
const list=(tree:any)=>nodes(tree).find(n=>n.type==='FlatList');
const draw=(fn:()=>any)=>{mockCursor=0;mockEffects=[];return fn();};
beforeEach(()=>{mockSlots=[];mockCursor=0;mockEffects=[];});
const base={note_id:'synthetic-note',family_id:'synthetic-family',title_ko:'질문 유형',topic:'home',prompt_en:'Question?',reading_count:0,speaking_count:0,answer_generation_json:'{}'};
const answers=[{...base,id:'new',transcript_raw:'New unrelated response',created_at:'2026-10-17'}, {...base,id:'old',transcript_raw:'Older orchid response',created_at:'2026-10-16'}];
const props={db:{} as any,userId:'synthetic',active:true,refresh:0,onSelectNote:jest.fn(),onGoHome:jest.fn()};

test.each(['orchid','질문 유형',''])('family selection opens exact older hit or newest metadata match, query=%s',query=>{
 mockSlots=[answers,false,false,query,false,'recent','recent',null,[]];const onSelectNote=jest.fn();
 const tree=draw(()=>NotesListScreen({...props,onSelectNote})),flat=list(tree);const card=flat.props.renderItem({item:flat.props.data[0]});
 id(card,'notes-family-synthetic-family').props.onPress();expect(onSelectNote).toHaveBeenCalledWith('synthetic-note',query==='orchid'?'old':'new',['new','old']);
});

test('notes Android Back consumes menus/search/folder before leaving the topic list; inactive screen unregisters',async()=>{
 mockSlots=[answers,false,false,'orchid',true,'topic','recent','home',[]];let back:(()=>Promise<boolean>)|null=null;
 const register=(value:any)=>back=value;const render=()=>NotesListScreen({...props,registerBackHandler:register});
 let tree=draw(render);let cleanup=mockEffects[1]();expect(await back!()).toBe(true);cleanup();
 tree=draw(render);cleanup=mockEffects[1]();expect(await back!()).toBe(true);expect(mockSlots[3]).toBe('');cleanup();
 tree=draw(render);cleanup=mockEffects[1]();expect(await back!()).toBe(true);expect(mockSlots[7]).toBe(null);cleanup();
 draw(render);cleanup=mockEffects[1]();expect(await back!()).toBe(false);cleanup();expect(back).toBe(null);
 draw(()=>NotesListScreen({...props,active:false,registerBackHandler:register}));expect(mockEffects[1]()).toBeUndefined();expect(back).toBe(null);
 mockSlots=[answers,false,false,'',true,'recent','recent',null,[]];tree=draw(render);id(list(tree).props.ListHeaderComponent,'notes-mode-topic').props.onPress();expect(mockSlots[4]).toBe(false);draw(render);cleanup=mockEffects[1]();expect(await back!()).toBe(false);cleanup();
});

test('long expression and meaning are uncapped only after explicit expansion and return to compact layout on collapse',()=>{
 const exp={english_expression:'A long synthetic English phrase that needs more than one line on a narrow device',meaning_ko:'작은 화면에서 전문을 읽을 수 있어야 하는 충분히 긴 합성 뜻',usage_example:'Example'};
 const render=()=>CompactExpressionsList({expressions:[exp]});let tree=draw(render);
 const texts=(t:any)=>nodes(t).filter(n=>n.type==='Text'&&[exp.english_expression,exp.meaning_ko].includes(n.props.children));
 expect(texts(tree).every(n=>n.props.numberOfLines===1)).toBe(true);id(tree,'expression-row-0').props.onPress();tree=draw(render);
 expect(texts(tree).every(n=>n.props.numberOfLines===undefined)).toBe(true);expect(id(tree,'expression-row-0').props.accessibilityState.expanded).toBe(true);
 id(tree,'expression-row-0').props.onPress();tree=draw(render);expect(texts(tree).every(n=>n.props.numberOfLines===1)).toBe(true);
});
const shared={key:'synthetic',expression:'make it work',meaning:'해결하다',sources:[{recordId:'home-r',noteId:'home-n',topic:'home',question:'Home?',date:'2026-10-17',example:'At home',mock:false,source_group:'answer'}, {recordId:'travel-r',noteId:'travel-n',topic:'travel',question:'Travel?',date:'2026-10-16',example:'In Italy',mock:false,source_group:'answer'}]};
test.each([['home','Italy',0],['travel','Italy',1],['all','Italy',1],['home','해결',1],['home','At home',1]])('vocabulary only searches visible topic sources topic=%s query=%s', (topic,query,count)=>{
 mockSlots=[[shared],query,topic,null,false,false];const tree=draw(()=>ExpressionsScreen({db:{} as any,userId:'synthetic',active:true,refresh:0}));expect(list(tree).props.data).toHaveLength(count);
 if(count&&topic==='travel'){const row=VocabularyRow({item:shared as any,topic,expanded:true});const texts=nodes(row).filter(n=>n.type==='Text').map(n=>JSON.stringify(n.props.children)).join(' ');expect(texts).toContain('Italy');expect(texts).not.toContain('At home');}
});

test('notes search is immediately visible without opening a keyboard and clearing it restores the complete list',()=>{
 mockSlots=[answers,false,false,'',false,'recent','recent',null,[]];
 const render=()=>NotesListScreen(props);let tree=draw(render),flat=list(tree),header=flat.props.ListHeaderComponent;
 expect(id(header,'notes-search')).toBeDefined();expect(id(header,'notes-search-toggle')).toBeUndefined();
 let input=nodes(header).find(n=>n.type==='TextInput');expect(input.props.autoFocus).not.toBe(true);
 input.props.onChangeText('orchid');tree=draw(render);flat=list(tree);expect(flat.props.data).toHaveLength(1);
 header=flat.props.ListHeaderComponent;id(header,'notes-search-clear').props.onPress();tree=draw(render);flat=list(tree);
 expect(mockSlots[3]).toBe('');expect(id(flat.props.ListHeaderComponent,'notes-search')).toBeDefined();expect(id(flat.props.ListHeaderComponent,'notes-search-clear')).toBeUndefined();
});
