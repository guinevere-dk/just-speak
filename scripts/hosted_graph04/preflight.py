"""Offline HG04 dispatch decision. Never authenticates, changes budgets or runs CI.

The caller supplies fresh, read-only observations. This validates consistency,
not the truth of observations or a future bill. Registration/dispatch remain
explicit separate actions and consume the user's single authorization.
"""
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import re

TASK = 'RELEASE-004-HOSTED-GRAPH-04'
WORKFLOW = '.github/workflows/release004-hosted-graph-04.yml'
DEFAULT_BRANCH = 'p1-ai-quality-spike'
AUTHORIZATION = 'HOSTED-GRAPH-04-ONE-SHOT'
APP_SHA = '0e632c59d775e072936044d5dce247ae74fb8cc2'
RUNNER_SHA = 'b48b187cc959e177dea71d8363c3daacdee7bfad'
SERVER_SHA = '8d31ca303c7ab3cc40b910c667c013d537d5f9bf'
REQUIRED = frozenset({
    'task', 'repository', 'defaultBranch', 'workflowPath', 'authorization',
    'registrationSha', 'observedRemoteSha', 'workflowSha256',
    'observedWorkflowSha256', 'manifestSha256', 'toolkitSha256', 'bundleSha256',
    'observedAtUtc', 'billableUsd', 'includedUsedUsd', 'includedLimitUsd',
    'windowsRateUsdPerMinute', 'actionsOverageBlocked', 'packagesOverageBlocked',
    'storageUsedGb', 'storageIncludedGb', 'plannedArtifactBytes',
    'prepareMinutes', 'diagnoseMinutes', 'driverSeconds', 'sourceSha',
    'runnerSha', 'serverSha', 'priorHG04Runs', 'dispatchCount',
    'plannedRunNumber', 'plannedRunAttempt', 'manualOnly',
    'otherAutomaticTriggers', 'actionsPinned', 'publicInputChecksPassed',
    'sourceAndGuardChecksPassed', 'outputChecksPassed', 'regressionChecksPassed',
    'windows2022Available', 'registrationOnlyApprovedFile',
    'branchPolicyAllowsRegistration', 'executionVmHasNoCheckout',
    'executionPermissionsEmpty', 'persistCredentials', 'protectedInputsCount',
    'childCredentialVariablesCount', 'hostedResidualRiskAcknowledged',
})


def assess(observations, *, now=None):
    """Return fixed reason codes only; never copy unknown input into output."""
    errors = set()
    if not isinstance(observations, dict) or set(observations) != REQUIRED:
        return {'status': 'BLOCKED', 'reasonCodes': ['OBSERVATION_SCHEMA'],
                'AAB_READY': False, 'dispatchPerformed': False}
    x = observations
    def require(condition, code):
        if not condition:
            errors.add(code)
    def integer(key, low, high):
        value = x[key]
        return type(value) is int and low <= value <= high
    def money(key):
        value = x[key]
        try:
            if not isinstance(value, str) or not re.fullmatch(r'\d+(?:\.\d{1,6})?', value):
                raise ValueError()
            result = Decimal(value)
            if not result.is_finite():
                raise ValueError()
            return result
        except (ValueError, InvalidOperation):
            errors.add('COST_OBSERVATION_INVALID')
            return None
    require(x['task'] == TASK and x['repository'] == 'guinevere-dk/just-speak'
            and x['defaultBranch'] == DEFAULT_BRANCH and x['workflowPath'] == WORKFLOW
            and x['authorization'] == AUTHORIZATION, 'TASK_BINDING')
    for key, length in [('registrationSha', 40), ('observedRemoteSha', 40),
                        ('workflowSha256', 64), ('observedWorkflowSha256', 64),
                        ('manifestSha256', 64), ('toolkitSha256', 64), ('bundleSha256', 64)]:
        require(isinstance(x[key], str) and re.fullmatch('[a-f0-9]{'+str(length)+'}', x[key]) is not None,
                'DIGEST_BINDING')
    require(x['registrationSha'] == x['observedRemoteSha'] and
            x['workflowSha256'] == x['observedWorkflowSha256'], 'REMOTE_BINDING')
    require((x['sourceSha'], x['runnerSha'], x['serverSha']) ==
            (APP_SHA, RUNNER_SHA, SERVER_SHA), 'FROZEN_SOURCE_BINDING')
    try:
        stamp = datetime.fromisoformat(x['observedAtUtc'].replace('Z', '+00:00'))
        current = now or datetime.now(timezone.utc)
        age = (current - stamp).total_seconds()
        require(stamp.tzinfo is not None and 0 <= age <= 900, 'OBSERVATION_STALE')
    except (ValueError, TypeError, AttributeError):
        errors.add('OBSERVATION_STALE')
    require(integer('prepareMinutes', 1, 5) and integer('diagnoseMinutes', 16, 25)
            and integer('driverSeconds', 721, 1320), 'TIME_LIMIT')
    if all(type(x[k]) is int for k in ['prepareMinutes', 'diagnoseMinutes', 'driverSeconds']):
        require(x['prepareMinutes'] + x['diagnoseMinutes'] <= 30 and
                x['driverSeconds'] <= x['diagnoseMinutes'] * 60 - 180, 'TIME_LIMIT')
    for key in ['priorHG04Runs', 'dispatchCount', 'protectedInputsCount', 'childCredentialVariablesCount']:
        require(integer(key, 0, 0), 'ONE_SHOT' if key in ['priorHG04Runs', 'dispatchCount'] else 'SECRET_BOUNDARY')
    require(integer('plannedRunNumber', 1, 1) and integer('plannedRunAttempt', 1, 1), 'ONE_SHOT')
    for key in ['manualOnly', 'actionsPinned', 'publicInputChecksPassed', 'sourceAndGuardChecksPassed',
                'outputChecksPassed', 'regressionChecksPassed', 'windows2022Available',
                'registrationOnlyApprovedFile', 'branchPolicyAllowsRegistration',
                'executionVmHasNoCheckout', 'executionPermissionsEmpty', 'hostedResidualRiskAcknowledged']:
        require(x[key] is True, 'MANDATORY_GATE')
    require(x['otherAutomaticTriggers'] is False and x['persistCredentials'] is False, 'AUTOMATION_OR_CREDENTIALS')
    require(x['actionsOverageBlocked'] is True and x['packagesOverageBlocked'] is True, 'OVERAGE_NOT_BLOCKED')
    billable, used, limit, rate = [money(k) for k in ['billableUsd', 'includedUsedUsd', 'includedLimitUsd', 'windowsRateUsdPerMinute']]
    storage, capacity = money('storageUsedGb'), money('storageIncludedGb')
    require(integer('plannedArtifactBytes', 0, 128 * 1024 * 1024), 'ARTIFACT_LIMIT')
    estimated = None
    if None not in (billable, used, limit, rate) and all(type(x[k]) is int for k in ['prepareMinutes','diagnoseMinutes']):
        estimated = rate * (x['prepareMinutes'] + x['diagnoseMinutes'])
        require(billable == 0 and rate > 0 and limit - used >= estimated, 'FREE_ALLOWANCE')
    if None not in (storage, capacity) and type(x['plannedArtifactBytes']) is int:
        require(capacity - storage > Decimal(x['plannedArtifactBytes']) / Decimal(10**9), 'STORAGE_ALLOWANCE')
    return {'status': 'GO' if not errors else 'BLOCKED', 'reasonCodes': sorted(errors),
            'estimatedGrossComputeUsd': str(estimated) if estimated is not None else None,
            'futureInvoiceGuaranteed': False, 'AAB_READY': False, 'dispatchPerformed': False}
