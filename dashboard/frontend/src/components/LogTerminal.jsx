import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Terminal,
  Search,
  Copy,
  Check,
  ArrowDownCircle,
  RefreshCw,
  History,
  AlertTriangle,
  Server,
  FileText,
  Filter,
  CheckCheck,
  X,
  Clock,
  Activity,
  Download,
  Sparkles,
  ExternalLink,
  ChevronRight,
  Eye,
  Pause,
  Play,
  WrapText,
  Database,
  Layers
} from 'lucide-react';

const SOURCE_OPTIONS = [
  { value: 'all', label: 'All Sources (Loki)' },
  { value: 'application', label: 'App Log (EC2-1)' },
  { value: 'docker', label: 'Promtail Docker Stream' }
];

const QUICK_PRESETS = [
  { label: 'All', query: '', level: 'ALL' },
  { label: '🚨 Critical', query: '', level: 'CRITICAL' },
  { label: '⚠️ Errors', query: '', level: 'ERROR' },
  { label: '⚡ ConnectionError', query: 'ConnectionError', level: 'ALL' },
  { label: '🗄️ PostgreSQL', query: 'postgres', level: 'ALL' },
  { label: '🩺 Health Probes', query: '/health', level: 'ALL' }
];

function highlightMatch(text, query) {
  if (!query || !query.trim() || !text) return text;
  const q = query.trim();
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = String(text).split(regex);
  return parts.map((part, i) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark
        key={i}
        style={{
          backgroundColor: '#fef08a',
          color: '#854d0e',
          padding: '1px 3px',
          borderRadius: '3px',
          fontWeight: 600
        }}
      >
        {part}
      </mark>
    ) : (
      part
    )
  );
}

function parseLogEntries(lines, defaultSource = 'application', containerName = 'user-service') {
  const entries = [];
  const timestampPattern = /^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)/;
  const levelPattern = /\[(DEBUG|INFO|WARN|WARNING|ERROR|CRITICAL)\]|\b(DEBUG|INFO|WARN|WARNING|ERROR|CRITICAL)\b/i;

  lines.forEach((value) => {
    const raw = String(value ?? '');
    let normalized = raw.trim();
    let source = defaultSource;
    const sourceMatch = normalized.match(/^\[(application|docker)\]\s*/i);
    if (sourceMatch) {
      source = sourceMatch[1].toLowerCase();
      normalized = normalized.slice(sourceMatch[0].length);
    }

    const timestampMatch = normalized.match(timestampPattern);
    const timestamp = timestampMatch?.[1] || null;
    if (timestampMatch) normalized = normalized.slice(timestampMatch[0].length).trim();

    const levelMatch = normalized.match(levelPattern);
    if (!timestamp && !levelMatch && entries.length && entries[entries.length - 1].source === source) {
      const previous = entries[entries.length - 1];
      previous.lines.push(raw);
      previous.raw = `${previous.raw}\n${raw}`;
      previous.stackTrace.push(raw);
      return;
    }

    let level = (levelMatch?.[1] || levelMatch?.[2] || 'UNKNOWN').toUpperCase();
    if (level === 'WARN') level = 'WARNING';
    const withoutLevel = normalized.replace(levelPattern, '');
    const serviceMatch = withoutLevel.match(/\[([^\]]+)\]/);
    const service = serviceMatch?.[1]?.trim() || (source === 'docker' ? containerName : 'user-service');
    const message = withoutLevel
      .replace(/\[[^\]]+\]/, '')
      .replace(/^[-:>\s]+/, '')
      .trim();

    entries.push({
      raw,
      lines: [raw],
      stackTrace: [],
      source,
      timestamp,
      level,
      service: service === 'application' ? 'user-service' : service,
      message: message || normalized || raw
    });
  });

  return entries;
}

function isWithinDateRange(timestamp, startDate, endDate) {
  if (!timestamp) return !startDate && !endDate;
  const date = timestamp.slice(0, 10);
  return (!startDate || date >= startDate) && (!endDate || date <= endDate);
}

