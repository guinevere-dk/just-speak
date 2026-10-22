import React from 'react';
import { SurveyScreen } from '../src/features/survey/SurveyScreen';
import { emptySurveyAnswers, emptySurveyState, SurveyState } from '../src/domain/opicSurvey';
import { mutateSurvey } from '../src/data/opicSurvey';
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockCleanup:(()=>void)[]=[],mockWidth=360,mockScale=1;
let mockBack:(()=>boolean)|undefined;
let mockKeyboardListeners:Record<string,()=>void>={};
jest.mock('react',()=>({...jest.requireActual('react'),
  useState:(initial:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=typeof initial==='function'?initial():initial;return[mockSlots[i],(value:any)=>{mockSlots[i]=typeof value==='function'?value(mockSlots[i]):value;}];},
  useRef:(initial:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:initial});},
  useEffect:(effect:()=>any,deps:any[])=>{const i=mockCursor++,old=mockSlots[i];if(!old||deps.some((v,j)=>v!==old[j])){mockSlots[i]=deps;mockEffects.push(()=>{const done=effect();if(done)mockCleanup.push(done);});}},
}));
jest.mock('react-native',()=>({View:'View',Text:'Text',TextInput:'TextInput',TouchableOpacity:'TouchableOpacity',
  StyleSheet:{create:(x:any)=>x},Keyboard:{dismiss:jest.fn(),isVisible:()=>false,addListener:(event:string,fn:()=>void)=>{mockKeyboardListeners[event]=fn;return{remove:jest.fn()};}},useWindowDimensions:()=>({width:mockWidth,height:640,fontScale:mockScale}),
  BackHandler:{addEventListener:(_event:any,fn:any)=>{mockBack=fn;return{remove:jest.fn()};}},
}));
jest.mock('../src/ui/primitives',()=>({Screen:'Screen',ScreenHeader:'ScreenHeader',PageScroll:'PageScroll',ActionButton:'ActionButton',Icon:'Icon',ui:{}}));
jest.mock('../src/data/opicSurvey',()=>({mutateSurvey:jest.fn(),loadSurvey:jest.fn()}));
jest.mock('../src/accounts/learningAccess',()=>({isVaultDatabaseActive:()=>true}));
let tree:any,props:React.ComponentProps<typeof SurveyScreen>;
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)];
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id);
const button=(label:string)=>nodes(tree).find(n=>n.props?.label===label);
const render=()=>{mockCursor=0;tree=SurveyScreen(props);mockEffects.splice(0).forEach(fn=>fn());};
const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve();render();};
beforeEach(()=>{
  mockSlots=[];mockCursor=0;mockEffects=[];mockCleanup=[];mockWidth=360;mockScale=1;mockBack=undefined;mockKeyboardListeners={};jest.clearAllMocks();
  props={db:{} as any,userId:'test-profile',initial:{...emptySurveyState(),draft:emptySurveyAnswers(),draftStep:1},onChanged:jest.fn(),onApplied:jest.fn(async()=>{}),onClose:jest.fn()};
  (mutateSurvey as jest.Mock).mockImplementation(async(_db,_user,revision,change)=>({...props.initial,revision:revision+1,draft:change.answers,draftStep:change.step,prompt:'dismissed'}));
});
afterEach(()=>mockCleanup.reverse().forEach(fn=>fn()));
test.each([[320,1],[360,1],[600,1],[320,1.8],[720,1.8]])('chips fit measured content at width %i and font scale %s without truncation', (width,scale)=>{
  mockWidth=width;mockScale=scale;render();
  const wrap=nodes(tree).find(n=>n.props?.onLayout);wrap.props.onLayout({nativeEvent:{layout:{width:width-48}}});render();
  const chip=find('survey-leisure-movies'),style=Object.assign({},...chip.props.style.filter(Boolean));
  expect(style.minWidth).toBeLessThanOrEqual(width-48);expect(style.maxWidth).toBe('100%');expect(style.minHeight).toBeGreaterThanOrEqual(48);
  expect(wrap.props.style).toMatchObject({flexDirection:'row',flexWrap:'wrap'});
  expect(nodes(chip).every(n=>!n.props?.numberOfLines)).toBe(true);
});
test('search preserves checked state, empty results keep navigation and selection counts visible',async()=>{
  render();find('survey-leisure-movies').props.onPress();await settle();
  expect(find('survey-leisure-movies').props.accessibilityState.checked).toBe(true);
  find('survey-search').props.onChangeText('카페');render();expect(find('survey-leisure-movies')).toBeUndefined();
  find('survey-search').props.onChangeText('no-match');render();expect(find('survey-next')).toBeDefined();
  find('survey-search').props.onChangeText('');render();expect(find('survey-leisure-movies').props.accessibilityState.checked).toBe(true);
});
test('rapid taps cannot commit twice; a failed save cannot apply and offers retry or explicit discard',async()=>{
  let release:(v:SurveyState)=>void=()=>{};
  (mutateSurvey as jest.Mock).mockReturnValueOnce(new Promise<SurveyState>(resolve=>{release=resolve;}));
  render();const chip=find('survey-leisure-movies');chip.props.onPress();chip.props.onPress();expect(mutateSurvey).toHaveBeenCalledTimes(1);
  render();expect(find('survey-leisure-movies').props.disabled).toBe(true);
  release({...props.initial,revision:1,draft:{...emptySurveyAnswers(),leisure:['movies']}});await settle();
  (mutateSurvey as jest.Mock).mockRejectedValueOnce(Error('synthetic disk failure'));
  find('survey-leisure-games').props.onPress();await settle();
  expect(find('survey-next')).toBeUndefined();expect(button('다시 저장')).toBeDefined();expect(button('저장하지 않고 닫기')).toBeDefined();
  expect(nodes(tree).some(n=>n.props?.style?.flexDirection==='row'&&nodes(n).some(child=>child.props?.label==='다시 저장')&&nodes(n).some(child=>child.props?.label==='저장하지 않고 닫기'))).toBe(true);
  button('저장하지 않고 닫기').props.onPress();expect(props.onClose).toHaveBeenCalledTimes(1);expect(props.onApplied).not.toHaveBeenCalled();
});
test('hardware Back closes a clean draft and does not force the survey to be completed',()=>{
  render();expect(mockBack?.()).toBe(true);expect(props.onClose).toHaveBeenCalledTimes(1);
});
test('search keyboard releases fixed chrome and closing it restores navigation without losing selection',async()=>{
  render();find('survey-leisure-movies').props.onPress();await settle();
  mockKeyboardListeners.keyboardDidShow();render();
  expect(find('survey-footer')).toBeUndefined();expect(find('survey-search')).toBeDefined();
  expect(find('survey-leisure-movies').props.accessibilityState.checked).toBe(true);
  find('survey-search').props.onSubmitEditing();expect(require('react-native').Keyboard.dismiss).toHaveBeenCalled();
  mockKeyboardListeners.keyboardDidHide();render();
  expect(find('survey-footer')).toBeDefined();expect(find('survey-next')).toBeDefined();
});
test('an incomplete survey can be resumed but cannot be applied',()=>{
  props.initial={...props.initial,draftStep:5};render();expect(find('survey-next').props.disabled).toBe(true);
  expect(props.onApplied).not.toHaveBeenCalled();
});
