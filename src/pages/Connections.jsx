import React, { useState, useEffect, useCallback } from 'react';
import ConfirmActionModal from '../components/ConfirmActionModal';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { useApi } from '../hooks/useApi';

const CONNECTION_TYPES = [
  'Social Platform',
  'Cloud Storage',
  'CRM',
  'Analytics',
  'Documentation',
  'Commerce',
  'Distribution',
  'Community',
  'Automation',
  'Custom API'
];

const CONNECTION_STATUSES = ['planned', 'connected', 'syncing', 'attention'];
const AUTH_METHODS = ['API Key', 'OAuth', 'Webhook', 'Bearer Token', 'Manual Import', 'No Auth'];
const PERMISSION_LEVELS = [
  { value: 'read', label: 'Read Only', description: 'Safe for research, analysis, and internal context loading.' },
  { value: 'write', label: 'Write Enabled', description: 'Can update external systems when explicitly approved.' },
  { value: 'approval_required', label: 'Approval Required', description: 'Use for sensitive actions that need a human checkpoint.' }
];
const EMPTY_FORM = {
  name: '',
  type: CONNECTION_TYPES[0],
  status: 'planned',
  authMethod: AUTH_METHODS[0],
  permissionLevel: 'read',
  endpoint: '',
  purpose: '',
  notes: '',
  lastSyncAt: ''
};

const STATUS_META = {
  planned: { label: 'Planned', tone: 'planned' },
  connected: { label: 'Connected', tone: 'connected' },
  syncing: { label: 'Syncing', tone: 'syncing' },
  attention: { label: 'Needs Attention', tone: 'attention' }
};

const PERMISSION_META = {
  read: { label: 'Read Only', tone: 'read' },
  write: { label: 'Write Enabled', tone: 'write' },
  approval_required: { label: 'Approval Required', tone: 'approval' }
};

const toDateTimeLocal = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset();
  const adjusted = new Date(date.getTime() - offset * 60 * 1000);
  return adjusted.toISOString().slice(0, 16);
};

