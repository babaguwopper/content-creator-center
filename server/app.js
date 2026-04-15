const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const fsPromises = require('fs/promises');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

const { createDataStore } = require('./lib/dataStore');
const { loadRuntimeConfig, assertValidRuntimeConfig } = require('./lib/envConfig');
const { generateAiResponse, getAiModelCatalog, getAiRuntimeStatus, resolveProvider } = require('./lib/aiRuntime');
const { buildConnectorWorkerPlan } = require('./lib/connectorWorkers');
const { hashPassword, verifyPassword, validatePasswordStrength } = require('./lib/passwordAuth');
const {
  buildDocumentSummary,
  buildReferenceContext,
  checksumFile,
  extractReferenceText,
  normalizeTrustLevel,
  sanitizeReferenceUrl,
  toChecksum
} = require('./lib/referenceUtils');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
const LOCAL_STORE_PATH = path.join(__dirname, 'data', 'content-creator-center.json');
const LOCAL_SQLITE_PATH = path.join(__dirname, 'data', 'content-creator-center.sqlite');
const DIST_DIR = path.join(__dirname, '..', 'dist');
const ALLOWED_FILE_TYPES = /\.(mp3|wav|flac|ogg|aac|mp4|mov|avi|png|jpg|jpeg|gif|svg|webp|pdf|txt|md|markdown|json|csv|tsv|html|css|xml|yml|yaml|doc|docx|xls|xlsx|zip)$/i;

const runtimeConfig = assertValidRuntimeConfig(loadRuntimeConfig(process.env));
const {
  anthropicKey,
  databaseUrl,
  databaseProvider,
  sqlitePath,
  sessionTtlHours,
  sessionRole,
  authAllowRegistration,
  clientOrigins,
  ollamaBaseUrl,
  ollamaModel,
  ollamaHeavyModel,
  aiProvider,
  authLoginRateLimitMax,
  authLoginRateLimitWindowMinutes,
  warnings: runtimeWarnings
} = runtimeConfig;
const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

const normalizeEmail = (value = '') => value.trim().toLowerCase();

const deriveDisplayName = (email = 'creator') => {
  const [localPart = 'creator'] = normalizeEmail(email).split('@');
  const displayName = localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

  return displayName || 'Creator';
};

const sanitizeDisplayName = (value = '', fallbackEmail = '') => {
  const normalized = String(value || '').trim();
  return normalized || deriveDisplayName(fallbackEmail);
};

const allowCorsOrigin = (origin, callback) => {
  if (!origin || clientOrigins.length === 0 || clientOrigins.includes(origin)) {
    callback(null, true);
    return;
  }

  callback(new Error('Origin not allowed by CORS'));
};

const createUploadMiddleware = () => {
  const storage = multer.diskStorage({
    destination: (req, file, callback) => {
      if (!fs.existsSync(UPLOAD_DIR)) {
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      }
      callback(null, UPLOAD_DIR);
    },
    filename: (req, file, callback) => {
      const extension = path.extname(file.originalname);
      callback(null, `${uuidv4()}${extension}`);
    }
  });

  return multer({
    storage,
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter: (req, file, callback) => {
      if (ALLOWED_FILE_TYPES.test(path.extname(file.originalname))) {
        callback(null, true);
      } else {
        callback(new Error('File type not supported'));
      }
    }
  });
};

const systemPrompts = {
  music: 'You are a music production and songwriting assistant. Help with lyrics, melodies, arrangement ideas, genre suggestions, and production tips.',
  branding: 'You are a branding and visual identity expert. Help with brand names, taglines, color palettes, logo concepts, and brand voice guidelines.',
  social: 'You are a social media content strategist for musicians and creators. Help with post captions, hashtags, content calendars, and engagement strategies.',
  marketing: 'You are a music marketing expert. Help with release strategies, playlist pitching, press kits, and audience growth tactics.',
  ideas: 'You are an idea generator for modern creators. Generate practical, monetizable ideas across content, products, offers, memberships, partnerships, and operational systems. For each idea, include who it serves, why it matters, the monetization angle, and the fastest next test.',
  business: 'You are a business plan strategist and maintainer for creator-led companies. Produce structured, execution-ready plans with executive summary, positioning, offers, audience, revenue streams, growth channels, operations, tooling, milestones, and risks. When updating a plan, preserve what works and clearly identify what changed.'
};

const MEDIA_ASSET_TYPES = [
  'general',
  'demo',
  'master',
  'stems',
  'cover-art',
  'visualizer',
  'promo-video',
  'lyrics',
  'contract',
  'thumbnail',
  'caption-pack',
  'metadata-sheet',
  'release-bundle'
];
const MEDIA_ASSET_STATUSES = ['draft', 'review', 'approved', 'final'];
const SETTINGS_START_PAGES = ['dashboard', 'projects', 'assets', 'brand', 'calendar', 'connections', 'ai', 'settings'];
const SETTINGS_AI_CONTEXTS = Object.keys(systemPrompts);
const SETTINGS_AI_PROVIDERS = ['system', 'ollama', 'anthropic'];
const DEFAULT_USER_SETTINGS = {
  defaultStartPage: 'dashboard',
  defaultAiContext: 'music',
  preferredAiProvider: 'system',
  preferredModelId: '',
  showAdvancedAiDiagnostics: true
};

function sanitizeAssetType(value = '') {
  const normalized = String(value || '').trim().toLowerCase();
  return MEDIA_ASSET_TYPES.includes(normalized) ? normalized : 'general';
}

function sanitizeAssetStatus(value = '') {
  const normalized = String(value || '').trim().toLowerCase();
  return MEDIA_ASSET_STATUSES.includes(normalized) ? normalized : 'draft';
}

function sanitizeTagList(value = '') {
  if (Array.isArray(value)) {
    return value
      .map(item => String(item || '').trim())
      .filter(Boolean)
      .slice(0, 12);
  }

  return String(value || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
    .slice(0, 12);
}

function sortAssetVersions(versions = []) {
  return [...versions].sort((left, right) => {
    const versionDelta = Number(right.versionNumber || 0) - Number(left.versionNumber || 0);
    if (versionDelta !== 0) {
      return versionDelta;
    }

    return new Date(right.uploadedAt || 0).getTime() - new Date(left.uploadedAt || 0).getTime();
  });
}

function buildFallbackVersionFromAsset(asset = {}) {
  if (!asset.path) {
    return null;
  }

  return {
    id: asset.metadata?.latestVersionId || asset.id,
    versionNumber: Number(asset.versionNumber || 1) || 1,
    originalName: asset.originalName,
    path: asset.path,
    mimeType: asset.mimeType,
    fileSize: asset.fileSize,
    status: asset.status,
    notes: asset.notes || '',
    tags: Array.isArray(asset.tags) ? asset.tags : [],
    uploadedAt: asset.uploadedAt || asset.updatedAt || asset.createdAt,
    metadata: asset.metadata || {}
  };
}

function normalizeMediaAsset(asset = {}) {
  const versions = sortAssetVersions(
    Array.isArray(asset.versions) && asset.versions.length > 0
      ? asset.versions
      : [buildFallbackVersionFromAsset(asset)].filter(Boolean)
  );
  const latestVersion = versions[0] || null;

  return {
    ...asset,
    versionNumber: Number(latestVersion?.versionNumber || asset.versionNumber || 1) || 1,
    status: latestVersion?.status || asset.status,
    originalName: latestVersion?.originalName || asset.originalName,
    path: latestVersion?.path || asset.path,
    mimeType: latestVersion?.mimeType || asset.mimeType,
    fileSize: latestVersion?.fileSize ?? asset.fileSize,
    uploadedAt: latestVersion?.uploadedAt || asset.uploadedAt,
    tags: Array.isArray(asset.tags) && asset.tags.length > 0 ? asset.tags : (latestVersion?.tags || []),
    notes: asset.notes || latestVersion?.notes || '',
    metadata: {
      ...(asset.metadata || {}),
      latestVersionId: latestVersion?.id || asset.metadata?.latestVersionId || null,
      versionCount: versions.length
    },
    latestVersion,
    versionCount: versions.length,
    versions
  };
}

function buildMediaAssetFilePaths(asset = {}) {
  return [...new Set([
    asset.path,
    ...(Array.isArray(asset.versions) ? asset.versions.map(version => version.path) : [])
  ].filter(Boolean))];
}

function resolveNextVersionNumber(asset = null, requestedVersionNumber) {
  const normalizedRequested = Math.max(1, Number(requestedVersionNumber || 0) || 0);
  if (!asset) {
    return normalizedRequested || 1;
  }

  const highestExistingVersion = Math.max(0, ...asset.versions.map(version => Number(version.versionNumber || 0) || 0));
  if (!normalizedRequested) {
    return highestExistingVersion + 1;
  }

  return normalizedRequested > highestExistingVersion ? normalizedRequested : highestExistingVersion + 1;
}

function toBoolean(value, fallback = true) {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
  }

  if (typeof value === 'number') {
    return value !== 0;
  }

  return fallback;
}

