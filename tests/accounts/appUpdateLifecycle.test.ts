import {useAppUpdates} from '../../src/features/settings/AppUpdateSection';
import {AppState} from 'react-native';
let mockEffects:(()=>any)[]=[],mockInstances:any[]=[];
jest.mock('react',()=>({...jest.requireActual('react'),useRef:(value:any)=>({current:value}),useState:(value:any)=>[value,jest.fn()],useEffect:(fn:()=>any)=>mockEffects.push(fn)}));
jest.mock('react-native',()=>({AppState:{currentState:'active',addEventListener:jest.fn(()=>({remove:jest.fn()}))}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:'SafeAreaView'}));
jest.mock('../../src/ui/primitives',()=>({ui:{}}));
jest.mock('../../src/services/appUpdateService',()=>({nativeAppUpdatePort:()=>null,AppUpdateService:jest.fn().mockImplementation(()=>{
 const view={presentation:null},instance={view,snapshot:()=>view,subscribe:()=>()=>{},check:jest.fn(async()=>{}),close:jest.fn()};mockInstances.push(instance);return instance;
})}));
beforeEach(()=>{mockEffects=[];mockInstances=[];jest.clearAllMocks();});
test('ordinary app foreground returns do not perform a new automatic check or add an update prompt',()=>{
 useAppUpdates();const cleanup=mockEffects[0](),service=mockInstances[0],change=(AppState.addEventListener as jest.Mock).mock.calls[0][1];
 expect(service.check).toHaveBeenCalledTimes(1);change('background');change('active');change('active');expect(service.check).toHaveBeenCalledTimes(1);
 cleanup();expect(service.close).toHaveBeenCalledTimes(1);expect((AppState.addEventListener as jest.Mock).mock.results[0].value.remove).toHaveBeenCalledTimes(1);
});
test('returning from Play can refresh a required popup that was already shown at launch',()=>{
 useAppUpdates();const cleanup=mockEffects[0](),service=mockInstances[0],change=(AppState.addEventListener as jest.Mock).mock.calls[0][1];
 service.view.presentation='required';change('background');change('active');change('active');expect(service.check).toHaveBeenCalledTimes(2);cleanup();
});
