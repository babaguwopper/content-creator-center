const path = require('path');
const { resolveProvider } = require('./aiRuntime');

const LOCAL_SQLITE_PATH = path.join(__dirname, '..', 'data', 'content-creator-center.sqlite');
const DEFAULT_CLIENT_ORIGINS = ['http://localhost:3002', 'http://localhost:3003'];
const ALLOWED_DATABASE_PROVIDERS = new Set(['sqlite', 'postgres', 'auto', 'file']);

function parseBoolean(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
  if (typeof value === 'number') return value !== 0;
  return fallback;
}

function parsePositiveInt(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.floor(parsed);
}

function splitList(value, fallback = []) {
  const candidate = String(value || '').trim();
  if (!candidate) return [...fallback];
  return candidate.split(',').map((entry) => entry.trim()).filter(Boolean);
}

function loadRuntimeConfig(env = process.env) {
  const nodeEnv = String(env.NODE_ENV || 'development').trim().toLowerCase() || 'development';
  const isProduction = nodeEnv === 'production';
  const anthropicKey = String(env.ANTHROPIC_API_KEY || '').trim();
  const databaseProvider = String(env.DATABASE_PROVIDER || 'sqlite').trim().toLowerCase();
  const rawAuthRegistration = env.AUTH_ALLOW_REGISTRATION;
  const authAllowRegistration = typeof rawAuthRegistration === 'undefined'
    ? !isProduction
    : parseBoolean(rawAuthRegistration, !isProduction);
  const clientOrigins = splitList(env.CLIENT_ORIGINS, DEFAULT_CLIENT_ORIGINS);
  const databaseUrl = String(env.DATABASE_URL || '').trim();
  const port = parsePositiveInt(env.PORT, 3003);
  const aiRequestTimeoutMs = parsePositiveInt(env.AI_REQUEST_TIMEOUT_MS, 90000);

  const config = {
    nodeEnv,
    isProduction,
    port,
    clientOrigins,
    databaseProvider,
    databaseUrl,
    sqlitePath: path.resolve(env.SQLITE_PATH || LOCAL_SQLITE_PATH),
    sessionTtlHours: parsePositiveInt(env.SESSION_TTL_HOURS, 12),
    sessionRole: String(env.LOGIN_ROLE || 'Creator Access').trim() || 'Creator Access',
    authAllowRegistration,
    authLoginRateLimitMax: parsePositiveInt(env.AUTH_LOGIN_RATE_LIMIT_MAX, 5),
    authLoginRateLimitWindowMinutes: parsePositiveInt(env.AUTH_LOGIN_RATE_LIMIT_WINDOW_MINUTES, 15),
    ollamaBaseUrl: String(env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').trim() || 'http://127.0.0.1:11434',
    ollamaModel: String(env.OLLAMA_MODEL || 'llama3.2:3b').trim() || 'llama3.2:3b',
    ollamaHeavyModel: String(env.OLLAMA_HEAVY_MODEL || 'llama3.1:8b').trim() || 'llama3.1:8b',
    anthropicKey,
    anthropicModel: String(env.ANTHROPIC_MODEL || '').trim(),
    aiRequestTimeoutMs,
    aiProvider: resolveProvider(env.AI_PROVIDER, anthropicKey)
  };

  const errors = [];
  const warnings = [];

  if (!ALLOWED_DATABASE_PROVIDERS.has(config.databaseProvider)) {
    errors.push(`DATABASE_PROVIDER must be one of: ${Array.from(ALLOWED_DATABASE_PROVIDERS).join(', ')}`);
  }

  if (!config.clientOrigins.length) {
    errors.push('CLIENT_ORIGINS must include at least one allowed origin.');
  }

  if (config.databaseProvider === 'postgres' && !config.databaseUrl) {
    errors.push('DATABASE_URL is required when DATABASE_PROVIDER=postgres.');
  }

  if (String(env.AI_PROVIDER || '').trim().toLowerCase() === 'anthropic' && !anthropicKey) {
    errors.push('ANTHROPIC_API_KEY is required when AI_PROVIDER=anthropic.');
  }

  if (isProduction && authAllowRegistration) {
    warnings.push('AUTH_ALLOW_REGISTRATION is enabled in production. Disable open registration unless explicitly needed.');
  }

  if (isProduction && config.databaseProvider !== 'postgres') {
    warnings.push('Production deployments are recommended to use DATABASE_PROVIDER=postgres for durable auth, jobs, and retrieval state.');
  }

  if (isProduction && DEFAULT_CLIENT_ORIGINS.some((origin) => config.clientOrigins.includes(origin))) {
    warnings.push('CLIENT_ORIGINS still includes localhost values in production.');
  }

  return { ...config, errors, warnings };
}

function assertValidRuntimeConfig(config) {
  if (config.errors.length > 0) {
    const error = new Error(`Invalid runtime configuration:\n- ${config.errors.join('\n- ')}`);
    error.code = 'INVALID_RUNTIME_CONFIG';
    throw error;
  }

  return config;
}

module.exports = {
  loadRuntimeConfig,
  assertValidRuntimeConfig
};
