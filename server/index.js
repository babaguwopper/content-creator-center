const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const axios = require('axios');
require('dotenv').config();

const app = express();
app.use(helmet());
app.use(express.json({ limit: '50mb' }));

const corsOptions = {
  origin: ['http://localhost:3002', 'http://localhost:3003'],
  optionsSuccessStatus: 200
};
app.use(cors(corsOptions));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { error: 'Too many requests, please try again later.' }
});
app.use('/api/', limiter);

const anthropicKey = process.env.ANTHROPIC_API_KEY;
const apiToken = process.env.API_TOKEN;

// Auth middleware
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  if (authHeader.substring(7) !== apiToken) {
    return res.status(403).json({ error: 'Invalid token' });
  }
  next();
};

// File upload config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '..', 'uploads');
    const fs = require('fs');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /\.(mp3|wav|flac|ogg|aac|mp4|mov|avi|png|jpg|jpeg|gif|svg|webp|pdf)$/i;
    if (allowed.test(path.extname(file.originalname))) {
      cb(null, true);
    } else {
      cb(new Error('File type not supported'));
    }
  }
});

// --- In-memory stores ---
const projects = [];
const brandAssets = [];
const contentCalendar = [];

// ==================== AI CREATIVE ASSISTANT ====================

app.post('/api/ai/generate', async (req, res) => {
  const { prompt, context = 'music' } = req.body;
  if (!anthropicKey) {
    return res.status(400).json({ error: 'ANTHROPIC_API_KEY is not set' });
  }

  const systemPrompts = {
    music: 'You are a music production and songwriting assistant. Help with lyrics, melodies, arrangement ideas, genre suggestions, and production tips.',
    branding: 'You are a branding and visual identity expert. Help with brand names, taglines, color palettes, logo concepts, and brand voice guidelines.',
    social: 'You are a social media content strategist for musicians and creators. Help with post captions, hashtags, content calendars, and engagement strategies.',
    marketing: 'You are a music marketing expert. Help with release strategies, playlist pitching, press kits, and audience growth tactics.'
  };

  try {
    const response = await axios.post(
      'https://api.anthropic.com/v1/messages',
      {
        model: 'claude-haiku-4-5-20251001',
        system: systemPrompts[context] || systemPrompts.music,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 1000,
        temperature: 0.7
      },
      {
        headers: {
          'x-api-key': anthropicKey,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json'
        }
      }
    );

    return res.json({
      success: true,
      context,
      output: response.data?.content?.[0]?.text || ''
    });
  } catch (error) {
    console.error('AI generate error:', error?.response?.data || error.message);
    return res.status(500).json({ error: error?.response?.data || error.message });
  }
});

// ==================== MUSIC PROJECTS ====================

app.get('/api/projects', (req, res) => {
  res.json({ success: true, projects });
});

app.post('/api/projects', (req, res) => {
  const { title, genre, bpm, key, mood, notes } = req.body;
  if (!title) return res.status(400).json({ error: 'title is required' });

  const project = {
    id: uuidv4(),
    title,
    genre: genre || '',
    bpm: bpm || null,
    key: key || '',
    mood: mood || '',
    notes: notes || '',
    status: 'idea',
    assets: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  projects.push(project);
  res.status(201).json({ success: true, project });
});

app.put('/api/projects/:id', (req, res) => {
  const project = projects.find(p => p.id === req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const { title, genre, bpm, key, mood, notes, status } = req.body;
  if (title !== undefined) project.title = title;
  if (genre !== undefined) project.genre = genre;
  if (bpm !== undefined) project.bpm = bpm;
  if (key !== undefined) project.key = key;
  if (mood !== undefined) project.mood = mood;
  if (notes !== undefined) project.notes = notes;
  if (status !== undefined) project.status = status;
  project.updatedAt = new Date().toISOString();

  res.json({ success: true, project });
});

app.delete('/api/projects/:id', (req, res) => {
  const idx = projects.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Project not found' });
  projects.splice(idx, 1);
  res.json({ success: true, deleted: req.params.id });
});

// ==================== BRAND ASSETS ====================

app.get('/api/brand', (req, res) => {
  res.json({ success: true, assets: brandAssets });
});

app.post('/api/brand', (req, res) => {
  const { name, type, value, description } = req.body;
  if (!name || !type) return res.status(400).json({ error: 'name and type are required' });

  const asset = {
    id: uuidv4(),
    name,
    type, // color, font, logo, tagline, voice-guideline
    value: value || '',
    description: description || '',
    createdAt: new Date().toISOString()
  };
  brandAssets.push(asset);
  res.status(201).json({ success: true, asset });
});

app.delete('/api/brand/:id', (req, res) => {
  const idx = brandAssets.findIndex(a => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Asset not found' });
  brandAssets.splice(idx, 1);
  res.json({ success: true, deleted: req.params.id });
});

// ==================== CONTENT CALENDAR ====================

app.get('/api/calendar', (req, res) => {
  res.json({ success: true, events: contentCalendar });
});

app.post('/api/calendar', (req, res) => {
  const { title, date, platform, contentType, description, projectId } = req.body;
  if (!title || !date) return res.status(400).json({ error: 'title and date are required' });

  const event = {
    id: uuidv4(),
    title,
    date,
    platform: platform || '',
    contentType: contentType || '',
    description: description || '',
    projectId: projectId || null,
    status: 'planned',
    createdAt: new Date().toISOString()
  };
  contentCalendar.push(event);
  res.status(201).json({ success: true, event });
});

app.put('/api/calendar/:id', (req, res) => {
  const event = contentCalendar.find(e => e.id === req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  const { title, date, platform, contentType, description, status } = req.body;
  if (title !== undefined) event.title = title;
  if (date !== undefined) event.date = date;
  if (platform !== undefined) event.platform = platform;
  if (contentType !== undefined) event.contentType = contentType;
  if (description !== undefined) event.description = description;
  if (status !== undefined) event.status = status;

  res.json({ success: true, event });
});

app.delete('/api/calendar/:id', (req, res) => {
  const idx = contentCalendar.findIndex(e => e.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Event not found' });
  contentCalendar.splice(idx, 1);
  res.json({ success: true, deleted: req.params.id });
});

// ==================== FILE UPLOAD ====================

app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const { projectId, assetType } = req.body;
  const fileInfo = {
    id: uuidv4(),
    originalName: req.file.originalname,
    filename: req.file.filename,
    size: req.file.size,
    mimetype: req.file.mimetype,
    assetType: assetType || 'general',
    projectId: projectId || null,
    uploadedAt: new Date().toISOString()
  };

  if (projectId) {
    const project = projects.find(p => p.id === projectId);
    if (project) project.assets.push(fileInfo);
  }

  res.status(201).json({ success: true, file: fileInfo });
});

// ==================== API GUIDE ====================

app.get('/api', (req, res) => {
  res.json({
    name: 'Content Creator Center API',
    version: '0.1.0',
    endpoints: {
      ai: 'POST /api/ai/generate — AI creative assistant (contexts: music, branding, social, marketing)',
      projects: 'GET/POST /api/projects, PUT/DELETE /api/projects/:id',
      brand: 'GET/POST /api/brand, DELETE /api/brand/:id',
      calendar: 'GET/POST /api/calendar, PUT/DELETE /api/calendar/:id',
      upload: 'POST /api/upload (multipart/form-data)'
    }
  });
});

app.use(express.static(path.join(__dirname, '..', 'dist')));

const port = process.env.PORT || 3003;
app.listen(port, () => {
  console.log(`Content Creator Center running on http://localhost:${port}`);
});