function sanitizeUserSettings(value = {}) {
  const candidate = value || {};

  return {
    defaultStartPage: SETTINGS_START_PAGES.includes(candidate.defaultStartPage)
      ? candidate.defaultStartPage
      : DEFAULT_USER_SETTINGS.defaultStartPage,
    defaultAiContext: SETTINGS_AI_CONTEXTS.includes(candidate.defaultAiContext)
      ? candidate.defaultAiContext
      : DEFAULT_USER_SETTINGS.defaultAiContext,
    preferredAiProvider: SETTINGS_AI_PROVIDERS.includes(candidate.preferredAiProvider)
      ? candidate.preferredAiProvider
      : DEFAULT_USER_SETTINGS.preferredAiProvider,
    preferredModelId: typeof candidate.preferredModelId === 'string'
      ? candidate.preferredModelId.trim()
      : DEFAULT_USER_SETTINGS.preferredModelId,
    showAdvancedAiDiagnostics: hasOwn(candidate, 'showAdvancedAiDiagnostics')
      ? toBoolean(candidate.showAdvancedAiDiagnostics, DEFAULT_USER_SETTINGS.showAdvancedAiDiagnostics)
      : DEFAULT_USER_SETTINGS.showAdvancedAiDiagnostics
  };
}

function extractUserSettingsUpdates(value = {}) {
  const updates = {};

  if (hasOwn(value, 'defaultStartPage')) updates.defaultStartPage = value.defaultStartPage;
  if (hasOwn(value, 'defaultAiContext')) updates.defaultAiContext = value.defaultAiContext;
  if (hasOwn(value, 'preferredAiProvider')) updates.preferredAiProvider = value.preferredAiProvider;
  if (hasOwn(value, 'preferredModelId')) updates.preferredModelId = value.preferredModelId;
  if (hasOwn(value, 'showAdvancedAiDiagnostics')) updates.showAdvancedAiDiagnostics = value.showAdvancedAiDiagnostics;

  return updates;
}

async function ensureUserSettings(store, userId) {
  const existingSettings = (await store.list('userSettings', userId, { limit: 1 }))[0];

  if (!existingSettings) {
    return store.create('userSettings', userId, DEFAULT_USER_SETTINGS);
  }

  const normalizedSettings = sanitizeUserSettings(existingSettings);
  const needsUpdate = Object.keys(normalizedSettings).some(key => existingSettings[key] !== normalizedSettings[key]);

  if (!needsUpdate) {
    return { ...existingSettings, ...normalizedSettings };
  }

  return store.update('userSettings', userId, existingSettings.id, normalizedSettings);
}

const asyncHandler = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

function buildReferencePrompt(prompt, referenceContext) {
  if (!referenceContext.hasReferences) {
    return prompt;
  }

  return [
    prompt,
    'Use the internal references below when they are relevant. Cite the labels inline when you rely on them.',
    referenceContext.referenceBlock
  ].join('\n\n');
}

function getDocumentTitleFromUpload(file, title) {
  if (typeof title === 'string' && title.trim()) {
    return title.trim();
  }

  const baseName = path.basename(file.originalname, path.extname(file.originalname));
  return baseName || file.originalname || 'Uploaded reference';
}

function buildAiRunSourceType(documents, connections) {
  if (!documents.length && !connections.length) {
    return 'prompt-only';
  }

  const parts = [];
  if (documents.length) parts.push('documents');
  if (connections.length) parts.push('connections');
  return parts.join('+');
}

const ARCHIVABLE_ENTITY_CONFIG = {
  projects: { label: 'Project', route: 'projects' },
  mediaAssets: { label: 'Media asset', route: 'assets' },
  brandAssets: { label: 'Brand asset', route: 'brand' },
  contentCalendarEvents: { label: 'Calendar event', route: 'calendar' },
  connections: { label: 'Connection', route: 'connections' },
  businessPlans: { label: 'Business plan', route: 'business-plans' },
  aiDocuments: { label: 'Reference', route: 'ai-documents' }
};

function parseArchivedQuery(req) {
  const archived = String(req.query.archived || '').trim().toLowerCase();
  return {
    archivedOnly: archived === 'only',
    includeArchived: archived === 'all'
  };
}

