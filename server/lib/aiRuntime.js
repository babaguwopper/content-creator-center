const axios = require('axios');

const DEFAULT_ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001';
const DEFAULT_OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2:3b';
const DEFAULT_OLLAMA_HEAVY_MODEL = process.env.OLLAMA_HEAVY_MODEL || 'llama3.1:8b';
const DEFAULT_TIMEOUT_MS = Math.max(15000, Number(process.env.AI_REQUEST_TIMEOUT_MS || 90000));
const DEFAULT_OLLAMA_URL = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
const ANTHROPIC_API_URL = 'https://api.anthropic.com';

const ANTHROPIC_CURATED_MODELS = [
  {
    id: 'claude-opus-4-6',
    provider: 'anthropic',
    displayName: 'Claude Opus 4.6',
    source: 'docs',
    tier: 'flagship',
    description: 'Most intelligent Claude model for agents, coding, and complex reasoning.',
    contextWindow: '1M tokens',
    maxOutputTokens: 128000,
    supportsThinking: true,
    supportsVision: true,
    supportsStructuredOutputs: true,
    supportsCitations: true,
    latency: 'moderate'
  },
  {
    id: 'claude-sonnet-4-6',
    provider: 'anthropic',
    displayName: 'Claude Sonnet 4.6',
    source: 'docs',
    tier: 'balanced',
    description: 'Best balance of speed and intelligence for production assistants.',
    contextWindow: '1M tokens',
    maxOutputTokens: 64000,
    supportsThinking: true,
    supportsVision: true,
    supportsStructuredOutputs: true,
    supportsCitations: true,
    latency: 'fast'
  },
  {
    id: 'claude-haiku-4-5-20251001',
    provider: 'anthropic',
    displayName: 'Claude Haiku 4.5',
    source: 'docs',
    tier: 'fast',
    description: 'Fastest Claude option with near-frontier intelligence for lightweight flows.',
    contextWindow: '200k tokens',
    maxOutputTokens: 64000,
    supportsThinking: true,
    supportsVision: true,
    supportsStructuredOutputs: true,
    supportsCitations: true,
    latency: 'fastest'
  }
];

function dedupeModels(models = []) {
  const seen = new Set();
  return models.filter((model) => {
    if (!model?.id || seen.has(model.id)) {
      return false;
    }

    seen.add(model.id);
    return true;
  });
}

function buildOllamaFallbackModels({ model = DEFAULT_OLLAMA_MODEL, heavyModel = DEFAULT_OLLAMA_HEAVY_MODEL } = {}) {
  return dedupeModels([
    {
      id: model,
      provider: 'ollama',
      displayName: model,
      source: 'env-default',
      tier: 'light',
      description: 'Configured local default model.',
      installed: false
    },
    {
      id: heavyModel,
      provider: 'ollama',
      displayName: heavyModel,
      source: 'env-default',
      tier: 'heavy',
      description: 'Configured local heavy model.',
      installed: false
    }
  ]);
}

function formatOllamaModelDescription(entry = {}) {
  const family = entry.details?.family || entry.details?.families?.[0];
  const parameterSize = entry.details?.parameter_size;
  const quantization = entry.details?.quantization_level;
  const parts = [family, parameterSize, quantization].filter(Boolean);
  return parts.length > 0
    ? `Installed local model · ${parts.join(' · ')}`
    : 'Installed local Ollama model';
}

function normalizeOllamaModel(entry = {}) {
  return {
    id: entry.name,
    provider: 'ollama',
    displayName: entry.name,
    source: 'installed',
    family: entry.details?.family || entry.details?.families?.[0] || '',
    parameterSize: entry.details?.parameter_size || '',
    quantization: entry.details?.quantization_level || '',
    format: entry.details?.format || '',
    digest: entry.digest || '',
    sizeBytes: entry.size || 0,
    modifiedAt: entry.modified_at || '',
    installed: true,
    description: formatOllamaModelDescription(entry)
  };
}

