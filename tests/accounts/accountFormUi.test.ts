import React from 'react';
import {Keyboard} from 'react-native';
import {AccountSection} from '../../src/features/settings/AccountSection';
import type {AccountViewState,VaultAccountController} from '../../src/accounts/vaultAccountController';
import {deferred} from '../helpers/billingFixtures';

let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockCleanups:(()=>void)[]=[],mockWrites=0;
jest.mock('react',()=>({...jest.requireActual('react'),
  useState:(initial:any)=>{const slot=mockCursor++;if(!(slot in mockSlots))mockSlots[slot]=initial;return [mockSlots[slot],(next:any)=>{mockWrites++;mockSlots[slot]=typeof next==='function'?next(mockSlots[slot]):next;}];},
  useRef:(initial:any)=>{const slot=mockCursor++;return mockSlots[slot]??(mockSlots[slot]={current:initial});},
  useEffect:(effect:()=>any)=>{const slot=mockCursor++;if(!(slot in mockSlots)){mockSlots[slot]=true;mockEffects.push(()=>{const clean=effect();if(clean)mockCleanups.push(clean);});}}
}));
jest.mock('react-native',()=>({Modal:'Modal',Text:'Text',TextInput:'TextInput',View:'View',ActivityIndicator:'ActivityIndicator',Keyboard:{dismiss:jest.fn()}}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',PageScroll:'PageScroll',SafeWindow:'SafeWindow',Screen:'Screen',ui:{section:{},heading:{},body:{},muted:{}}}));
jest.mock('../../src/config/accountDevelopment',()=>({getAccountDevelopmentFlags:()=>({googleEnabled:true})}));
const nodes=(node:any,includeHidden=false):any[]=>{
  if(node===null||node===undefined||typeof node!=='object')return [];
  if(Array.isArray(node))return node.flatMap(n=>nodes(n,includeHidden));
  if(node.type==='Modal'&&!node.props.visible&&!includeHidden)return [node];
  return [node,...nodes(node.props?.children,includeHidden)];
};
let controller:VaultAccountController,state:AccountViewState,tree:any;
const render=()=>{mockCursor=0;tree=AccountSection({controller,state});mockEffects.splice(0).forEach(e=>e());return tree;};
const find=(id:string,includeHidden=false)=>nodes(tree,includeHidden).find(n=>n.props?.testID===id);
const modal=()=>nodes(tree).find(n=>n.type==='Modal');
const texts=()=>nodes(tree).filter(n=>n.type==='Text').flatMap(n=>n.props.children).filter(v=>typeof v==='string').join(' ');
const settle=async()=>{for(let i=0;i<10;i++)await Promise.resolve();render();};
const fill=()=>{find('account-email-open').props.onPress();render();find('account-email').props.onChangeText('  synthetic@example.invalid  ');find('account-password').props.onChangeText('fixture-secret');render();};
beforeEach(()=>{
  mockSlots=[];mockCursor=0;mockEffects=[];mockCleanups=[];mockWrites=0;jest.clearAllMocks();
  state={phase:'ready',configured:true,account:null,session:null,generation:0};
  controller={signInEmail:jest.fn(async()=>{}),signInGoogle:jest.fn(async()=>{}),restore:jest.fn(async()=>{})} as unknown as VaultAccountController;render();
});
afterEach(()=>mockCleanups.splice(0).forEach(clean=>clean()));

test('modal uses one safe root, bounded focus column and scroll; keyboard advances then submits once before repaint',async()=>{
  const work=deferred<void>();(controller.signInEmail as jest.Mock).mockImplementation(()=>work.promise);fill();
  expect(nodes(modal()).filter(n=>n.type==='SafeWindow')).toHaveLength(1);expect(nodes(modal()).find(n=>n.type==='Screen').props.focus).toBe(true);
  expect(find('account-form-scroll')).toBeDefined();const focus=jest.fn();find('account-password').props.ref.current={focus};find('account-email').props.onSubmitEditing();expect(focus).toHaveBeenCalledTimes(1);
  const submit=find('account-password').props.onSubmitEditing;submit();submit();render();
  expect(controller.signInEmail).toHaveBeenCalledTimes(1);expect(controller.signInEmail).toHaveBeenCalledWith('synthetic@example.invalid','fixture-secret');
  expect(find('account-email-login').props.busy).toBe(true);expect(find('account-password').props.value).toBe('');expect(Keyboard.dismiss).toHaveBeenCalled();
  work.resolve();await settle();expect(modal().props.visible).toBe(false);
});

test('hardware back can close a pending form, clears inputs and suppresses a late error without pretending to cancel auth',async()=>{
  const work=deferred<void>();(controller.signInEmail as jest.Mock).mockImplementation(()=>work.promise);fill();find('account-email-login').props.onPress();render();
  expect(texts()).toContain('진행 중인 요청은 완료될 수 있어요');modal().props.onRequestClose();render();expect(modal().props.visible).toBe(false);
  expect(find('account-email',true).props.value).toBe('');expect(find('account-password',true).props.value).toBe('');
  work.reject(Error('synthetic-offline'));await settle();expect(texts()).not.toContain('이메일·비밀번호와 인터넷');
  find('account-email-open').props.onPress();render();expect(modal().props.visible).toBe(true);expect(find('account-password').props.value).toBe('');
});

test('late result after account generation changes does not show another account an old form error',async()=>{
  const work=deferred<void>();(controller.signInEmail as jest.Mock).mockImplementation(()=>work.promise);fill();find('account-email-login').props.onPress();
  state={...state,generation:1};render();work.reject(Error('synthetic-offline'));await settle();expect(texts()).not.toContain('이메일·비밀번호와 인터넷');
});

test('unmounted pending form never writes state from its late failure',async()=>{
  const work=deferred<void>();(controller.signInEmail as jest.Mock).mockImplementation(()=>work.promise);fill();find('account-email-login').props.onPress();
  mockCleanups.splice(0).forEach(clean=>clean());const writes=mockWrites;work.reject(Error('synthetic-offline'));for(let i=0;i<10;i++)await Promise.resolve();expect(mockWrites).toBe(writes);
});

test('authentication failure stays actionable and a second submit uses a fresh secret',async()=>{
  (controller.signInEmail as jest.Mock).mockRejectedValueOnce({code:'AUTH_RATE_LIMITED'});fill();find('account-email-login').props.onPress();await settle();
  expect(texts()).toContain('요청이 많아요');expect(find('account-password').props.value).toBe('');
  find('account-password').props.onChangeText('second-fixture');render();find('account-email-login').props.onPress();await settle();
  expect(controller.signInEmail).toHaveBeenLastCalledWith('synthetic@example.invalid','second-fixture');expect(modal().props.visible).toBe(false);
});
