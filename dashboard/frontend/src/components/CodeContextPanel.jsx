import React, { useState, useMemo } from 'react';
import {
  FileCode,
  Lock,
  Copy,
  Check,
  Eye,
  GitBranch,
  ShieldCheck,
  Sparkles,
  Server,
  ArrowRight,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Code2,
  CheckCheck,
  Terminal,
  AlertTriangle,
  Layers,
  Wrench,
  Workflow
} from 'lucide-react';

function highlightPythonLine(line) {
  // If line contains fault pointer
  const isFaultLine = line.includes('->') || line.includes('>>>>');
  const cleanLine = line.replace(/^->\s*/, '').replace(/^>>>>\s*/, '');

  return {
    isFaultLine,
    content: cleanLine
  };
}

export default function CodeContextPanel({
  incidents = [],
  activeIncident,
  selectedIncidentId,
  onSelectIncident,
  onNavigate
}) {
  const [activeTab, setActiveTab] = useState('code'); // 'code' | 'trace' | 'patch'
  const [copied, setCopied] = useState(false);
  const [copiedPatch, setCopiedPatch] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);

  // Fallback to activeIncident or first incident with traceback
  const incident = useMemo(() => {
    if (activeIncident) return activeIncident;
    if (!incidents.length) return null;
    const withTrace = incidents.find(
      (i) => i.code_context?.file && i.code_context.file !== 'unknown'
    );
    return withTrace || incidents[0];
  }, [activeIncident, incidents]);

  const currentIndex = useMemo(() => {
    if (!incident || !incidents.length) return 0;
    const idx = incidents.findIndex((i) => i.id === incident.id);
    return idx >= 0 ? idx : 0;
  }, [incident, incidents]);

  const handlePrevIncident = () => {
    if (currentIndex > 0 && typeof onSelectIncident === 'function') {
      onSelectIncident(incidents[currentIndex - 1].id);
    }
  };

  const handleNextIncident = () => {
    if (currentIndex < incidents.length - 1 && typeof onSelectIncident === 'function') {
      onSelectIncident(incidents[currentIndex + 1].id);
    }
  };

  if (!incident) {
    return (
      <div className="ops-empty-state-card">
        <ShieldCheck size={24} color="#10b981" />
        <div>
          <strong>No Incident Telemetry Available for Root Cause Analysis</strong>
          <p>Trigger an error simulation from the header to trace code execution paths and inspect sanitized call stacks.</p>
        </div>
      </div>
    );
  }

  const codeCtx = incident.code_context || {};
  const aiDiag = incident.ai_diagnosis || {};

  const hasParsedCode = Boolean(codeCtx.file && codeCtx.file !== 'unknown' && codeCtx.line);
  const file = hasParsedCode ? codeCtx.file : (codeCtx.file || 'unknown');
  const lineNum = hasParsedCode ? codeCtx.line : (codeCtx.line || null);
  const functionName = hasParsedCode ? codeCtx.function : (codeCtx.function || 'unknown');

  const codeSnippet = codeCtx.code_snippet || '# No direct source code snippet identified for this event.\n# Raw error message: ' + (incident.error_message || 'None');
  const trace = codeCtx.sanitized_trace || incident.error_message || 'No traceback captured.';

  const probableCause = aiDiag.probable_root_cause ||
    (incident.error_message?.includes('Database')
      ? 'Database connection failure detected in container user-service.'
      : 'Runtime failure event recorded in application stream.');

  const proposedPatch = aiDiag.suggested_solution
    ? `# Automated Remediation Guidance (Groq Llama 3.3):\n# ${aiDiag.suggested_solution}`
    : '# No automated code patch generated for this incident type.';

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(codeSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyPatch = () => {
    navigator.clipboard?.writeText(proposedPatch);
    setCopiedPatch(true);
    setTimeout(() => setCopiedPatch(false), 2000);
  };

  const handleCopyPath = () => {
    navigator.clipboard?.writeText(`${file}:${lineNum}`);
    setCopiedPath(true);
    setTimeout(() => setCopiedPath(false), 2000);
  };

  return (
    <div className="ops-rootcause-suite">
      {/* 1. Intelligent Incident Selector Bar */}
      <div className="ops-rc-selector-bar">
        <div className="ops-rc-selector-left">
          <div className="ops-rc-icon-badge">
            <GitBranch size={16} />
          </div>
          <div className="ops-rc-label-wrap">
            <span className="ops-rc-selector-label">Active Incident Under Root Cause Analysis:</span>
            <div className="ops-rc-dropdown-wrap">
              <select
                value={incident.id}
                onChange={(e) => onSelectIncident && onSelectIncident(e.target.value)}
                className="ops-rc-select"
              >
                {incidents.map((inc, i) => {
                  const label = inc.error_message?.length > 60
                    ? `${inc.error_message.substring(0, 57)}...`
                    : inc.error_message;
                  return (
                    <option key={inc.id} value={inc.id}>
                      [{inc.level || 'ERROR'}] {inc.id} — {label} ({inc.timestamp || 'Recent'})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </div>

        <div className="ops-rc-selector-right">
          <div className="ops-rc-pager">
            <button
              type="button"
              className="ops-btn-pager"
              onClick={handlePrevIncident}
              disabled={currentIndex <= 0}
              title="Previous incident"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="ops-pager-count">
              {currentIndex + 1} of {incidents.length}
            </span>
            <button
              type="button"
              className="ops-btn-pager"
              onClick={handleNextIncident}
              disabled={currentIndex >= incidents.length - 1}
              title="Next incident"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Executive Root Cause Verdict & Diagnostic Scorecard */}
      <section className="ops-rc-verdict-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        {/* Card 1: Pinpointed Code Path */}
        <article className="ops-rc-verdict-card border-purple">
          <div className="ops-rc-card-header">
            <div className="ops-rc-card-icon icon-purple">
              <FileCode size={18} />
            </div>
            <button
              type="button"
              className="ops-btn-copy-chip"
              onClick={handleCopyPath}
              title="Copy file path"
            >
              {copiedPath ? <CheckCheck size={11} color="#34d399" /> : <Copy size={11} />}
              <span>{copiedPath ? 'Copied' : (lineNum ? `${file}:${lineNum}` : file)}</span>
            </button>
          </div>
          <span className="ops-rc-eyebrow">PINPOINTED CODE PATH</span>
          <div className="ops-rc-title-val">{file}{lineNum ? `:${lineNum}` : ''}</div>
          <p className="ops-rc-subtext">
            {functionName && functionName !== 'unknown' ? `Function: def ${functionName}() · ` : ''}Repository trace analysis
          </p>
        </article>

        {/* Card 2: Probable Root Cause */}
        <article className="ops-rc-verdict-card border-amber">
          <div className="ops-rc-card-header">
            <div className="ops-rc-card-icon icon-amber">
              <Sparkles size={18} />
            </div>
            <span className="ops-rc-confidence-tag">AI Inferred</span>
          </div>
          <span className="ops-rc-eyebrow">PROBABLE ROOT CAUSE</span>
          <div className="ops-rc-title-val is-truncate">{probableCause}</div>
          <p className="ops-rc-subtext">
            Impact: Container <code>{incident.container || 'user-service'}</code>
          </p>
        </article>
      </section>

      {/* 3. Interactive Code Workbench & Stack Execution Inspector */}
      <section className="ops-code-workbench-card">
        {/* Workbench Header */}
        <div className="ops-workbench-header">
          <div className="ops-workbench-title-group">
            <Code2 size={16} className="ops-workbench-icon" />
            <div className="ops-workbench-title">
              <h3>Repository Context &amp; Stack Execution Inspector</h3>
              <span>Tracing head commit in branch <code>main</code></span>
            </div>
          </div>

          <div className="ops-workbench-actions">
            {/* Tab Buttons */}
            <div className="ops-workbench-tabs">
              <button
                type="button"
                className={`ops-tab-btn ${activeTab === 'code' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('code')}
              >
                <FileCode size={13} />
                <span>Source Code Snippet</span>
              </button>

              <button
                type="button"
                className={`ops-tab-btn ${activeTab === 'trace' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('trace')}
              >
                <Terminal size={13} />
                <span>Sanitized Traceback</span>
              </button>

              <button
                type="button"
                className={`ops-tab-btn ${activeTab === 'patch' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('patch')}
              >
                <Sparkles size={13} />
                <span>AI Proposed Fix Patch</span>
              </button>
            </div>

            {/* Copy Action Button */}
            {activeTab === 'code' && (
              <button type="button" className="ops-btn-action-dark" onClick={handleCopyCode}>
                {copied ? <CheckCheck size={12} color="#34d399" /> : <Copy size={12} />}
                <span>{copied ? 'Copied Snippet' : 'Copy Code'}</span>
              </button>
            )}

            {activeTab === 'patch' && (
              <button type="button" className="ops-btn-action-dark" onClick={handleCopyPatch}>
                {copiedPatch ? <CheckCheck size={12} color="#34d399" /> : <Copy size={12} />}
                <span>{copiedPatch ? 'Copied Patch' : 'Copy Unified Diff'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Workbench Body */}
        <div className="ops-workbench-body">
          {activeTab === 'code' && (
            <div className="ops-code-viewer-container">
              <div className="ops-code-file-bar">
                <span className="ops-file-badge">
                  <FileCode size={12} /> {file} {lineNum ? `: line ${lineNum}` : ''}
                </span>
                {functionName && functionName !== 'unknown' && (
                  <span className="ops-fn-badge">
                    def {functionName}()
                  </span>
                )}
                <span className="ops-lang-badge">Python 3.13</span>
              </div>
              <div className="ops-code-editor-view">
                {codeSnippet.split('\n').map((line, idx) => {
                  const { isFaultLine, content } = highlightPythonLine(line);
                  return (
                    <div
                      key={idx}
                      className={`ops-code-editor-line ${isFaultLine ? 'is-fault-line' : ''}`}
                    >
                      <span className="ops-code-gutter-num">{idx + 1}</span>
                      <span className="ops-code-marker">{isFaultLine ? '➔' : ' '}</span>
                      <pre className="ops-code-content">{content}</pre>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'trace' && (
            <div className="ops-trace-viewer-container">
              <div className="ops-trace-frames-bar">
                <span className="ops-trace-frame-chip is-active">
                  <FileCode size={12} /> Trace Frame: <code>{file}{lineNum ? `:${lineNum}` : ''}</code> {functionName && functionName !== 'unknown' ? `(${functionName})` : ''}
                </span>
              </div>
              <pre className="ops-trace-stream">{trace}</pre>
            </div>
          )}

          {activeTab === 'patch' && (
            <div className="ops-patch-viewer-container">
              <div className="ops-patch-info-bar">
                <Sparkles size={13} color="#f59e0b" />
                <span>
                  Automated Unified Diff Patch generated by Groq Llama 3.3 Diagnostic Engine:
                </span>
              </div>
              <pre className="ops-patch-diff-stream">{proposedPatch}</pre>
            </div>
          )}
        </div>

        {/* Quick Triage Actions Footer */}
        <div className="ops-workbench-footer">
          <div className="ops-footer-hint">
            <strong>Next Remediation Steps:</strong> Inspect the proposed patch or dispatch an approved runbook to resolve the connection pool outage.
          </div>
          <div className="ops-footer-btns">
            {typeof onNavigate === 'function' && (
              <>
                <button
                  type="button"
                  className="ops-btn-nav-triage"
                  onClick={() => onNavigate('ai')}
                >
                  <Sparkles size={13} />
                  <span>Troubleshoot with AI Copilot</span>
                </button>
                <button
                  type="button"
                  className="ops-btn-nav-runbook"
                  onClick={() => onNavigate('errors')}
                >
                  <Wrench size={13} />
                  <span>Dispatch Approved Runbook</span>
                </button>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
