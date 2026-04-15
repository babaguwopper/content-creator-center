import React, { useState, useEffect, useCallback } from 'react';
import ConfirmActionModal from '../components/ConfirmActionModal';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { useApi } from '../hooks/useApi';

const PLATFORMS = ['Instagram', 'Facebook', 'TikTok', 'YouTube', 'Twitter/X', 'Spotify', 'SoundCloud', 'Apple Music', 'Bandcamp', 'DistroKid', 'Website', 'Other'];
const CONTENT_TYPES = ['Single Release', 'Music Video', 'Behind the Scenes', 'Reel/Short', 'Story', 'Cover Art Reveal', 'Lyrics Post', 'Live Stream', 'Merch Drop', 'Blog Post'];

const PLATFORM_COLORS = {
  Instagram: 'var(--track-plum)', Facebook: 'var(--track-blue)', TikTok: 'var(--track-teal)', YouTube: 'var(--track-red)',
  'Twitter/X': 'var(--track-blue)', Spotify: 'var(--success)', SoundCloud: 'var(--warning)',
  'Apple Music': 'var(--track-red)', Bandcamp: 'var(--track-teal)', DistroKid: 'var(--track-gold)', Website: 'var(--accent-400)',
  Other: 'var(--text-muted)'
};

const PLATFORM_ABBR = {
  Instagram: 'IG', Facebook: 'FB', TikTok: 'TT', YouTube: 'YT', 'Twitter/X': 'X',
  Spotify: 'SP', SoundCloud: 'SC', 'Apple Music': 'AM', Bandcamp: 'BC', DistroKid: 'DK',
  Website: 'WEB', Other: '...'
};

const EMPTY_FORM = { title: '', date: '', platform: '', contentType: '', description: '' };

