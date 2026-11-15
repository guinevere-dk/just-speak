import {AsyncLocalStorage} from 'async_hooks';
import type {LocalMaintenanceQuiescence,MaintenanceWriterContext,MaintenanceWriterSurface} from './maintenanceQuiescence';

// Explicit scopes only: no global SQLite/provider patching. Async context lets
// the named timeout/race sites retain the WHOLE operation, including its final
// commit, catch/finally and nested continuations after the HTTP response ends.
const currentWriter=new AsyncLocalStorage<MaintenanceWriterContext>();
export function withMaintenanceWriter<T>(writer:MaintenanceWriterContext,work:()=>T):T {
  return currentWriter.run(writer,work);
}
export function trackMaintenanceWork<T>(work:()=>Promise<T>):Promise<T> {
  const writer=currentWriter.getStore();
  return writer?writer.track(child=>withMaintenanceWriter(child,work)):work();
}
/** Admission happens before invoking work. A timer cannot start an untracked
 * provider/cache operation after drain has closed this process's admission. */
export function runMaintenanceAsync<T>(tracker:LocalMaintenanceQuiescence,surface:MaintenanceWriterSurface,work:()=>Promise<T>):Promise<T> {
  return tracker.runAsync(surface,writer=>withMaintenanceWriter(writer,work));
}
