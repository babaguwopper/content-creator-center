import React, { useState } from 'react';
import axios from 'axios';

const API = 'http://localhost:3003';

const CONTEXTS = [
  { value: 'music', label: 'Music Production', desc: 'Lyrics, melodies, arrangement, production tips' },
  { value: 'branding', label: 'Branding', desc: 'Names, taglines, color palettes, brand voice' },
  { value: 'social', label: 'Social Media', desc: 'Captions, hashtags, content strategies' },
  { value: 'marketing', label: 'Marketing', desc: 'Release strategy, playlist pitching, press kits' }
];

const QUICK_PROMPTS = {
  music: [
    'Write a hook for a trap beat about ambition',
    'Suggest a chord progression for a chill lo-fi track in C minor',
    'Give me 5 song title ideas for an R&B EP about growth'
  ],
  branding: [
    'Create a color palette for an underground hip-hop artist',
    'Write brand voice guidelines for a genre-blending producer',
    'Suggest 5 artist name ideas that feel futuristic and bold'
  ],
  social: [
    'Write 3 Instagram captions for a new single release',
    'Create a week-long TikTok content plan for a music producer',
    'What are the best hashtags for indie music promotion?'
  ],
  marketing: [
    'Create a 30-day release strategy for a debut single',
    'Write a press kit bio for an emerging hip-hop artist',
    'How do I pitch my song to Spotify editorial playlists?'
  ]
};

export default function AIStudio() {
  const [context, setContext] = useState('music');
  const [prompt, setPrompt] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);

  const generate = async (text) => {
    const input = text || prompt;
    if (!input.trim()) return;
    setLoading(true);
    setOutput('');

    try {
      const res = await axios.post(`${API}/api/ai/generate`, { prompt: input, context });
      const result = res.data.output || 'No response generated.';
      setOutput(result);
      setHistory(prev => [{ prompt: input, context, output: result, time: new Date().toLocaleTimeString() }, ...prev].slice(0, 20));
    } catch (err) {
      setOutput(`Error: ${err.response?.data?.error || err.message}`);
    }
    setLoading(false);
  };

  return (
    <div>
      <h1 className="page-title">AI Studio</h1>
      <p className="page-subtitle">Your AI-powered creative assistant</p>

      {/* Context selector */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
        {CONTEXTS.map(c => (
          <button
            key={c.value}
            className="card"
            onClick={() => setContext(c.value)}
            style={{
              cursor: 'pointer', textAlign: 'left',
              borderColor: context === c.value ? 'var(--accent)' : 'var(--border)',
              boxShadow: context === c.value ? '0 0 16px var(--accent-glow)' : 'none'
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 14 }}>{c.label}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{c.desc}</div>
          </button>
        ))}
      </div>

      {/* Prompt input */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="form-group" style={{ marginBottom: 12 }}>
          <label className="form-label">Your Prompt</label>
          <textarea
            className="form-textarea"
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            placeholder="Ask me anything about your music, brand, or content..."
            onKeyDown={e => { if (e.key === 'Enter' && e.ctrlKey) generate(); }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button className="btn btn-primary" onClick={() => generate()} disabled={loading}>
            {loading ? 'Generating...' : 'Generate'}
          </button>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Ctrl+Enter to submit</span>
        </div>
      </div>

      {/* Quick prompts */}
      <div style={{ marginBottom: 24 }}>
        <h3 style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>Quick Prompts</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {QUICK_PROMPTS[context].map((qp, i) => (
            <button
              key={i}
              className="btn btn-secondary"
              onClick={() => { setPrompt(qp); generate(qp); }}
              style={{ fontSize: 12 }}
            >
              {qp}
            </button>
          ))}
        </div>
      </div>

      {/* Output */}
      {(output || loading) && (
        <div>
          <h3 style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>Output</h3>
          <div className="ai-output">
            {loading ? <span className="loading">Thinking...</span> : output}
          </div>
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div style={{ marginTop: 32 }}>
          <h3 style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 1 }}>Recent ({history.length})</h3>
          {history.map((h, i) => (
            <div key={i} className="card" style={{ marginBottom: 8, padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 500 }}>{h.prompt.slice(0, 60)}{h.prompt.length > 60 ? '...' : ''}</span>
                <span className="card-meta">{h.time} · {h.context}</span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', maxHeight: 100, overflow: 'hidden' }}>
                {h.output.slice(0, 200)}{h.output.length > 200 ? '...' : ''}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