export default function LogTerminal({ logs, isRefreshing, onRefresh, onNavigate }) {
  const [filterLevel, setFilterLevel] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedService, setSelectedService] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [autoScroll, setAutoScroll] = useState(false);
  const [isStreamingPaused, setIsStreamingPaused] = useState(false);
  const [isWordWrap, setIsWordWrap] = useState(true);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [copiedDetail, setCopiedDetail] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [searchHistory, setSearchHistory] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('log-explorer-search-history') || '[]');
      return Array.isArray(saved) ? saved.filter((q) => typeof q === 'string').slice(0, 8) : [];
    } catch {
      return [];
    }
  });

  const [source, setSource] = useState(logs?.source || 'all');
  const terminalEndRef = useRef(null);

  useEffect(() => {
    setSource(logs?.source || 'all');
  }, [logs?.source]);

  const rawLines = logs?.lines || [];
  // Paused log snapshot
  const [frozenLines, setFrozenLines] = useState(rawLines);
  useEffect(() => {
    if (!isStreamingPaused) {
      setFrozenLines(rawLines);
    }
  }, [rawLines, isStreamingPaused]);

  const displayLines = isStreamingPaused ? frozenLines : rawLines;

  const parsedEntries = useMemo(
    () => parseLogEntries(displayLines, source, logs?.containerName),
    [displayLines, source, logs?.containerName]
  );

  const services = useMemo(
    () => [...new Set(parsedEntries.map((e) => e.service).filter(Boolean))].sort(),
    [parsedEntries]
  );

  const filteredLines = useMemo(() => {
    return parsedEntries.filter((entry) => {
      if (filterLevel !== 'ALL' && entry.level !== filterLevel) return false;
      if (selectedService !== 'ALL' && entry.service !== selectedService) return false;
      if (!isWithinDateRange(entry.timestamp, startDate, endDate)) return false;

      if (searchQuery.trim() !== '') {
        const query = searchQuery.toLowerCase();
        return (
          entry.raw.toLowerCase().includes(query) ||
          entry.stackTrace.join('\n').toLowerCase().includes(query) ||
          entry.service.toLowerCase().includes(query) ||
          entry.source.toLowerCase().includes(query) ||
          entry.level.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [parsedEntries, filterLevel, selectedService, startDate, endDate, searchQuery]);

  useEffect(() => {
    if (autoScroll && terminalEndRef.current && !isStreamingPaused) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [filteredLines, autoScroll, isStreamingPaused]);

  const counts = useMemo(() => {
    const total = parsedEntries.length || 1;
    const critical = parsedEntries.filter((e) => e.level === 'CRITICAL').length;
    const error = parsedEntries.filter((e) => e.level === 'ERROR').length;
    const warning = parsedEntries.filter((e) => e.level === 'WARNING').length;
    const info = parsedEntries.filter((e) => e.level === 'INFO' || e.level === 'DEBUG').length;

    return {
      total: parsedEntries.length,
      critical,
      error,
      warning,
      info,
      critPct: Math.round((critical / total) * 100),
      errPct: Math.round((error / total) * 100),
      warnPct: Math.round((warning / total) * 100),
      infoPct: Math.round((info / total) * 100)
    };
  }, [parsedEntries]);

  const rememberSearch = (query) => {
    const normalized = query.trim();
    if (!normalized) return;
    const next = [normalized, ...searchHistory.filter((item) => item !== normalized)].slice(0, 8);
    setSearchHistory(next);
    setShowHistory(false);
    try {
      window.localStorage.setItem('log-explorer-search-history', JSON.stringify(next));
    } catch {}
  };

  const handleCopyAll = async () => {
    try {
      await navigator.clipboard.writeText(filteredLines.map((e) => e.raw).join('\n'));
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
    } catch {}
  };

  const handleCopyLine = async (raw, idx, e) => {
    e?.stopPropagation?.();
    try {
      await navigator.clipboard.writeText(raw);
      setCopiedIndex(idx);
      setTimeout(() => setCopiedIndex(null), 1500);
    } catch {}
  };

  const handleDownloadLogs = () => {
    const text = filteredLines.map((e) => e.raw).join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `devops-logs-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.log`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSourceChange = (nextSource) => {
    setSource(nextSource);
    if (typeof onRefresh === 'function') {
      onRefresh(nextSource);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* Top Header Card */}
      <div style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '12px',
        padding: '1.25rem 1.5rem',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '8px',
            background: '#eff6ff',
            color: '#2563eb',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Terminal size={20} strokeWidth={2.2} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: 0 }}>Live Log Explorer</h2>
              <span style={{
                fontSize: '11.5px',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '12px',
                background: isStreamingPaused ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                color: isStreamingPaused ? '#d97706' : '#10b981',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}>
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: isStreamingPaused ? '#f59e0b' : '#10b981' }} />
                {isStreamingPaused ? 'Stream Paused' : 'Live Ingestion Active'}
              </span>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: '12.5px', color: '#64748b' }}>
              Real-time multi-line container &amp; host telemetry streamed via Promtail into Loki
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {/* Pause / Resume Streaming */}
          <button
            type="button"
            onClick={() => setIsStreamingPaused(!isStreamingPaused)}
            title={isStreamingPaused ? 'Resume real-time streaming' : 'Pause log stream to inspect entries'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: 'pointer',
              background: isStreamingPaused ? '#eff6ff' : '#ffffff',
              border: '1px solid #e2e8f0',
              color: isStreamingPaused ? '#2563eb' : '#334155'
            }}
          >
            {isStreamingPaused ? <Play size={13} color="#2563eb" /> : <Pause size={13} />}
            <span>{isStreamingPaused ? 'Resume' : 'Pause'}</span>
          </button>

          {/* Auto Scroll */}
          <button
            type="button"
            onClick={() => setAutoScroll(!autoScroll)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: 'pointer',
              background: autoScroll ? '#eff6ff' : '#ffffff',
              border: '1px solid #e2e8f0',
              color: autoScroll ? '#2563eb' : '#334155'
            }}
          >
            <ArrowDownCircle size={13} />
            <span>Auto-Scroll: {autoScroll ? 'ON' : 'OFF'}</span>
          </button>

          {/* Wrap Text Toggle */}
          <button
            type="button"
            onClick={() => setIsWordWrap(!isWordWrap)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: 'pointer',
              background: isWordWrap ? '#eff6ff' : '#ffffff',
              border: '1px solid #e2e8f0',
              color: isWordWrap ? '#2563eb' : '#334155'
            }}
          >
            <WrapText size={13} />
            <span>Wrap</span>
          </button>

          {/* Copy Visible */}
          <button
            type="button"
            onClick={handleCopyAll}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: 'pointer',
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              color: '#334155'
            }}
          >
            {copiedAll ? <CheckCheck size={13} color="#10b981" /> : <Copy size={13} />}
            <span>{copiedAll ? 'Copied!' : 'Copy'}</span>
          </button>

          {/* Download Logs */}
          <button
            type="button"
            onClick={handleDownloadLogs}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: 'pointer',
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              color: '#334155'
            }}
          >
            <Download size={13} />
            <span>Export</span>
          </button>

          {/* Sync Refresh */}
          <button
            type="button"
            onClick={() => onRefresh && onRefresh(source)}
            disabled={isRefreshing}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
              background: '#2563eb',
              border: 'none',
              color: '#ffffff'
            }}
          >
            <RefreshCw size={13} className={isRefreshing ? 'spin-anim' : ''} />
            <span>{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Log Volume Severity Breakdown Bar (Mini Histogram) */}
      <div style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '12px',
        padding: '0.85rem 1.25rem',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
          <span style={{ fontWeight: 600, color: '#334155' }}>Log Volume &amp; Severity Distribution ({counts.total} Events)</span>
          <span style={{ color: '#64748b' }}>Showing {filteredLines.length} matched lines</span>
        </div>

        {/* Multi-segment distribution bar */}
        <div style={{ height: '8px', width: '100%', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden', display: 'flex' }}>
          {counts.critical > 0 && (
            <div
              style={{ width: `${counts.critPct}%`, background: '#ef4444' }}
              title={`Critical: ${counts.critical} (${counts.critPct}%)`}
            />
          )}
          {counts.error > 0 && (
            <div
              style={{ width: `${counts.errPct}%`, background: '#f59e0b' }}
              title={`Error: ${counts.error} (${counts.errPct}%)`}
            />
          )}
          {counts.warning > 0 && (
            <div
              style={{ width: `${counts.warnPct}%`, background: '#8b5cf6' }}
              title={`Warning: ${counts.warning} (${counts.warnPct}%)`}
            />
          )}
          {counts.info > 0 && (
            <div
              style={{ width: `${counts.infoPct}%`, background: '#10b981' }}
              title={`Info: ${counts.info} (${counts.infoPct}%)`}
            />
          )}
        </div>

        {/* Severity Clickable Pills */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
          {[
            { id: 'ALL', label: `ALL (${counts.total})`, bg: '#f8fafc', color: '#0f172a' },
            { id: 'CRITICAL', label: `CRITICAL (${counts.critical})`, bg: 'rgba(239, 68, 68, 0.1)', color: '#dc2626' },
            { id: 'ERROR', label: `ERROR (${counts.error})`, bg: 'rgba(245, 158, 11, 0.1)', color: '#d97706' },
            { id: 'WARNING', label: `WARNING (${counts.warning})`, bg: 'rgba(139, 92, 246, 0.1)', color: '#7c3aed' },
            { id: 'INFO', label: `INFO (${counts.info})`, bg: 'rgba(16, 185, 129, 0.1)', color: '#059669' }
          ].map((lvl) => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => setFilterLevel(lvl.id)}
              style={{
                border: filterLevel === lvl.id ? `2px solid ${lvl.color}` : '1px solid #e2e8f0',
                background: lvl.bg,
                color: lvl.color,
                fontSize: '11px',
                fontWeight: 600,
                padding: '3px 9px',
                borderRadius: '6px',
                cursor: 'pointer'
              }}
            >
              {lvl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Controls & Quick Filter Presets Bar */}
      <div style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '12px',
        padding: '1rem 1.25rem',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px'
      }}>
        {/* Quick Presets Row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748b' }}>Quick Filters:</span>
          {QUICK_PRESETS.map((preset) => {
            const isActive = searchQuery === preset.query && filterLevel === preset.level;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setSearchQuery(preset.query);
                  setFilterLevel(preset.level);
                }}
                style={{
                  background: isActive ? '#eff6ff' : '#f8fafc',
                  border: isActive ? '1px solid #2563eb' : '1px solid #e2e8f0',
                  color: isActive ? '#2563eb' : '#475569',
                  borderRadius: '16px',
                  padding: '3px 10px',
                  fontSize: '11.5px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Search & Service Select Row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Search Input Container */}
          <div style={{
            flex: 1,
            minWidth: '260px',
            position: 'relative',
            display: 'flex',
            alignItems: 'center'
          }}>
            <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '10px' }} />
            <input
              type="text"
              placeholder="Search message text, traceback, exception, request_id..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') rememberSearch(searchQuery);
              }}
              style={{
                width: '100%',
                padding: '7px 32px 7px 32px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '12.5px',
                outline: 'none',
                color: '#0f172a'
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '8px',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#94a3b8'
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Log Source Segmented */}
          <div style={{ display: 'flex', background: '#f1f5f9', padding: '2px', borderRadius: '6px' }}>
            {SOURCE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleSourceChange(opt.value)}
                style={{
                  padding: '5px 10px',
                  fontSize: '11.5px',
                  fontWeight: 500,
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  background: source === opt.value ? '#ffffff' : 'transparent',
                  color: source === opt.value ? '#0f172a' : '#64748b',
                  boxShadow: source === opt.value ? '0 1px 2px rgba(0,0,0,0.08)' : 'none'
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Service Dropdown */}
          <select
            value={selectedService}
            onChange={(e) => setSelectedService(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '12px',
              background: '#ffffff',
              color: '#334155',
              cursor: 'pointer'
            }}
          >
            <option value="ALL">All Services</option>
            {services.map((svc) => (
              <option key={svc} value={svc}>
                {svc}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Clean Interactive Log Terminal Stream */}
      <div style={{
        background: '#0f172a',
        border: '1px solid #334155',
        borderRadius: '12px',
        overflow: 'hidden',
        boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
        minHeight: '440px',
        maxHeight: '620px',
        display: 'flex',
        flexDirection: 'column'
      }}>
        {/* Terminal Header Bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 14px',
          background: '#1e293b',
          borderBottom: '1px solid #334155',
          fontSize: '11.5px',
          color: '#94a3b8'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ef4444' }} />
            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#f59e0b' }} />
            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#10b981' }} />
            <span style={{ marginLeft: '8px', color: '#cbd5e1', fontFamily: 'monospace' }}>
              stdout · {source} · {filteredLines.length} entries
            </span>
          </div>
          <span style={{ fontSize: '11px', color: '#64748b' }}>Click any line to inspect call stack</span>
        </div>

        {/* Log Lines Container */}
        <div style={{ overflowY: 'auto', flex: 1, fontFamily: 'monospace', fontSize: '12px' }}>
          {filteredLines.length === 0 ? (
            <div style={{ padding: '3rem 2rem', textAlign: 'center', color: '#64748b' }}>
              <Terminal size={28} style={{ margin: '0 auto 8px', display: 'block', color: '#475569' }} />
              <p style={{ margin: 0 }}>No log entries match the active query.</p>
            </div>
          ) : (
            filteredLines.map((entry, idx) => {
              const isCrit = entry.level === 'CRITICAL';
              const isErr = entry.level === 'ERROR';
              const isWarn = entry.level === 'WARNING';
              const isSelected = selectedEntry === entry;

              return (
                <div
                  key={`${entry.raw}-${idx}`}
                  onClick={() => setSelectedEntry(isSelected ? null : entry)}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    padding: '6px 14px',
                    borderBottom: '1px solid rgba(255,255,255,0.03)',
                    background: isSelected
                      ? 'rgba(59, 130, 246, 0.18)'
                      : isCrit
                      ? 'rgba(239, 68, 68, 0.08)'
                      : isErr
                      ? 'rgba(245, 158, 11, 0.06)'
                      : 'transparent',
                    borderLeft: isCrit
                      ? '3px solid #ef4444'
                      : isErr
                      ? '3px solid #f59e0b'
                      : isWarn
                      ? '3px solid #a855f7'
                      : '3px solid #10b981',
                    cursor: 'pointer',
                    transition: 'background 0.1s ease'
                  }}
                >
                  {/* Line Number */}
                  <span style={{ width: '28px', textAlign: 'right', color: '#475569', fontSize: '11px', flexShrink: 0 }}>
                    {idx + 1}
                  </span>

                  {/* Level Badge */}
                  <span style={{
                    fontSize: '10.5px',
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: '4px',
                    flexShrink: 0,
                    background: isCrit
                      ? 'rgba(239, 68, 68, 0.2)'
                      : isErr
                      ? 'rgba(245, 158, 11, 0.2)'
                      : isWarn
                      ? 'rgba(139, 92, 246, 0.2)'
                      : 'rgba(16, 185, 129, 0.2)',
                    color: isCrit
                      ? '#f87171'
                      : isErr
                      ? '#fbbf24'
                      : isWarn
                      ? '#c084fc'
                      : '#34d399'
                  }}>
                    {entry.level}
                  </span>

                  {/* Service Badge */}
                  <span style={{
                    fontSize: '10.5px',
                    padding: '1px 5px',
                    borderRadius: '3px',
                    background: '#1e293b',
                    color: '#94a3b8',
                    flexShrink: 0
                  }}>
                    {entry.service}
                  </span>

                  {/* Timestamp */}
                  <span style={{ fontSize: '11px', color: '#64748b', flexShrink: 0 }}>
                    {entry.timestamp ? entry.timestamp.slice(11, 19) : 'Live'}
                  </span>

                  {/* Log Message */}
                  <div style={{
                    flex: 1,
                    color: isCrit ? '#fca5a5' : isErr ? '#fde68a' : isWarn ? '#e9d5ff' : '#cbd5e1',
                    whiteSpace: isWordWrap ? 'pre-wrap' : 'nowrap',
                    overflowX: isWordWrap ? 'visible' : 'auto',
                    wordBreak: isWordWrap ? 'break-word' : 'normal'
                  }}>
                    {highlightMatch(entry.message, searchQuery)}

                    {entry.stackTrace.length > 0 && (
                      <span style={{ marginLeft: '8px', fontSize: '11px', color: '#f59e0b' }}>
                        [{entry.stackTrace.length} stack lines]
                      </span>
                    )}
                  </div>

                  {/* Copy Button */}
                  <button
                    type="button"
                    onClick={(e) => handleCopyLine(entry.raw, idx, e)}
                    title="Copy this line"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#64748b',
                      cursor: 'pointer',
                      padding: '2px 4px',
                      borderRadius: '4px'
                    }}
                  >
                    {copiedIndex === idx ? <Check size={12} color="#34d399" /> : <Copy size={12} />}
                  </button>
                </div>
              );
            })
          )}
          <div ref={terminalEndRef} />
        </div>
      </div>

      {/* Expanded Log Detail Drawer (When a line is clicked) */}
      {selectedEntry && (
        <div style={{
          background: '#ffffff',
          border: '1px solid #cbd5e1',
          borderRadius: '12px',
          padding: '1.25rem 1.5rem',
          boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '4px',
                background: selectedEntry.level === 'CRITICAL' ? '#fee2e2' : selectedEntry.level === 'ERROR' ? '#fef3c7' : '#e0e7ff',
                color: selectedEntry.level === 'CRITICAL' ? '#dc2626' : selectedEntry.level === 'ERROR' ? '#d97706' : '#4338ca'
              }}>
                {selectedEntry.level}
              </span>
              <strong style={{ fontSize: '14px', color: '#0f172a' }}>Structured Log Inspector</strong>
              <span style={{ color: '#64748b', fontSize: '12px' }}>· Service: <code>{selectedEntry.service}</code></span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {typeof onNavigate === 'function' && (
                <button
                  type="button"
                  onClick={() => onNavigate('ai')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    background: '#7c3aed',
                    color: '#ffffff',
                    border: 'none',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <Sparkles size={12} />
                  <span>Diagnose with AI Copilot</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div>
            <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '4px' }}>Full Log Message:</div>
            <pre style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '6px',
              padding: '10px',
              fontSize: '12px',
              fontFamily: 'monospace',
              color: '#0f172a',
              whiteSpace: 'pre-wrap',
              margin: 0
            }}>
              {selectedEntry.message}
            </pre>
          </div>

          {selectedEntry.stackTrace.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span style={{ fontSize: '11px', color: '#dc2626', fontWeight: 600 }}>Captured Stack Traceback:</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(selectedEntry.stackTrace.join('\n'));
                    setCopiedDetail(true);
                    setTimeout(() => setCopiedDetail(false), 1500);
                  }}
                  style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                >
                  {copiedDetail ? <Check size={11} color="#10b981" /> : <Copy size={11} />}
                  <span>{copiedDetail ? 'Copied' : 'Copy Stack'}</span>
                </button>
              </div>
              <pre style={{
                background: '#1e293b',
                borderRadius: '6px',
                padding: '10px',
                fontSize: '11.5px',
                fontFamily: 'monospace',
                color: '#fca5a5',
                overflowX: 'auto',
                margin: 0
              }}>
                {selectedEntry.stackTrace.join('\n')}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
