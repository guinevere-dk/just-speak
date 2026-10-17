"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runAccountStaging = runAccountStaging;
const freeOnlyStagingRuntime_1 = require("./accounts/freeOnlyStagingRuntime");
const gracefulShutdown_1 = require("./gracefulShutdown");
/** Separate opt-in staging entrypoint. Import is inert; no .env loader, purge,
 * LIVE/provider/Publisher keys or new resources. Provision only after approval. */
function runAccountStaging() {
    let runtime;
    try {
        runtime = (0, freeOnlyStagingRuntime_1.openStagingFreeOnlyRuntime)(process.env);
        const captured = runtime;
        const shutdown = (0, gracefulShutdown_1.createGatewayShutdown)(captured.server, { close: captured.close });
        process.on('SIGINT', shutdown);
        process.on('SIGTERM', shutdown);
        captured.server.once('close', () => { captured.close(); process.off('SIGINT', shutdown); process.off('SIGTERM', shutdown); });
        captured.server.on('error', () => { console.error('Account staging listener unavailable'); captured.close(); process.exitCode = 1; });
        captured.server.listen(captured.port, captured.host, () => console.log(JSON.stringify({ event: 'account_staging_listening', mode: 'free-only-mock', port: captured.port })));
    }
    catch {
        runtime?.close();
        console.error('Account staging configuration unavailable');
        process.exitCode = 1;
    }
}
if (require.main === module)
    runAccountStaging();
