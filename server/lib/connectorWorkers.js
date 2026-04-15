const INTERNET_ENABLED_TYPES = new Set([
  'Social Platform',
  'Documentation',
  'Analytics',
  'Community',
  'Custom API',
  'Commerce',
  'Distribution'
]);

const WRITE_ACTIONS = new Set(['write', 'publish', 'update', 'delete', 'archive', 'create', 'sync']);
const READ_ACTIONS = new Set(['read', 'research', 'inspect', 'summarize']);

function normalizeActionType(value = 'read') {
  const actionType = String(value || 'read').trim().toLowerCase();
  if (WRITE_ACTIONS.has(actionType) || READ_ACTIONS.has(actionType)) {
    return actionType;
  }

  return 'read';
}

function buildConnectorWorkerPlan({ connection, actionType = 'read', taskSummary = '', needsInternet = false }) {
  const normalizedAction = normalizeActionType(actionType);
  const permissionLevel = connection.permissionLevel || 'read';
  const internetCapable = INTERNET_ENABLED_TYPES.has(connection.type);
  const internetAllowed = needsInternet ? internetCapable : false;

  let decision = 'allowed';
  let approvalRequired = false;
  let reason = 'Read-only action can proceed with connection metadata and approved references.';

  if (WRITE_ACTIONS.has(normalizedAction)) {
    if (permissionLevel === 'write') {
      decision = 'allowed';
      reason = 'Connection is explicitly marked write-enabled.';
    } else if (permissionLevel === 'approval_required') {
      decision = 'approval_required';
      approvalRequired = true;
      reason = 'Connection requires a human checkpoint before external writes.';
    } else {
      decision = 'blocked';
      reason = 'Connection is read-only and cannot be used for write-capable actions.';
    }
  } else if (normalizedAction === 'research' && needsInternet && !internetCapable) {
    decision = 'blocked';
    reason = 'This connection type is not marked as internet-enabled for research lookups.';
  }

  const steps = [
    'Load internal references and connection metadata first.',
    needsInternet
      ? internetAllowed
        ? 'Perform the internet lookup with citations and capture timestamps.'
        : 'Skip internet lookup because this connection is not approved for web-enabled research.'
      : 'No internet lookup requested for this task.',
    decision === 'approval_required'
      ? 'Pause before any external write and request human approval.'
      : decision === 'blocked'
        ? 'Stop execution before any external call.'
        : 'Draft the result artifact and record the outcome in the activity log.'
  ];

  const guardrails = [
    permissionLevel === 'read'
      ? 'Read-only connection: never perform external writes.'
      : permissionLevel === 'approval_required'
        ? 'Approval-gated connection: do not write until a human approves.'
        : 'Write-enabled connection: still require explicit task intent before writing.',
    needsInternet
      ? internetAllowed
        ? 'Capture citations, timestamps, and source URLs for every web lookup.'
        : 'Do not attempt unsandboxed web access through this connection.'
      : 'Keep execution grounded in internal references and connection metadata.',
    'Always append tool activity logs with the plan and resulting artifact summary.'
  ];

  return {
    connectionId: connection.id,
    connectionName: connection.name,
    connectionType: connection.type,
    permissionLevel,
    actionType: normalizedAction,
    taskSummary: String(taskSummary || '').trim(),
    needsInternet: Boolean(needsInternet),
    internetCapable,
    internetAllowed,
    decision,
    approvalRequired,
    reason,
    steps,
    guardrails,
    generatedAt: new Date().toISOString()
  };
}

module.exports = {
  buildConnectorWorkerPlan,
  normalizeActionType
};