export default function Calendar({ onRefreshCounts }) {
  const [events, setEvents] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [confirmArchive, setConfirmArchive] = useState(null);
  const [archiveWorking, setArchiveWorking] = useState(false);
  const { get, post, put } = useApi();
  const toast = useToast();

  const load = useCallback(() => {
    get('/api/calendar').then(data => setEvents(data.events || [])).catch(() => {});
  }, [get]);

  useEffect(() => { load(); }, [load]);

  const create = async () => {
    if (!form.title.trim() || !form.date) return;
    try {
      await post('/api/calendar', form);
      setForm(EMPTY_FORM);
      setShowModal(false);
      load();
      onRefreshCounts?.();
      toast('Content scheduled', 'success');
    } catch { toast('Failed to schedule', 'error'); }
  };

  const restoreEvent = async (id, message = 'Event restored') => {
    try {
      await post(`/api/archive/contentCalendarEvents/${id}/restore`, {});
      load();
      onRefreshCounts?.();
      toast(message, 'success');
    } catch { toast('Failed to restore event', 'error'); }
  };

  const updateStatus = async (eventItem, status) => {
    try {
      await put(`/api/calendar/${eventItem.id}`, { status });
      load();
      toast(status === 'published' ? 'Content marked as published!' : `Event updated to ${status}`, 'success', {
        action: {
          label: 'Undo',
          onClick: () => put(`/api/calendar/${eventItem.id}`, { status: eventItem.status }).then(load)
        }
      });
    } catch { toast('Failed to update', 'error'); }
  };

  const archiveEvent = async () => {
    if (!confirmArchive) return;
    setArchiveWorking(true);
    try {
      await post(`/api/archive/contentCalendarEvents/${confirmArchive.id}`, {});
      load();
      onRefreshCounts?.();
      toast('Event archived', 'info', {
        action: { label: 'Undo', onClick: () => restoreEvent(confirmArchive.id) },
        persist: true
      });
      setConfirmArchive(null);
    } catch { toast('Failed to archive event', 'error'); }
    setArchiveWorking(false);
  };

  const set = (key, val) => setForm(prev => ({ ...prev, [key]: val }));

  // Group events by date for timeline view
  const sorted = [...events].sort((a, b) => new Date(a.date) - new Date(b.date));
  const now = new Date().setHours(0, 0, 0, 0);
  const upcoming = sorted.filter(e => new Date(e.date) >= now);
  const past = sorted.filter(e => new Date(e.date) < now).reverse();

  const groupByDate = (items) => {
    const groups = {};
    items.forEach(e => {
      const dateKey = e.date;
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(e);
    });
    return Object.entries(groups);
  };

  const renderEvent = (e) => (
    <div key={e.id} className="calendar-event" role="article" aria-label={`${e.title} on ${new Date(e.date).toLocaleDateString()}`}>
      <div
        className="calendar-event__platform"
        style={{
          background: PLATFORM_COLORS[e.platform] ? `${PLATFORM_COLORS[e.platform]}20` : 'var(--bg-overlay)',
          color: PLATFORM_COLORS[e.platform] || 'var(--text-secondary)'
        }}
        aria-label={e.platform || 'No platform'}
      >
        {PLATFORM_ABBR[e.platform] || '--'}
      </div>
      <div className="calendar-event__content">
        <div className="calendar-event__title">{e.title}</div>
        <div className="calendar-event__meta">
          {e.platform && <span className="tag">{e.platform}</span>}
          {e.contentType && <span className="tag">{e.contentType}</span>}
          <span className={`badge badge--dot badge--${e.status}`}>{e.status}</span>
        </div>
        {e.description && (
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginTop: 'var(--space-2)', lineHeight: 'var(--leading-relaxed)' }}>
            {e.description}
          </p>
        )}
      </div>
      <div className="calendar-event__actions">
        {e.status === 'planned' && (
          <button className="btn btn--primary btn--sm" onClick={() => updateStatus(e, 'published')}>
            Publish
          </button>
        )}
        <button className="btn btn--ghost btn--sm" onClick={() => setConfirmArchive(e)} aria-label={`Archive ${e.title}`}>
          Archive
        </button>
      </div>
    </div>
  );

  const renderTimeline = (items, label) => {
    if (items.length === 0) return null;
    const groups = groupByDate(items);

    return (
      <div style={{ marginBottom: 'var(--space-10)' }}>
        <div className="section-label">{label}</div>
        <div className="calendar-timeline" role="list" aria-label={label}>
          {groups.map(([date, evts]) => (
            <div key={date} className="calendar-group" role="listitem">
              <div className="calendar-group__date">
                <span className="calendar-group__label">
                  {new Date(date + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                </span>
                <span className="calendar-group__day">
                  {new Date(date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long' })}
                </span>
              </div>
              {evts.map(renderEvent)}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-header__top">
          <div>
            <h1 className="page-header__title">Content Calendar</h1>
            <p className="page-header__subtitle">Plan your releases, drops, and content across every platform</p>
          </div>
          <button className="btn btn--primary" onClick={() => setShowModal(true)}>
            + Schedule Content
          </button>
        </div>
      </div>

      {/* Create Modal */}
      <Modal
        title="Schedule Content"
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        footer={
          <>
            <button className="btn btn--secondary" onClick={() => setShowModal(false)}>Cancel</button>
            <button className="btn btn--primary" onClick={create} disabled={!form.title.trim() || !form.date}>
              Schedule
            </button>
          </>
        }
      >
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="cal-title">
              Title <span className="form-label__required">*</span>
            </label>
            <input id="cal-title" className="form-input" value={form.title} onChange={e => set('title', e.target.value)} placeholder="Content title..." autoFocus />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="cal-date">
              Date <span className="form-label__required">*</span>
            </label>
            <input id="cal-date" className="form-input" type="date" value={form.date} onChange={e => set('date', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="cal-platform">Platform</label>
            <select id="cal-platform" className="form-select" value={form.platform} onChange={e => set('platform', e.target.value)}>
              <option value="">Select platform</option>
              {PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="cal-type">Content Type</label>
            <select id="cal-type" className="form-select" value={form.contentType} onChange={e => set('contentType', e.target.value)}>
              <option value="">Select type</option>
              {CONTENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="cal-desc">Description</label>
          <textarea id="cal-desc" className="form-textarea" value={form.description} onChange={e => set('description', e.target.value)} placeholder="What's the plan for this content?" style={{ minHeight: 60 }} />
        </div>
      </Modal>

      {events.length === 0 ? (
        <EmptyState
          icon={'\u25A6'}
          title="Nothing scheduled"
          description="Plan your content drops across Instagram, TikTok, Spotify, and more."
          action={<button className="btn btn--primary btn--lg" onClick={() => setShowModal(true)}>Schedule First Drop</button>}
        />
      ) : (
        <>
          {renderTimeline(upcoming, `Upcoming \u00B7 ${upcoming.length}`)}
          {renderTimeline(past, `Past \u00B7 ${past.length}`)}
        </>
      )}

      <ConfirmActionModal
        isOpen={Boolean(confirmArchive)}
        title="Archive calendar event"
        message={confirmArchive ? `Archive ${confirmArchive.title}? You can restore it later from Settings → Archive.` : ''}
        confirmLabel="Archive Event"
        isWorking={archiveWorking}
        onConfirm={archiveEvent}
        onClose={() => !archiveWorking && setConfirmArchive(null)}
      />
    </div>
  );
}
