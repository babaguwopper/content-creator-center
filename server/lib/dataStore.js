const fs = require('fs/promises');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { Pool } = require('pg');
const { v4: uuidv4 } = require('uuid');

const DEFAULT_FILE_STORE_PATH = path.join(__dirname, '..', 'data', 'content-creator-center.json');
const DEFAULT_SQLITE_STORE_PATH = path.join(__dirname, '..', 'data', 'content-creator-center.sqlite');

const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const toIso = (value) => (value instanceof Date ? value.toISOString() : value);
const toSafeDate = (value) => {
  const timestamp = new Date(value || 0).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const ENTITY_CONFIGS = {
  projects: {
    stateKey: 'projects',
    table: 'projects',
    fields: {
      id: 'id',
      userId: 'user_id',
      title: 'title',
      genre: 'genre',
      bpm: 'bpm',
      key: 'musical_key',
      mood: 'mood',
      notes: 'notes',
      status: 'status',
      assets: 'assets_json',
      archivedAt: 'archived_at',
      createdAt: 'created_at',
      updatedAt: 'updated_at'
    },
    defaults: {
      genre: '',
      bpm: null,
      key: '',
      mood: '',
      notes: '',
      status: 'idea',
      assets: [],
      archivedAt: null
    },
    mutableFields: ['title', 'genre', 'bpm', 'key', 'mood', 'notes', 'status', 'assets', 'archivedAt'],
    jsonFields: ['assets'],
    numberFields: ['bpm'],
    timestamps: true,
    orderBy: 'updated_at DESC'
  },
  brandAssets: {
    stateKey: 'brandAssets',
    table: 'brand_assets',
    fields: {
      id: 'id',
      userId: 'user_id',
      type: 'type',
      name: 'name',
      value: 'value',
      description: 'description',
      archivedAt: 'archived_at',
      createdAt: 'created_at',
      updatedAt: 'updated_at'
    },
    defaults: {
      type: 'color',
      name: '',
      value: '',
      description: '',
      archivedAt: null
    },
    mutableFields: ['type', 'name', 'value', 'description', 'archivedAt'],
    timestamps: true,
    orderBy: 'created_at DESC'
  },
  contentCalendarEvents: {
    stateKey: 'contentCalendarEvents',
    table: 'content_calendar_events',
    fields: {
      id: 'id',
      userId: 'user_id',
      title: 'title',
      date: 'date',
      platform: 'platform',
      contentType: 'content_type',
      description: 'description',
      status: 'status',
      projectId: 'project_id',
      archivedAt: 'archived_at',
      createdAt: 'created_at',
      updatedAt: 'updated_at'
    },
    defaults: {
      title: '',
      date: '',
      platform: '',
      contentType: '',
      description: '',
      status: 'planned',
      projectId: null,
      archivedAt: null
    },
    mutableFields: ['title', 'date', 'platform', 'contentType', 'description', 'status', 'projectId', 'archivedAt'],
    timestamps: true,
    orderBy: 'date ASC, created_at DESC'
  },
  connections: {
    stateKey: 'connections',
    table: 'connections',
    fields: {
      id: 'id',
      userId: 'user_id',
      name: 'name',
      type: 'type',
      status: 'status',
      authMethod: 'auth_method',
      endpoint: 'endpoint',
      purpose: 'purpose',
      notes: 'notes',
      lastSyncAt: 'last_sync_at',
      permissionLevel: 'permission_level',
      archivedAt: 'archived_at',
      createdAt: 'created_at',
      updatedAt: 'updated_at'
    },
    defaults: {
      name: '',
      type: 'Custom API',
      status: 'planned',
      authMethod: 'API Key',
      endpoint: '',
      purpose: '',
      notes: '',
      lastSyncAt: '',
      permissionLevel: 'read',
      archivedAt: null
    },
    mutableFields: ['name', 'type', 'status', 'authMethod', 'endpoint', 'purpose', 'notes', 'lastSyncAt', 'permissionLevel', 'archivedAt'],
    timestamps: true,
    orderBy: 'updated_at DESC'
  },
  businessPlans: {
    stateKey: 'businessPlans',
    table: 'business_plans',
    fields: {
      id: 'id',
      userId: 'user_id',
      title: 'title',
      stage: 'stage',
      executiveSummary: 'executive_summary',
      targetAudience: 'target_audience',
      revenueModel: 'revenue_model',
      growthStrategy: 'growth_strategy',
      operationsPlan: 'operations_plan',
      milestonePlan: 'milestone_plan',
      notes: 'notes',
      latestAiDraft: 'latest_ai_draft',
      archivedAt: 'archived_at',
      createdAt: 'created_at',
      updatedAt: 'updated_at'
    },
    defaults: {
      title: '',
      stage: 'draft',
      executiveSummary: '',
      targetAudience: '',
      revenueModel: '',
      growthStrategy: '',
      operationsPlan: '',
      milestonePlan: '',
      notes: '',
      latestAiDraft: '',
      archivedAt: null
    },
    mutableFields: [
      'title',
      'stage',
      'executiveSummary',
      'targetAudience',
      'revenueModel',
      'growthStrategy',
      'operationsPlan',
      'milestonePlan',
      'notes',
      'latestAiDraft',
      'archivedAt'
    ],
    timestamps: true,
    orderBy: 'updated_at DESC'
  },
  userSettings: {
    stateKey: 'userSettings',
    table: 'user_settings',
    fields: {
      id: 'id',
      userId: 'user_id',
      defaultStartPage: 'default_start_page',
      defaultAiContext: 'default_ai_context',
      preferredAiProvider: 'preferred_ai_provider',
      preferredModelId: 'preferred_model_id',
      showAdvancedAiDiagnostics: 'show_advanced_ai_diagnostics',
      createdAt: 'created_at',
      updatedAt: 'updated_at'
    },
    defaults: {
      defaultStartPage: 'dashboard',
      defaultAiContext: 'music',
      preferredAiProvider: 'system',
      preferredModelId: '',
      showAdvancedAiDiagnostics: true
    },
    mutableFields: [
      'defaultStartPage',
      'defaultAiContext',
      'preferredAiProvider',
      'preferredModelId',
      'showAdvancedAiDiagnostics'
    ],
    booleanFields: ['showAdvancedAiDiagnostics'],
    timestamps: true,
    orderBy: 'updated_at DESC'
  },
  aiRuns: {
    stateKey: 'aiRuns',
    table: 'ai_runs',
    fields: {
      id: 'id',
      userId: 'user_id',
      context: 'context',
      prompt: 'prompt',
      output: 'output',
      model: 'model',
      sourceType: 'source_type',
      citations: 'citations_json',
      inputContext: 'input_context_json',
      documentIds: 'document_ids_json',
      connectionIds: 'connection_ids_json',
      createdAt: 'created_at'
    },
    defaults: {
      context: 'music',
      prompt: '',
      output: '',
      model: 'unknown',
      sourceType: 'manual',
      citations: [],
      inputContext: {},
      documentIds: [],
      connectionIds: []
    },
    mutableFields: ['context', 'prompt', 'output', 'model', 'sourceType', 'citations', 'inputContext', 'documentIds', 'connectionIds', 'createdAt'],
    jsonFields: ['citations', 'inputContext', 'documentIds', 'connectionIds'],
    createdAtOnly: true,
    orderBy: 'created_at DESC'
  },
  aiDocuments: {
    stateKey: 'aiDocuments',
    table: 'ai_documents',
    fields: {
      id: 'id',
      userId: 'user_id',
      category: 'category',
      title: 'title',
      pathOrUrl: 'path_or_url',
      checksum: 'checksum',
      summary: 'summary',
      trustLevel: 'trust_level',
      referenceText: 'reference_text',
      sourceKind: 'source_kind',
      fileName: 'file_name',
      mimeType: 'mime_type',
      fileSize: 'file_size',
      metadata: 'metadata_json',
      archivedAt: 'archived_at',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      uploadedAt: 'uploaded_at',
      lastIndexedAt: 'last_indexed_at'
    },
    defaults: {
      category: 'reference',
      title: '',
      pathOrUrl: '',
      checksum: '',
      summary: '',
      trustLevel: 'medium',
      referenceText: '',
      sourceKind: 'upload',
      fileName: '',
      mimeType: '',
      fileSize: 0,
      metadata: {},
      archivedAt: null,
      uploadedAt: null,
      lastIndexedAt: null
    },
    mutableFields: [
      'category',
      'title',
      'pathOrUrl',
      'checksum',
      'summary',
      'trustLevel',
      'referenceText',
      'sourceKind',
      'fileName',
      'mimeType',
      'fileSize',
      'metadata',
      'archivedAt',
      'uploadedAt',
      'lastIndexedAt'
    ],
    jsonFields: ['metadata'],
    numberFields: ['fileSize'],
    timestamps: true,
    orderBy: 'updated_at DESC'
  },
  mediaAssets: {
    stateKey: 'mediaAssets',
    table: 'media_assets',
    fields: {
      id: 'id',
      userId: 'user_id',
      title: 'title',
      assetType: 'asset_type',
      status: 'status',
      projectId: 'project_id',
      releaseId: 'release_id',
      versionNumber: 'version_number',
      tags: 'tags_json',
      versions: 'versions_json',
      notes: 'notes',
      originalName: 'original_name',
      path: 'path',
      mimeType: 'mime_type',
      fileSize: 'file_size',
      archivedAt: 'archived_at',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      uploadedAt: 'uploaded_at',
      metadata: 'metadata_json'
    },
    defaults: {
      title: '',
      assetType: 'general',
      status: 'draft',
      projectId: null,
      releaseId: null,
      versionNumber: 1,
      tags: [],
      versions: [],
      notes: '',
      originalName: '',
      path: '',
      mimeType: '',
      fileSize: 0,
      archivedAt: null,
      uploadedAt: null,
      metadata: {}
    },
    mutableFields: [
      'title',
      'assetType',
      'status',
      'projectId',
      'releaseId',
      'versionNumber',
      'tags',
      'versions',
      'notes',
      'originalName',
      'path',
      'mimeType',
      'fileSize',
      'archivedAt',
      'uploadedAt',
      'metadata'
    ],
    jsonFields: ['tags', 'versions', 'metadata'],
    numberFields: ['versionNumber', 'fileSize'],
    timestamps: true,
    orderBy: 'updated_at DESC'
  },
  toolActivityLogs: {
    stateKey: 'toolActivityLogs',
    table: 'tool_activity_logs',
    fields: {
      id: 'id',
      userId: 'user_id',
      connectionId: 'connection_id',
      actionType: 'action_type',
      requestSummary: 'request_summary',
      status: 'status',
      details: 'details_json',
      createdAt: 'created_at'
    },
    defaults: {
      connectionId: null,
      actionType: 'unknown',
      requestSummary: '',
      status: 'success',
      details: {}
    },
    mutableFields: ['connectionId', 'actionType', 'requestSummary', 'status', 'details', 'createdAt'],
    jsonFields: ['details'],
    createdAtOnly: true,
    orderBy: 'created_at DESC'
  }
};

const DEFAULT_STATE = () => ({
  users: [],
  sessions: [],
  projects: [],
  brandAssets: [],
  contentCalendarEvents: [],
  connections: [],
  businessPlans: [],
  userSettings: [],
  aiRuns: [],
  aiDocuments: [],
  mediaAssets: [],
  toolActivityLogs: []
});

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL,
    password_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    last_seen_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    genre TEXT,
    bpm INTEGER,
    musical_key TEXT,
    mood TEXT,
    notes TEXT,
    status TEXT NOT NULL,
    assets_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS brand_assets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    name TEXT NOT NULL,
    value TEXT,
    description TEXT,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS content_calendar_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    platform TEXT,
    content_type TEXT,
    description TEXT,
    status TEXT NOT NULL,
    project_id TEXT,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS connections (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    status TEXT NOT NULL,
    auth_method TEXT,
    endpoint TEXT,
    purpose TEXT,
    notes TEXT,
    last_sync_at TIMESTAMPTZ,
    permission_level TEXT NOT NULL DEFAULT 'read',
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS business_plans (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    stage TEXT NOT NULL,
    executive_summary TEXT,
    target_audience TEXT,
    revenue_model TEXT,
    growth_strategy TEXT,
    operations_plan TEXT,
    milestone_plan TEXT,
    notes TEXT,
    latest_ai_draft TEXT,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_settings (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    default_start_page TEXT NOT NULL,
    default_ai_context TEXT NOT NULL,
    preferred_ai_provider TEXT NOT NULL,
    preferred_model_id TEXT,
    show_advanced_ai_diagnostics BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ai_runs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    context TEXT NOT NULL,
    prompt TEXT NOT NULL,
    output TEXT NOT NULL,
    model TEXT NOT NULL,
    source_type TEXT NOT NULL,
    citations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    input_context_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    document_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    connection_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ai_documents (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    path_or_url TEXT NOT NULL,
    checksum TEXT,
    summary TEXT,
    trust_level TEXT NOT NULL DEFAULT 'medium',
    reference_text TEXT,
    source_kind TEXT NOT NULL DEFAULT 'upload',
    file_name TEXT,
    mime_type TEXT,
    file_size BIGINT,
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    uploaded_at TIMESTAMPTZ,
    last_indexed_at TIMESTAMPTZ
  )`,
  `CREATE TABLE IF NOT EXISTS media_assets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    asset_type TEXT NOT NULL,
    status TEXT NOT NULL,
    project_id TEXT,
    release_id TEXT,
    version_number INTEGER NOT NULL DEFAULT 1,
    tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    versions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes TEXT,
    original_name TEXT,
    path TEXT NOT NULL,
    mime_type TEXT,
    file_size BIGINT,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    uploaded_at TIMESTAMPTZ,
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb
  )`,
  `CREATE TABLE IF NOT EXISTS tool_activity_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    connection_id TEXT,
    action_type TEXT NOT NULL,
    request_summary TEXT NOT NULL,
    status TEXT NOT NULL,
    details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL
  )`,
  'ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT',
  'ALTER TABLE projects ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ',
  'ALTER TABLE brand_assets ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ',
  'ALTER TABLE content_calendar_events ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ',
  'ALTER TABLE connections ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ',
  'ALTER TABLE business_plans ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ',
  'ALTER TABLE ai_documents ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ',
  'ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ',
  'ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS versions_json JSONB NOT NULL DEFAULT \u0027[]\u0027::jsonb',
  'CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash)',
  'CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_brand_assets_user_id ON brand_assets(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_calendar_events_user_id ON content_calendar_events(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_connections_user_id ON connections(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_business_plans_user_id ON business_plans(user_id)',
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_user_settings_user_id ON user_settings(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_ai_runs_user_id ON ai_runs(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_ai_documents_user_id ON ai_documents(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_media_assets_user_id ON media_assets(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_tool_activity_logs_user_id ON tool_activity_logs(user_id)'
];

function ensureStateShape(candidate = {}) {
  const nextState = DEFAULT_STATE();

  Object.keys(nextState).forEach((key) => {
    nextState[key] = Array.isArray(candidate[key]) ? candidate[key] : [];
  });

  return nextState;
}

function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    name: user.displayName,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

function sortRecords(records, config) {
  const orderBy = String(config.orderBy || '').split(',').map(item => item.trim()).filter(Boolean);
  const sorted = [...records];

  sorted.sort((left, right) => {
    for (const clause of orderBy) {
      const [column, direction = 'DESC'] = clause.split(/\s+/);
      const fieldName = Object.entries(config.fields).find(([, value]) => value === column)?.[0];
      if (!fieldName) continue;

      const sortDirection = direction.toUpperCase() === 'ASC' ? 1 : -1;
      const leftValue = left[fieldName];
      const rightValue = right[fieldName];

      if (leftValue === rightValue) continue;

      if (typeof leftValue === 'number' || typeof rightValue === 'number') {
        return ((Number(leftValue) || 0) - (Number(rightValue) || 0)) * sortDirection;
      }

      if (fieldName.toLowerCase().includes('date') || fieldName.toLowerCase().includes('at')) {
        return (toSafeDate(leftValue) - toSafeDate(rightValue)) * sortDirection;
      }

      return String(leftValue || '').localeCompare(String(rightValue || '')) * sortDirection;
    }

    return 0;
  });

  return sorted;
}

function normalizeLimit(limit, fallback = 50) {
  const parsed = Number(limit);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return Math.min(parsed, 200);
}

function isArchivedRecord(record = {}) {
  return Boolean(record.archivedAt);
}

function supportsArchiving(config = {}) {
  return Boolean(config.fields?.archivedAt);
}

function fromDbRecord(config, row = {}) {
  const result = {};

  Object.entries(config.fields).forEach(([fieldName, columnName]) => {
    let value = toIso(row[columnName]);

    if (config.jsonFields?.includes(fieldName)) {
      if (typeof value === 'string') {
        try {
          value = JSON.parse(value);
        } catch {
          value = config.defaults?.[fieldName] ?? null;
        }
      }

      if (value == null && hasOwn(config.defaults || {}, fieldName)) {
        value = clone(config.defaults[fieldName]);
      }
    }

    if (config.numberFields?.includes(fieldName) && value != null && value !== '') {
      const numericValue = Number(value);
      value = Number.isFinite(numericValue) ? numericValue : null;
    }

    if (config.booleanFields?.includes(fieldName)) {
      if (typeof value === 'string') {
        value = ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
      } else {
        value = Boolean(value);
      }
    }

    result[fieldName] = value;
  });

  return result;
}

function toDbPayload(config, source = {}) {
  const payload = {};

  Object.entries(config.fields).forEach(([fieldName, columnName]) => {
    if (!hasOwn(source, fieldName)) {
      return;
    }

    let value = source[fieldName];
    if (config.jsonFields?.includes(fieldName)) {
      value = value == null ? null : JSON.stringify(value);
    }

    if (config.booleanFields?.includes(fieldName)) {
      value = value == null ? null : (value ? 1 : 0);
    }

    payload[columnName] = value;
  });

  return payload;
}

function buildCreatePayload(config, userId, data = {}) {
  const now = new Date().toISOString();
  const payload = {
    id: data.id || uuidv4(),
    userId,
    ...clone(config.defaults || {})
  };

  Object.keys(config.fields).forEach((fieldName) => {
    if (fieldName === 'id' || fieldName === 'userId') {
      return;
    }

    if (hasOwn(data, fieldName)) {
      payload[fieldName] = data[fieldName];
    }
  });

  if (config.timestamps) {
    payload.createdAt = data.createdAt || now;
    payload.updatedAt = data.updatedAt || now;
  } else if (config.createdAtOnly) {
    payload.createdAt = data.createdAt || now;
  }

  return payload;
}

function buildUpdatePayload(config, data = {}) {
  const payload = {};

  (config.mutableFields || []).forEach((fieldName) => {
    if (hasOwn(data, fieldName)) {
      payload[fieldName] = data[fieldName];
    }
  });

  if (config.timestamps && Object.keys(payload).length > 0) {
    payload.updatedAt = new Date().toISOString();
  }

  return payload;
}

function createSharedInterface({
  engine,
  init,
  getStorageMeta,
  getUserCount,
  getUserById,
  findUserByEmail,
  createUser,
  upsertUser,
  updateUserProfile,
  createSession,
  getSession,
  touchSession,
  deleteSession,
  listSessions,
  deleteSessionById,
  listEntity,
  getEntityById,
  listEntitiesByIds,
  createEntity,
  updateEntity,
  removeEntity,
  archiveEntity,
  restoreEntity,
  hardDeleteEntity,
  listArchiveSummary,
  searchDocuments,
  appendProjectAsset,
  close
}) {
  return {
    engine,
    init,
    close,
    getStorageMeta,
    getUserCount,
    getUserById,
    findUserByEmail,
    createUser,
    upsertUser,
    updateUserProfile,
    createSession,
    getSession,
    touchSession,
    deleteSession,
    listSessions,
    deleteSessionById,
    list: listEntity,
    getById: getEntityById,
    listByIds: listEntitiesByIds,
    create: createEntity,
    update: updateEntity,
    remove: removeEntity,
    archive: archiveEntity,
    restore: restoreEntity,
    hardDelete: hardDeleteEntity,
    listArchiveSummary,
    searchDocuments,
    appendProjectAsset,
    listActivityLogs: (userId, options = {}) => listEntity('toolActivityLogs', userId, options)
  };
}

function createFileStore({ filePath = DEFAULT_FILE_STORE_PATH, logger = console } = {}) {
  let state = DEFAULT_STATE();
  let writeQueue = Promise.resolve();

  const persist = async () => {
    const snapshot = clone(state);
    writeQueue = writeQueue.then(async () => {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, JSON.stringify(snapshot, null, 2), 'utf8');
    });
    return writeQueue;
  };

  const load = async () => {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      state = ensureStateShape(JSON.parse(raw));
    } catch (error) {
      if (error.code !== 'ENOENT') {
        logger.warn(`[content-creator-center] Failed to read local store: ${error.message}`);
      }

      state = DEFAULT_STATE();
      await persist();
    }
  };

  const purgeExpiredSessions = async () => {
    const now = Date.now();
    const beforeCount = state.sessions.length;
    state.sessions = state.sessions.filter(session => toSafeDate(session.expiresAt) > now);
    if (state.sessions.length !== beforeCount) {
      await persist();
    }
  };

  const upsertUser = async ({ email, displayName, role, passwordHash = null }) => {
    const now = new Date().toISOString();
    const existing = state.users.find(user => user.email === email);

    if (existing) {
      existing.displayName = displayName;
      existing.role = role;
      if (passwordHash !== null) {
        existing.passwordHash = passwordHash;
      }
      existing.updatedAt = now;
      await persist();
      return toPublicUser(existing);
    }

    const user = {
      id: uuidv4(),
      email,
      displayName,
      role,
      passwordHash,
      createdAt: now,
      updatedAt: now
    };

    state.users.unshift(user);
    await persist();
    return toPublicUser(user);
  };

  const getUserCount = async () => state.users.length;

  const getUserById = async (id) => {
    const user = state.users.find(item => item.id === id);
    return user ? clone(user) : null;
  };

  const findUserByEmail = async (email) => {
    const user = state.users.find(item => item.email === email);
    return user ? clone(user) : null;
  };

  const createUser = async ({ email, displayName, role, passwordHash = null }) => {
    const existing = state.users.find(item => item.email === email);
    if (existing) {
      throw new Error('User already exists');
    }

    const now = new Date().toISOString();
    const user = {
      id: uuidv4(),
      email,
      displayName,
      role,
      passwordHash,
      createdAt: now,
      updatedAt: now
    };

    state.users.unshift(user);
    await persist();
    return toPublicUser(user);
  };

  const updateUserProfile = async (userId, data = {}) => {
    const user = state.users.find(item => item.id === userId);
    if (!user) {
      return null;
    }

    if (hasOwn(data, 'email')) user.email = data.email;
    if (hasOwn(data, 'displayName')) user.displayName = data.displayName;
    if (hasOwn(data, 'role')) user.role = data.role;
    if (hasOwn(data, 'passwordHash')) user.passwordHash = data.passwordHash;
    user.updatedAt = new Date().toISOString();

    await persist();
    return toPublicUser(user);
  };

  const createSession = async ({ userId, tokenHash, expiresAt }) => {
    const now = new Date().toISOString();
    const session = {
      id: uuidv4(),
      userId,
      tokenHash,
      expiresAt,
      createdAt: now,
      lastSeenAt: now
    };

    state.sessions = state.sessions.filter(item => item.tokenHash !== tokenHash);
    state.sessions.unshift(session);
    await persist();
    return clone(session);
  };

  const listSessions = async (userId) => {
    const sessions = state.sessions
      .filter(item => item.userId === userId && toSafeDate(item.expiresAt) > Date.now())
      .sort((left, right) => toSafeDate(right.lastSeenAt || right.createdAt) - toSafeDate(left.lastSeenAt || left.createdAt));

    return sessions.map((session) => ({
      id: session.id,
      userId: session.userId,
      expiresAt: session.expiresAt,
      createdAt: session.createdAt,
      lastSeenAt: session.lastSeenAt
    }));
  };

  const getSession = async (tokenHash) => {
    const session = state.sessions.find(item => item.tokenHash === tokenHash);
    if (!session) {
      return null;
    }

    if (toSafeDate(session.expiresAt) <= Date.now()) {
      state.sessions = state.sessions.filter(item => item.tokenHash !== tokenHash);
      await persist();
      return null;
    }

    const user = state.users.find(item => item.id === session.userId);
    if (!user) {
      return null;
    }

    return {
      ...clone(session),
      user: toPublicUser(user)
    };
  };

  const touchSession = async (tokenHash) => {
    const session = state.sessions.find(item => item.tokenHash === tokenHash);
    if (!session) {
      return null;
    }

    session.lastSeenAt = new Date().toISOString();
    await persist();
    return clone(session);
  };

  const deleteSession = async (tokenHash) => {
    const beforeCount = state.sessions.length;
    state.sessions = state.sessions.filter(item => item.tokenHash !== tokenHash);
    if (beforeCount !== state.sessions.length) {
      await persist();
      return true;
    }

    return false;
  };

  const deleteSessionById = async (userId, sessionId) => {
    const beforeCount = state.sessions.length;
    state.sessions = state.sessions.filter(item => !(item.userId === userId && item.id === sessionId));
    if (beforeCount !== state.sessions.length) {
      await persist();
      return true;
    }

    return false;
  };

  const listEntity = async (entityName, userId, options = {}) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const records = state[config.stateKey]
      .filter(record => record.userId === userId)
      .filter(record => !supportsArchiving(config)
        ? true
        : options.includeArchived
          ? true
          : options.archivedOnly
            ? isArchivedRecord(record)
            : !isArchivedRecord(record));
    const sorted = sortRecords(records, config);
    const limit = normalizeLimit(options.limit, sorted.length || 50);
    return clone(sorted.slice(0, limit));
  };

  const getEntityById = async (entityName, userId, id) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const record = state[config.stateKey].find(item => item.userId === userId && item.id === id);
    return record ? clone(record) : null;
  };

  const listEntitiesByIds = async (entityName, userId, ids = []) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config || !Array.isArray(ids) || ids.length === 0) {
      return [];
    }

    const allowedIds = new Set(ids);
    const records = state[config.stateKey].filter(item => item.userId === userId && allowedIds.has(item.id));
    return clone(sortRecords(records, config));
  };

  const createEntity = async (entityName, userId, data = {}) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const record = buildCreatePayload(config, userId, data);
    state[config.stateKey].unshift(record);
    await persist();
    return clone(record);
  };

  const updateEntity = async (entityName, userId, id, data = {}) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const index = state[config.stateKey].findIndex(item => item.userId === userId && item.id === id);
    if (index === -1) {
      return null;
    }

    const updates = buildUpdatePayload(config, data);
    if (Object.keys(updates).length === 0) {
      return clone(state[config.stateKey][index]);
    }

    state[config.stateKey][index] = {
      ...state[config.stateKey][index],
      ...updates
    };

    await persist();
    return clone(state[config.stateKey][index]);
  };

  const removeEntity = async (entityName, userId, id) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const index = state[config.stateKey].findIndex(item => item.userId === userId && item.id === id);
    if (index === -1) {
      return null;
    }

    const [removed] = state[config.stateKey].splice(index, 1);
    await persist();
    return clone(removed);
  };

  const searchDocuments = async (userId, search = '', options = {}) => {
    const query = String(search || '').trim().toLowerCase();
    let records = state.aiDocuments
      .filter(item => item.userId === userId)
      .filter(record => options.includeArchived ? true : options.archivedOnly ? isArchivedRecord(record) : !isArchivedRecord(record));

    if (query) {
      records = records.filter((document) => [
        document.title,
        document.summary,
        document.pathOrUrl,
        document.referenceText,
        document.fileName,
        document.category
      ].some(value => String(value || '').toLowerCase().includes(query)));
    }

    const sorted = sortRecords(records, ENTITY_CONFIGS.aiDocuments);
    const limit = normalizeLimit(options.limit, 50);
    return clone(sorted.slice(0, limit));
  };

  const appendProjectAsset = async (userId, projectId, asset) => {
    const index = state.projects.findIndex(item => item.userId === userId && item.id === projectId);
    if (index === -1) {
      return null;
    }

    const project = state.projects[index];
    const assets = Array.isArray(project.assets) ? project.assets : [];
    state.projects[index] = {
      ...project,
      assets: [...assets, asset],
      updatedAt: new Date().toISOString()
    };

    await persist();
    return clone(state.projects[index]);
  };

  const archiveEntity = async (entityName, userId, id) => updateEntity(entityName, userId, id, { archivedAt: new Date().toISOString() });
  const restoreEntity = async (entityName, userId, id) => updateEntity(entityName, userId, id, { archivedAt: null });

  const listArchiveSummary = async (userId, entityNames = []) => {
    const targets = entityNames.length > 0 ? entityNames : ['projects', 'brandAssets', 'contentCalendarEvents', 'connections', 'businessPlans', 'aiDocuments', 'mediaAssets'];
    const entries = await Promise.all(targets.map(async (entityName) => [entityName, await listEntity(entityName, userId, { archivedOnly: true, limit: 500 })]));
    return Object.fromEntries(entries);
  };

  return createSharedInterface({
    engine: 'file',
    init: async () => {
      await load();
      await purgeExpiredSessions();
    },
    close: async () => {},
    getStorageMeta: async () => ({
      engine: 'file',
      mode: 'persistent-json',
      filePath
    }),
    getUserCount,
    getUserById,
    findUserByEmail,
    createUser,
    upsertUser,
    updateUserProfile,
    createSession,
    getSession,
    touchSession,
    deleteSession,
    listSessions,
    deleteSessionById,
    listEntity,
    getEntityById,
    listEntitiesByIds,
    createEntity,
    updateEntity,
    removeEntity,
    archiveEntity,
    restoreEntity,
    hardDeleteEntity: removeEntity,
    listArchiveSummary,
    searchDocuments,
    appendProjectAsset
  });
}

function createSqliteStore({ sqlitePath = DEFAULT_SQLITE_STORE_PATH, logger = console } = {}) {
  let db;

  const SQLITE_SCHEMA_STATEMENTS = [
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL,
      password_hash TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      genre TEXT,
      bpm INTEGER,
      musical_key TEXT,
      mood TEXT,
      notes TEXT,
      status TEXT NOT NULL,
      assets_json TEXT NOT NULL DEFAULT '[]',
      archived_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS brand_assets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      value TEXT,
      description TEXT,
      archived_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS content_calendar_events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      platform TEXT,
      content_type TEXT,
      description TEXT,
      status TEXT NOT NULL,
      project_id TEXT,
      archived_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      status TEXT NOT NULL,
      auth_method TEXT,
      endpoint TEXT,
      purpose TEXT,
      notes TEXT,
      last_sync_at TEXT,
      permission_level TEXT NOT NULL DEFAULT 'read',
      archived_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS business_plans (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      stage TEXT NOT NULL,
      executive_summary TEXT,
      target_audience TEXT,
      revenue_model TEXT,
      growth_strategy TEXT,
      operations_plan TEXT,
      milestone_plan TEXT,
      notes TEXT,
      latest_ai_draft TEXT,
      archived_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS user_settings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE,
      default_start_page TEXT NOT NULL,
      default_ai_context TEXT NOT NULL,
      preferred_ai_provider TEXT NOT NULL,
      preferred_model_id TEXT,
      show_advanced_ai_diagnostics INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ai_runs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      context TEXT NOT NULL,
      prompt TEXT NOT NULL,
      output TEXT NOT NULL,
      model TEXT NOT NULL,
      source_type TEXT NOT NULL,
      citations_json TEXT NOT NULL DEFAULT '[]',
      input_context_json TEXT NOT NULL DEFAULT '{}',
      document_ids_json TEXT NOT NULL DEFAULT '[]',
      connection_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ai_documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      path_or_url TEXT NOT NULL,
      checksum TEXT,
      summary TEXT,
      trust_level TEXT NOT NULL DEFAULT 'medium',
      reference_text TEXT,
      source_kind TEXT NOT NULL DEFAULT 'upload',
      file_name TEXT,
      mime_type TEXT,
      file_size INTEGER,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      archived_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      uploaded_at TEXT,
      last_indexed_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      asset_type TEXT NOT NULL,
      status TEXT NOT NULL,
      project_id TEXT,
      release_id TEXT,
      version_number INTEGER NOT NULL DEFAULT 1,
      tags_json TEXT NOT NULL DEFAULT '[]',
      versions_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT,
      original_name TEXT,
      path TEXT NOT NULL,
      mime_type TEXT,
      file_size INTEGER,
      archived_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      uploaded_at TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}'
    )`,
    `CREATE TABLE IF NOT EXISTS tool_activity_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      connection_id TEXT,
      action_type TEXT NOT NULL,
      request_summary TEXT NOT NULL,
      status TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_sqlite_sessions_token_hash ON sessions(token_hash)',
    'CREATE INDEX IF NOT EXISTS idx_sqlite_projects_user_id ON projects(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_sqlite_brand_assets_user_id ON brand_assets(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_sqlite_calendar_user_id ON content_calendar_events(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_sqlite_connections_user_id ON connections(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_sqlite_business_plans_user_id ON business_plans(user_id)',
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_sqlite_user_settings_user_id ON user_settings(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_sqlite_ai_runs_user_id ON ai_runs(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_sqlite_ai_documents_user_id ON ai_documents(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_sqlite_media_assets_user_id ON media_assets(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_sqlite_tool_activity_user_id ON tool_activity_logs(user_id)'
    , 'ALTER TABLE projects ADD COLUMN archived_at TEXT'
    , 'ALTER TABLE brand_assets ADD COLUMN archived_at TEXT'
    , 'ALTER TABLE content_calendar_events ADD COLUMN archived_at TEXT'
    , 'ALTER TABLE connections ADD COLUMN archived_at TEXT'
    , 'ALTER TABLE business_plans ADD COLUMN archived_at TEXT'
    , 'ALTER TABLE ai_documents ADD COLUMN archived_at TEXT'
    , 'ALTER TABLE media_assets ADD COLUMN archived_at TEXT'
    , 'ALTER TABLE media_assets ADD COLUMN versions_json TEXT NOT NULL DEFAULT \u0027[]\u0027'
  ];

  const runSchema = () => {
    SQLITE_SCHEMA_STATEMENTS.forEach((statement) => {
      try {
        db.exec(statement);
      } catch (error) {
        if (!String(error.message || '').includes('duplicate column name')) {
          throw error;
        }
      }
    });
  };

  const purgeExpiredSessions = () => {
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString());
  };

  const listEntity = async (entityName, userId, options = {}) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const limit = normalizeLimit(options.limit, 50);
    const archiveFilter = !supportsArchiving(config)
      ? ''
      : options.includeArchived
        ? ''
        : options.archivedOnly
          ? ' AND archived_at IS NOT NULL'
          : ' AND archived_at IS NULL';
    const statement = db.prepare(`SELECT * FROM ${config.table} WHERE user_id = ?${archiveFilter} ORDER BY ${config.orderBy} LIMIT ?`);
    return statement.all(userId, limit).map(row => fromDbRecord(config, row));
  };

  const getEntityById = async (entityName, userId, id) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const row = db.prepare(`SELECT * FROM ${config.table} WHERE user_id = ? AND id = ? LIMIT 1`).get(userId, id);
    return row ? fromDbRecord(config, row) : null;
  };

  const listEntitiesByIds = async (entityName, userId, ids = []) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config || !Array.isArray(ids) || ids.length === 0) {
      return [];
    }

    const placeholders = ids.map(() => '?').join(', ');
    const statement = db.prepare(`SELECT * FROM ${config.table} WHERE user_id = ? AND id IN (${placeholders}) ORDER BY ${config.orderBy}`);
    return statement.all(userId, ...ids).map(row => fromDbRecord(config, row));
  };

  const createEntity = async (entityName, userId, data = {}) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const record = buildCreatePayload(config, userId, data);
    const payload = toDbPayload(config, record);
    const columns = Object.keys(payload);
    const values = Object.values(payload);
    const placeholders = values.map(() => '?').join(', ');

    db.prepare(`INSERT INTO ${config.table} (${columns.join(', ')}) VALUES (${placeholders})`).run(...values);
    return getEntityById(entityName, userId, record.id);
  };

  const updateEntity = async (entityName, userId, id, data = {}) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const updates = buildUpdatePayload(config, data);
    if (Object.keys(updates).length === 0) {
      return getEntityById(entityName, userId, id);
    }

    const payload = toDbPayload(config, updates);
    const entries = Object.entries(payload);
    const assignments = entries.map(([column]) => `${column} = ?`).join(', ');
    const values = entries.map(([, value]) => value);
    const result = db.prepare(`UPDATE ${config.table} SET ${assignments} WHERE id = ? AND user_id = ?`).run(...values, id, userId);

    if (result.changes === 0) {
      return null;
    }

    return getEntityById(entityName, userId, id);
  };

  const removeEntity = async (entityName, userId, id) => {
    const existing = await getEntityById(entityName, userId, id);
    if (!existing) {
      return null;
    }

    const config = ENTITY_CONFIGS[entityName];
    db.prepare(`DELETE FROM ${config.table} WHERE id = ? AND user_id = ?`).run(id, userId);
    return existing;
  };

  const getUserCount = async () => {
    const row = db.prepare('SELECT COUNT(*) AS total FROM users').get();
    return Number(row?.total || 0);
  };

  const getUserById = async (id) => {
    const row = db.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').get(id);
    if (!row) {
      return null;
    }

    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      passwordHash: row.password_hash,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  };

  const findUserByEmail = async (email) => {
    const row = db.prepare('SELECT * FROM users WHERE email = ? LIMIT 1').get(email);
    if (!row) {
      return null;
    }

    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      passwordHash: row.password_hash,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  };

  const createUser = async ({ email, displayName, role, passwordHash = null }) => {
    const now = new Date().toISOString();
    const user = {
      id: uuidv4(),
      email,
      displayName,
      role,
      passwordHash,
      createdAt: now,
      updatedAt: now
    };

    db.prepare(
      `INSERT INTO users (id, email, display_name, role, password_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(user.id, user.email, user.displayName, user.role, user.passwordHash, user.createdAt, user.updatedAt);

    return toPublicUser(user);
  };

  const updateUserProfile = async (userId, data = {}) => {
    const current = await getUserById(userId);
    if (!current) {
      return null;
    }

    const nextUser = {
      ...current,
      email: hasOwn(data, 'email') ? data.email : current.email,
      displayName: hasOwn(data, 'displayName') ? data.displayName : current.displayName,
      role: hasOwn(data, 'role') ? data.role : current.role,
      passwordHash: hasOwn(data, 'passwordHash') ? data.passwordHash : current.passwordHash,
      updatedAt: new Date().toISOString()
    };

    db.prepare(
      `UPDATE users
       SET email = ?, display_name = ?, role = ?, password_hash = ?, updated_at = ?
       WHERE id = ?`
    ).run(nextUser.email, nextUser.displayName, nextUser.role, nextUser.passwordHash, nextUser.updatedAt, userId);

    return toPublicUser(nextUser);
  };

  const upsertUser = async ({ email, displayName, role, passwordHash = null }) => {
    const now = new Date().toISOString();
    const existing = await findUserByEmail(email);

    if (!existing) {
      return createUser({ email, displayName, role, passwordHash });
    }

    db.prepare(
      `UPDATE users
       SET display_name = ?, role = ?, password_hash = COALESCE(?, password_hash), updated_at = ?
       WHERE email = ?`
    ).run(displayName, role, passwordHash, now, email);

    return toPublicUser({
      ...existing,
      displayName,
      role,
      passwordHash: passwordHash || existing.passwordHash,
      updatedAt: now
    });
  };

  const createSession = async ({ userId, tokenHash, expiresAt }) => {
    const now = new Date().toISOString();
    const session = {
      id: uuidv4(),
      userId,
      tokenHash,
      expiresAt,
      createdAt: now,
      lastSeenAt: now
    };

    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    db.prepare(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(session.id, session.userId, session.tokenHash, session.expiresAt, session.createdAt, session.lastSeenAt);

    return clone(session);
  };

  const listSessions = async (userId) => {
    const rows = db.prepare(
      `SELECT id, user_id, expires_at, created_at, last_seen_at
       FROM sessions
       WHERE user_id = ? AND expires_at > ?
       ORDER BY last_seen_at DESC, created_at DESC`
    ).all(userId, new Date().toISOString());

    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      lastSeenAt: row.last_seen_at
    }));
  };

  const getSession = async (tokenHash) => {
    const row = db.prepare(
      `SELECT
         s.id,
         s.user_id,
         s.token_hash,
         s.expires_at,
         s.created_at,
         s.last_seen_at,
         u.email,
         u.display_name,
         u.role,
         u.password_hash,
         u.created_at AS user_created_at,
         u.updated_at AS user_updated_at
       FROM sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?
       LIMIT 1`
    ).get(tokenHash);

    if (!row) {
      return null;
    }

    if (toSafeDate(row.expires_at) <= Date.now()) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }

    return {
      id: row.id,
      userId: row.user_id,
      tokenHash: row.token_hash,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      lastSeenAt: row.last_seen_at,
      user: {
        id: row.user_id,
        email: row.email,
        displayName: row.display_name,
        name: row.display_name,
        role: row.role,
        createdAt: row.user_created_at,
        updatedAt: row.user_updated_at
      }
    };
  };

  const touchSession = async (tokenHash) => {
    const now = new Date().toISOString();
    const result = db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').run(now, tokenHash);
    if (result.changes === 0) {
      return null;
    }

    return db.prepare('SELECT * FROM sessions WHERE token_hash = ? LIMIT 1').get(tokenHash);
  };

  const deleteSession = async (tokenHash) => {
    const result = db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return result.changes > 0;
  };

  const deleteSessionById = async (userId, sessionId) => {
    const result = db.prepare('DELETE FROM sessions WHERE user_id = ? AND id = ?').run(userId, sessionId);
    return result.changes > 0;
  };

  const searchDocuments = async (userId, search = '', options = {}) => {
    const limit = normalizeLimit(options.limit, 50);
    const query = String(search || '').trim().toLowerCase();
    if (!query) {
      return listEntity('aiDocuments', userId, { limit, archivedOnly: options.archivedOnly, includeArchived: options.includeArchived });
    }

    const pattern = `%${query}%`;
    const archiveFilter = options.includeArchived ? '' : options.archivedOnly ? ' AND archived_at IS NOT NULL' : ' AND archived_at IS NULL';
    const rows = db.prepare(
      `SELECT *
       FROM ai_documents
       WHERE user_id = ?
         ${archiveFilter}
         AND (
           LOWER(title) LIKE ? OR
           LOWER(COALESCE(summary, '')) LIKE ? OR
           LOWER(path_or_url) LIKE ? OR
           LOWER(COALESCE(reference_text, '')) LIKE ? OR
           LOWER(COALESCE(file_name, '')) LIKE ? OR
           LOWER(category) LIKE ?
         )
       ORDER BY updated_at DESC
       LIMIT ?`
    ).all(userId, pattern, pattern, pattern, pattern, pattern, pattern, limit);

    return rows.map(row => fromDbRecord(ENTITY_CONFIGS.aiDocuments, row));
  };

  const appendProjectAsset = async (userId, projectId, asset) => {
    const project = await getEntityById('projects', userId, projectId);
    if (!project) {
      return null;
    }

    const assets = Array.isArray(project.assets) ? project.assets : [];
    return updateEntity('projects', userId, projectId, {
      assets: [...assets, asset]
    });
  };

  const archiveEntity = async (entityName, userId, id) => updateEntity(entityName, userId, id, { archivedAt: new Date().toISOString() });
  const restoreEntity = async (entityName, userId, id) => updateEntity(entityName, userId, id, { archivedAt: null });
  const listArchiveSummary = async (userId, entityNames = []) => {
    const targets = entityNames.length > 0 ? entityNames : ['projects', 'brandAssets', 'contentCalendarEvents', 'connections', 'businessPlans', 'aiDocuments', 'mediaAssets'];
    const entries = await Promise.all(targets.map(async (entityName) => [entityName, await listEntity(entityName, userId, { archivedOnly: true, limit: 500 })]));
    return Object.fromEntries(entries);
  };

  return createSharedInterface({
    engine: 'sqlite',
    init: async () => {
      await fs.mkdir(path.dirname(sqlitePath), { recursive: true });
      db = new DatabaseSync(sqlitePath);
      runSchema();
      purgeExpiredSessions();
    },
    close: async () => {
      db?.close();
    },
    getStorageMeta: async () => ({
      engine: 'sqlite',
      mode: 'persistent-local-sqlite',
      filePath: sqlitePath
    }),
    getUserCount,
    getUserById,
    findUserByEmail,
    createUser,
    upsertUser,
    updateUserProfile,
    createSession,
    getSession,
    touchSession,
    deleteSession,
    listSessions,
    deleteSessionById,
    listEntity,
    getEntityById,
    listEntitiesByIds,
    createEntity,
    updateEntity,
    removeEntity,
    archiveEntity,
    restoreEntity,
    hardDeleteEntity: removeEntity,
    listArchiveSummary,
    searchDocuments,
    appendProjectAsset
  });
}

