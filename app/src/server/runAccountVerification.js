"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runAccountVerification = runAccountVerification;
const accountVerificationRuntime_1 = require("./accounts/accountVerificationRuntime");
const gracefulShutdown_1 = require("./gracefulShutdown");
const managedBudgetDeploymentControl_1 = require("./accounts/managedBudgetDeploymentControl");
/** Import is inert. A separate, explicit entrypoint is required; it cannot be
 * selected by toggling the existing LIVE runGateway configuration. */
async function runAccountVerification() {
    let runtime;
    try {
        const deployment = (0, managedBudgetDeploymentControl_1.prepareBudgetDeploymentLaunch)(process.env);
        runtime = (0, accountVerificationRuntime_1.openAccountVerificationRuntime)(process.env);
        const captured = runtime;
        const control = deployment ? await captured.openBudgetDeploymentControl(deployment) : undefined;
        const shutdown = (0, gracefulShutdown_1.createGatewayShutdown)(captured.server, { close: captured.close });
        process.on('SIGINT', shutdown);
        process.on('SIGTERM', shutdown);
        captured.server.once('close', () => { captured.close(); process.off('SIGINT', shutdown); process.off('SIGTERM', shutdown); });
        captured.server.on('error', () => { console.error('Account verification listener unavailable'); captured.close(); process.exitCode = 1; });
        captured.server.listen(captured.port, captured.host, () => console.log(JSON.stringify({ event: 'account_verification_listening', phase: captured.phase, port: captured.port,
            ...(control ? { budgetDeploymentDescriptor: control.descriptorPath, budgetDeploymentAuthority: 'SAME_OS_UID_DEPLOYMENT_ADMIN' } : {}) })));
    }
    catch {
        runtime?.close();
        console.error('Account verification configuration unavailable');
        process.exitCode = 1;
    }
}
if (require.main === module)
    void runAccountVerification();
