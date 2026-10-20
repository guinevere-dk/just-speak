import React from 'react';
import {TransferLearningReview,TransferReviewDetail} from '../../src/features/settings/TransferLearningReview';
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockCleanups:(()=>void)[]=[],mockWrites=0;
jest.mock('react',()=>({...jest.requireActual('react'),
 useState:(initial:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=initial;return [mockSlots[i],(next:any)=>{mockWrites++;mockSlots[i]=next;}];},
 useMemo:(f:()=>any)=>f(),useEffect:(effect:()=>any)=>{const i=mockCursor++;if(!(i in mockSlots)){mockSlots[i]=true;mockEffects.push(()=>{const off=effect();if(off)mockCleanups.push(off);});}}
}));
jest.mock('react-native',()=>({ActivityIndicator:'Spinner',Text:'Text',View:'View',BackHandler:{addEventListener:jest.fn(()=>({remove:jest.fn()}))}}));
jest.mock('expo-font',()=>({useFonts:()=>[true,null]}));
jest.mock('@expo/vector-icons/Feather',()=>({font:{}}));
jest.mock('../../src/accounts/learningAccess',()=>({createVaultDatabase:jest.fn(()=>({})),authorizeVaultAudio:jest.fn(async(_:any,asset:any)=>asset)}));
jest.mock('../../src/accounts/transferLearningReview',()=>({loadTransferReviewNote:jest.fn()}));
jest.mock('../../src/features/notes/NotesListScreen',()=>({NotesListScreen:'NotesListScreen'}));
jest.mock('../../src/features/notes/PracticeHistory',()=>({PracticeHistory:'PracticeHistory'}));
jest.mock('../../src/ui/AudioPlayback',()=>({AudioPlayback:'AudioPlayback'}));
jest.mock('../../src/services/audioService',()=>({AudioService:{stopPlayback:jest.fn()}}));
jest.mock('../../src/ui/primitives',()=>({Screen:'Screen',ActionButton:'Button',PageScroll:'Scroll',ui:{}}));
const nodes=(v:any):any[]=>v&&typeof v==='object'?(Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)]):[];
let tree:any,session:any,onBack:any,invalidate:()=>void;
const render=(fn=()=>TransferLearningReview({session,onBack}))=>{mockCursor=0;tree=fn();mockEffects.splice(0).forEach(fn=>fn());};
const find=(type:string)=>nodes(tree).find(n=>n.type===type);
const settle=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};
beforeEach(()=>{mockSlots=[];mockCursor=0;mockEffects=[];mockCleanups=[];mockWrites=0;jest.clearAllMocks();onBack=jest.fn();session={assertActive:jest.fn(),snapshot:{profileId:'synthetic-owner'},onInvalidate:jest.fn((fn:any)=>{invalidate=fn;return jest.fn();})};});
afterEach(()=>mockCleanups.splice(0).forEach(fn=>fn()));
test('selected owner list opens local detail; both back paths stop audio and retain the same session',()=>{
 render();const list=find('NotesListScreen');expect(list.props.userId).toBe('synthetic-owner');
 list.props.onSelectNote('owned-note','owned-record');render();expect(nodes(tree).find(n=>n.type===TransferReviewDetail).props.session).toBe(session);
 find('Button').props.onPress();render();expect(find('NotesListScreen')).toBeDefined();expect(onBack).not.toHaveBeenCalled();
 find('Button').props.onPress();expect(onBack).toHaveBeenCalledTimes(1);expect(require('../../src/services/audioService').AudioService.stopPlayback).toHaveBeenCalled();
});
test('identity invalidation immediately stops audio and removes record views',()=>{
 render();invalidate();expect(require('../../src/services/audioService').AudioService.stopPlayback).toHaveBeenCalled();render();
 expect(find('NotesListScreen')).toBeUndefined();expect(nodes(tree).find(n=>n.type===TransferReviewDetail)).toBeUndefined();
});
test('detail reads stored data and authorizes playback without practice or submission controls',async()=>{
 const load=require('../../src/accounts/transferLearningReview').loadTransferReviewNote;const asset={id:'owned-audio'};
 load.mockResolvedValue({answer:{id:'owned-record',title_ko:'Synthetic',reading_count:1,speaking_count:2},script:{content:'Stored script'},audio:asset});
 const db={} as any,selection={noteId:'owned-note',recordId:'owned-record'};const detail=()=>TransferReviewDetail({session,selection,db});
 render(detail);await settle();render(detail);expect(find('AudioPlayback').props.asset).toBe(asset);
 await find('AudioPlayback').props.authorize(asset);expect(require('../../src/accounts/learningAccess').authorizeVaultAudio).toHaveBeenCalledWith(db,asset);
 expect(find('PracticeHistory').props.recordId).toBe('owned-record');expect(find('Button')).toBeUndefined();
});
test('late detail result after unmount never publishes private records',async()=>{
 let resolve!:(v:any)=>void;require('../../src/accounts/transferLearningReview').loadTransferReviewNote.mockReturnValue(new Promise(r=>resolve=r));
 render(()=>TransferReviewDetail({session,selection:{noteId:'owned-note',recordId:'owned-record'},db:{} as any}));
 mockCleanups.splice(0).forEach(fn=>fn());const writes=mockWrites;resolve({answer:{id:'late-record'}});await settle();expect(mockWrites).toBe(writes);
});

test('identity revoked between render and effect registration fails closed without crashing',()=>{
 session.onInvalidate.mockImplementation(()=>{throw Error('VAULT_SESSION_STALE');});render();render();
 expect(find('NotesListScreen')).toBeUndefined();expect(require('../../src/services/audioService').AudioService.stopPlayback).toHaveBeenCalled();
});
test('revoked session cannot publish a detail result that resolved just before invalidation',async()=>{
 let resolve!:(v:any)=>void;require('../../src/accounts/transferLearningReview').loadTransferReviewNote.mockReturnValue(new Promise(r=>resolve=r));
 const detail=()=>TransferReviewDetail({session,selection:{noteId:'owned-note',recordId:'owned-record'},db:{} as any});
 render(detail);session.assertActive.mockImplementation(()=>{throw Error('VAULT_SESSION_STALE');});resolve({answer:{id:'stale-private-record'}});await settle();render(detail);
 expect(find('AudioPlayback')).toBeUndefined();expect(find('PracticeHistory')).toBeUndefined();
});
