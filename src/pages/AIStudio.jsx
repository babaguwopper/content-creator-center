import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import ConfirmActionModal from '../components/ConfirmActionModal';
import Modal from '../components/Modal';
import WaveformBg from '../components/WaveformBg';
import { useToast } from '../components/Toast';
import { useApi } from '../hooks/useApi';
import {
  AI_CONTEXTS,
  AI_QUICK_PROMPTS,
  IDEA_GENERATOR_PROMPT,
  BUSINESS_PLAN_STARTER_PROMPT,
  BUSINESS_PLAN_STAGES,
  buildBusinessPlanPrompt
} from '../lib/aiStudioConfig';
import { buildAssetUrl } from '../lib/config';

const EMPTY_PLAN_FORM = {
  title: '',
  stage: 'draft',
  executiveSummary: '',
  targetAudience: '',
  revenueModel: '',
  growthStrategy: '',
  operationsPlan: '',
  milestonePlan: '',
  notes: '',
  latestAiDraft: ''
};

const EMPTY_UPLOAD_FORM = {
  title: '',
  category: 'reference',
  trustLevel: 'medium',
  summary: '',
  file: null
};

const EMPTY_URL_FORM = {
  title: '',
  url: '',
  category: 'research',
  trustLevel: 'medium',
  summary: ''
};

const REFERENCE_CATEGORIES = ['reference', 'research', 'brief', 'policy', 'plan', 'campaign', 'notes'];
const TRUST_LEVELS = ['low', 'medium', 'high'];

const STAGE_LABELS = {
  draft: 'Draft',
  validated: 'Validated',
  launching: 'Launching',
  growth: 'Growth',
  operations: 'Operations'
};

const SOURCE_LABELS = {
  upload: 'Upload',
  url: 'URL'
};

const STORAGE_LABELS = {
  postgres: 'PostgreSQL',
  sqlite: 'Local SQLite',
  file: 'Local JSON fallback'
};

const AI_PROVIDER_LABELS = {
  ollama: 'Ollama local model',
  anthropic: 'Anthropic cloud model'
};

const PERMISSION_LABELS = {
  read: 'Read Only',
  write: 'Write Enabled',
  approval_required: 'Approval Required'
};

