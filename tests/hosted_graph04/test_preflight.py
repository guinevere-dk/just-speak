import unittest
from datetime import datetime, timezone, timedelta
from scripts.hosted_graph04.preflight import assess, APP_SHA, RUNNER_SHA, SERVER_SHA


def fixture():
    return dict(task='RELEASE-004-HOSTED-GRAPH-04', repository='guinevere-dk/just-speak',
        defaultBranch='p1-ai-quality-spike', workflowPath='.github/workflows/release004-hosted-graph-04.yml',
        authorization='HOSTED-GRAPH-04-ONE-SHOT', registrationSha='a'*40, observedRemoteSha='a'*40,
        workflowSha256='b'*64, observedWorkflowSha256='b'*64, manifestSha256='c'*64,
        toolkitSha256='d'*64, bundleSha256='e'*64, observedAtUtc='2026-11-07T05:00:00Z',
        billableUsd='0', includedUsedUsd='0.18', includedLimitUsd='12',
        windowsRateUsdPerMinute='0.010', actionsOverageBlocked=True, packagesOverageBlocked=True,
        storageUsedGb='0', storageIncludedGb='0.5', plannedArtifactBytes=128*1024*1024,
        prepareMinutes=5, diagnoseMinutes=25, driverSeconds=1320,
        sourceSha=APP_SHA, runnerSha=RUNNER_SHA, serverSha=SERVER_SHA,
        priorHG04Runs=0, dispatchCount=0, plannedRunNumber=1, plannedRunAttempt=1,
        manualOnly=True, otherAutomaticTriggers=False, actionsPinned=True,
        publicInputChecksPassed=True, sourceAndGuardChecksPassed=True, outputChecksPassed=True,
        regressionChecksPassed=True, windows2022Available=True, registrationOnlyApprovedFile=True,
        branchPolicyAllowsRegistration=True, executionVmHasNoCheckout=True,
        executionPermissionsEmpty=True, persistCredentials=False, protectedInputsCount=0,
        childCredentialVariablesCount=0, hostedResidualRiskAcknowledged=True)


NOW = datetime(2026,11,7,5,1,tzinfo=timezone.utc)


class Preflight(unittest.TestCase):
    def check_change(self, key, value, code):
        data = fixture(); data[key] = value
        result = assess(data, now=NOW)
        self.assertEqual(result['status'], 'BLOCKED')
        self.assertIn(code, result['reasonCodes'])

    def test_current_readonly_evidence_go_is_not_dispatch_or_invoice_promise(self):
        result = assess(fixture(), now=NOW)
        self.assertEqual(result['status'], 'GO')
        self.assertEqual(result['estimatedGrossComputeUsd'], '0.300')
        self.assertFalse(result['AAB_READY']); self.assertFalse(result['dispatchPerformed'])
        self.assertFalse(result['futureInvoiceGuaranteed'])

    def test_missing_and_extra_fields_block(self):
        data = fixture(); del data['billableUsd']
        self.assertEqual(assess(data, now=NOW)['reasonCodes'], ['OBSERVATION_SCHEMA'])
        data = fixture(); data['unknown'] = 'private-value'
        self.assertNotIn('private-value', str(assess(data, now=NOW)))

    def test_historical_or_future_cost_evidence_blocks(self):
        for stamp in ['2026-11-07T04:00:00Z','2026-11-07T06:00:00Z','2026-11-07','invalid',None]:
            with self.subTest(stamp=stamp): self.check_change('observedAtUtc', stamp, 'OBSERVATION_STALE')

    def test_no_allowance_or_actual_billable_blocks(self):
        for key,value in [('includedUsedUsd','11.8'),('billableUsd','0.01'),('windowsRateUsdPerMinute','0')]:
            with self.subTest(key=key): self.check_change(key,value,'FREE_ALLOWANCE')

    def test_budget_not_blocked_fails(self):
        for key in ['actionsOverageBlocked','packagesOverageBlocked']:
            self.check_change(key, False, 'OVERAGE_NOT_BLOCKED')

    def test_invalid_money_never_converted_to_zero(self):
        for value in ['NaN','Infinity','-1','unknown',0,False]:
            with self.subTest(value=value): self.check_change('billableUsd',value,'COST_OBSERVATION_INVALID')

    def test_storage_allowance_and_output_cap(self):
        self.check_change('storageUsedGb','0.49','STORAGE_ALLOWANCE')
        self.check_change('plannedArtifactBytes',128*1024*1024+1,'ARTIFACT_LIMIT')

    def test_old_or_excessive_deadlines_block(self):
        for key,value in [('driverSeconds',720),('driverSeconds',1321),('diagnoseMinutes',15),('diagnoseMinutes',26),('prepareMinutes',6),('driverSeconds',True)]:
            with self.subTest(key=key,value=value): self.check_change(key,value,'TIME_LIMIT')

    def test_consumed_or_retry_gate_blocked(self):
        for key,value in [('priorHG04Runs',1),('dispatchCount',1),('plannedRunNumber',2),('plannedRunAttempt',2),('priorHG04Runs',False)]:
            with self.subTest(key=key): self.check_change(key,value,'ONE_SHOT')

    def test_registration_and_frozen_bindings(self):
        self.check_change('observedRemoteSha','f'*40,'REMOTE_BINDING')
        self.check_change('workflowSha256','f'*64,'REMOTE_BINDING')
        self.check_change('sourceSha','f'*40,'FROZEN_SOURCE_BINDING')
        self.check_change('manifestSha256','invalid','DIGEST_BINDING')
        self.check_change('defaultBranch','other','TASK_BINDING')

    def test_credentials_and_automatic_triggers_block(self):
        self.check_change('childCredentialVariablesCount',1,'SECRET_BOUNDARY')
        self.check_change('protectedInputsCount',1,'SECRET_BOUNDARY')
        self.check_change('persistCredentials',True,'AUTOMATION_OR_CREDENTIALS')
        self.check_change('otherAutomaticTriggers',True,'AUTOMATION_OR_CREDENTIALS')

    def test_all_mandatory_security_observations_required(self):
        for key in ['publicInputChecksPassed','sourceAndGuardChecksPassed','outputChecksPassed',
                    'executionPermissionsEmpty','executionVmHasNoCheckout','hostedResidualRiskAcknowledged',
                    'regressionChecksPassed','branchPolicyAllowsRegistration','windows2022Available']:
            with self.subTest(key=key): self.check_change(key, None, 'MANDATORY_GATE')


if __name__ == '__main__': unittest.main()
