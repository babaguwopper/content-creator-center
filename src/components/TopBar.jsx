import React, { useRef, useEffect } from 'react';

const PAGE_LABELS = {
  dashboard: 'Dashboard',
  projects: 'Music Projects',
  assets: 'Media Library',
  brand: 'Brand Kit',
  calendar: 'Content Calendar',
  connections: 'Connections',
  ai: 'AI Studio',
  settings: 'Settings'
};

export default function TopBar({ activePage, isMobileNavOpen, onToggleSidebar }) {
  const inputRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <header className="topbar" role="banner">
      <div className="topbar__row">
        <div className="topbar__left">
          <button
            type="button"
            className="topbar__menu-btn"
            onClick={onToggleSidebar}
            aria-label={isMobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isMobileNavOpen}
            aria-controls="sidebar-navigation"
          >
            <span aria-hidden="true">{isMobileNavOpen ? '\u00D7' : '\u2630'}</span>
          </button>

          <div className="topbar__breadcrumb" aria-label="Breadcrumb">
            <span>Home</span>
            <span aria-hidden="true">/</span>
            <span className="topbar__breadcrumb-current">{PAGE_LABELS[activePage] || 'Dashboard'}</span>
          </div>
        </div>

        <div className="topbar__search" role="search">
          <span className="topbar__search-icon" aria-hidden="true">&#x1F50D;</span>
          <input
            ref={inputRef}
            className="topbar__search-input"
            type="search"
            placeholder="Search projects, assets..."
            aria-label="Search projects, assets, and content"
          />
          <span className="topbar__shortcut" aria-hidden="true">Ctrl+K</span>
        </div>
      </div>
    </header>
  );
}
