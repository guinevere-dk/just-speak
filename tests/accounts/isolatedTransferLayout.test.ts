import React from 'react';
import {SafeWindow} from '../../src/ui/primitives';
import {TransferWorkspace,TransferWorkspaceEntry} from '../../src/features/settings/TransferWorkspace';

let mockWindow={width:320,height:640,fontScale:1};
let mockKeyboard=false;
jest.mock('react',()=>({...jest.requireActual('react'),useState:(value:unknown)=>[value,jest.fn()],useRef:(value:unknown)=>({current:value}),useEffect:jest.fn(),useMemo:(f:()=>unknown)=>f(),useSyncExternalStore:(_:unknown,get:()=>unknown)=>get()}));
jest.mock('react-native',()=>({
 useWindowDimensions:()=>mockWindow,BackHandler:{addEventListener:jest.fn(()=>({remove:jest.fn()}))},Keyboard:{isVisible:()=>mockKeyboard,dismiss:jest.fn()},Platform:{OS:'android'},
 NativeModules:{AppBuildInfo:{transferWorkspaceEnabled:true,isDebugBuild:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true}},
 KeyboardAvoidingView:'KeyboardAvoidingView',View:'View',ScrollView:'ScrollView',Text:'Text',TextInput:'TextInput',TouchableOpacity:'TouchableOpacity',ActivityIndicator:'ActivityIndicator',StyleSheet:{create:(s:unknown)=>s,hairlineWidth:.5},
}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:'SafeAreaView'}));
jest.mock('@expo/vector-icons/Feather',()=> 'Feather');
jest.mock('../../src/accounts/transferWorkspaceNative',()=>({createTransferWorkspace:jest.fn(()=>{throw Error('MUST_NOT_CREATE_REAL_CONTROLLER');}),transferWorkspaceAllowed:()=>true}));
jest.mock('../../src/accounts/learningTransferService',()=>({...jest.requireActual('../../src/accounts/learningTransferService'),readLocalBackupStatus:jest.fn(async()=>({savedAt:null,verifiedAt:null,state:'never'})),inspectLocalLearning:jest.fn(async()=>({notes:7,recordings:21,bytes:6151975,requiredFreeBytes:80*1024*1024,withinLimits:true})),exportLocalLearning:jest.fn(),restoreLocalLearning:jest.fn(),verifyLocalLearning:jest.fn()}));

const flatten=(s:any):any=>Array.isArray(s)?Object.assign({},...s.filter(Boolean).map(flatten)):s||{};
function expand(n:any):any {
 if(n==null||typeof n!=='object')return n;
 if(Array.isArray(n))return n.map(expand);
 if(typeof n.type==='function')return expand(n.type(n.props));
 return {type:n.type,props:{...n.props,children:expand(n.props.children)}};
}
const nodes=(n:any):any[]=>!n||typeof n!=='object'?[]:Array.isArray(n)?n.flatMap(nodes):[n,...nodes(n.props.children)];
const controller=(mode:'backup'|'restore')=>({
 view:()=>({mode,step:'ready',generation:1,busy:false,account:{email:'synthetic@example.invalid',emailVerified:true},guestCount:7,notes:7,references:21}),
 subscribe:jest.fn(),snapshot:()=>({phase:'ready',generation:1,account:{emailVerified:true},session:{snapshot:{ownerKey:'synthetic-owner'}}}),
 refreshLocalSummary:jest.fn(async()=>{}),dispose:jest.fn(),authenticate:jest.fn(),prepareLocal:jest.fn(),chooseLocal:jest.fn(),
}) as any;
const render=(mode:'backup'|'restore')=>nodes(expand(React.createElement(SafeWindow,null,React.createElement(TransferWorkspace,{controller:controller(mode),mode}))));
beforeEach(()=>{mockKeyboard=false;jest.clearAllMocks();});

test.each([
 [320,640,1,false,'backup'],[360,690,1,false,'backup'],[840,690,1,false,'backup'],
 [320,640,2,true,'restore'],[320,260,2,false,'backup'],
] as const)('isolated %s×%s scale%s keyboard%s %s keeps scroll, readable wraps and a bounded column',(width,height,fontScale,keyboard,mode)=>{
 mockWindow={width,height,fontScale};mockKeyboard=keyboard;
 const ns=render(mode),scroll=ns.find(n=>n.type==='ScrollView');
 expect(ns.filter(n=>n.type==='SafeAreaView')).toHaveLength(1);
 expect(ns.find(n=>n.type==='SafeAreaView').props.edges).toEqual(keyboard?['top','left','right']:['top','left','right','bottom']);
 expect(ns.find(n=>n.type==='KeyboardAvoidingView').props.behavior).toBe('height');
 expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
 expect(scroll.props.keyboardDismissMode).toBe('on-drag');
 expect(flatten(scroll.props.contentContainerStyle).paddingHorizontal).toBe(width<360?16:24);
 const column=ns.find(n=>n.type==='View'&&flatten(n.props.style).maxWidth===680);
 expect(column).toBeDefined();expect(flatten(column.props.style)).toMatchObject({width:'100%',alignSelf:'center'});
 expect(Math.min(width,680)-2*flatten(scroll.props.contentContainerStyle).paddingHorizontal).toBeGreaterThanOrEqual(288);
 for(const text of ns.filter(n=>n.type==='Text')){
   expect(text.props.numberOfLines).toBeUndefined();expect(text.props.allowFontScaling).not.toBe(false);
   expect(text.props.maxFontSizeMultiplier).toBeUndefined();
 }
 for(const action of ns.filter(n=>n.type==='TouchableOpacity')){
   expect(flatten(action.props.style).minHeight).toBeGreaterThanOrEqual(50);expect(flatten(action.props.style).height).toBeUndefined();
   expect(action.props.accessibilityRole).toBe('button');expect(action.props.accessibilityLabel).toEqual(expect.any(String));
   expect(flatten(nodes(action).find(n=>n.type==='Text').props.style).flexShrink).toBe(1);
 }
 for(const input of ns.filter(n=>n.type==='TextInput')){
   expect(flatten(input.props.style)).toMatchObject({minWidth:0,minHeight:50});expect(flatten(input.props.style).height).toBeUndefined();
   expect(input.props.accessibilityLabel).toEqual(expect.any(String));
 }
 const ids=ns.map(n=>n.props.testID);
 expect(ids).toContain(mode==='backup'?'transfer-export':'transfer-import');
 expect(ids).not.toContain(mode==='backup'?'transfer-import':'transfer-export');
});

test('entry uses the same safe scroll without opening a native controller',()=>{
 mockWindow={width:320,height:260,fontScale:2};
 const ns=nodes(expand(React.createElement(SafeWindow,null,React.createElement(TransferWorkspaceEntry))));
 expect(ns.some(n=>n.props.testID==='transfer-mode-backup')).toBe(true);
 expect(ns.some(n=>n.props.testID==='transfer-mode-restore')).toBe(true);
 expect(ns.some(n=>n.type==='ScrollView')).toBe(true);
 expect(require('../../src/accounts/transferWorkspaceNative').createTransferWorkspace).not.toHaveBeenCalled();
});