export default function Connections({ onRefreshCounts }) {
  const [connections, setConnections] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [confirmArchive, setConfirmArchive] = useState(null);
  const [archiveWorking, setArchiveWorking] = useState(false);
  const { get, post, put, del } = useApi();
  const toast = useToast();

  const load = useCallback(() => {
    get('/api/connections').then(data => setConnections(data.connections || [])).catch(() => {});
  }, [get]);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const openCreateModal = () => {
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (connection) => {
    setEditingId(connection.id);
    setForm({
      name: connection.name || '',
      type: connection.type || CONNECTION_TYPES[0],
      status: connection.status || 'planned',
      authMethod: connection.authMethod || AUTH_METHODS[0],
      permissionLevel: connection.permissionLevel || 'read',
      endpoint: connection.endpoint || '',
      purpose: connection.purpose || '',
      notes: connection.notes || '',
      lastSyncAt: toDateTimeLocal(connection.lastSyncAt)
    });
    setShowModal(true);
  };

  const set = (key, value) => setForm(prev => ({ ...prev, [key]: value }));

  const normalizePayload = () => ({
    ...form,
    lastSyncAt: form.lastSyncAt ? new Date(form.lastSyncAt).toISOString() : ''
  });

  const save = async () => {
    if (!form.name.trim() || !form.type) return;

    try {
      if (editingId) {
        await put(`/api/connections/${editingId}`, normalizePayload());
        toast('Connection updated', 'success');
      } else {
        await post('/api/connections', normalizePayload());
        toast('Connection added', 'success');
      }

      setShowModal(false);
      resetForm();
      load();
      onRefreshCounts?.();
    } catch {
      toast('Failed to save connection', 'error');
    }
  };

  const restoreConnection = async (id) => {
    try {
      await post(`/api/archive/connections/${id}/restore`, {});
      load();
      onRefreshCounts?.();
      toast('Connection restored', 'success');
    } catch {
      toast('Failed to restore connection', 'error');
    }
  };

  const archiveConnection = async () => {
    if (!confirmArchive) return;
    setArchiveWorking(true);
    try {
      await post(`/api/archive/connections/${confirmArchive.id}`, {});
      load();
      onRefreshCounts?.();
      toast('Connection archived', 'info', {
        action: { label: 'Undo', onClick: () => restoreConnection(confirmArchive.id) },
        persist: true
      });
      setConfirmArchive(null);
    } catch {
      toast('Failed to archive connection', 'error');
    }
    setArchiveWorking(false);
  };

  const markSynced = async (connection) => {
    try {
      await put(`/api/connections/${connection.id}`, {
        status: 'connected',
        lastSyncAt: new Date().toISOString()
      });
      load();
      toast('Connection marked as synced', 'success', {
        action: {
          label: 'Undo',
          onClick: () => put(`/api/connections/${connection.id}`, {
            status: connection.status,
            lastSyncAt: connection.lastSyncAt || ''
          }).then(load)
        }
      });
    } catch {
      toast('Failed to update sync status', 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-header__top">
          <div>
            <h1 className="page-header__title">Connections</h1>
            <p className="page-header__subtitle">
              Track the tools, APIs, documents, and platforms your AI workflows should connect to and monitor.
            </p>
          </div>
          <button className="btn btn--primary" onClick={openCreateModal}>
            + Add Connection
          </button>
        </div>
      </div>

      <Modal
        title={editingId ? 'Edit Connection' : 'Add Connection'}
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          resetForm();
        }}
        footer={(
          <>
            <button className="btn btn--secondary" onClick={() => {
              setShowModal(false);
              resetForm();
            }}>
              Cancel
            </button>
            <button className="btn btn--primary" onClick={save} disabled={!form.name.trim()}>
              {editingId ? 'Save Changes' : 'Create Connection'}
            </button>
          </>
        )}
      >
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="conn-name">
              Name <span className="form-label__required">*</span>
            </label>
            <input id="conn-name" className="form-input" value={form.name} onChange={(event) => set('name', event.target.value)} placeholder="e.g. Notion Workspace" autoFocus />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="conn-type">Type</label>
            <select id="conn-type" className="form-select" value={form.type} onChange={(event) => set('type', event.target.value)}>
              {CONNECTION_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="conn-status">Status</label>
            <select id="conn-status" className="form-select" value={form.status} onChange={(event) => set('status', event.target.value)}>
              {CONNECTION_STATUSES.map(status => <option key={status} value={status}>{STATUS_META[status].label}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="conn-auth">Auth Method</label>
            <select id="conn-auth" className="form-select" value={form.authMethod} onChange={(event) => set('authMethod', event.target.value)}>
              {AUTH_METHODS.map(method => <option key={method} value={method}>{method}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="conn-permission">Permission Level</label>
            <select id="conn-permission" className="form-select" value={form.permissionLevel} onChange={(event) => set('permissionLevel', event.target.value)}>
              {PERMISSION_LEVELS.map(level => <option key={level.value} value={level.value}>{level.label}</option>)}
            </select>
            <div className="form-hint">
              {PERMISSION_LEVELS.find(level => level.value === form.permissionLevel)?.description}
            </div>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="conn-endpoint">Endpoint / Workspace URL</label>
          <input id="conn-endpoint" className="form-input" value={form.endpoint} onChange={(event) => set('endpoint', event.target.value)} placeholder="https://api.example.com or workspace URL" />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="conn-purpose">Primary Use</label>
          <input id="conn-purpose" className="form-input" value={form.purpose} onChange={(event) => set('purpose', event.target.value)} placeholder="What the AI or team should use this connection for" />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="conn-sync">Last Sync</label>
          <input id="conn-sync" className="form-input" type="datetime-local" value={form.lastSyncAt} onChange={(event) => set('lastSyncAt', event.target.value)} />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="conn-notes">Notes</label>
          <textarea id="conn-notes" className="form-textarea" value={form.notes} onChange={(event) => set('notes', event.target.value)} placeholder="Connection caveats, rate limits, doc links, or setup notes" />
        </div>
      </Modal>

      {connections.length === 0 ? (
        <EmptyState
          icon={'⇆'}
          title="No connections configured"
          description="Create a connection map for the systems your AI should read from, update, or reference during planning and execution."
          action={<button className="btn btn--primary btn--lg" onClick={openCreateModal}>Add First Connection</button>}
        />
      ) : (
        <div className="card-grid card-grid--auto" role="list" aria-label="Connections list">
          {connections.map((connection) => {
            const status = STATUS_META[connection.status] || STATUS_META.planned;
            const permission = PERMISSION_META[connection.permissionLevel] || PERMISSION_META.read;
            return (
              <div key={connection.id} className="card connection-card" role="listitem">
                <div className="card__header">
                  <div>
                    <div className="card__title">{connection.name}</div>
                    <div className="card__meta">{connection.type}</div>
                  </div>
                  <span className={`connection-status connection-status--${status.tone}`}>{status.label}</span>
                </div>

                {connection.purpose && <div className="card__body">{connection.purpose}</div>}

                <div className="connection-card__meta-list">
                  {connection.authMethod && <span className="tag">{connection.authMethod}</span>}
                  <span className={`connection-permission connection-permission--${permission.tone}`}>{permission.label}</span>
                  {connection.endpoint && <span className="tag">{connection.endpoint}</span>}
                  {connection.lastSyncAt && (
                    <span className="tag">
                      Synced {new Date(connection.lastSyncAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </span>
                  )}
                </div>

                {connection.notes && <p className="connection-card__notes">{connection.notes}</p>}

                {connection.permissionLevel === 'approval_required' && (
                  <div className="connection-card__approval-note">
                    External writes for this connection should stop at a human approval checkpoint.
                  </div>
                )}

                <div className="card__footer connection-card__footer">
                  <button className="btn btn--secondary btn--sm" onClick={() => openEditModal(connection)}>Edit</button>
                  <button className="btn btn--ghost btn--sm" onClick={() => markSynced(connection)}>Mark Synced</button>
                  <div className="project-card__actions-spacer" aria-hidden="true" />
                  <button className="btn btn--danger btn--sm" onClick={() => setConfirmArchive(connection)}>Archive</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmActionModal
        isOpen={Boolean(confirmArchive)}
        title="Archive connection"
        message={confirmArchive ? `Archive ${confirmArchive.name}? You can restore it later from Settings → Archive.` : ''}
        confirmLabel="Archive Connection"
        isWorking={archiveWorking}
        onConfirm={archiveConnection}
        onClose={() => !archiveWorking && setConfirmArchive(null)}
      />
    </div>
  );
}