function createPostgresStore({ databaseUrl, logger = console }) {
  const pool = new Pool({ connectionString: databaseUrl });

  const runSchema = async () => {
    for (const statement of SCHEMA_STATEMENTS) {
      await pool.query(statement);
    }
  };

  const purgeExpiredSessions = async () => {
    await pool.query('DELETE FROM sessions WHERE expires_at <= NOW()');
  };

  const listEntity = async (entityName, userId, options = {}) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const limit = normalizeLimit(options.limit, 50);
    const archiveFilter = !supportsArchiving(config)
      ? ''
      : options.includeArchived
        ? ''
        : options.archivedOnly
          ? ' AND archived_at IS NOT NULL'
          : ' AND archived_at IS NULL';
    const sql = `SELECT * FROM ${config.table} WHERE user_id = $1${archiveFilter} ORDER BY ${config.orderBy} LIMIT $2`;
    const { rows } = await pool.query(sql, [userId, limit]);
    return rows.map(row => fromDbRecord(config, row));
  };

  const getEntityById = async (entityName, userId, id) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const { rows } = await pool.query(
      `SELECT * FROM ${config.table} WHERE user_id = $1 AND id = $2 LIMIT 1`,
      [userId, id]
    );

    return rows[0] ? fromDbRecord(config, rows[0]) : null;
  };

  const listEntitiesByIds = async (entityName, userId, ids = []) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config || !Array.isArray(ids) || ids.length === 0) {
      return [];
    }

    const { rows } = await pool.query(
      `SELECT * FROM ${config.table} WHERE user_id = $1 AND id = ANY($2::text[]) ORDER BY ${config.orderBy}`,
      [userId, ids]
    );

    return rows.map(row => fromDbRecord(config, row));
  };

  const createEntity = async (entityName, userId, data = {}) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const record = buildCreatePayload(config, userId, data);
    const payload = toDbPayload(config, record);
    const columns = Object.keys(payload);
    const values = Object.values(payload);
    const placeholders = values.map((_, index) => `$${index + 1}`).join(', ');

    const { rows } = await pool.query(
      `INSERT INTO ${config.table} (${columns.join(', ')}) VALUES (${placeholders}) RETURNING *`,
      values
    );

    return fromDbRecord(config, rows[0]);
  };

  const updateEntity = async (entityName, userId, id, data = {}) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const updates = buildUpdatePayload(config, data);
    if (Object.keys(updates).length === 0) {
      return getEntityById(entityName, userId, id);
    }

    const payload = toDbPayload(config, updates);
    const entries = Object.entries(payload);
    const values = entries.map(([, value]) => value);
    const assignments = entries.map(([column], index) => `${column} = $${index + 1}`).join(', ');

    const { rows } = await pool.query(
      `UPDATE ${config.table}
       SET ${assignments}
       WHERE id = $${values.length + 1} AND user_id = $${values.length + 2}
       RETURNING *`,
      [...values, id, userId]
    );

    return rows[0] ? fromDbRecord(config, rows[0]) : null;
  };

  const removeEntity = async (entityName, userId, id) => {
    const config = ENTITY_CONFIGS[entityName];
    if (!config) {
      throw new Error(`Unknown entity: ${entityName}`);
    }

    const { rows } = await pool.query(
      `DELETE FROM ${config.table} WHERE id = $1 AND user_id = $2 RETURNING *`,
      [id, userId]
    );

    return rows[0] ? fromDbRecord(config, rows[0]) : null;
  };

  const upsertUser = async ({ email, displayName, role, passwordHash = null }) => {
    const now = new Date().toISOString();
    const userId = uuidv4();
    const { rows } = await pool.query(
      `INSERT INTO users (id, email, display_name, role, password_hash, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (email)
       DO UPDATE SET display_name = EXCLUDED.display_name,
                     role = EXCLUDED.role,
                     password_hash = COALESCE(EXCLUDED.password_hash, users.password_hash),
                     updated_at = EXCLUDED.updated_at
       RETURNING id, email, display_name, role, password_hash, created_at, updated_at`,
      [userId, email, displayName, role, passwordHash, now, now]
    );

    const row = rows[0];
    return toPublicUser({
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at)
    });
  };

  const getUserCount = async () => {
    const { rows } = await pool.query('SELECT COUNT(*)::int AS total FROM users');
    return Number(rows[0]?.total || 0);
  };

  const getUserById = async (id) => {
    const { rows } = await pool.query(
      `SELECT id, email, display_name, role, password_hash, created_at, updated_at
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [id]
    );

    if (!rows[0]) {
      return null;
    }

    return {
      id: rows[0].id,
      email: rows[0].email,
      displayName: rows[0].display_name,
      role: rows[0].role,
      passwordHash: rows[0].password_hash,
      createdAt: toIso(rows[0].created_at),
      updatedAt: toIso(rows[0].updated_at)
    };
  };

  const findUserByEmail = async (email) => {
    const { rows } = await pool.query(
      `SELECT id, email, display_name, role, password_hash, created_at, updated_at
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [email]
    );

    if (!rows[0]) {
      return null;
    }

    return {
      id: rows[0].id,
      email: rows[0].email,
      displayName: rows[0].display_name,
      role: rows[0].role,
      passwordHash: rows[0].password_hash,
      createdAt: toIso(rows[0].created_at),
      updatedAt: toIso(rows[0].updated_at)
    };
  };

  const createUser = async ({ email, displayName, role, passwordHash = null }) => {
    const now = new Date().toISOString();
    const { rows } = await pool.query(
      `INSERT INTO users (id, email, display_name, role, password_hash, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, email, display_name, role, created_at, updated_at`,
      [uuidv4(), email, displayName, role, passwordHash, now, now]
    );

    return toPublicUser({
      id: rows[0].id,
      email: rows[0].email,
      displayName: rows[0].display_name,
      role: rows[0].role,
      createdAt: toIso(rows[0].created_at),
      updatedAt: toIso(rows[0].updated_at)
    });
  };

  const updateUserProfile = async (userId, data = {}) => {
    const current = await getUserById(userId);
    if (!current) {
      return null;
    }

    const nextUser = {
      ...current,
      email: hasOwn(data, 'email') ? data.email : current.email,
      displayName: hasOwn(data, 'displayName') ? data.displayName : current.displayName,
      role: hasOwn(data, 'role') ? data.role : current.role,
      passwordHash: hasOwn(data, 'passwordHash') ? data.passwordHash : current.passwordHash,
      updatedAt: new Date().toISOString()
    };

    const { rows } = await pool.query(
      `UPDATE users
       SET email = $1,
           display_name = $2,
           role = $3,
           password_hash = $4,
           updated_at = $5
       WHERE id = $6
       RETURNING id, email, display_name, role, created_at, updated_at`,
      [nextUser.email, nextUser.displayName, nextUser.role, nextUser.passwordHash, nextUser.updatedAt, userId]
    );

    return rows[0]
      ? toPublicUser({
        id: rows[0].id,
        email: rows[0].email,
        displayName: rows[0].display_name,
        role: rows[0].role,
        createdAt: toIso(rows[0].created_at),
        updatedAt: toIso(rows[0].updated_at)
      })
      : null;
  };

  const createSession = async ({ userId, tokenHash, expiresAt }) => {
    const now = new Date().toISOString();
    const sessionId = uuidv4();
    const { rows } = await pool.query(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_seen_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [sessionId, userId, tokenHash, expiresAt, now, now]
    );

    return {
      id: rows[0].id,
      userId: rows[0].user_id,
      tokenHash: rows[0].token_hash,
      expiresAt: toIso(rows[0].expires_at),
      createdAt: toIso(rows[0].created_at),
      lastSeenAt: toIso(rows[0].last_seen_at)
    };
  };

  const listSessions = async (userId) => {
    const { rows } = await pool.query(
      `SELECT id, user_id, expires_at, created_at, last_seen_at
       FROM sessions
       WHERE user_id = $1 AND expires_at > NOW()
       ORDER BY last_seen_at DESC, created_at DESC`,
      [userId]
    );

    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      expiresAt: toIso(row.expires_at),
      createdAt: toIso(row.created_at),
      lastSeenAt: toIso(row.last_seen_at)
    }));
  };

  const getSession = async (tokenHash) => {
    const { rows } = await pool.query(
      `SELECT
         s.id,
         s.user_id,
         s.token_hash,
         s.expires_at,
         s.created_at,
         s.last_seen_at,
         u.email,
         u.display_name,
         u.role,
         u.created_at AS user_created_at,
         u.updated_at AS user_updated_at
       FROM sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1
       LIMIT 1`,
      [tokenHash]
    );

    if (!rows[0]) {
      return null;
    }

    if (toSafeDate(rows[0].expires_at) <= Date.now()) {
      await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
      return null;
    }

    return {
      id: rows[0].id,
      userId: rows[0].user_id,
      tokenHash: rows[0].token_hash,
      expiresAt: toIso(rows[0].expires_at),
      createdAt: toIso(rows[0].created_at),
      lastSeenAt: toIso(rows[0].last_seen_at),
      user: {
        id: rows[0].user_id,
        email: rows[0].email,
        displayName: rows[0].display_name,
        name: rows[0].display_name,
        role: rows[0].role,
        createdAt: toIso(rows[0].user_created_at),
        updatedAt: toIso(rows[0].user_updated_at)
      }
    };
  };

  const touchSession = async (tokenHash) => {
    const { rows } = await pool.query(
      'UPDATE sessions SET last_seen_at = NOW() WHERE token_hash = $1 RETURNING *',
      [tokenHash]
    );
    return rows[0] || null;
  };

  const deleteSession = async (tokenHash) => {
    const { rowCount } = await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
    return rowCount > 0;
  };

  const deleteSessionById = async (userId, sessionId) => {
    const { rowCount } = await pool.query('DELETE FROM sessions WHERE user_id = $1 AND id = $2', [userId, sessionId]);
    return rowCount > 0;
  };

  const searchDocuments = async (userId, search = '', options = {}) => {
    const query = String(search || '').trim();
    const limit = normalizeLimit(options.limit, 50);

    if (!query) {
      return listEntity('aiDocuments', userId, { limit, archivedOnly: options.archivedOnly, includeArchived: options.includeArchived });
    }

    const searchPattern = `%${query.toLowerCase()}%`;
    const archiveFilter = options.includeArchived ? '' : options.archivedOnly ? ' AND archived_at IS NOT NULL' : ' AND archived_at IS NULL';
    const { rows } = await pool.query(
      `SELECT *
       FROM ai_documents
       WHERE user_id = $1
         ${archiveFilter}
         AND (
           LOWER(title) LIKE $2 OR
           LOWER(summary) LIKE $2 OR
           LOWER(path_or_url) LIKE $2 OR
           LOWER(COALESCE(reference_text, '')) LIKE $2 OR
           LOWER(COALESCE(file_name, '')) LIKE $2 OR
           LOWER(category) LIKE $2
         )
       ORDER BY updated_at DESC
       LIMIT $3`,
      [userId, searchPattern, limit]
    );

    return rows.map(row => fromDbRecord(ENTITY_CONFIGS.aiDocuments, row));
  };

  const appendProjectAsset = async (userId, projectId, asset) => {
    const project = await getEntityById('projects', userId, projectId);
    if (!project) {
      return null;
    }

    const assets = Array.isArray(project.assets) ? project.assets : [];
    return updateEntity('projects', userId, projectId, {
      assets: [...assets, asset]
    });
  };

  const archiveEntity = async (entityName, userId, id) => updateEntity(entityName, userId, id, { archivedAt: new Date().toISOString() });
  const restoreEntity = async (entityName, userId, id) => updateEntity(entityName, userId, id, { archivedAt: null });
  const listArchiveSummary = async (userId, entityNames = []) => {
    const targets = entityNames.length > 0 ? entityNames : ['projects', 'brandAssets', 'contentCalendarEvents', 'connections', 'businessPlans', 'aiDocuments', 'mediaAssets'];
    const entries = await Promise.all(targets.map(async (entityName) => [entityName, await listEntity(entityName, userId, { archivedOnly: true, limit: 500 })]));
    return Object.fromEntries(entries);
  };

  pool.on('error', (error) => {
    logger.error(`[content-creator-center] PostgreSQL pool error: ${error.message}`);
  });

  return createSharedInterface({
    engine: 'postgres',
    init: async () => {
      await pool.query('SELECT 1');
      await runSchema();
      await purgeExpiredSessions();
    },
    close: async () => {
      await pool.end();
    },
    getStorageMeta: async () => ({
      engine: 'postgres',
      mode: 'persistent-postgresql',
      connection: 'configured'
    }),
    getUserCount,
    getUserById,
    findUserByEmail,
    createUser,
    upsertUser,
    updateUserProfile,
    createSession,
    getSession,
    touchSession,
    deleteSession,
    listSessions,
    deleteSessionById,
    listEntity,
    getEntityById,
    listEntitiesByIds,
    createEntity,
    updateEntity,
    removeEntity,
    archiveEntity,
    restoreEntity,
    hardDeleteEntity: removeEntity,
    listArchiveSummary,
    searchDocuments,
    appendProjectAsset
  });
}

