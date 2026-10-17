"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createGatewayShutdown = createGatewayShutdown;
/** Stop admission, drain ordinary requests, close SQLite, and bound shutdown to five seconds. */
function createGatewayShutdown(server, store, exit = code => process.exit(code), schedule = (callback, milliseconds) => setTimeout(callback, milliseconds)) {
    let started = false;
    return () => {
        if (started)
            return;
        started = true;
        server.close(() => { store?.close(); exit(0); });
        schedule(() => exit(1), 5000).unref?.();
    };
}