function buildMissingModelError({ model, availableModels = [], baseUrl = DEFAULT_OLLAMA_URL }) {
  const availableList = availableModels.length > 0
    ? ` Available local models: ${availableModels.join(', ')}.`
    : ' No local Ollama models are currently installed.';

  const installCommand = `ollama pull ${model}`;

  return new Error(
    `Ollama model '${model}' is not installed or not available.${availableList} Start Ollama, then install it with '${installCommand}'. Base URL: ${baseUrl}.`
  );
}

function inferAnthropicTier(id = '') {
  if (id.includes('opus')) return 'flagship';
  if (id.includes('sonnet')) return 'balanced';
  if (id.includes('haiku')) return 'fast';
  return 'cloud';
}

function findCuratedAnthropicModel(id = '') {
  return ANTHROPIC_CURATED_MODELS.find(model => model.id === id) || null;
}

function normalizeAnthropicModel(entry = {}) {
  const curated = findCuratedAnthropicModel(entry.id);

  return {
    id: entry.id,
    provider: 'anthropic',
    displayName: entry.display_name || curated?.displayName || entry.id,
    source: 'models-api',
    tier: inferAnthropicTier(entry.id),
    description: curated?.description || 'Claude cloud model discovered via Anthropic Models API.',
    createdAt: entry.created_at || '',
    maxInputTokens: entry.max_input_tokens || null,
    maxOutputTokens: entry.max_tokens || curated?.maxOutputTokens || null,
    supportsThinking: Boolean(entry.capabilities?.thinking?.supported),
    supportsVision: Boolean(entry.capabilities?.image_input?.supported),
    supportsStructuredOutputs: Boolean(entry.capabilities?.structured_outputs?.supported),
    supportsCitations: Boolean(entry.capabilities?.citations?.supported),
    supportsBatch: Boolean(entry.capabilities?.batch?.supported),
    latency: curated?.latency || (entry.id.includes('haiku') ? 'fastest' : entry.id.includes('sonnet') ? 'fast' : 'moderate')
  };
}

async function listOllamaModels({ baseUrl = DEFAULT_OLLAMA_URL, model = DEFAULT_OLLAMA_MODEL, heavyModel = DEFAULT_OLLAMA_HEAVY_MODEL } = {}) {
  const fallbackModels = buildOllamaFallbackModels({ model, heavyModel });

  try {
    const response = await axios.get(`${baseUrl}/api/tags`, { timeout: 2000 });
    const models = Array.isArray(response.data?.models)
      ? response.data.models.map(normalizeOllamaModel)
      : [];

    return {
      provider: 'ollama',
      reachable: true,
      models: models.length > 0 ? models : fallbackModels
    };
  } catch (error) {
    return {
      provider: 'ollama',
      reachable: false,
      models: fallbackModels,
      error: error.message
    };
  }
}

async function listAnthropicModels({ anthropicKey }) {
  if (!isConfiguredSecret(anthropicKey, ['your_anthropic', 'placeholder'])) {
    return {
      provider: 'anthropic',
      reachable: false,
      configured: false,
      models: []
    };
  }

  try {
    const response = await axios.get(`${ANTHROPIC_API_URL}/v1/models`, {
      timeout: DEFAULT_TIMEOUT_MS,
      headers: {
        'x-api-key': anthropicKey,
        'anthropic-version': '2023-06-01'
      }
    });

    const models = Array.isArray(response.data?.data)
      ? dedupeModels(response.data.data.map(normalizeAnthropicModel))
      : [];

    return {
      provider: 'anthropic',
      reachable: true,
      configured: true,
      models: models.length > 0 ? models : ANTHROPIC_CURATED_MODELS
    };
  } catch (error) {
    return {
      provider: 'anthropic',
      reachable: false,
      configured: true,
      models: ANTHROPIC_CURATED_MODELS.map(model => ({ ...model, source: 'docs-fallback' })),
      error: error.message
    };
  }
}

