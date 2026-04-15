const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');

const TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.json',
  '.csv',
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.html',
  '.css',
  '.xml',
  '.yml',
  '.yaml'
]);

const MAX_REFERENCE_TEXT_LENGTH = 12000;

const normalizeWhitespace = (value = '') => value.replace(/\s+/g, ' ').trim();

const toChecksum = (value) => crypto.createHash('sha256').update(value).digest('hex');

const isLikelyTextFile = (filePath, mimeType = '') => {
  const ext = path.extname(filePath).toLowerCase();
  return mimeType.startsWith('text/')
    || /json|xml|javascript|typescript|markdown/i.test(mimeType)
    || TEXT_EXTENSIONS.has(ext);
};

async function checksumFile(filePath) {
  const buffer = await fs.readFile(filePath);
  return toChecksum(buffer);
}

async function extractReferenceText(filePath, mimeType = '') {
  if (!isLikelyTextFile(filePath, mimeType)) {
    return '';
  }

  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return normalizeWhitespace(raw).slice(0, MAX_REFERENCE_TEXT_LENGTH);
  } catch {
    return '';
  }
}

function buildDocumentSummary({ providedSummary, title, referenceText, fileName, sourceKind }) {
  if (typeof providedSummary === 'string' && providedSummary.trim()) {
    return providedSummary.trim();
  }

  if (referenceText) {
    const firstSentence = referenceText.split(/(?<=[.!?])\s+/)[0] || referenceText;
    return firstSentence.slice(0, 280);
  }

  const label = fileName || title || 'reference document';
  if (sourceKind === 'url') {
    return `Tracked external reference: ${label}.`;
  }

  return `Indexed uploaded reference: ${label}.`;
}

function normalizeTrustLevel(value = 'medium') {
  const candidate = String(value || '').trim().toLowerCase();
  return ['low', 'medium', 'high'].includes(candidate) ? candidate : 'medium';
}

function sanitizeReferenceUrl(input = '') {
  try {
    const url = new URL(input);
    if (!['http:', 'https:'].includes(url.protocol)) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

function buildReferenceContext({ documents = [], connections = [] }) {
  const citations = [];
  const sections = [];
  const generatedAt = new Date().toISOString();

  if (documents.length > 0) {
    const lines = documents.map((document, index) => {
      const label = `D${index + 1}`;
      citations.push({
        type: 'document',
        id: document.id,
        label,
        title: document.title,
        category: document.category,
        trustLevel: document.trustLevel || 'medium',
        pathOrUrl: document.pathOrUrl,
        timestamp: generatedAt
      });

      const detailLines = [
        `[${label}] ${document.title} (${document.category || 'reference'}, trust: ${document.trustLevel || 'medium'})`,
        `Summary: ${document.summary || 'No summary provided.'}`
      ];

      if (document.referenceText) {
        detailLines.push(`Indexed excerpt: ${document.referenceText.slice(0, 800)}`);
      }

      if (document.pathOrUrl) {
        detailLines.push(`Source: ${document.pathOrUrl}`);
      }

      return detailLines.join('\n');
    });

    sections.push(`Internal references:\n${lines.join('\n\n')}`);
  }

  if (connections.length > 0) {
    const lines = connections.map((connection, index) => {
      const label = `C${index + 1}`;
      citations.push({
        type: 'connection',
        id: connection.id,
        label,
        title: connection.name,
        connectionType: connection.type,
        permissionLevel: connection.permissionLevel || 'read',
        endpoint: connection.endpoint || '',
        timestamp: generatedAt
      });

      const detailLines = [
        `[${label}] ${connection.name} (${connection.type || 'connection'})`,
        `Permission: ${connection.permissionLevel || 'read'}`,
        `Status: ${connection.status || 'planned'}`
      ];

      if (connection.purpose) {
        detailLines.push(`Purpose: ${connection.purpose}`);
      }

      if (connection.notes) {
        detailLines.push(`Notes: ${connection.notes.slice(0, 400)}`);
      }

      if (connection.endpoint) {
        detailLines.push(`Endpoint: ${connection.endpoint}`);
      }

      return detailLines.join('\n');
    });

    sections.push(`Connected systems:\n${lines.join('\n\n')}`);
  }

  return {
    hasReferences: sections.length > 0,
    referenceBlock: sections.join('\n\n'),
    citations
  };
}

module.exports = {
  buildDocumentSummary,
  buildReferenceContext,
  checksumFile,
  extractReferenceText,
  normalizeTrustLevel,
  sanitizeReferenceUrl,
  toChecksum
};