async function createDataStore({
  databaseUrl,
  databaseProvider = process.env.DATABASE_PROVIDER || 'sqlite',
  sqlitePath = DEFAULT_SQLITE_STORE_PATH,
  filePath = DEFAULT_FILE_STORE_PATH,
  logger = console
} = {}) {
  const provider = String(databaseProvider || 'sqlite').trim().toLowerCase();

  if ((provider === 'postgres' || provider === 'auto') && databaseUrl) {
    const postgresStore = createPostgresStore({ databaseUrl, logger });

    try {
      await postgresStore.init();
      logger.info('[content-creator-center] Using PostgreSQL persistence layer');
      return postgresStore;
    } catch (error) {
      logger.warn(`[content-creator-center] PostgreSQL unavailable, falling back to local file store: ${error.message}`);
      await postgresStore.close().catch(() => {});
    }
  }

  if (provider === 'postgres' && !databaseUrl) {
    throw new Error('DATABASE_URL is required when DATABASE_PROVIDER=postgres');
  }

  if (provider === 'sqlite' || provider === 'auto' || !databaseUrl) {
    try {
      const sqliteStore = createSqliteStore({ sqlitePath, logger });
      await sqliteStore.init();
      logger.info(`[content-creator-center] Using local SQLite store at ${sqlitePath}`);
      return sqliteStore;
    } catch (error) {
      logger.warn(`[content-creator-center] SQLite unavailable, falling back to local file store: ${error.message}`);
    }
  }

  const fileStore = createFileStore({ filePath, logger });
  await fileStore.init();
  logger.info(`[content-creator-center] Using local persistent JSON store at ${filePath}`);
  return fileStore;
}

module.exports = {
  ENTITY_CONFIGS,
  DEFAULT_SQLITE_STORE_PATH,
  createDataStore
};