function isConfiguredSecret(value = '', placeholderSnippets = []) {
  const normalized = String(value || '').trim();
  if (!normalized) {
    return false;
  }

  return !placeholderSnippets.some(snippet => normalized.toLowerCase().includes(snippet.toLowerCase()));
}

function resolveProvider(explicitProvider, anthropicKey) {
  const candidate = String(explicitProvider || process.env.AI_PROVIDER || '').trim().toLowerCase();
  if (candidate === 'anthropic') {
    return 'anthropic';
  }
  if (candidate === 'ollama') {
    return 'ollama';
  }

  if (isConfiguredSecret(anthropicKey, ['your_anthropic', 'placeholder'])) {
    return 'anthropic';
  }

  return 'ollama';
}

async function getOllamaStatus({ baseUrl = DEFAULT_OLLAMA_URL, model = DEFAULT_OLLAMA_MODEL, heavyModel = DEFAULT_OLLAMA_HEAVY_MODEL }) {
  const catalog = await listOllamaModels({ baseUrl, model, heavyModel });
  const availableModels = catalog.models.map(entry => entry.id);

  return {
    provider: 'ollama',
    mode: 'offline-local',
    modelConfigured: availableModels.includes(model) || availableModels.includes(heavyModel) || availableModels.length > 0,
    reachable: catalog.reachable,
    model,
    heavyModel,
    availableModels,
    error: catalog.error
  };
}

async function getAnthropicStatus({ anthropicKey }) {
  const configured = isConfiguredSecret(anthropicKey, ['your_anthropic', 'placeholder']);
  const catalog = await listAnthropicModels({ anthropicKey });

  return {
    provider: 'anthropic',
    mode: 'cloud',
    modelConfigured: configured,
    reachable: catalog.reachable,
    model: DEFAULT_ANTHROPIC_MODEL,
    heavyModel: 'claude-opus-4-6',
    availableModels: catalog.models.map(entry => entry.id),
    error: catalog.error
  };
}

async function getAiModelCatalog({ anthropicKey, ollamaBaseUrl, ollamaModel, ollamaHeavyModel } = {}) {
  const [ollamaCatalog, anthropicCatalog] = await Promise.all([
    listOllamaModels({
      baseUrl: ollamaBaseUrl || DEFAULT_OLLAMA_URL,
      model: ollamaModel || DEFAULT_OLLAMA_MODEL,
      heavyModel: ollamaHeavyModel || DEFAULT_OLLAMA_HEAVY_MODEL
    }),
    listAnthropicModels({ anthropicKey })
  ]);

  const providers = [
    {
      id: 'ollama',
      label: 'Ollama',
      mode: 'offline-local',
      enabled: true,
      reachable: ollamaCatalog.reachable,
      modelCount: ollamaCatalog.models.length,
      defaultModel: ollamaModel || DEFAULT_OLLAMA_MODEL,
      heavyModel: ollamaHeavyModel || DEFAULT_OLLAMA_HEAVY_MODEL,
      error: ollamaCatalog.error
    },
    {
      id: 'anthropic',
      label: 'Anthropic',
      mode: 'cloud',
      enabled: anthropicCatalog.configured,
      reachable: anthropicCatalog.reachable,
      modelCount: anthropicCatalog.models.length,
      defaultModel: DEFAULT_ANTHROPIC_MODEL,
      heavyModel: 'claude-opus-4-6',
      error: anthropicCatalog.error
    }
  ];

  return {
    systemProvider: resolveProvider(undefined, anthropicKey),
    providers,
    models: dedupeModels([
      ...ollamaCatalog.models,
      ...anthropicCatalog.models
    ]),
    defaults: {
      ollama: {
        light: ollamaModel || DEFAULT_OLLAMA_MODEL,
        heavy: ollamaHeavyModel || DEFAULT_OLLAMA_HEAVY_MODEL
      },
      anthropic: {
        default: DEFAULT_ANTHROPIC_MODEL,
        heavy: 'claude-opus-4-6'
      }
    }
  };
}

