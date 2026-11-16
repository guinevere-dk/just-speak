"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withMaintenanceWriter = withMaintenanceWriter;
exports.trackMaintenanceWork = trackMaintenanceWork;
exports.runMaintenanceAsync = runMaintenanceAsync;
const async_hooks_1 = require("async_hooks");
// Explicit scopes only: no global SQLite/provider patching. Async context lets
// the named timeout/race sites retain the WHOLE operation, including its final
// commit, catch/finally and nested continuations after the HTTP response ends.
const currentWriter = new async_hooks_1.AsyncLocalStorage();
function withMaintenanceWriter(writer, work) {
    return currentWriter.run(writer, work);
}
function trackMaintenanceWork(work) {
    const writer = currentWriter.getStore();
    return writer ? writer.track(child => withMaintenanceWriter(child, work)) : work();
}
/** Admission happens before invoking work. A timer cannot start an untracked
 * provider/cache operation after drain has closed this process's admission. */
function runMaintenanceAsync(tracker, surface, work) {
    return tracker.runAsync(surface, writer => withMaintenanceWriter(writer, work));
}
