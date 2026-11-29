import React from 'react';
import {StartupCover} from '../../src/features/profile/StartupCover';
jest.mock('react-native',()=>({Text:'Text',View:'View',Image:'Image'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',Screen:'Screen',PageScroll:'PageScroll'}));
const nodes=(value:any):any[]=>!value||typeof value!=='object'?[]:Array.isArray(value)?value.flatMap(nodes):[value,...nodes(value.props?.children)];
const find=(tree:any,id:string)=>nodes(tree).find(node=>node.props?.testID===id);

test.each([['account',0,'계정 확인 중'],['feedback',1,'AI 코칭 확인 중']] as const)('startup %s reports completed stages instead of a fake elapsed-time percentage',(stage,done,status)=>{
 const tree=StartupCover({stage});expect(find(tree,'startup-brand').props.children).toBe('매일 오픽');
 expect(find(tree,'startup-status').props.children).toBe(status);expect(find(tree,'startup-progress').props.accessibilityValue).toMatchObject({min:0,max:2,now:done,text:status});
 expect(find(tree,'startup-progress').props.accessibilityState.busy).toBe(true);expect(find(tree,'startup-actions')).toBeUndefined();
 expect(find(tree,'startup-cover-scroll')).toBeDefined();
});

test('failure stops pending progress, offers explicit retry and only exposes offline records when allowed',()=>{
 const retry=jest.fn(),local=jest.fn(),login=jest.fn();let tree=StartupCover({stage:'feedback',failed:true,onRetry:retry,onLogin:login});
 expect(find(tree,'startup-status').props.accessibilityRole).toBe('alert');expect(find(tree,'startup-progress').props.accessibilityState.busy).toBe(false);
 expect(find(tree,'startup-local-records')).toBeUndefined();expect(retry).not.toHaveBeenCalled();find(tree,'startup-retry').props.onPress();expect(retry).toHaveBeenCalledTimes(1);
 tree=StartupCover({stage:'feedback',failed:true,onLocalRecords:local,onLogin:login});expect(local).not.toHaveBeenCalled();find(tree,'startup-local-records').props.onPress();find(tree,'startup-login').props.onPress();expect(local).toHaveBeenCalledTimes(1);expect(login).toHaveBeenCalledTimes(1);
});

test('a fixed account retry instruction replaces the failure line and accessibility text, without adding another paragraph',()=>{
 const message='잠시 후 다시 확인해 주세요.',tree=StartupCover({stage:'feedback',failed:true,failureMessage:message});
 expect(find(tree,'startup-status').props.children).toBe(message);expect(find(tree,'startup-progress').props.accessibilityValue.text).toBe(message);
 expect(nodes(tree).filter(n=>n.type==='Text').map(n=>n.props.children)).toEqual(['매일 오픽',message]);
 expect(find(StartupCover({stage:'feedback',failureMessage:message}),'startup-status').props.children).toBe('AI 코칭 확인 중');
});


test('the update stage uses the same brand cover before account checks, without invented progress',()=>{
 const tree=StartupCover({stage:'update'});expect(find(tree,'startup-status').props.children).toBe('업데이트 확인 중');
 expect(find(tree,'startup-progress').props.accessibilityValue).toMatchObject({min:0,max:1,now:0,text:'업데이트 확인 중'});
 expect(find(tree,'startup-actions')).toBeUndefined();
});
