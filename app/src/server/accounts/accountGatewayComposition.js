"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CREDIT_PACK_ACCOUNT_POLICY_ID = exports.CANDIDATE_ACCOUNT_POLICY_ID = void 0;
exports.createAccountGatewayComposition = createAccountGatewayComposition;
const accountAdmissionRoutes_1 = require("./accountAdmissionRoutes");
const managedAiBudget_1 = require("./managedAiBudget");
const accountBillingRoutes_1 = require("../billing/accountBillingRoutes");
const accountAiRoutes_1 = require("./accountAiRoutes");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
exports.CANDIDATE_ACCOUNT_POLICY_ID = 'candidate-free3-paid33-anniversary-utc-v1';
exports.CREDIT_PACK_ACCOUNT_POLICY_ID = 'free3-purchased-persistent-v1';
/** Explicit resource composition. Does not read credentials, create stores,
 * purge data, configure providers, start a listener or modify a deployment.
 * The policy ID records the operator's candidate selection, not product approval.
 * Publisher/token stores can stay absent for free-only validation. AI dispatch
 * remains absent unless an explicit encrypted result store is supplied.
 */
function createAccountGatewayComposition(deps) {
    if (deps.candidatePolicyId !== (deps.creditPacks ? exports.CREDIT_PACK_ACCOUNT_POLICY_ID : exports.CANDIDATE_ACCOUNT_POLICY_ID))
        throw Error('ACCOUNT_POLICY_DECISION_REQUIRED');
    if (deps.admission && (process.env.NODE_ENV !== 'test' || !deps.creditPacks))
        throw Error('ADMISSION_NONPRODUCTION_ONLY');
    const managed = deps.cost?.authority instanceof managedAiBudget_1.ManagedAiBudget;
    if (deps.cost && (!deps.creditPacks || !deps.results || !managed && (process.env.NODE_ENV !== 'test' || !deps.admission)))
        throw Error('COST_CANDIDATE_ONLY');
    if (managed && (!deps.cost?.context || !deps.cost.asrParser))
        throw Error('MANAGED_COST_CONFIGURATION_REQUIRED');
    if (deps.admission && deps.creditPacks) {
        const supplied = deps.admission, ledger = deps.creditPacks.ledger;
        deps = { ...deps, admission: { ...supplied, right: account => ledger.hasRemainingPaid(account) ? 'verified' : supplied.right(account) } };
    }
    const accountBilling = (0, accountBillingRoutes_1.createAccountBillingRoutes)(deps);
    const ai = deps.results && (0, accountAiRoutes_1.createAccountAiRoutes)({ accounts: deps.accounts, allowances: deps.creditPacks?.ledger ?? deps.allowances, entitlements: deps.creditPacks?.entitlements, participation: deps.participation,
        cost: deps.cost, admission: deps.admission, results: deps.results, refreshAllowance: (authority, existingJob) => (0, accountBillingRoutes_1.refreshAccountAllowance)(deps, authority, existingJob) });
    return { ...(managed ? { accountManagedCost: true } : deps.cost ? { accountCostCandidate: true } : {}), ...(deps.admission ? { accountAdmission: (0, accountAdmissionRoutes_1.createAccountAdmissionRoutes)(deps.accounts, deps.admission, deps.now) } : {}), accountSessions: deps.accounts, accountParticipation: deps.participation, accountBilling, ...(deps.deletions ? { accountDeletions: deps.deletions } : {}), ...(deps.reports ? { accountReports: deps.reports } : {}),
        ...(ai ? { accountAi: async (req, res, ctx) => {
                // This product's allowance covers new-answer feedback only. The unused
                // generic recall-analysis foundation is deliberately not activated.
                if (ctx.operation === 'practice_analysis' || req.headers['x-verory-ai-workflow'] === 'practice_analysis') {
                    const error = new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                    res.writeHead(error.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close' });
                    res.end(JSON.stringify(error.toJSON()));
                    return;
                }
                await ai(req, res, ctx);
            } } : {}) };
}