async function getAiRuntimeStatus({ provider, anthropicKey, ollamaBaseUrl, ollamaModel, ollamaHeavyModel }) {
  if (provider === 'anthropic') {
    return getAnthropicStatus({ anthropicKey });
  }

  return getOllamaStatus({
    baseUrl: ollamaBaseUrl || DEFAULT_OLLAMA_URL,
    model: ollamaModel || DEFAULT_OLLAMA_MODEL,
    heavyModel: ollamaHeavyModel || DEFAULT_OLLAMA_HEAVY_MODEL
  });
}

async function generateWithAnthropic({ anthropicKey, prompt, system, model = DEFAULT_ANTHROPIC_MODEL }) {
  if (!isConfiguredSecret(anthropicKey, ['your_anthropic', 'placeholder'])) {
    throw new Error('ANTHROPIC_API_KEY is not set');
  }

  const response = await axios.post(
    'https://api.anthropic.com/v1/messages',
    {
      model,
      system,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1200,
      temperature: 0.7
    },
    {
      timeout: DEFAULT_TIMEOUT_MS,
      headers: {
        'x-api-key': anthropicKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json'
      }
    }
  );

  return {
    output: response.data?.content?.[0]?.text || '',
    provider: 'anthropic',
    model
  };
}

async function generateWithOllama({ prompt, system, model = DEFAULT_OLLAMA_MODEL, baseUrl = DEFAULT_OLLAMA_URL }) {
  try {
    const response = await axios.post(
      `${baseUrl}/api/chat`,
      {
        model,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt }
        ],
        stream: false,
        options: {
          temperature: 0.7
        }
      },
      {
        timeout: DEFAULT_TIMEOUT_MS,
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    return {
      output: response.data?.message?.content || response.data?.response || '',
      thinking: response.data?.message?.thinking || response.data?.thinking || '',
      provider: 'ollama',
      model: response.data?.model || model
    };
  } catch (error) {
    const message = String(
      error?.response?.data?.error
      || error?.response?.data?.message
      || error?.message
      || ''
    );

    if (/model.+not found/i.test(message) || /pull model/i.test(message)) {
      const catalog = await listOllamaModels({ baseUrl, model, heavyModel: model });
      throw buildMissingModelError({
        model,
        availableModels: catalog.models.map(entry => entry.id),
        baseUrl
      });
    }

    throw error;
  }
}

async function generateAiResponse({
  provider,
  anthropicKey,
  ollamaBaseUrl,
  ollamaModel,
  ollamaHeavyModel,
  prompt,
  system,
  runtimeProfile = 'light',
  requestedProvider,
  requestedModel
}) {
  const normalizedProvider = resolveProvider(requestedProvider || provider, anthropicKey);

  if (normalizedProvider === 'anthropic') {
    return generateWithAnthropic({
      anthropicKey,
      prompt,
      system,
      model: requestedModel || DEFAULT_ANTHROPIC_MODEL
    });
  }

  const resolvedModel = requestedModel || (runtimeProfile === 'heavy'
    ? (ollamaHeavyModel || DEFAULT_OLLAMA_HEAVY_MODEL)
    : (ollamaModel || DEFAULT_OLLAMA_MODEL));

  return generateWithOllama({
    prompt,
    system,
    model: resolvedModel,
    baseUrl: ollamaBaseUrl || DEFAULT_OLLAMA_URL
  });
}

module.exports = {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_OLLAMA_MODEL,
  DEFAULT_OLLAMA_HEAVY_MODEL,
  DEFAULT_OLLAMA_URL,
  DEFAULT_TIMEOUT_MS,
  generateAiResponse,
  getAiModelCatalog,
  getAiRuntimeStatus,
  isConfiguredSecret,
  resolveProvider
};
