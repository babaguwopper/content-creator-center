import React, { useEffect, useMemo, useState } from 'react';
import ArchiveManager from '../components/ArchiveManager';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { useApi } from '../hooks/useApi';
import { clearStoredSession } from '../lib/auth';

const START_PAGE_LABELS = {
  dashboard: 'Dashboard',
  projects: 'Music Projects',
  assets: 'Media Library',
  brand: 'Brand Kit',
  calendar: 'Content Calendar',
  connections: 'Connections',
  ai: 'AI Studio',
  settings: 'Settings'
};

const AI_CONTEXT_LABELS = {
  music: 'Music Production',
  branding: 'Branding',
  social: 'Social Media',
  marketing: 'Marketing',
  ideas: 'Idea Generator',
  business: 'Business Plans'
};

const PROVIDER_LABELS = {
  system: 'Automatic (best available)',
  ollama: 'Ollama local',
  anthropic: 'Anthropic cloud'
};

const EMPTY_PROFILE_FORM = {
  displayName: '',
  email: '',
  currentPassword: '',
  newPassword: '',
  confirmPassword: ''
};

export default function Settings({ settings, session, onSettingsChange, onSessionUpdate }) {
  const toast = useToast();
  const { get, put, del } = useApi();
  const [settingsOptions, setSettingsOptions] = useState({ startPages: [], aiContexts: [], aiProviders: [] });
  const [settingsForm, setSettingsForm] = useState({
    defaultStartPage: 'dashboard',
    defaultAiContext: 'music',
    preferredAiProvider: 'system',
    preferredModelId: '',
    showAdvancedAiDiagnostics: true
  });
  const [profileForm, setProfileForm] = useState(EMPTY_PROFILE_FORM);
  const [modelCatalog, setModelCatalog] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [activeSessions, setActiveSessions] = useState([]);
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [revokingSessionId, setRevokingSessionId] = useState(null);

  useEffect(() => {
    setSettingsForm(prev => ({
      ...prev,
      ...(settings || {})
    }));
  }, [settings]);

  useEffect(() => {
    setProfileForm({
      displayName: session?.user?.displayName || session?.user?.name || '',
      email: session?.user?.email || '',
      currentPassword: '',
      newPassword: '',
      confirmPassword: ''
    });
  }, [session?.user]);

  useEffect(() => {
    get('/api/settings')
      .then((data) => {
        setSettingsOptions(data.options || { startPages: [], aiContexts: [], aiProviders: [] });
      })
      .catch(() => {});

    get('/api/ai/models')
      .then((data) => {
        setModelCatalog(data);
      })
      .catch(() => {
        setModelCatalog(null);
      })
      .finally(() => setLoadingCatalog(false));
  }, [get]);

  useEffect(() => {
    let active = true;

    get('/api/auth/sessions')
      .then((data) => {
        if (!active) return;
        setActiveSessions(data.sessions || []);
        setCurrentSessionId(data.currentSessionId || session?.session?.id || null);
      })
      .catch(() => {
        if (!active) return;
        setActiveSessions([]);
      })
      .finally(() => {
        if (active) setLoadingSessions(false);
      });

    return () => {
      active = false;
    };
  }, [get, session?.session?.id]);

  const providerScopedModels = useMemo(() => {
    if (!modelCatalog?.models) return [];
    const preferredProvider = settingsForm.preferredAiProvider;

    if (!preferredProvider || preferredProvider === 'system') {
      return modelCatalog.models;
    }

    return modelCatalog.models.filter(model => model.provider === preferredProvider);
  }, [modelCatalog, settingsForm.preferredAiProvider]);

  const selectedModel = providerScopedModels.find(model => model.id === settingsForm.preferredModelId)
    || modelCatalog?.models?.find(model => model.id === settingsForm.preferredModelId)
    || null;

  const updateSettingsField = (key, value) => {
    setSettingsForm(prev => ({ ...prev, [key]: value }));
  };

  const updateProfileField = (key, value) => {
    setProfileForm(prev => ({ ...prev, [key]: value }));
  };

  const formatSessionTimestamp = (value) => {
    if (!value) return 'Unknown';

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return 'Unknown';

    return parsed.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  };

  const revokeSession = async (sessionId) => {
    setRevokingSessionId(sessionId);
    try {
      const response = await del(`/api/auth/sessions/${sessionId}`);

      if (response.revokedCurrentSession) {
        clearStoredSession();
        toast('Current session revoked. Please sign in again.', 'info');
        return;
      }

      setActiveSessions(prev => prev.filter(item => item.id !== sessionId));
      toast('Session revoked', 'success');
    } catch (error) {
      toast(error.response?.data?.error || 'Failed to revoke session', 'error');
    } finally {
      setRevokingSessionId(null);
    }
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    try {
      const payload = {
        ...settingsForm,
        preferredModelId: settingsForm.preferredModelId || ''
      };
      const response = await put('/api/settings', payload);
      onSettingsChange?.(response.settings);
      setSettingsForm(response.settings);
      toast('Settings updated', 'success');
    } catch {
      toast('Failed to update settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const saveProfile = async () => {
    if (profileForm.newPassword && profileForm.newPassword !== profileForm.confirmPassword) {
      toast('New passwords do not match', 'error');
      return;
    }

    setSavingProfile(true);
    try {
      const payload = {
        displayName: profileForm.displayName,
        email: profileForm.email,
        currentPassword: profileForm.currentPassword,
        newPassword: profileForm.newPassword
      };
      const response = await put('/api/profile', payload);
      onSessionUpdate?.(response.user);
      setProfileForm(prev => ({
        ...prev,
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      }));
      toast('Profile updated', 'success');
    } catch (error) {
      toast(error.response?.data?.error || 'Failed to update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-header__top">
          <div>
            <h1 className="page-header__title">Settings</h1>
            <p className="page-header__subtitle">Tune your workspace defaults, edit your profile, and choose how AI should behave before the next session gets spicy.</p>
          </div>
        </div>
      </div>

      <div className="settings-grid">
        <div className="card settings-card">
          <div className="card__header">
            <div>
              <div className="card__title">Workspace Defaults</div>
              <div className="card__meta">What loads first, which AI context opens by default, and how much runtime detail you want visible.</div>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="settings-start-page">Default start page</label>
              <select id="settings-start-page" className="form-select" value={settingsForm.defaultStartPage} onChange={event => updateSettingsField('defaultStartPage', event.target.value)}>
                {settingsOptions.startPages.map(page => <option key={page} value={page}>{START_PAGE_LABELS[page] || page}</option>)}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="settings-ai-context">Default AI context</label>
              <select id="settings-ai-context" className="form-select" value={settingsForm.defaultAiContext} onChange={event => updateSettingsField('defaultAiContext', event.target.value)}>
                {settingsOptions.aiContexts.map(context => <option key={context} value={context}>{AI_CONTEXT_LABELS[context] || context}</option>)}
              </select>
            </div>
          </div>

          <div className="settings-toggle-row">
            <div>
              <div className="settings-toggle-row__title">Show advanced AI diagnostics</div>
              <div className="settings-toggle-row__copy">Expose provider reachability, install guidance, and model metadata in AI Studio.</div>
            </div>
            <label className="settings-switch" aria-label="Toggle advanced AI diagnostics">
              <input type="checkbox" checked={Boolean(settingsForm.showAdvancedAiDiagnostics)} onChange={event => updateSettingsField('showAdvancedAiDiagnostics', event.target.checked)} />
              <span className="settings-switch__track" aria-hidden="true" />
            </label>
          </div>

          <div className="card__footer">
            <button type="button" className="btn btn--primary" onClick={saveSettings} disabled={savingSettings}>
              {savingSettings ? 'Saving...' : 'Save Workspace Defaults'}
            </button>
          </div>
        </div>

        <div className="card settings-card">
          <div className="card__header">
            <div>
              <div className="card__title">AI Model Preferences</div>
              <div className="card__meta">Based on current provider docs and APIs: Ollama installed models are discovered from `/api/tags`, Anthropic models from `/v1/models`.</div>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="settings-provider">Preferred provider</label>
              <select
                id="settings-provider"
                className="form-select"
                value={settingsForm.preferredAiProvider}
                onChange={(event) => {
                  updateSettingsField('preferredAiProvider', event.target.value);
                  updateSettingsField('preferredModelId', '');
                }}
              >
                {settingsOptions.aiProviders.map(provider => <option key={provider} value={provider}>{PROVIDER_LABELS[provider] || provider}</option>)}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="settings-model">Preferred model</label>
              <select id="settings-model" className="form-select" value={settingsForm.preferredModelId} onChange={event => updateSettingsField('preferredModelId', event.target.value)} disabled={loadingCatalog}>
                <option value="">Use provider default</option>
                {providerScopedModels.map(model => (
                  <option key={model.id} value={model.id}>
                    {model.displayName || model.id}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedModel ? (
            <div className="settings-model-card">
              <div className="settings-model-card__title">{selectedModel.displayName || selectedModel.id}</div>
              <div className="settings-model-card__copy">{selectedModel.description || 'No description available.'}</div>
              <div className="settings-model-card__chips">
                <span className="tag">{selectedModel.provider}</span>
                {selectedModel.tier && <span className="tag">{selectedModel.tier}</span>}
                {selectedModel.contextWindow && <span className="tag">{selectedModel.contextWindow}</span>}
                {selectedModel.parameterSize && <span className="tag">{selectedModel.parameterSize}</span>}
                {selectedModel.installed === false && <span className="tag">not installed</span>}
              </div>
            </div>
          ) : (
            <EmptyState
              icon={'✦'}
              title="No model pinned"
              description="Leave the model unset to use the provider default, or choose a specific model when you want deterministic behavior."
            />
          )}

          <div className="card__footer">
            <button type="button" className="btn btn--primary" onClick={saveSettings} disabled={savingSettings}>
              {savingSettings ? 'Saving...' : 'Save AI Preferences'}
            </button>
          </div>
        </div>
      </div>

      <div className="card settings-card settings-card--profile">
        <div className="card__header">
          <div>
            <div className="card__title">Profile</div>
            <div className="card__meta">Edit the identity attached to this local workspace. Changing email or password requires your current password — because chaos is not a security policy.</div>
          </div>
        </div>

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="profile-display-name">Display name</label>
            <input id="profile-display-name" className="form-input" value={profileForm.displayName} onChange={event => updateProfileField('displayName', event.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="profile-email">Email</label>
            <input id="profile-email" className="form-input" type="email" value={profileForm.email} onChange={event => updateProfileField('email', event.target.value)} />
          </div>
        </div>

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="profile-current-password">Current password</label>
            <input id="profile-current-password" className="form-input" type="password" value={profileForm.currentPassword} onChange={event => updateProfileField('currentPassword', event.target.value)} placeholder="Required for email or password changes" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="profile-new-password">New password</label>
            <input id="profile-new-password" className="form-input" type="password" value={profileForm.newPassword} onChange={event => updateProfileField('newPassword', event.target.value)} placeholder="Leave blank to keep current password" />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="profile-confirm-password">Confirm new password</label>
          <input id="profile-confirm-password" className="form-input" type="password" value={profileForm.confirmPassword} onChange={event => updateProfileField('confirmPassword', event.target.value)} placeholder="Repeat the new password" />
        </div>

        <div className="card__footer">
          <button type="button" className="btn btn--primary" onClick={saveProfile} disabled={savingProfile}>
            {savingProfile ? 'Updating...' : 'Save Profile'}
          </button>
        </div>
      </div>

      <div className="card settings-card settings-card--profile">
        <div className="card__header">
          <div>
            <div className="card__title">Active Sessions</div>
            <div className="card__meta">Review active logins for this account and revoke anything suspicious, stale, or accidentally left open.</div>
          </div>
        </div>

        {loadingSessions ? (
          <div className="card__body">Loading active sessions…</div>
        ) : activeSessions.length === 0 ? (
          <EmptyState
            icon={'⌁'}
            title="No active sessions found"
            description="New sessions appear here after successful sign-ins."
          />
        ) : (
          <div className="activity-log-list" role="list" aria-label="Active sessions">
            {activeSessions.map((activeSession) => {
              const isCurrentSession = activeSession.id === currentSessionId;
              return (
                <div key={activeSession.id} className="activity-log-item" role="listitem">
                  <div>
                    <div className="activity-log-item__title">{isCurrentSession ? 'Current session' : 'Active session'}</div>
                    <div className="activity-log-item__summary">
                      Created {formatSessionTimestamp(activeSession.createdAt)} · Last seen {formatSessionTimestamp(activeSession.lastSeenAt)} · Expires {formatSessionTimestamp(activeSession.expiresAt)}
                    </div>
                  </div>
                  <div className="btn-group">
                    {isCurrentSession && <span className="tag">Current</span>}
                    <button
                      type="button"
                      className="btn btn--danger btn--sm"
                      onClick={() => revokeSession(activeSession.id)}
                      disabled={revokingSessionId === activeSession.id}
                    >
                      {revokingSessionId === activeSession.id ? 'Revoking…' : isCurrentSession ? 'Log Out Here' : 'Revoke'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card settings-card settings-card--profile">
        <div className="card__header">
          <div>
            <div className="card__title">Archive</div>
            <div className="card__meta">Archived items live here until you restore them or delete them permanently. Sleep better; your accidental clicks no longer have final boss powers.</div>
          </div>
        </div>

        <ArchiveManager />
      </div>
    </div>
  );
}