async function startServer() {
  const store = await createDataStore({
    databaseUrl,
    databaseProvider,
    sqlitePath,
    filePath: LOCAL_STORE_PATH,
    logger: console
  });

  const app = express();
  const upload = createUploadMiddleware();
  const authLoginLimiter = rateLimit({
    windowMs: authLoginRateLimitWindowMinutes * 60 * 1000,
    max: authLoginRateLimitMax,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many sign-in attempts. Please wait and try again.' }
  });

  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(express.json({ limit: '50mb' }));
  app.use(cors({ origin: allowCorsOrigin, credentials: true, optionsSuccessStatus: 200 }));
  app.use('/uploads', express.static(UPLOAD_DIR));

  app.get('/healthz', (req, res) => {
    res.json({ success: true, status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/readyz', asyncHandler(async (req, res) => {
    const storage = await store.getStorageMeta();
    res.json({
      success: true,
      status: 'ready',
      timestamp: new Date().toISOString(),
      storage,
      aiProvider,
      warnings: runtimeWarnings
    });
  }));

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    message: { error: 'Too many requests, please try again later.' }
  });
  app.use('/api/', limiter);

  const recordActivity = async (userId, payload = {}) => {
    if (!userId) return;

    try {
      await store.create('toolActivityLogs', userId, {
        actionType: payload.actionType || 'unknown',
        requestSummary: payload.requestSummary || 'Activity recorded',
        status: payload.status || 'success',
        connectionId: payload.connectionId || null,
        details: payload.details || {}
      });
    } catch (error) {
      console.warn(`[content-creator-center] Failed to record activity log: ${error.message}`);
    }
  };

  const recordAuthFailure = async ({ userId = null, email = '', actionType = 'auth.failure', reason = 'Authentication failed' }) => {
    const normalizedEmail = normalizeEmail(email);

    if (userId) {
      await recordActivity(userId, {
        actionType,
        requestSummary: reason,
        status: 'error',
        details: { email: normalizedEmail }
      });
      return;
    }

    console.warn(`[content-creator-center] ${actionType}: ${reason}${normalizedEmail ? ` (${normalizedEmail})` : ''}`);
  };

  const authMiddleware = asyncHandler(async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or invalid Authorization header' });
    }

    const rawToken = authHeader.substring(7).trim();
    const tokenHash = toChecksum(rawToken);
    const session = await store.getSession(tokenHash);

    if (!session) {
      return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    }

    await store.touchSession(tokenHash);
    req.auth = {
      sessionId: session.id,
      token: rawToken,
      tokenHash,
      user: session.user,
      expiresAt: session.expiresAt,
      lastSeenAt: session.lastSeenAt,
      createdAt: session.createdAt
    };
    next();
  });

  app.get('/api/auth/bootstrap-status', asyncHandler(async (req, res) => {
    const userCount = await store.getUserCount();
    const requiresSetup = userCount === 0;

    return res.json({
      success: true,
      userCount,
      requiresSetup,
      registrationEnabled: requiresSetup || authAllowRegistration,
      provider: databaseProvider,
      storage: await store.getStorageMeta(),
      warnings: runtimeWarnings
    });
  }));

  app.post('/api/auth/register', asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');
    const displayName = sanitizeDisplayName(req.body.displayName, email);
    const userCount = await store.getUserCount();
    const registrationEnabled = userCount === 0 || authAllowRegistration;

    if (!registrationEnabled) {
      await recordAuthFailure({ email, actionType: 'auth.register.denied', reason: 'Registration is disabled for this environment.' });
      return res.status(403).json({ error: 'Registration is disabled for this environment.' });
    }

    if (!email || !password) {
      await recordAuthFailure({ email, actionType: 'auth.register.failed', reason: 'Missing email or password.' });
      return res.status(400).json({ error: 'email and password are required' });
    }

    const passwordStrength = validatePasswordStrength(password);
    if (!passwordStrength.valid) {
      await recordAuthFailure({ email, actionType: 'auth.register.failed', reason: passwordStrength.message });
      return res.status(400).json({ error: passwordStrength.message });
    }

    const existingUser = await store.findUserByEmail(email);
    if (existingUser) {
      await recordAuthFailure({ userId: existingUser.id, email, actionType: 'auth.register.failed', reason: 'Account already exists.' });
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = hashPassword(password);
    const user = await store.createUser({
      email,
      displayName,
      role: sessionRole,
      passwordHash
    });

    const token = uuidv4();
    const expiresAt = new Date(Date.now() + sessionTtlHours * 60 * 60 * 1000).toISOString();
    const session = await store.createSession({
      userId: user.id,
      tokenHash: toChecksum(token),
      expiresAt
    });

    await recordActivity(user.id, {
      actionType: 'auth.register',
      requestSummary: 'User account created',
      status: 'success',
      details: { email }
    });

    return res.status(201).json({
      success: true,
      token,
      user,
      expiresAt,
      session: {
        id: session.id,
        createdAt: session.createdAt,
        lastSeenAt: session.lastSeenAt,
        expiresAt: session.expiresAt
      }
    });
  }));

  app.post('/api/auth/login', authLoginLimiter, asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');

    if (!email || !password) {
      await recordAuthFailure({ email, actionType: 'auth.login.failed', reason: 'Missing email or password.' });
      return res.status(400).json({ error: 'email and password are required' });
    }

    const userRecord = await store.findUserByEmail(email);
    if (!userRecord?.passwordHash || !verifyPassword(password, userRecord.passwordHash)) {
      await recordAuthFailure({ userId: userRecord?.id || null, email, actionType: 'auth.login.failed', reason: 'Invalid email or password.' });
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = uuidv4();
    const expiresAt = new Date(Date.now() + sessionTtlHours * 60 * 60 * 1000).toISOString();
    const session = await store.createSession({
      userId: userRecord.id,
      tokenHash: toChecksum(token),
      expiresAt
    });

    const user = {
      id: userRecord.id,
      email: userRecord.email,
      displayName: userRecord.displayName,
      name: userRecord.displayName,
      role: userRecord.role,
      createdAt: userRecord.createdAt,
      updatedAt: userRecord.updatedAt
    };

    await recordActivity(user.id, {
      actionType: 'auth.login',
      requestSummary: 'User logged in',
      status: 'success',
      details: { email }
    });

    return res.json({
      success: true,
      token,
      user,
      expiresAt,
      session: {
        id: session.id,
        createdAt: session.createdAt,
        lastSeenAt: session.lastSeenAt,
        expiresAt: session.expiresAt
      }
    });
  }));

  app.get('/api/auth/session', authMiddleware, asyncHandler(async (req, res) => {
    return res.json({
      success: true,
      user: req.auth.user,
      expiresAt: req.auth.expiresAt,
      session: {
        id: req.auth.sessionId,
        createdAt: req.auth.createdAt,
        lastSeenAt: req.auth.lastSeenAt,
        expiresAt: req.auth.expiresAt
      }
    });
  }));

  app.get('/api/auth/sessions', authMiddleware, asyncHandler(async (req, res) => {
    const sessions = await store.listSessions(req.auth.user.id);
    return res.json({
      success: true,
      currentSessionId: req.auth.sessionId,
      sessions
    });
  }));

  app.delete('/api/auth/sessions/:id', authMiddleware, asyncHandler(async (req, res) => {
    const targetSessionId = String(req.params.id || '').trim();
    if (!targetSessionId) {
      return res.status(400).json({ error: 'session id is required' });
    }

    const deleted = await store.deleteSessionById(req.auth.user.id, targetSessionId);
    if (!deleted) {
      return res.status(404).json({ error: 'Session not found' });
    }

    await recordActivity(req.auth.user.id, {
      actionType: 'auth.session.revoked',
      requestSummary: targetSessionId === req.auth.sessionId ? 'Revoked current session' : 'Revoked another active session',
      status: 'success',
      details: {
        targetSessionId,
        revokedCurrentSession: targetSessionId === req.auth.sessionId
      }
    });

    return res.json({
      success: true,
      revokedSessionId: targetSessionId,
      revokedCurrentSession: targetSessionId === req.auth.sessionId
    });
  }));

  app.get('/api/settings', authMiddleware, asyncHandler(async (req, res) => {
    const settings = await ensureUserSettings(store, req.auth.user.id);
    return res.json({
      success: true,
      settings,
      options: {
        startPages: SETTINGS_START_PAGES,
        aiContexts: SETTINGS_AI_CONTEXTS,
        aiProviders: SETTINGS_AI_PROVIDERS
      }
    });
  }));

  app.put('/api/settings', authMiddleware, asyncHandler(async (req, res) => {
    const currentSettings = await ensureUserSettings(store, req.auth.user.id);
    const incomingUpdates = extractUserSettingsUpdates(req.body || {});
    const nextSettings = sanitizeUserSettings({
      ...currentSettings,
      ...incomingUpdates
    });

    const settings = await store.update('userSettings', req.auth.user.id, currentSettings.id, nextSettings);

    await recordActivity(req.auth.user.id, {
      actionType: 'settings.updated',
      requestSummary: 'Updated workspace settings',
      status: 'success',
      details: nextSettings
    });

    return res.json({ success: true, settings });
  }));

  app.put('/api/profile', authMiddleware, asyncHandler(async (req, res) => {
    const userRecord = await store.getUserById(req.auth.user.id);
    if (!userRecord) {
      return res.status(404).json({ error: 'User not found' });
    }

    const nextEmail = hasOwn(req.body || {}, 'email')
      ? normalizeEmail(req.body.email)
      : userRecord.email;
    const nextDisplayName = hasOwn(req.body || {}, 'displayName')
      ? sanitizeDisplayName(req.body.displayName, nextEmail)
      : userRecord.displayName;
    const currentPassword = String(req.body.currentPassword || '');
    const nextPassword = String(req.body.newPassword || '');
    const emailChanged = nextEmail !== userRecord.email;
    const passwordChanged = Boolean(nextPassword);

    if (!nextEmail) {
      return res.status(400).json({ error: 'email is required' });
    }

    if (emailChanged || passwordChanged) {
      if (!userRecord.passwordHash || !verifyPassword(currentPassword, userRecord.passwordHash)) {
        return res.status(401).json({ error: 'Current password is required to change email or password.' });
      }
    }

    if (emailChanged) {
      const existingUser = await store.findUserByEmail(nextEmail);
      if (existingUser && existingUser.id !== userRecord.id) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
    }

    if (passwordChanged) {
      const passwordStrength = validatePasswordStrength(nextPassword);
      if (!passwordStrength.valid) {
        return res.status(400).json({ error: passwordStrength.message });
      }
    }

    const updatedUser = await store.updateUserProfile(req.auth.user.id, {
      email: nextEmail,
      displayName: nextDisplayName,
      passwordHash: passwordChanged ? hashPassword(nextPassword) : undefined
    });

    await recordActivity(req.auth.user.id, {
      actionType: 'profile.updated',
      requestSummary: 'Updated account profile',
      status: 'success',
      details: {
        emailChanged,
        passwordChanged,
        displayNameChanged: nextDisplayName !== userRecord.displayName
      }
    });

    return res.json({ success: true, user: updatedUser });
  }));

  app.post('/api/auth/logout', authMiddleware, asyncHandler(async (req, res) => {
    await store.deleteSession(req.auth.tokenHash);
    await recordActivity(req.auth.user.id, {
      actionType: 'auth.logout',
      requestSummary: 'User logged out',
      status: 'success'
    });
    return res.json({ success: true });
  }));

  app.get('/api/system/status', authMiddleware, asyncHandler(async (req, res) => {
    const aiStatus = await getAiRuntimeStatus({
      provider: aiProvider,
      anthropicKey,
      ollamaBaseUrl,
      ollamaModel,
      ollamaHeavyModel
    });

    return res.json({
      success: true,
      storage: await store.getStorageMeta(),
      permissions: ['read', 'write', 'approval_required'],
      ai: {
        citations: true,
        documents: true,
        runHistory: true,
        ...aiStatus
      },
      auth: {
        registrationEnabled: authAllowRegistration,
        localOnly: aiStatus.provider === 'ollama',
        warnings: runtimeWarnings
      }
    });
  }));

  app.get('/api/ai/models', authMiddleware, asyncHandler(async (req, res) => {
    const settings = await ensureUserSettings(store, req.auth.user.id);
    const catalog = await getAiModelCatalog({
      anthropicKey,
      ollamaBaseUrl,
      ollamaModel,
      ollamaHeavyModel
    });

    return res.json({
      success: true,
      ...catalog,
      currentSelection: {
        provider: settings.preferredAiProvider,
        modelId: settings.preferredModelId
      }
    });
  }));

  app.get('/api/overview', authMiddleware, asyncHandler(async (req, res) => {
    const [projects, mediaAssets, brandAssets, calendarEvents, mappedConnections, aiRuns, documents] = await Promise.all([
      store.list('projects', req.auth.user.id, { limit: 10000 }),
      store.list('mediaAssets', req.auth.user.id, { limit: 10000 }),
      store.list('brandAssets', req.auth.user.id, { limit: 10000 }),
      store.list('contentCalendarEvents', req.auth.user.id, { limit: 10000 }),
      store.list('connections', req.auth.user.id, { limit: 10000 }),
      store.list('aiRuns', req.auth.user.id, { limit: 10000 }),
      store.list('aiDocuments', req.auth.user.id, { limit: 10000 })
    ]);

    return res.json({
      success: true,
      counts: {
        projects: projects.length,
        assets: mediaAssets.length,
        brand: brandAssets.length,
        calendar: calendarEvents.length,
        connections: mappedConnections.length,
        aiRuns: aiRuns.length,
        documents: documents.length
      }
    });
  }));

  app.get('/api/archive', authMiddleware, asyncHandler(async (req, res) => {
    const archive = await store.listArchiveSummary(req.auth.user.id);
    return res.json({ success: true, archive });
  }));

  app.post('/api/archive/:entity/:id', authMiddleware, asyncHandler(async (req, res) => {
    const entityName = req.params.entity;
    const entityConfig = ARCHIVABLE_ENTITY_CONFIG[entityName];
    if (!entityConfig) {
      return res.status(404).json({ error: 'Archive target not found' });
    }

    const archived = await store.archive(entityName, req.auth.user.id, req.params.id);
    if (!archived) {
      return res.status(404).json({ error: `${entityConfig.label} not found` });
    }

    await recordActivity(req.auth.user.id, {
      actionType: `${entityConfig.route}.archived`,
      requestSummary: `${entityConfig.label} archived`,
      status: 'success',
      details: { id: archived.id, archivedAt: archived.archivedAt }
    });

    return res.json({ success: true, item: archived });
  }));

  app.post('/api/archive/:entity/:id/restore', authMiddleware, asyncHandler(async (req, res) => {
    const entityName = req.params.entity;
    const entityConfig = ARCHIVABLE_ENTITY_CONFIG[entityName];
    if (!entityConfig) {
      return res.status(404).json({ error: 'Archive target not found' });
    }

    const restored = await store.restore(entityName, req.auth.user.id, req.params.id);
    if (!restored) {
      return res.status(404).json({ error: `${entityConfig.label} not found` });
    }

    await recordActivity(req.auth.user.id, {
      actionType: `${entityConfig.route}.restored`,
      requestSummary: `${entityConfig.label} restored`,
      status: 'success',
      details: { id: restored.id }
    });

    return res.json({ success: true, item: restored });
  }));

  app.delete('/api/archive/:entity/:id', authMiddleware, asyncHandler(async (req, res) => {
    const entityName = req.params.entity;
    const entityConfig = ARCHIVABLE_ENTITY_CONFIG[entityName];
    if (!entityConfig) {
      return res.status(404).json({ error: 'Archive target not found' });
    }

    const removed = await store.hardDelete(entityName, req.auth.user.id, req.params.id);
    if (!removed) {
      return res.status(404).json({ error: `${entityConfig.label} not found` });
    }

    if (entityName === 'aiDocuments' && removed.sourceKind === 'upload' && removed.pathOrUrl?.startsWith('/uploads/')) {
      const filePath = path.join(__dirname, '..', removed.pathOrUrl.replace(/^\//, ''));
      await fsPromises.unlink(filePath).catch(() => {});
    }

    if (entityName === 'mediaAssets') {
      const assetFilePaths = buildMediaAssetFilePaths(removed);
      await Promise.all(assetFilePaths.map((assetPath) => {
        if (!String(assetPath).startsWith('/uploads/')) {
          return Promise.resolve();
        }

        const filePath = path.join(__dirname, '..', String(assetPath).replace(/^\//, ''));
        return fsPromises.unlink(filePath).catch(() => {});
      }));
    }

    await recordActivity(req.auth.user.id, {
      actionType: `${entityConfig.route}.hard-deleted`,
      requestSummary: `${entityConfig.label} deleted permanently`,
      status: 'success',
      details: { id: removed.id }
    });

    return res.json({ success: true, deleted: removed.id });
  }));

  app.post('/api/ai/generate', authMiddleware, asyncHandler(async (req, res) => {
    const { prompt, context = 'music', documentIds = [], connectionIds = [], runtimeProfile = 'light' } = req.body || {};
    const cleanPrompt = String(prompt || '').trim();

    if (!cleanPrompt) {
      return res.status(400).json({ error: 'prompt is required' });
    }

    const userSettings = await ensureUserSettings(store, req.auth.user.id);
    const requestedProvider = typeof req.body.provider === 'string' && req.body.provider.trim()
      ? req.body.provider.trim()
      : (userSettings.preferredAiProvider !== 'system' ? userSettings.preferredAiProvider : undefined);
    const requestedModel = typeof req.body.modelId === 'string' && req.body.modelId.trim()
      ? req.body.modelId.trim()
      : userSettings.preferredModelId;

    const selectedDocuments = await store.listByIds('aiDocuments', req.auth.user.id, Array.isArray(documentIds) ? documentIds : []);
    const selectedConnections = await store.listByIds('connections', req.auth.user.id, Array.isArray(connectionIds) ? connectionIds : []);
    const referenceContext = buildReferenceContext({
      documents: selectedDocuments,
      connections: selectedConnections
    });

    try {
      const aiResponse = await generateAiResponse({
        provider: aiProvider,
        anthropicKey,
        ollamaBaseUrl,
        ollamaModel,
        ollamaHeavyModel,
        runtimeProfile,
        requestedProvider,
        requestedModel,
        prompt: buildReferencePrompt(cleanPrompt, referenceContext),
        system: systemPrompts[context] || systemPrompts.music
      });

      const output = aiResponse.output || '';
      const aiRun = await store.create('aiRuns', req.auth.user.id, {
        context,
        prompt: cleanPrompt,
        output,
        model: aiResponse.model,
        sourceType: buildAiRunSourceType(selectedDocuments, selectedConnections),
        citations: referenceContext.citations,
        inputContext: {
          storageEngine: store.engine,
          provider: aiResponse.provider,
          requestedProvider: requestedProvider || 'system',
          requestedModelId: requestedModel || null,
          runtimeProfile,
          documentCount: selectedDocuments.length,
          connectionCount: selectedConnections.length,
          documents: selectedDocuments.map(document => ({
            id: document.id,
            title: document.title,
            category: document.category,
            trustLevel: document.trustLevel
          })),
          connections: selectedConnections.map(connection => ({
            id: connection.id,
            name: connection.name,
            type: connection.type,
            permissionLevel: connection.permissionLevel,
            status: connection.status
          }))
        },
        documentIds: selectedDocuments.map(document => document.id),
        connectionIds: selectedConnections.map(connection => connection.id)
      });

      await recordActivity(req.auth.user.id, {
        actionType: 'ai.generate',
        requestSummary: `Generated ${context} response`,
        status: 'success',
        details: {
          provider: aiResponse.provider,
          model: aiResponse.model,
          sourceType: aiRun.sourceType,
          citationCount: referenceContext.citations.length
        }
      });

      return res.json({
        success: true,
        context,
        output,
        citations: referenceContext.citations,
        run: aiRun
      });
    } catch (error) {
      const providerError = error?.response?.data?.error?.message
        || error?.response?.data?.error
        || error.message;

      await recordActivity(req.auth.user.id, {
        actionType: 'ai.generate',
        requestSummary: `Failed ${context} generation`,
        status: 'error',
        details: { message: providerError }
      });

      return res.status(500).json({ error: providerError });
    }
  }));

  app.get('/api/ai-runs', authMiddleware, asyncHandler(async (req, res) => {
    const limit = Number(req.query.limit || 20);
    const runs = await store.list('aiRuns', req.auth.user.id, { limit });
    return res.json({ success: true, runs });
  }));

  app.get('/api/tool-activity', authMiddleware, asyncHandler(async (req, res) => {
    const limit = Number(req.query.limit || 20);
    const logs = await store.listActivityLogs(req.auth.user.id, { limit });
    return res.json({ success: true, logs });
  }));

  app.get('/api/ai-documents', authMiddleware, asyncHandler(async (req, res) => {
    const query = String(req.query.q || '').trim();
    const archiveOptions = parseArchivedQuery(req);
    const documents = query
      ? await store.searchDocuments(req.auth.user.id, query, { limit: 50, ...archiveOptions })
      : await store.list('aiDocuments', req.auth.user.id, { limit: 100, ...archiveOptions });

    return res.json({ success: true, documents });
  }));

  app.post('/api/ai-documents/upload', authMiddleware, upload.single('file'), asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const title = getDocumentTitleFromUpload(req.file, req.body.title);
    const trustLevel = normalizeTrustLevel(req.body.trustLevel);
    const category = String(req.body.category || 'reference').trim() || 'reference';
    const checksum = await checksumFile(req.file.path);
    const referenceText = await extractReferenceText(req.file.path, req.file.mimetype);
    const now = new Date().toISOString();
    const pathOrUrl = `/uploads/${req.file.filename}`;

    const document = await store.create('aiDocuments', req.auth.user.id, {
      category,
      title,
      pathOrUrl,
      checksum,
      summary: buildDocumentSummary({
        providedSummary: req.body.summary,
        title,
        referenceText,
        fileName: req.file.originalname,
        sourceKind: 'upload'
      }),
      trustLevel,
      referenceText,
      sourceKind: 'upload',
      fileName: req.file.originalname,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      metadata: {
        storedName: req.file.filename,
        originalName: req.file.originalname
      },
      uploadedAt: now,
      lastIndexedAt: now
    });

    await recordActivity(req.auth.user.id, {
      actionType: 'document.upload',
      requestSummary: `Uploaded reference document: ${title}`,
      status: 'success',
      details: {
        documentId: document.id,
        category,
        trustLevel,
        bytes: req.file.size
      }
    });

    return res.status(201).json({ success: true, document });
  }));

  app.post('/api/ai-documents/url', authMiddleware, asyncHandler(async (req, res) => {
    const sanitizedUrl = sanitizeReferenceUrl(req.body.url);
    if (!sanitizedUrl) {
      return res.status(400).json({ error: 'A valid http(s) URL is required' });
    }

    const title = String(req.body.title || '').trim() || new URL(sanitizedUrl).hostname;
    const trustLevel = normalizeTrustLevel(req.body.trustLevel);
    const category = String(req.body.category || 'research').trim() || 'research';
    const now = new Date().toISOString();

    const document = await store.create('aiDocuments', req.auth.user.id, {
      category,
      title,
      pathOrUrl: sanitizedUrl,
      checksum: toChecksum(sanitizedUrl),
      summary: buildDocumentSummary({
        providedSummary: req.body.summary,
        title,
        referenceText: '',
        fileName: title,
        sourceKind: 'url'
      }),
      trustLevel,
      referenceText: '',
      sourceKind: 'url',
      fileName: '',
      mimeType: 'text/url',
      fileSize: 0,
      metadata: {
        hostname: new URL(sanitizedUrl).hostname
      },
      uploadedAt: now,
      lastIndexedAt: now
    });

    await recordActivity(req.auth.user.id, {
      actionType: 'document.url.added',
      requestSummary: `Tracked external reference: ${title}`,
      status: 'success',
      details: {
        documentId: document.id,
        trustLevel,
        category
      }
    });

    return res.status(201).json({ success: true, document });
  }));

  app.put('/api/ai-documents/:id', authMiddleware, asyncHandler(async (req, res) => {
    const updates = {
      title: req.body.title,
      category: req.body.category,
      summary: req.body.summary,
      trustLevel: req.body.trustLevel ? normalizeTrustLevel(req.body.trustLevel) : undefined
    };

    const document = await store.update('aiDocuments', req.auth.user.id, req.params.id, updates);
    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    await recordActivity(req.auth.user.id, {
      actionType: 'document.updated',
      requestSummary: `Updated reference document: ${document.title}`,
      status: 'success',
      details: { documentId: document.id }
    });

    return res.json({ success: true, document });
  }));

  app.delete('/api/ai-documents/:id', authMiddleware, asyncHandler(async (req, res) => {
    const removed = await store.remove('aiDocuments', req.auth.user.id, req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Document not found' });
    }

    if (removed.sourceKind === 'upload' && removed.pathOrUrl.startsWith('/uploads/')) {
      const filePath = path.join(__dirname, '..', removed.pathOrUrl.replace(/^\//, ''));
      await fsPromises.unlink(filePath).catch(() => {});
    }

    await recordActivity(req.auth.user.id, {
      actionType: 'document.deleted',
      requestSummary: `Deleted reference document: ${removed.title}`,
      status: 'success',
      details: { documentId: removed.id }
    });

    return res.json({ success: true, deleted: removed.id });
  }));

  app.get('/api/projects', authMiddleware, asyncHandler(async (req, res) => {
    const projects = await store.list('projects', req.auth.user.id, { limit: 500, ...parseArchivedQuery(req) });
    return res.json({ success: true, projects });
  }));

  app.get('/api/media-assets', authMiddleware, asyncHandler(async (req, res) => {
    const query = String(req.query.q || '').trim().toLowerCase();
    const projectId = String(req.query.projectId || '').trim();
    const assetType = String(req.query.assetType || '').trim().toLowerCase();
    const status = String(req.query.status || '').trim().toLowerCase();
    const archiveOptions = parseArchivedQuery(req);
    let assets = await store.list('mediaAssets', req.auth.user.id, { limit: 1000, ...archiveOptions });

    if (projectId) {
      assets = assets.filter(asset => asset.projectId === projectId);
    }

    if (assetType) {
      assets = assets.filter(asset => asset.assetType === assetType);
    }

    if (status) {
      assets = assets.filter(asset => asset.status === status);
    }

    if (query) {
      assets = assets.filter((asset) => [
        asset.title,
        asset.originalName,
        asset.notes,
        ...(Array.isArray(asset.tags) ? asset.tags : [])
      ].some(value => String(value || '').toLowerCase().includes(query)));
    }

    const normalizedAssets = assets.map(normalizeMediaAsset);

    return res.json({
      success: true,
      assets: normalizedAssets,
      options: {
        assetTypes: MEDIA_ASSET_TYPES,
        statuses: MEDIA_ASSET_STATUSES
      }
    });
  }));

  app.post('/api/media-assets/upload', authMiddleware, upload.single('file'), asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const assetId = String(req.body.assetId || '').trim() || null;
    const existingAsset = assetId
      ? await store.getById('mediaAssets', req.auth.user.id, assetId)
      : null;

    if (assetId && !existingAsset) {
      await fsPromises.unlink(req.file.path).catch(() => {});
      return res.status(404).json({ error: 'Media asset not found' });
    }

    const normalizedAsset = existingAsset ? normalizeMediaAsset(existingAsset) : null;
    const projectId = String(req.body.projectId || '').trim() || normalizedAsset?.projectId || null;
    if (projectId) {
      const project = await store.getById('projects', req.auth.user.id, projectId);
      if (!project) {
        await fsPromises.unlink(req.file.path).catch(() => {});
        return res.status(404).json({ error: 'Project not found' });
      }
    }

    const uploadedAt = new Date().toISOString();
    const title = String(req.body.title || '').trim() || normalizedAsset?.title || path.basename(req.file.originalname, path.extname(req.file.originalname)) || req.file.originalname;
    const assetType = sanitizeAssetType(req.body.assetType || normalizedAsset?.assetType);
    const status = sanitizeAssetStatus(req.body.status || normalizedAsset?.status);
    const releaseId = String(req.body.releaseId || '').trim() || normalizedAsset?.releaseId || null;
    const tags = sanitizeTagList(hasOwn(req.body || {}, 'tags') ? req.body.tags : normalizedAsset?.tags || []);
    const notes = String(req.body.notes || '').trim() || normalizedAsset?.notes || '';
    const versionNumber = resolveNextVersionNumber(normalizedAsset, req.body.versionNumber);
    const versionEntry = {
      id: uuidv4(),
      versionNumber,
      originalName: req.file.originalname,
      path: `/uploads/${req.file.filename}`,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      status,
      notes,
      tags,
      uploadedAt,
      metadata: {
        storedName: req.file.filename,
        extension: path.extname(req.file.originalname).toLowerCase()
      }
    };
    const versions = sortAssetVersions([...(normalizedAsset?.versions || []), versionEntry]);

    const assetPayload = {
      title,
      assetType,
      status,
      projectId,
      releaseId,
      versionNumber,
      tags,
      versions,
      notes,
      originalName: req.file.originalname,
      path: versionEntry.path,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      uploadedAt,
      metadata: {
        ...(normalizedAsset?.metadata || {}),
        latestVersionId: versionEntry.id,
        versionCount: versions.length,
        storedName: req.file.filename,
        extension: path.extname(req.file.originalname).toLowerCase()
      }
    };

    const asset = existingAsset
      ? await store.update('mediaAssets', req.auth.user.id, assetId, assetPayload)
      : await store.create('mediaAssets', req.auth.user.id, assetPayload);

    if (projectId) {
      await store.appendProjectAsset(req.auth.user.id, projectId, {
        id: asset.id,
        versionId: versionEntry.id,
        originalName: req.file.originalname,
        filename: req.file.filename,
        size: req.file.size,
        mimetype: req.file.mimetype,
        assetType: asset.assetType,
        versionNumber,
        projectId,
        uploadedAt,
        path: versionEntry.path
      });
    }

    await recordActivity(req.auth.user.id, {
      actionType: existingAsset ? 'asset.version.uploaded' : 'asset.uploaded',
      requestSummary: existingAsset ? `Uploaded version ${versionNumber} for ${asset.title}` : `Uploaded media asset: ${asset.title}`,
      status: 'success',
      details: {
        assetId: asset.id,
        versionId: versionEntry.id,
        versionCount: versions.length,
        versionNumber,
        assetType: asset.assetType,
        status: asset.status,
        projectId: asset.projectId,
        bytes: asset.fileSize
      }
    });

    return res.status(201).json({ success: true, asset: normalizeMediaAsset(asset) });
  }));

  app.put('/api/media-assets/:id', authMiddleware, asyncHandler(async (req, res) => {
    const existingAsset = await store.getById('mediaAssets', req.auth.user.id, req.params.id);
    if (!existingAsset) {
      return res.status(404).json({ error: 'Media asset not found' });
    }

    const normalizedAsset = normalizeMediaAsset(existingAsset);
    const rawUpdates = {
      title: req.body.title,
      assetType: req.body.assetType ? sanitizeAssetType(req.body.assetType) : undefined,
      status: req.body.status ? sanitizeAssetStatus(req.body.status) : undefined,
      projectId: hasOwn(req.body || {}, 'projectId') ? (String(req.body.projectId || '').trim() || null) : undefined,
      releaseId: hasOwn(req.body || {}, 'releaseId') ? (String(req.body.releaseId || '').trim() || null) : undefined,
      versionNumber: hasOwn(req.body || {}, 'versionNumber') ? Math.max(1, Number(req.body.versionNumber || 1) || 1) : undefined,
      tags: hasOwn(req.body || {}, 'tags') ? sanitizeTagList(req.body.tags) : undefined,
      notes: hasOwn(req.body || {}, 'notes') ? String(req.body.notes || '').trim() : undefined
    };

    if (normalizedAsset.versions.length > 0) {
      const [latestVersion, ...restVersions] = normalizedAsset.versions;
      const nextLatestVersion = {
        ...latestVersion,
        status: rawUpdates.status ?? latestVersion.status,
        notes: rawUpdates.notes ?? latestVersion.notes,
        tags: rawUpdates.tags ?? latestVersion.tags
      };

      rawUpdates.versions = [nextLatestVersion, ...restVersions];
      rawUpdates.metadata = {
        ...(normalizedAsset.metadata || {}),
        latestVersionId: nextLatestVersion.id,
        versionCount: normalizedAsset.versions.length
      };
    }

    const updates = Object.fromEntries(Object.entries(rawUpdates).filter(([, value]) => value !== undefined));

    const asset = await store.update('mediaAssets', req.auth.user.id, req.params.id, updates);

    await recordActivity(req.auth.user.id, {
      actionType: 'asset.updated',
      requestSummary: `Updated media asset: ${asset.title}`,
      status: 'success',
      details: { assetId: asset.id }
    });

    return res.json({ success: true, asset: normalizeMediaAsset(asset) });
  }));

  app.delete('/api/media-assets/:id', authMiddleware, asyncHandler(async (req, res) => {
    const removed = await store.remove('mediaAssets', req.auth.user.id, req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Media asset not found' });
    }

    const assetFilePaths = buildMediaAssetFilePaths(removed);
    await Promise.all(assetFilePaths.map((assetPath) => {
      if (!String(assetPath).startsWith('/uploads/')) {
        return Promise.resolve();
      }

      const filePath = path.join(__dirname, '..', String(assetPath).replace(/^\//, ''));
      return fsPromises.unlink(filePath).catch(() => {});
    }));

    await recordActivity(req.auth.user.id, {
      actionType: 'asset.deleted',
      requestSummary: `Deleted media asset: ${removed.title}`,
      status: 'success',
      details: { assetId: removed.id }
    });

    return res.json({ success: true, deleted: removed.id });
  }));

  app.post('/api/projects', authMiddleware, asyncHandler(async (req, res) => {
    if (!req.body.title) {
      return res.status(400).json({ error: 'title is required' });
    }

    const project = await store.create('projects', req.auth.user.id, {
      title: req.body.title,
      genre: req.body.genre || '',
      bpm: req.body.bpm || null,
      key: req.body.key || '',
      mood: req.body.mood || '',
      notes: req.body.notes || '',
      status: 'idea',
      assets: []
    });

    return res.status(201).json({ success: true, project });
  }));

  app.put('/api/projects/:id', authMiddleware, asyncHandler(async (req, res) => {
    const project = await store.update('projects', req.auth.user.id, req.params.id, {
      title: req.body.title,
      genre: req.body.genre,
      bpm: req.body.bpm,
      key: req.body.key,
      mood: req.body.mood,
      notes: req.body.notes,
      status: req.body.status,
      assets: req.body.assets
    });

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    return res.json({ success: true, project });
  }));

  app.delete('/api/projects/:id', authMiddleware, asyncHandler(async (req, res) => {
    const removed = await store.remove('projects', req.auth.user.id, req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Project not found' });
    }

    return res.json({ success: true, deleted: removed.id });
  }));

  app.get('/api/brand', authMiddleware, asyncHandler(async (req, res) => {
    const assets = await store.list('brandAssets', req.auth.user.id, { limit: 500, ...parseArchivedQuery(req) });
    return res.json({ success: true, assets });
  }));

  app.post('/api/brand', authMiddleware, asyncHandler(async (req, res) => {
    if (!req.body.name || !req.body.type) {
      return res.status(400).json({ error: 'name and type are required' });
    }

    const asset = await store.create('brandAssets', req.auth.user.id, {
      name: req.body.name,
      type: req.body.type,
      value: req.body.value || '',
      description: req.body.description || ''
    });

    return res.status(201).json({ success: true, asset });
  }));

  app.put('/api/brand/:id', authMiddleware, asyncHandler(async (req, res) => {
    const rawUpdates = {
      name: req.body.name,
      type: req.body.type,
      value: req.body.value,
      description: req.body.description
    };

    const updates = Object.fromEntries(Object.entries(rawUpdates).filter(([, value]) => value !== undefined));
    const asset = await store.update('brandAssets', req.auth.user.id, req.params.id, updates);
    if (!asset) {
      return res.status(404).json({ error: 'Asset not found' });
    }

    await recordActivity(req.auth.user.id, {
      actionType: 'brand.updated',
      requestSummary: `Updated brand asset: ${asset.name}`,
      status: 'success',
      details: { assetId: asset.id, type: asset.type }
    });

    return res.json({ success: true, asset });
  }));

  app.delete('/api/brand/:id', authMiddleware, asyncHandler(async (req, res) => {
    const removed = await store.remove('brandAssets', req.auth.user.id, req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Asset not found' });
    }

    return res.json({ success: true, deleted: removed.id });
  }));

  app.get('/api/calendar', authMiddleware, asyncHandler(async (req, res) => {
    const events = await store.list('contentCalendarEvents', req.auth.user.id, { limit: 500, ...parseArchivedQuery(req) });
    return res.json({ success: true, events });
  }));

  app.post('/api/calendar', authMiddleware, asyncHandler(async (req, res) => {
    if (!req.body.title || !req.body.date) {
      return res.status(400).json({ error: 'title and date are required' });
    }

    const event = await store.create('contentCalendarEvents', req.auth.user.id, {
      title: req.body.title,
      date: req.body.date,
      platform: req.body.platform || '',
      contentType: req.body.contentType || '',
      description: req.body.description || '',
      projectId: req.body.projectId || null,
      status: 'planned'
    });

    return res.status(201).json({ success: true, event });
  }));

  app.put('/api/calendar/:id', authMiddleware, asyncHandler(async (req, res) => {
    const event = await store.update('contentCalendarEvents', req.auth.user.id, req.params.id, {
      title: req.body.title,
      date: req.body.date,
      platform: req.body.platform,
      contentType: req.body.contentType,
      description: req.body.description,
      status: req.body.status,
      projectId: req.body.projectId
    });

    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    return res.json({ success: true, event });
  }));

  app.delete('/api/calendar/:id', authMiddleware, asyncHandler(async (req, res) => {
    const removed = await store.remove('contentCalendarEvents', req.auth.user.id, req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Event not found' });
    }

    return res.json({ success: true, deleted: removed.id });
  }));

  app.get('/api/business-plans', authMiddleware, asyncHandler(async (req, res) => {
    const plans = await store.list('businessPlans', req.auth.user.id, { limit: 200, ...parseArchivedQuery(req) });
    return res.json({ success: true, plans });
  }));

  app.post('/api/business-plans', authMiddleware, asyncHandler(async (req, res) => {
    if (!req.body.title) {
      return res.status(400).json({ error: 'title is required' });
    }

    const plan = await store.create('businessPlans', req.auth.user.id, {
      title: req.body.title,
      stage: req.body.stage || 'draft',
      executiveSummary: req.body.executiveSummary || '',
      targetAudience: req.body.targetAudience || '',
      revenueModel: req.body.revenueModel || '',
      growthStrategy: req.body.growthStrategy || '',
      operationsPlan: req.body.operationsPlan || '',
      milestonePlan: req.body.milestonePlan || '',
      notes: req.body.notes || '',
      latestAiDraft: req.body.latestAiDraft || ''
    });

    return res.status(201).json({ success: true, plan });
  }));

  app.put('/api/business-plans/:id', authMiddleware, asyncHandler(async (req, res) => {
    const plan = await store.update('businessPlans', req.auth.user.id, req.params.id, {
      title: req.body.title,
      stage: req.body.stage,
      executiveSummary: req.body.executiveSummary,
      targetAudience: req.body.targetAudience,
      revenueModel: req.body.revenueModel,
      growthStrategy: req.body.growthStrategy,
      operationsPlan: req.body.operationsPlan,
      milestonePlan: req.body.milestonePlan,
      notes: req.body.notes,
      latestAiDraft: req.body.latestAiDraft
    });

    if (!plan) {
      return res.status(404).json({ error: 'Business plan not found' });
    }

    return res.json({ success: true, plan });
  }));

  app.delete('/api/business-plans/:id', authMiddleware, asyncHandler(async (req, res) => {
    const removed = await store.remove('businessPlans', req.auth.user.id, req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Business plan not found' });
    }

    return res.json({ success: true, deleted: removed.id });
  }));

  app.get('/api/connections', authMiddleware, asyncHandler(async (req, res) => {
    const connections = await store.list('connections', req.auth.user.id, { limit: 200, ...parseArchivedQuery(req) });
    return res.json({ success: true, connections });
  }));

  app.post('/api/connector-workers/plan', authMiddleware, asyncHandler(async (req, res) => {
    const { connectionId, actionType = 'read', taskSummary = '', needsInternet = false } = req.body || {};

    if (!connectionId) {
      return res.status(400).json({ error: 'connectionId is required' });
    }

    const connection = await store.getById('connections', req.auth.user.id, connectionId);
    if (!connection) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    const plan = buildConnectorWorkerPlan({
      connection,
      actionType,
      taskSummary,
      needsInternet
    });

    await recordActivity(req.auth.user.id, {
      actionType: 'connection.worker.plan',
      requestSummary: `Planned ${plan.actionType} worker for ${connection.name}`,
      status: plan.decision === 'blocked' ? 'blocked' : 'success',
      connectionId: connection.id,
      details: {
        decision: plan.decision,
        needsInternet: plan.needsInternet,
        internetAllowed: plan.internetAllowed,
        taskSummary: plan.taskSummary
      }
    });

    return res.json({ success: true, plan });
  }));

  app.post('/api/connections', authMiddleware, asyncHandler(async (req, res) => {
    if (!req.body.name || !req.body.type) {
      return res.status(400).json({ error: 'name and type are required' });
    }

    const connection = await store.create('connections', req.auth.user.id, {
      name: req.body.name,
      type: req.body.type,
      status: req.body.status || 'planned',
      authMethod: req.body.authMethod || '',
      endpoint: req.body.endpoint || '',
      purpose: req.body.purpose || '',
      notes: req.body.notes || '',
      lastSyncAt: req.body.lastSyncAt || '',
      permissionLevel: req.body.permissionLevel || 'read'
    });

    await recordActivity(req.auth.user.id, {
      actionType: 'connection.created',
      requestSummary: `Added connection: ${connection.name}`,
      status: 'success',
      connectionId: connection.id,
      details: {
        type: connection.type,
        permissionLevel: connection.permissionLevel
      }
    });

    return res.status(201).json({ success: true, connection });
  }));

  app.put('/api/connections/:id', authMiddleware, asyncHandler(async (req, res) => {
    const connection = await store.update('connections', req.auth.user.id, req.params.id, {
      name: req.body.name,
      type: req.body.type,
      status: req.body.status,
      authMethod: req.body.authMethod,
      endpoint: req.body.endpoint,
      purpose: req.body.purpose,
      notes: req.body.notes,
      lastSyncAt: req.body.lastSyncAt,
      permissionLevel: req.body.permissionLevel
    });

    if (!connection) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    await recordActivity(req.auth.user.id, {
      actionType: 'connection.updated',
      requestSummary: `Updated connection: ${connection.name}`,
      status: 'success',
      connectionId: connection.id,
      details: {
        status: connection.status,
        permissionLevel: connection.permissionLevel
      }
    });

    return res.json({ success: true, connection });
  }));

  app.delete('/api/connections/:id', authMiddleware, asyncHandler(async (req, res) => {
    const removed = await store.remove('connections', req.auth.user.id, req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    await recordActivity(req.auth.user.id, {
      actionType: 'connection.deleted',
      requestSummary: `Removed connection: ${removed.name}`,
      status: 'success',
      connectionId: removed.id,
      details: {
        type: removed.type,
        permissionLevel: removed.permissionLevel
      }
    });

    return res.json({ success: true, deleted: removed.id });
  }));

  app.post('/api/upload', authMiddleware, upload.single('file'), asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const projectId = req.body.projectId || null;
    const assetType = req.body.assetType || 'general';
    const fileInfo = {
      id: uuidv4(),
      originalName: req.file.originalname,
      filename: req.file.filename,
      size: req.file.size,
      mimetype: req.file.mimetype,
      assetType,
      projectId,
      uploadedAt: new Date().toISOString(),
      path: `/uploads/${req.file.filename}`
    };

    if (projectId) {
      const project = await store.appendProjectAsset(req.auth.user.id, projectId, fileInfo);
      if (!project) {
        await fsPromises.unlink(req.file.path).catch(() => {});
        return res.status(404).json({ error: 'Project not found' });
      }
    }

    return res.status(201).json({ success: true, file: fileInfo });
  }));

  app.get('/api', (req, res) => {
    res.json({
      name: 'Content Creator Center API',
      version: '0.3.0',
      endpoints: {
        health: 'GET /healthz, GET /readyz',
        auth: 'GET /api/auth/bootstrap-status, POST /api/auth/register, POST /api/auth/login, GET /api/auth/session, GET /api/auth/sessions, DELETE /api/auth/sessions/:id, POST /api/auth/logout',
        profile: 'PUT /api/profile',
        settings: 'GET/PUT /api/settings',
        system: 'GET /api/system/status, GET /api/overview',
        ai: 'POST /api/ai/generate, GET /api/ai-runs, GET /api/tool-activity, GET /api/ai/models',
        aiDocuments: 'GET /api/ai-documents, POST /api/ai-documents/upload, POST /api/ai-documents/url, PUT /api/ai-documents/:id, DELETE /api/ai-documents/:id',
        projects: 'GET/POST /api/projects, PUT/DELETE /api/projects/:id',
        mediaAssets: 'GET /api/media-assets, POST /api/media-assets/upload, PUT/DELETE /api/media-assets/:id',
        brand: 'GET/POST /api/brand, PUT/DELETE /api/brand/:id',
        calendar: 'GET/POST /api/calendar, PUT/DELETE /api/calendar/:id',
        businessPlans: 'GET/POST /api/business-plans, PUT/DELETE /api/business-plans/:id',
        connections: 'GET/POST /api/connections, PUT/DELETE /api/connections/:id',
        connectorWorkers: 'POST /api/connector-workers/plan',
        upload: 'POST /api/upload (project assets)'
      }
    });
  });

  app.use(express.static(DIST_DIR));

  app.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ error: error.message });
    }

    if (error?.message === 'File type not supported') {
      return res.status(400).json({ error: error.message });
    }

    console.error('[content-creator-center] API error:', error);
    return res.status(error.status || 500).json({ error: error.message || 'Internal server error' });
  });

  const port = Number(process.env.PORT || 3003);
  const server = app.listen(port, () => {
    console.log(`[content-creator-center] API ready on port ${port} · storage=${databaseProvider} · ai=${aiProvider}`);
  });

  server.on('close', async () => {
    await store.close().catch(() => {});
  });

  return { app, server, store };
}

module.exports = {
  startServer
};
