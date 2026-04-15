const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const appModulePath = path.join(projectRoot, 'server', 'app.js');
const aiRuntimeModulePath = path.join(projectRoot, 'server', 'lib', 'aiRuntime.js');

async function bootServer(t, envOverrides = {}) {
  const sqlitePath = path.join(os.tmpdir(), `content-creator-center-test-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`);
  const appliedEnv = {
    PORT: '0',
    CLIENT_ORIGINS: 'http://localhost:3002,http://localhost:3003',
    DATABASE_PROVIDER: 'sqlite',
    SQLITE_PATH: sqlitePath,
    AUTH_ALLOW_REGISTRATION: 'true',
    SESSION_TTL_HOURS: '12',
    LOGIN_ROLE: 'Creator Access',
    AI_PROVIDER: 'ollama',
    OLLAMA_BASE_URL: 'http://127.0.0.1:11434',
    OLLAMA_MODEL: 'llama3.2:3b',
    OLLAMA_HEAVY_MODEL: 'llama3.1:8b',
    ...envOverrides
  };

  const previousEnv = {};
  for (const [key, value] of Object.entries(appliedEnv)) {
    previousEnv[key] = process.env[key];
    process.env[key] = value;
  }

  delete require.cache[require.resolve(appModulePath)];
  delete require.cache[require.resolve(aiRuntimeModulePath)];

  const { startServer } = require(appModulePath);
  const runtime = await startServer();
  const port = runtime.server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await new Promise((resolve) => runtime.server.close(resolve));
    await fs.unlink(sqlitePath).catch(() => {});
    delete require.cache[require.resolve(appModulePath)];
    delete require.cache[require.resolve(aiRuntimeModulePath)];

    for (const [key, value] of Object.entries(previousEnv)) {
      if (typeof value === 'undefined') {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  return { ...runtime, baseUrl, sqlitePath };
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  const text = await response.text();
  const json = text ? JSON.parse(text) : null;
  return { response, json };
}

async function requestMultipart(url, formData, options = {}) {
  const response = await fetch(url, {
    method: 'POST',
    ...options,
    body: formData,
    headers: {
      ...(options.headers || {})
    }
  });

  const text = await response.text();
  const json = text ? JSON.parse(text) : null;
  return { response, json };
}

test('local bootstrap, registration, login, and protected CRUD work end-to-end', async (t) => {
  const { baseUrl } = await bootServer(t);

  const health = await requestJson(`${baseUrl}/healthz`, { method: 'GET', headers: {} });
  assert.equal(health.response.status, 200);
  assert.equal(health.json.status, 'ok');

  const bootstrap = await requestJson(`${baseUrl}/api/auth/bootstrap-status`, { method: 'GET', headers: {} });
  assert.equal(bootstrap.response.status, 200);
  assert.equal(bootstrap.json.requiresSetup, true);
  assert.equal(bootstrap.json.registrationEnabled, true);

  const registration = await requestJson(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    body: JSON.stringify({
      email: 'owner@local.dev',
      displayName: 'Local Owner',
      password: 'localpass123'
    })
  });

  assert.equal(registration.response.status, 201);
  assert.ok(registration.json.token);
  assert.equal(registration.json.user.email, 'owner@local.dev');
  assert.ok(registration.json.session?.id);

  const login = await requestJson(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    body: JSON.stringify({
      email: 'owner@local.dev',
      password: 'localpass123'
    })
  });

  assert.equal(login.response.status, 200);
  assert.ok(login.json.token);
  assert.ok(login.json.session?.id);
  const authHeader = { Authorization: `Bearer ${login.json.token}` };

  const systemStatus = await requestJson(`${baseUrl}/api/system/status`, {
    method: 'GET',
    headers: authHeader
  });

  assert.equal(systemStatus.response.status, 200);
  assert.equal(systemStatus.json.storage.engine, 'sqlite');
  assert.equal(systemStatus.json.ai.provider, 'ollama');

  const settings = await requestJson(`${baseUrl}/api/settings`, {
    method: 'GET',
    headers: authHeader
  });

  assert.equal(settings.response.status, 200);
  assert.equal(settings.json.settings.defaultStartPage, 'dashboard');
  assert.equal(settings.json.settings.defaultAiContext, 'music');

  const updatedSettings = await requestJson(`${baseUrl}/api/settings`, {
    method: 'PUT',
    headers: authHeader,
    body: JSON.stringify({
      defaultStartPage: 'ai',
      defaultAiContext: 'ideas',
      preferredAiProvider: 'ollama',
      preferredModelId: 'llama3.1:8b',
      showAdvancedAiDiagnostics: false
    })
  });

  assert.equal(updatedSettings.response.status, 200);
  assert.equal(updatedSettings.json.settings.defaultStartPage, 'ai');
  assert.equal(updatedSettings.json.settings.defaultAiContext, 'ideas');
  assert.equal(updatedSettings.json.settings.preferredModelId, 'llama3.1:8b');
  assert.equal(updatedSettings.json.settings.showAdvancedAiDiagnostics, false);

  const profile = await requestJson(`${baseUrl}/api/profile`, {
    method: 'PUT',
    headers: authHeader,
    body: JSON.stringify({
      displayName: 'Local Architect',
      email: 'architect@local.dev',
      currentPassword: 'localpass123',
      newPassword: 'newlocalpass123'
    })
  });

  assert.equal(profile.response.status, 200);
  assert.equal(profile.json.user.displayName, 'Local Architect');
  assert.equal(profile.json.user.email, 'architect@local.dev');

  const relogin = await requestJson(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    body: JSON.stringify({
      email: 'architect@local.dev',
      password: 'newlocalpass123'
    })
  });

  assert.equal(relogin.response.status, 200);
  assert.ok(relogin.json.token);
  assert.ok(relogin.json.session?.id);

  const refreshedAuthHeader = { Authorization: `Bearer ${relogin.json.token}` };

  const sessionInfo = await requestJson(`${baseUrl}/api/auth/session`, {
    method: 'GET',
    headers: refreshedAuthHeader
  });

  assert.equal(sessionInfo.response.status, 200);
  assert.equal(sessionInfo.json.session.id, relogin.json.session.id);

  const sessionsBeforeRevoke = await requestJson(`${baseUrl}/api/auth/sessions`, {
    method: 'GET',
    headers: refreshedAuthHeader
  });

  assert.equal(sessionsBeforeRevoke.response.status, 200);
  assert.equal(sessionsBeforeRevoke.json.currentSessionId, relogin.json.session.id);
  assert.ok(sessionsBeforeRevoke.json.sessions.length >= 3);

  const revokeOlderSession = await requestJson(`${baseUrl}/api/auth/sessions/${login.json.session.id}`, {
    method: 'DELETE',
    headers: refreshedAuthHeader
  });

  assert.equal(revokeOlderSession.response.status, 200);
  assert.equal(revokeOlderSession.json.revokedCurrentSession, false);

  const sessionsAfterRevoke = await requestJson(`${baseUrl}/api/auth/sessions`, {
    method: 'GET',
    headers: refreshedAuthHeader
  });

  assert.equal(sessionsAfterRevoke.response.status, 200);
  assert.equal(sessionsAfterRevoke.json.sessions.some((session) => session.id === login.json.session.id), false);

  const modelCatalog = await requestJson(`${baseUrl}/api/ai/models`, {
    method: 'GET',
    headers: refreshedAuthHeader
  });

  assert.equal(modelCatalog.response.status, 200);
  assert.equal(modelCatalog.json.systemProvider, 'ollama');
  assert.ok(Array.isArray(modelCatalog.json.providers));
  assert.ok(Array.isArray(modelCatalog.json.models));
  assert.equal(modelCatalog.json.currentSelection.provider, 'ollama');
  assert.equal(modelCatalog.json.currentSelection.modelId, 'llama3.1:8b');

  const createProject = await requestJson(`${baseUrl}/api/projects`, {
    method: 'POST',
    headers: refreshedAuthHeader,
    body: JSON.stringify({ title: 'Offline Jam Session', genre: 'Ambient' })
  });

  assert.equal(createProject.response.status, 201);
  assert.equal(createProject.json.project.title, 'Offline Jam Session');

  const uploadForm = new FormData();
  uploadForm.append('title', 'Offline Jam Master');
  uploadForm.append('assetType', 'master');
  uploadForm.append('status', 'final');
  uploadForm.append('projectId', createProject.json.project.id);
  uploadForm.append('versionNumber', '2');
  uploadForm.append('tags', 'master,release-ready');
  uploadForm.append('notes', 'Print-ready master export');
  uploadForm.append('file', new Blob(['master-audio-placeholder'], { type: 'text/plain' }), 'offline-jam-master.txt');

  const uploadedAsset = await requestMultipart(`${baseUrl}/api/media-assets/upload`, uploadForm, {
    headers: refreshedAuthHeader
  });

  assert.equal(uploadedAsset.response.status, 201);
  assert.equal(uploadedAsset.json.asset.assetType, 'master');
  assert.equal(uploadedAsset.json.asset.status, 'final');
  assert.equal(uploadedAsset.json.asset.versionNumber, 2);
  assert.equal(uploadedAsset.json.asset.versionCount, 1);

  const listedAssets = await requestJson(`${baseUrl}/api/media-assets`, {
    method: 'GET',
    headers: refreshedAuthHeader
  });

  assert.equal(listedAssets.response.status, 200);
  assert.equal(listedAssets.json.assets.length, 1);
  assert.equal(listedAssets.json.assets[0].projectId, createProject.json.project.id);
  assert.equal(listedAssets.json.assets[0].versionCount, 1);

  const secondVersionForm = new FormData();
  secondVersionForm.append('assetId', uploadedAsset.json.asset.id);
  secondVersionForm.append('title', 'Offline Jam Master');
  secondVersionForm.append('projectId', createProject.json.project.id);
  secondVersionForm.append('assetType', 'master');
  secondVersionForm.append('status', 'review');
  secondVersionForm.append('versionNumber', '3');
  secondVersionForm.append('tags', 'master,review-pass');
  secondVersionForm.append('notes', 'Updated limiting and stereo width');
  secondVersionForm.append('file', new Blob(['master-audio-placeholder-v3'], { type: 'text/plain' }), 'offline-jam-master-v3.txt');

  const uploadedVersion = await requestMultipart(`${baseUrl}/api/media-assets/upload`, secondVersionForm, {
    headers: refreshedAuthHeader
  });

  assert.equal(uploadedVersion.response.status, 201);
  assert.equal(uploadedVersion.json.asset.id, uploadedAsset.json.asset.id);
  assert.equal(uploadedVersion.json.asset.versionNumber, 3);
  assert.equal(uploadedVersion.json.asset.versionCount, 2);
  assert.equal(uploadedVersion.json.asset.versions[0].versionNumber, 3);
  assert.equal(uploadedVersion.json.asset.versions[1].versionNumber, 2);

  const updatedAsset = await requestJson(`${baseUrl}/api/media-assets/${uploadedAsset.json.asset.id}`, {
    method: 'PUT',
    headers: refreshedAuthHeader,
    body: JSON.stringify({ status: 'approved', tags: ['master', 'approved'] })
  });

  assert.equal(updatedAsset.response.status, 200);
  assert.equal(updatedAsset.json.asset.status, 'approved');
  assert.deepEqual(updatedAsset.json.asset.tags, ['master', 'approved']);
  assert.equal(updatedAsset.json.asset.versionCount, 2);
  assert.equal(updatedAsset.json.asset.versions[0].status, 'approved');
  assert.deepEqual(updatedAsset.json.asset.versions[0].tags, ['master', 'approved']);

  const listedAfterVersioning = await requestJson(`${baseUrl}/api/media-assets`, {
    method: 'GET',
    headers: refreshedAuthHeader
  });

  assert.equal(listedAfterVersioning.response.status, 200);
  assert.equal(listedAfterVersioning.json.assets.length, 1);
  assert.equal(listedAfterVersioning.json.assets[0].versionCount, 2);
  assert.equal(listedAfterVersioning.json.assets[0].versions[0].versionNumber, 3);

  const overview = await requestJson(`${baseUrl}/api/overview`, {
    method: 'GET',
    headers: refreshedAuthHeader
  });

  assert.equal(overview.response.status, 200);
  assert.equal(overview.json.counts.projects, 1);
  assert.equal(overview.json.counts.assets, 1);

  const createdBrandAsset = await requestJson(`${baseUrl}/api/brand`, {
    method: 'POST',
    headers: refreshedAuthHeader,
    body: JSON.stringify({
      name: 'Primary Purple',
      type: 'color',
      value: '#7c3aed',
      description: 'Core accent color'
    })
  });

  assert.equal(createdBrandAsset.response.status, 201);
  assert.equal(createdBrandAsset.json.asset.type, 'color');

  const updatedBrandAsset = await requestJson(`${baseUrl}/api/brand/${createdBrandAsset.json.asset.id}`, {
    method: 'PUT',
    headers: refreshedAuthHeader,
    body: JSON.stringify({
      value: '#6d28d9',
      description: 'Updated accent color token'
    })
  });

  assert.equal(updatedBrandAsset.response.status, 200);
  assert.equal(updatedBrandAsset.json.asset.value, '#6d28d9');
  assert.equal(updatedBrandAsset.json.asset.description, 'Updated accent color token');

  const logout = await requestJson(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: refreshedAuthHeader,
    body: JSON.stringify({})
  });

  assert.equal(logout.response.status, 200);
});

test('login rate limiting rejects repeated failed attempts', async (t) => {
  const { baseUrl } = await bootServer(t, {
    AUTH_LOGIN_RATE_LIMIT_MAX: '2',
    AUTH_LOGIN_RATE_LIMIT_WINDOW_MINUTES: '15'
  });

  const registration = await requestJson(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    body: JSON.stringify({
      email: 'rate-limit@local.dev',
      displayName: 'Rate Limit',
      password: 'localpass123'
    })
  });

  assert.equal(registration.response.status, 201);

  const firstFailure = await requestJson(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    body: JSON.stringify({
      email: 'rate-limit@local.dev',
      password: 'wrong-password'
    })
  });

  const secondFailure = await requestJson(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    body: JSON.stringify({
      email: 'rate-limit@local.dev',
      password: 'still-wrong'
    })
  });

  const throttled = await requestJson(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    body: JSON.stringify({
      email: 'rate-limit@local.dev',
      password: 'wrong-again'
    })
  });

  assert.equal(firstFailure.response.status, 401);
  assert.equal(secondFailure.response.status, 401);
  assert.equal(throttled.response.status, 429);
  assert.equal(throttled.json.error, 'Too many sign-in attempts. Please wait and try again.');
});