const formatDateTime = (value) => {
  if (!value) return 'Just now';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Just now';
  return parsed.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

const formatActivityAction = (value = '') => value
  .split('.')
  .map(part => part.charAt(0).toUpperCase() + part.slice(1))
  .join(' · ');

const getDocumentHref = (document) => {
  if (!document?.pathOrUrl) return '';
  return document.sourceKind === 'upload' && document.pathOrUrl.startsWith('/')
    ? buildAssetUrl(document.pathOrUrl)
    : document.pathOrUrl;
};

const buildPlanTitleFromPrompt = (context, prompt) => {
  if (context === 'ideas') {
    return `Idea backlog · ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  }

  const firstLine = prompt
    .split('\n')
    .find(Boolean)?.trim() || 'AI generated business plan';

  return firstLine.length > 72 ? `${firstLine.slice(0, 69)}...` : firstLine;
};

export default function AIStudio({ launchIntent, settings }) {
  const [context, setContext] = useState('music');
  const [prompt, setPrompt] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [businessPlans, setBusinessPlans] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [runs, setRuns] = useState([]);
  const [connections, setConnections] = useState([]);
  const [activity, setActivity] = useState([]);
  const [systemStatus, setSystemStatus] = useState(null);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [planForm, setPlanForm] = useState(EMPTY_PLAN_FORM);
  const [selectedDocumentIds, setSelectedDocumentIds] = useState([]);
  const [selectedConnectionIds, setSelectedConnectionIds] = useState([]);
  const [lastCitations, setLastCitations] = useState([]);
  const [documentQuery, setDocumentQuery] = useState('');
  const [uploadForm, setUploadForm] = useState(EMPTY_UPLOAD_FORM);
  const [urlForm, setUrlForm] = useState(EMPTY_URL_FORM);
  const [uploadingDocument, setUploadingDocument] = useState(false);
  const [addingUrlReference, setAddingUrlReference] = useState(false);
  const [runtimeProfile, setRuntimeProfile] = useState('light');
  const [modelCatalog, setModelCatalog] = useState(null);
  const [selectedProvider, setSelectedProvider] = useState('system');
  const [selectedModelId, setSelectedModelId] = useState('');
  const [confirmArchive, setConfirmArchive] = useState(null);
  const [archiveWorking, setArchiveWorking] = useState(false);
  const textareaRef = useRef(null);
  const outputRef = useRef(null);
  const uploadInputRef = useRef(null);
  const { get, post, put, del } = useApi();
  const toast = useToast();

  const loadPlans = useCallback(() => {
    return get('/api/business-plans').then(data => setBusinessPlans(data.plans || [])).catch(() => {});
  }, [get]);

  const loadDocuments = useCallback(() => {
    return get('/api/ai-documents').then(data => setDocuments(data.documents || [])).catch(() => {});
  }, [get]);

  const loadRuns = useCallback(() => {
    return get('/api/ai-runs?limit=20').then(data => setRuns(data.runs || [])).catch(() => {});
  }, [get]);

  const loadConnections = useCallback(() => {
    return get('/api/connections').then(data => setConnections(data.connections || [])).catch(() => {});
  }, [get]);

  const loadActivity = useCallback(() => {
    return get('/api/tool-activity?limit=20').then(data => setActivity(data.logs || [])).catch(() => {});
  }, [get]);

  const loadSystemStatus = useCallback(() => {
    return get('/api/system/status').then(data => setSystemStatus(data)).catch(() => {});
  }, [get]);

  const loadModelCatalog = useCallback(() => {
    return get('/api/ai/models').then(data => {
      setModelCatalog(data);
      setSelectedProvider(data.currentSelection?.provider || settings?.preferredAiProvider || 'system');
      setSelectedModelId(data.currentSelection?.modelId || settings?.preferredModelId || '');
    }).catch(() => {});
  }, [get, settings?.preferredAiProvider, settings?.preferredModelId]);

  useEffect(() => {
    loadPlans();
    loadDocuments();
    loadRuns();
    loadConnections();
    loadActivity();
    loadSystemStatus();
    loadModelCatalog();
  }, [loadActivity, loadConnections, loadDocuments, loadModelCatalog, loadPlans, loadRuns, loadSystemStatus]);

  useEffect(() => {
    if (!settings) return;
    if (settings.defaultAiContext) {
      setContext(settings.defaultAiContext);
    }
    if (settings.preferredAiProvider) {
      setSelectedProvider(settings.preferredAiProvider);
    }
    if (typeof settings.preferredModelId === 'string') {
      setSelectedModelId(settings.preferredModelId);
    }
  }, [settings]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 220)}px`;
    }
  }, [prompt]);

  useEffect(() => {
    if (!launchIntent?.id) return;

    const nextContext = launchIntent.context || 'ideas';
    const nextPrompt = launchIntent.prompt
      || (nextContext === 'ideas' ? IDEA_GENERATOR_PROMPT : BUSINESS_PLAN_STARTER_PROMPT);

    setContext(nextContext);
    setPrompt(nextPrompt);
    setOutput('');
    setLastCitations([]);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [launchIntent]);

  useEffect(() => {
    setSelectedDocumentIds(prev => prev.filter(id => documents.some(document => document.id === id)));
  }, [documents]);

  useEffect(() => {
    setSelectedConnectionIds(prev => prev.filter(id => connections.some(connection => connection.id === id)));
  }, [connections]);

  const filteredDocuments = useMemo(() => {
    const query = documentQuery.trim().toLowerCase();
    if (!query) return documents;

    return documents.filter((document) => [
      document.title,
      document.summary,
      document.category,
      document.fileName,
      document.sourceKind
    ].some(value => String(value || '').toLowerCase().includes(query)));
  }, [documents, documentQuery]);

  const providerOptions = modelCatalog?.providers || [];
  const availableModels = modelCatalog?.models || [];
  const scopedModels = useMemo(() => {
    if (selectedProvider === 'system') {
      return availableModels;
    }

    return availableModels.filter(model => model.provider === selectedProvider);
  }, [availableModels, selectedProvider]);

  const selectedModel = scopedModels.find(model => model.id === selectedModelId)
    || availableModels.find(model => model.id === selectedModelId)
    || null;

  const toggleDocumentSelection = (id) => {
    setSelectedDocumentIds(prev => prev.includes(id)
      ? prev.filter(item => item !== id)
      : [...prev, id]);
  };

  const toggleConnectionSelection = (id) => {
    setSelectedConnectionIds(prev => prev.includes(id)
      ? prev.filter(item => item !== id)
      : [...prev, id]);
  };

  const generate = async (text, contextOverride = context) => {
    const input = text || prompt;
    if (!input.trim() || loading) return;

    setLoading(true);
    setOutput('');

    try {
      const data = await post('/api/ai/generate', {
        prompt: input,
        context: contextOverride,
        documentIds: selectedDocumentIds,
        connectionIds: selectedConnectionIds,
        runtimeProfile,
        provider: selectedProvider,
        modelId: selectedModelId
      });

      const result = data.output || 'No response generated.';
      setOutput(result);
      setLastCitations(data.citations || []);

      if (data.run) {
        setRuns(prev => [data.run, ...prev.filter(item => item.id !== data.run.id)].slice(0, 20));
      }

      await Promise.all([loadRuns(), loadActivity(), loadSystemStatus()]);
      setTimeout(() => outputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    } catch (err) {
      setLastCitations([]);
      setOutput(`Error: ${err.response?.data?.error?.message || err.response?.data?.error || err.message}`);
    }

    setLoading(false);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      generate();
    }
  };

  const setPlanField = (key, value) => {
    setPlanForm(prev => ({ ...prev, [key]: value }));
  };

  const resetPlanForm = () => {
    setEditingPlanId(null);
    setPlanForm(EMPTY_PLAN_FORM);
  };

  const openCreatePlanModal = (seed = {}) => {
    setEditingPlanId(null);
    setPlanForm({ ...EMPTY_PLAN_FORM, ...seed });
    setShowPlanModal(true);
  };

  const openEditPlanModal = (plan) => {
    setEditingPlanId(plan.id);
    setPlanForm({ ...EMPTY_PLAN_FORM, ...plan });
    setShowPlanModal(true);
  };

  const openPlanFromOutput = () => {
    if (!output) return;

    openCreatePlanModal({
      title: buildPlanTitleFromPrompt(context, prompt),
      executiveSummary: context === 'business' ? output : '',
      notes: context === 'ideas' ? output : '',
      latestAiDraft: output
    });
  };

  const savePlan = async () => {
    if (!planForm.title.trim()) return;

    try {
      if (editingPlanId) {
        await put(`/api/business-plans/${editingPlanId}`, planForm);
        toast('Business plan updated', 'success');
      } else {
        await post('/api/business-plans', planForm);
        toast('Business plan saved', 'success');
      }

      setShowPlanModal(false);
      resetPlanForm();
      loadPlans();
    } catch {
      toast('Failed to save business plan', 'error');
    }
  };

  const restorePlan = async (id) => {
    try {
      await post(`/api/archive/businessPlans/${id}/restore`, {});
      loadPlans();
      toast('Business plan restored', 'success');
    } catch {
      toast('Failed to restore business plan', 'error');
    }
  };

  const continueWithPlan = (plan) => {
    setContext('business');
    setPrompt(buildBusinessPlanPrompt(plan));
    setOutput(plan.latestAiDraft || '');
    setLastCitations([]);
    requestAnimationFrame(() => textareaRef.current?.focus());
    toast('Business plan loaded into AI Studio', 'info');
  };

  const loadStarterPrompt = (targetContext) => {
    const nextPrompt = targetContext === 'business' ? BUSINESS_PLAN_STARTER_PROMPT : IDEA_GENERATOR_PROMPT;
    setContext(targetContext);
    setPrompt(nextPrompt);
    setOutput('');
    setLastCitations([]);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const loadRunIntoStudio = (run) => {
    setContext(run.context || 'music');
    setPrompt(run.prompt || '');
    setOutput(run.output || '');
    setLastCitations(run.citations || []);
    setSelectedDocumentIds(run.documentIds || []);
    setSelectedConnectionIds(run.connectionIds || []);
    toast('Run restored into AI Studio', 'info');
  };

  const handleUploadReference = async (event) => {
    event.preventDefault();
    if (!uploadForm.file || uploadingDocument) return;

    setUploadingDocument(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadForm.file);
      formData.append('title', uploadForm.title);
      formData.append('category', uploadForm.category);
      formData.append('trustLevel', uploadForm.trustLevel);
      formData.append('summary', uploadForm.summary);
      await post('/api/ai-documents/upload', formData);
      setUploadForm(EMPTY_UPLOAD_FORM);
      if (uploadInputRef.current) uploadInputRef.current.value = '';
      await Promise.all([loadDocuments(), loadActivity(), loadSystemStatus()]);
      toast('Reference uploaded and indexed', 'success');
    } catch {
      toast('Failed to upload reference', 'error');
    }
    setUploadingDocument(false);
  };

  const handleAddUrlReference = async (event) => {
    event.preventDefault();
    if (!urlForm.url.trim() || addingUrlReference) return;

    setAddingUrlReference(true);
    try {
      await post('/api/ai-documents/url', urlForm);
      setUrlForm(EMPTY_URL_FORM);
      await Promise.all([loadDocuments(), loadActivity()]);
      toast('URL reference added', 'success');
    } catch {
      toast('Failed to add URL reference', 'error');
    }
    setAddingUrlReference(false);
  };

  const restoreDocument = async (id) => {
    try {
      await post(`/api/archive/aiDocuments/${id}/restore`, {});
      await Promise.all([loadDocuments(), loadActivity()]);
      toast('Reference restored', 'success');
    } catch {
      toast('Failed to restore reference', 'error');
    }
  };

  const archiveItem = async () => {
    if (!confirmArchive) return;
    setArchiveWorking(true);
    try {
      await post(`/api/archive/${confirmArchive.entity}/${confirmArchive.item.id}`, {});
      if (confirmArchive.entity === 'aiDocuments') {
        setSelectedDocumentIds(prev => prev.filter(item => item !== confirmArchive.item.id));
        await Promise.all([loadDocuments(), loadActivity()]);
      } else {
        await loadPlans();
      }

      toast(`${confirmArchive.label} archived`, 'info', {
        action: {
          label: 'Undo',
          onClick: () => confirmArchive.entity === 'aiDocuments'
            ? restoreDocument(confirmArchive.item.id)
            : restorePlan(confirmArchive.item.id)
        },
        persist: true
      });
      setConfirmArchive(null);
    } catch {
      toast(`Failed to archive ${confirmArchive?.label?.toLowerCase() || 'item'}`, 'error');
    }
    setArchiveWorking(false);
  };

  const storageLabel = STORAGE_LABELS[systemStatus?.storage?.engine] || 'Persistent storage';
  const selectedReferenceSummary = `${selectedDocumentIds.length} refs · ${selectedConnectionIds.length} systems`;

  return (
    <div>
      <div className="page-header">
        <div className="page-header__top">
          <div>
            <h1 className="page-header__title">AI Studio</h1>
            <p className="page-header__subtitle">
              Ground prompts with saved references, route context through trusted systems, and keep a persistent history of every serious AI run.
            </p>
          </div>
          <WaveformBg bars={14} />
        </div>
      </div>

      <div className="ai-status-strip" role="list" aria-label="Platform architecture status">
        <div className="ai-status-pill" role="listitem">Storage: {storageLabel}</div>
        <div className="ai-status-pill" role="listitem">
          Model: {systemStatus?.ai?.modelConfigured
            ? `${AI_PROVIDER_LABELS[systemStatus?.ai?.provider] || 'AI runtime'} · ${systemStatus?.ai?.model || 'configured'}`
            : 'Start Ollama locally or configure a cloud model'}
        </div>
        <div className="ai-status-pill" role="listitem">Mode: {systemStatus?.ai?.mode === 'offline-local' ? 'Offline writing enabled' : 'Internet-backed AI'}</div>
        <div className="ai-status-pill" role="listitem">Guardrails: read / write / approval_required</div>
        {settings?.showAdvancedAiDiagnostics && selectedModel && (
          <div className="ai-status-pill" role="listitem">Selected: {selectedModel.displayName || selectedModel.id}</div>
        )}
      </div>

      <div className="ai-helper-grid" role="list" aria-label="AI studio accelerators">
        <button type="button" className="card card--interactive ai-helper-card" onClick={() => loadStarterPrompt('ideas')} role="listitem">
          <div className="ai-helper-card__title">Idea Generator</div>
          <div className="ai-helper-card__desc">Launch monetizable offers, content franchises, and experiments in one click.</div>
        </button>
        <button type="button" className="card card--interactive ai-helper-card" onClick={() => loadStarterPrompt('business')} role="listitem">
          <div className="ai-helper-card__title">Business Plan Generator</div>
          <div className="ai-helper-card__desc">Create or update structured plans with revenue, ops, growth, milestones, and grounded context.</div>
        </button>
      </div>

      <div className="ai-context-grid" role="radiogroup" aria-label="AI assistant mode">
        {AI_CONTEXTS.map(item => (
          <button
            key={item.value}
            type="button"
            className={`ai-context-card ${context === item.value ? 'ai-context-card--active' : ''}`}
            onClick={() => setContext(item.value)}
            role="radio"
            aria-checked={context === item.value}
            aria-label={`${item.label}: ${item.desc}`}
          >
            <div className="ai-context-card__icon" aria-hidden="true">{item.icon}</div>
            <div className="ai-context-card__label">{item.label}</div>
            <div className="ai-context-card__desc">{item.desc}</div>
          </button>
        ))}
      </div>

      <div className="ai-prompt-area" role="form" aria-label="AI prompt">
        <textarea
          ref={textareaRef}
          className="ai-prompt-area__input"
          value={prompt}
          onChange={event => setPrompt(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask me anything about your music, offers, systems, brand, or business strategy..."
          aria-label="Enter your prompt"
          rows={3}
        />
        <div className="ai-prompt-area__toolbar">
          <div>
            <div className="ai-prompt-area__hint">
              <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to generate
            </div>
            <div className="ai-prompt-area__context">Context attached: {selectedReferenceSummary}</div>
          </div>
          <div className="btn-group">
            <select
              className="form-select ai-runtime-select"
              value={selectedProvider}
              onChange={event => {
                setSelectedProvider(event.target.value);
                setSelectedModelId('');
              }}
              aria-label="AI provider"
            >
              <option value="system">Auto provider</option>
              {providerOptions.map(provider => (
                <option key={provider.id} value={provider.id} disabled={provider.enabled === false}>
                  {provider.label}{provider.reachable === false ? ' · unavailable' : ''}
                </option>
              ))}
            </select>
            <select
              className="form-select ai-runtime-select ai-runtime-select--wide"
              value={selectedModelId}
              onChange={event => setSelectedModelId(event.target.value)}
              aria-label="AI model"
            >
              <option value="">Provider default model</option>
              {scopedModels.map(model => (
                <option key={model.id} value={model.id}>
                  {model.displayName || model.id}
                </option>
              ))}
            </select>
            <select
              className="form-select ai-runtime-select"
              value={runtimeProfile}
              onChange={event => setRuntimeProfile(event.target.value)}
              aria-label="AI runtime size"
            >
              <option value="light">Light model</option>
              <option value="heavy">Heavy model</option>
            </select>
            {(context === 'ideas' || context === 'business') && (
              <button type="button" className="btn btn--secondary" onClick={openPlanFromOutput} disabled={!output}>
                Save to Plans
              </button>
            )}
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => generate()}
              disabled={loading || !prompt.trim()}
              aria-label={loading ? 'Generating response' : 'Generate AI response'}
            >
              {loading ? (
                <>
                  <span className="spinner" aria-hidden="true" style={{ width: 14, height: 14 }} />
                  Generating...
                </>
              ) : (
                'Generate'
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="quick-prompts">
        <div className="section-label">Quick Prompts</div>
        <div className="quick-prompts__list" role="list" aria-label="Suggested prompts">
          {(AI_QUICK_PROMPTS[context] || []).map((qp, index) => (
            <button
              key={index}
              type="button"
              className="quick-prompt-btn"
              onClick={() => { setPrompt(qp); generate(qp, context); }}
              role="listitem"
              aria-label={`Use prompt: ${qp}`}
            >
              {qp}
            </button>
          ))}
        </div>
      </div>

      {(output || loading) && (
        <div ref={outputRef} className="ai-output" role="region" aria-label="AI response" aria-live="polite">
          <div className="ai-output__header">
            <div className="ai-output__label">
              <span aria-hidden="true">{'\u2726'}</span>
              AI Response
              <span className="tag" style={{ marginLeft: 8 }}>{context}</span>
            </div>
            {output && (
              <div className="btn-group">
                {(context === 'ideas' || context === 'business') && (
                  <button type="button" className="btn btn--secondary btn--sm" onClick={openPlanFromOutput}>
                    Save Draft
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => navigator.clipboard?.writeText(output)}
                  aria-label="Copy response to clipboard"
                >
                  Copy
                </button>
              </div>
            )}
          </div>
          {loading ? (
            <div className="ai-output__loading">
              <span className="spinner" aria-hidden="true" />
              <span>Thinking creatively...</span>
            </div>
          ) : (
            <div className="ai-output__body">{output}</div>
          )}

          {lastCitations.length > 0 && (
            <div className="ai-output__citations">
              <div className="section-label">Citations &middot; {lastCitations.length}</div>
              <div className="ai-citation-list" role="list" aria-label="AI citations">
                {lastCitations.map((citation) => (
                  <div key={`${citation.type}-${citation.id}`} className="ai-citation-card" role="listitem">
                    <div className="ai-citation-card__label">{citation.label}</div>
                    <div>
                      <div className="ai-citation-card__title">{citation.title}</div>
                      <div className="ai-citation-card__meta">
                        {citation.type === 'document'
                          ? `${citation.category || 'reference'} · trust ${citation.trustLevel || 'medium'}`
                          : `${citation.connectionType || 'connection'} · ${PERMISSION_LABELS[citation.permissionLevel] || citation.permissionLevel}`}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {settings?.showAdvancedAiDiagnostics && (
        <div className="card ai-models-panel">
          <div className="card__header">
            <div>
              <div className="card__title">Model Selection & Runtime Guidance</div>
              <div className="card__meta">Catalogs sourced from Ollama local tags and Anthropic Models API, with install guidance when the selected local model is missing.</div>
            </div>
            <span className="tag">{availableModels.length} models discovered</span>
          </div>

          {selectedModel ? (
            <div className="ai-models-panel__selected">
              <div className="ai-models-panel__title">{selectedModel.displayName || selectedModel.id}</div>
              <div className="ai-models-panel__copy">{selectedModel.description || 'No description available.'}</div>
              <div className="ai-models-panel__chips">
                <span className="tag">{selectedModel.provider}</span>
                {selectedModel.tier && <span className="tag">{selectedModel.tier}</span>}
                {selectedModel.contextWindow && <span className="tag">{selectedModel.contextWindow}</span>}
                {selectedModel.parameterSize && <span className="tag">{selectedModel.parameterSize}</span>}
                {selectedModel.installed === false && <span className="tag">install required</span>}
              </div>
            </div>
          ) : (
            <div className="card__body">No explicit model pinned. The current provider default will be used.</div>
          )}

          {String(output || '').includes('is not installed or not available') && (
            <div className="ai-model-warning">
              <strong>Local Ollama model missing.</strong> Start Ollama, then install the requested model. Example: <code>ollama pull {selectedModelId || systemStatus?.ai?.model || 'llama3.2:3b'}</code>
            </div>
          )}
        </div>
      )}

      <div className="ai-operations-grid">
        <div className="card ai-reference-panel">
          <div className="card__header">
            <div>
              <div className="card__title">Reference Library</div>
              <div className="card__meta">Saved docs and external sources available for grounded planning</div>
            </div>
            <span className="tag">{documents.length} total</span>
          </div>

          <div className="ai-reference-panel__forms">
            <form className="card card--glass reference-form-card" onSubmit={handleUploadReference}>
              <div className="section-label">Upload reference</div>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label" htmlFor="reference-upload-title">Title</label>
                  <input id="reference-upload-title" className="form-input" value={uploadForm.title} onChange={event => setUploadForm(prev => ({ ...prev, title: event.target.value }))} placeholder="Optional display title" />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="reference-upload-category">Category</label>
                  <select id="reference-upload-category" className="form-select" value={uploadForm.category} onChange={event => setUploadForm(prev => ({ ...prev, category: event.target.value }))}>
                    {REFERENCE_CATEGORIES.map(category => <option key={category} value={category}>{category}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="reference-upload-trust">Trust</label>
                  <select id="reference-upload-trust" className="form-select" value={uploadForm.trustLevel} onChange={event => setUploadForm(prev => ({ ...prev, trustLevel: event.target.value }))}>
                    {TRUST_LEVELS.map(level => <option key={level} value={level}>{level}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="reference-upload-file">File</label>
                  <input id="reference-upload-file" ref={uploadInputRef} className="form-input" type="file" onChange={event => setUploadForm(prev => ({ ...prev, file: event.target.files?.[0] || null }))} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="reference-upload-summary">Summary</label>
                <textarea id="reference-upload-summary" className="form-textarea" value={uploadForm.summary} onChange={event => setUploadForm(prev => ({ ...prev, summary: event.target.value }))} placeholder="Optional manual summary or usage note" style={{ minHeight: 90 }} />
              </div>
              <button type="submit" className="btn btn--primary" disabled={!uploadForm.file || uploadingDocument}>
                {uploadingDocument ? 'Uploading...' : 'Upload Reference'}
              </button>
            </form>

            <form className="card card--glass reference-form-card" onSubmit={handleAddUrlReference}>
              <div className="section-label">Track URL source</div>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label" htmlFor="reference-url-title">Title</label>
                  <input id="reference-url-title" className="form-input" value={urlForm.title} onChange={event => setUrlForm(prev => ({ ...prev, title: event.target.value }))} placeholder="Competitor teardown" />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="reference-url-category">Category</label>
                  <select id="reference-url-category" className="form-select" value={urlForm.category} onChange={event => setUrlForm(prev => ({ ...prev, category: event.target.value }))}>
                    {REFERENCE_CATEGORIES.map(category => <option key={category} value={category}>{category}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label" htmlFor="reference-url-value">URL</label>
                  <input id="reference-url-value" className="form-input" value={urlForm.url} onChange={event => setUrlForm(prev => ({ ...prev, url: event.target.value }))} placeholder="https://example.com/report" />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="reference-url-trust">Trust</label>
                  <select id="reference-url-trust" className="form-select" value={urlForm.trustLevel} onChange={event => setUrlForm(prev => ({ ...prev, trustLevel: event.target.value }))}>
                    {TRUST_LEVELS.map(level => <option key={level} value={level}>{level}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="reference-url-summary">Summary</label>
                <textarea id="reference-url-summary" className="form-textarea" value={urlForm.summary} onChange={event => setUrlForm(prev => ({ ...prev, summary: event.target.value }))} placeholder="Why this source matters or what it contains" style={{ minHeight: 90 }} />
              </div>
              <button type="submit" className="btn btn--secondary" disabled={!urlForm.url.trim() || addingUrlReference}>
                {addingUrlReference ? 'Saving...' : 'Add URL Source'}
              </button>
            </form>
          </div>

          <div className="ai-reference-panel__search">
            <input className="form-input" value={documentQuery} onChange={event => setDocumentQuery(event.target.value)} placeholder="Search references, summaries, or categories" aria-label="Search saved references" />
          </div>

          {filteredDocuments.length === 0 ? (
            <div className="ai-empty-card card">
              <div className="card__title">No references found</div>
              <div className="card__body">
                Upload plans, briefs, research notes, or trusted URLs to ground future AI runs with citations.
              </div>
            </div>
          ) : (
            <div className="card-grid card-grid--2" role="list" aria-label="Reference library">
              {filteredDocuments.map((document) => {
                const isSelected = selectedDocumentIds.includes(document.id);
                return (
                  <div key={document.id} className={`card reference-card ${isSelected ? 'reference-card--selected' : ''}`} role="listitem">
                    <div className="card__header">
                      <div>
                        <div className="card__title">{document.title}</div>
                        <div className="card__meta">{SOURCE_LABELS[document.sourceKind] || 'Reference'} · {document.category}</div>
                      </div>
                      <div className="reference-card__chips">
                        <span className={`reference-card__trust reference-card__trust--${document.trustLevel || 'medium'}`}>{document.trustLevel || 'medium'}</span>
                        {document.fileName && <span className="tag">{document.fileName}</span>}
                      </div>
                    </div>

                    <div className="reference-card__summary">{document.summary || 'No summary available yet.'}</div>
                    <div className="reference-card__meta-row">
                      <span>{document.referenceText ? 'Indexed for AI retrieval' : 'Metadata only'}</span>
                      <span>{formatDateTime(document.updatedAt || document.createdAt)}</span>
                    </div>

                    <div className="card__footer reference-card__footer">
                      <button type="button" className={`btn btn--sm ${isSelected ? 'btn--primary' : 'btn--secondary'}`} onClick={() => toggleDocumentSelection(document.id)}>
                        {isSelected ? 'Selected' : 'Use in AI'}
                      </button>
                      {document.pathOrUrl && (
                        <a className="btn btn--ghost btn--sm" href={getDocumentHref(document)} target="_blank" rel="noreferrer">
                          Open
                        </a>
                      )}
                      <span className="project-card__actions-spacer" aria-hidden="true" />
                      <button type="button" className="btn btn--danger btn--sm" onClick={() => setConfirmArchive({ entity: 'aiDocuments', item: document, label: 'Reference' })}>
                        Archive
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card ai-connection-panel">
          <div className="card__header">
            <div>
              <div className="card__title">Connected Systems Context</div>
              <div className="card__meta">Choose which tools or workspaces should inform this run</div>
            </div>
            <span className="tag">{connections.length} mapped</span>
          </div>

          {connections.length === 0 ? (
            <div className="ai-empty-card card card--glass">
              <div className="card__title">No connections configured</div>
              <div className="card__body">Add systems in the Connections page, then select them here when they should influence AI recommendations.</div>
            </div>
          ) : (
            <div className="connection-context-grid" role="list" aria-label="Available connection context">
              {connections.map((connection) => {
                const isSelected = selectedConnectionIds.includes(connection.id);
                return (
                  <div key={connection.id} className={`card connection-context-card ${isSelected ? 'connection-context-card--selected' : ''}`} role="listitem">
                    <div className="card__header">
                      <div>
                        <div className="card__title">{connection.name}</div>
                        <div className="card__meta">{connection.type}</div>
                      </div>
                      <span className={`connection-status connection-status--${connection.status || 'planned'}`}>
                        {connection.status || 'planned'}
                      </span>
                    </div>

                    <div className="connection-context-card__chips">
                      <span className={`connection-permission connection-permission--${connection.permissionLevel === 'approval_required' ? 'approval' : connection.permissionLevel || 'read'}`}>
                        {PERMISSION_LABELS[connection.permissionLevel] || connection.permissionLevel || 'Read Only'}
                      </span>
                      {connection.authMethod && <span className="tag">{connection.authMethod}</span>}
                    </div>

                    {connection.purpose && <div className="connection-context-card__body">{connection.purpose}</div>}
                    {connection.notes && <div className="connection-context-card__notes">{connection.notes}</div>}

                    <div className="card__footer connection-context-card__footer">
                      <button type="button" className={`btn btn--sm ${isSelected ? 'btn--primary' : 'btn--secondary'}`} onClick={() => toggleConnectionSelection(connection.id)}>
                        {isSelected ? 'Selected' : 'Include context'}
                      </button>
                      {connection.endpoint && <span className="tag">{connection.endpoint}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="ai-plan-panel">
        <div className="ai-plan-panel__header">
          <div>
            <div className="section-label">Business Plans &middot; {businessPlans.length}</div>
            <h2 className="ai-plan-panel__title">Business plan generator and maintainer</h2>
            <p className="ai-plan-panel__copy">
              Save structured plans, reopen them for AI refinement, and maintain the operational details behind your next offer or venture.
            </p>
          </div>
          <div className="btn-group">
            <button type="button" className="btn btn--secondary" onClick={() => loadStarterPrompt('business')}>
              Load Starter Prompt
            </button>
            <button type="button" className="btn btn--primary" onClick={() => openCreatePlanModal({ latestAiDraft: output || '' })}>
              + New Plan
            </button>
          </div>
        </div>

        {businessPlans.length === 0 ? (
          <div className="card ai-empty-card">
            <div className="card__title">No business plans saved yet</div>
            <div className="card__body">
              Generate a plan in Business Plans mode, then save the draft here to keep refining it over time.
            </div>
          </div>
        ) : (
          <div className="card-grid card-grid--2" role="list" aria-label="Business plans">
            {businessPlans.map((plan) => (
              <div key={plan.id} className="card business-plan-card" role="listitem">
                <div className="card__header">
                  <div>
                    <div className="card__title">{plan.title}</div>
                    <div className="card__meta">Updated {new Date(plan.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</div>
                  </div>
                  <span className="business-plan-card__stage">{STAGE_LABELS[plan.stage] || 'Draft'}</span>
                </div>

                <div className="business-plan-card__section">
                  <strong>Executive Summary</strong>
                  <p>{plan.executiveSummary || 'No executive summary yet.'}</p>
                </div>

                <div className="business-plan-card__grid">
                  <div className="business-plan-card__section">
                    <strong>Audience</strong>
                    <p>{plan.targetAudience || 'Not defined yet.'}</p>
                  </div>
                  <div className="business-plan-card__section">
                    <strong>Revenue</strong>
                    <p>{plan.revenueModel || 'Not defined yet.'}</p>
                  </div>
                  <div className="business-plan-card__section">
                    <strong>Growth</strong>
                    <p>{plan.growthStrategy || 'Not defined yet.'}</p>
                  </div>
                  <div className="business-plan-card__section">
                    <strong>Milestones</strong>
                    <p>{plan.milestonePlan || 'Not defined yet.'}</p>
                  </div>
                </div>

                {plan.latestAiDraft && <div className="business-plan-card__draft">Latest AI draft ready for refinement.</div>}

                <div className="card__footer business-plan-card__footer">
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => openEditPlanModal(plan)}>
                    Edit
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => continueWithPlan(plan)}>
                    Continue with AI
                  </button>
                  <span className="project-card__actions-spacer" aria-hidden="true" />
                  <button type="button" className="btn btn--danger btn--sm" onClick={() => setConfirmArchive({ entity: 'businessPlans', item: plan, label: 'Business plan' })}>
                    Archive
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="ai-history-panels">
        <div className="card">
          <div className="card__header">
            <div>
              <div className="card__title">Run History</div>
              <div className="card__meta">Persistent prompt, output, and citation history</div>
            </div>
            <span className="tag">{runs.length} runs</span>
          </div>

          {runs.length === 0 ? (
            <div className="card__body">No AI runs saved yet. Generate something juicy and it will land here.</div>
          ) : (
            <div className="ai-history" role="region" aria-label="Generation history">
              {runs.map((run, index) => (
                <div
                  key={run.id}
                  className="ai-history__item"
                  onClick={() => loadRunIntoStudio(run)}
                  role="button"
                  tabIndex={0}
                  aria-label={`Restore run ${index + 1}`}
                  onKeyDown={event => {
                    if (event.key === 'Enter') {
                      loadRunIntoStudio(run);
                    }
                  }}
                >
                  <div className="ai-history__number">{String(index + 1).padStart(2, '0')}</div>
                  <div className="ai-history__content">
                    <div className="ai-history__prompt">{run.prompt}</div>
                    <div className="ai-history__preview">{run.output}</div>
                    <div className="ai-history__badges">
                      <span className="tag">{run.context}</span>
                      <span className="tag">{run.sourceType || 'prompt-only'}</span>
                      <span className="tag">{run.citations?.length || 0} citations</span>
                    </div>
                  </div>
                  <div className="ai-history__meta">{formatDateTime(run.createdAt)}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card__header">
            <div>
              <div className="card__title">Activity Log</div>
              <div className="card__meta">Append-only audit trail for AI, docs, and connection workflows</div>
            </div>
            <span className="tag">{activity.length} events</span>
          </div>

          {activity.length === 0 ? (
            <div className="card__body">No activity recorded yet.</div>
          ) : (
            <div className="activity-log-list" role="list" aria-label="Tool activity log">
              {activity.map((entry) => (
                <div key={entry.id} className="activity-log-item" role="listitem">
                  <div>
                    <div className="activity-log-item__title">{formatActivityAction(entry.actionType)}</div>
                    <div className="activity-log-item__summary">{entry.requestSummary}</div>
                  </div>
                  <div className="activity-log-item__meta">
                    <span className={`activity-log-item__status activity-log-item__status--${entry.status || 'success'}`}>{entry.status || 'success'}</span>
                    <span>{formatDateTime(entry.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal
        title={editingPlanId ? 'Edit Business Plan' : 'Save Business Plan'}
        isOpen={showPlanModal}
        onClose={() => {
          setShowPlanModal(false);
          resetPlanForm();
        }}
        footer={(
          <>
            <button type="button" className="btn btn--secondary" onClick={() => {
              setShowPlanModal(false);
              resetPlanForm();
            }}>
              Cancel
            </button>
            <button type="button" className="btn btn--primary" onClick={savePlan} disabled={!planForm.title.trim()}>
              {editingPlanId ? 'Save Changes' : 'Save Plan'}
            </button>
          </>
        )}
      >
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="business-title">
              Title <span className="form-label__required">*</span>
            </label>
            <input id="business-title" className="form-input" value={planForm.title} onChange={event => setPlanField('title', event.target.value)} placeholder="Creator business plan" autoFocus />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="business-stage">Stage</label>
            <select id="business-stage" className="form-select" value={planForm.stage} onChange={event => setPlanField('stage', event.target.value)}>
              {BUSINESS_PLAN_STAGES.map(stage => <option key={stage} value={stage}>{STAGE_LABELS[stage]}</option>)}
            </select>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="business-summary">Executive Summary</label>
          <textarea id="business-summary" className="form-textarea" value={planForm.executiveSummary} onChange={event => setPlanField('executiveSummary', event.target.value)} placeholder="Snapshot of what the business does, who it serves, and where it makes money" />
        </div>

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="business-audience">Target Audience</label>
            <textarea id="business-audience" className="form-textarea" value={planForm.targetAudience} onChange={event => setPlanField('targetAudience', event.target.value)} placeholder="Ideal customers, fan segments, niches" style={{ minHeight: 90 }} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="business-revenue">Revenue Model</label>
            <textarea id="business-revenue" className="form-textarea" value={planForm.revenueModel} onChange={event => setPlanField('revenueModel', event.target.value)} placeholder="Offers, pricing, recurring revenue, partnerships" style={{ minHeight: 90 }} />
          </div>
        </div>

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="business-growth">Growth Strategy</label>
            <textarea id="business-growth" className="form-textarea" value={planForm.growthStrategy} onChange={event => setPlanField('growthStrategy', event.target.value)} placeholder="Audience growth, distribution, campaigns, partnerships" style={{ minHeight: 100 }} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="business-ops">Operations Plan</label>
            <textarea id="business-ops" className="form-textarea" value={planForm.operationsPlan} onChange={event => setPlanField('operationsPlan', event.target.value)} placeholder="Team, systems, automations, delivery, tooling" style={{ minHeight: 100 }} />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="business-milestones">Milestone Plan</label>
          <textarea id="business-milestones" className="form-textarea" value={planForm.milestonePlan} onChange={event => setPlanField('milestonePlan', event.target.value)} placeholder="30/60/90 day goals, launch checkpoints, KPIs" style={{ minHeight: 90 }} />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="business-notes">Notes</label>
          <textarea id="business-notes" className="form-textarea" value={planForm.notes} onChange={event => setPlanField('notes', event.target.value)} placeholder="Observations, risks, assumptions, team notes" style={{ minHeight: 90 }} />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="business-draft">Latest AI Draft</label>
          <textarea id="business-draft" className="form-textarea" value={planForm.latestAiDraft} onChange={event => setPlanField('latestAiDraft', event.target.value)} placeholder="AI generated plan draft or refinement notes" style={{ minHeight: 140 }} />
        </div>
      </Modal>

      <ConfirmActionModal
        isOpen={Boolean(confirmArchive)}
        title={confirmArchive ? `Archive ${confirmArchive.label.toLowerCase()}` : 'Archive item'}
        message={confirmArchive ? `Archive ${confirmArchive.item.title || confirmArchive.item.name}? You can restore it later from Settings → Archive.` : ''}
        confirmLabel="Archive"
        isWorking={archiveWorking}
        onConfirm={archiveItem}
        onClose={() => !archiveWorking && setConfirmArchive(null)}
      />
    </div>
  );
}
