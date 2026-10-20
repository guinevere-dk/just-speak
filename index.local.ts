// A separate native entry; the Play application still starts at index.ts.
import {registerRootComponent} from 'expo';
import {LocalDevelopmentApp} from './src/dev/LocalDevelopmentApp';
registerRootComponent(LocalDevelopmentApp);