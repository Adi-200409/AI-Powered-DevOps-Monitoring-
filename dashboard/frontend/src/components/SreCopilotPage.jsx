import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot, Send, Sparkles, User } from 'lucide-react';

const QUICK_CHIPS = [
  'Run EC2 & app health check',
  'What is the real condition of the server?',
  'Analyze CPU, memory, disk & top processes',
  'Show latest application & error logs',
  'Why did this error happen?',
  'How do I fix this permanently in code?'
];

function renderInlineFormatting(text) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          style={{
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: '0.9em',
            padding: '1px 5px',
            borderRadius: '4px',
            background: 'rgba(148, 163, 184, 0.18)'
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function renderFormattedMessage(text) {
  const segments = String(text || '').split(/(```[\s\S]*?```)/g);
  return segments.map((segment, segIdx) => {
    if (segment.startsWith('```') && segment.endsWith('```')) {
      const inner = segment.replace(/^```[^\n]*\n?/, '').replace(/```$/, '');
      return (
        <pre
          key={segIdx}
          style={{
            margin: '6px 0',
            padding: '8px 10px',
            borderRadius: '6px',
            background: '#0f172a',
            color: '#e2e8f0',
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: '12px',
            overflowX: 'auto',
            whiteSpace: 'pre-wrap'
          }}
        >
          <code>{inner}</code>
        </pre>
      );
    }
    return segment
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line, lineIdx) => (
        <p key={`${segIdx}-${lineIdx}`} style={{ margin: '4px 0' }}>
          {renderInlineFormatting(line)}
        </p>
      ));
  });
}

export default function SreCopilotPage({
  incidents = [],
  activeIncident,
  selectedIncidentId,
  onSelectIncident
}) {
  const incident = activeIncident || incidents[0] || {
    id: 'inc-active',
    container: 'ec2-application',
    error_message: 'No active incident selected — ask general SRE questions below.'
  };

  const [chatMessages, setChatMessages] = useState([
    {
      sender: 'ai',
      text: `Hello! I'm your Groq SRE Copilot. I have full context on incident \`${incident.id}\` in \`${incident.container || 'application'}\`. How can I assist you with diagnosing or fixing this issue?`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);

  useEffect(() => {
    setChatMessages([
      {
        sender: 'ai',
        text: `Context switched to incident \`${incident.id}\` in \`${incident.container || 'application'}\`. Ask me anything about its root cause, logs, or remediation.`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  }, [incident.id]);

  const handleSendMessage = async (textOverride) => {
    const query = (textOverride || chatInput).trim();
    if (!query || isChatLoading) return;

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setChatMessages((prev) => [...prev, { sender: 'user', text: query, time: nowTime }]);
    if (!textOverride) setChatInput('');
    setIsChatLoading(true);

    try {
      const res = await fetch(`/api/incidents/${encodeURIComponent(incident.id)}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: query,
          history: chatMessages.map((m) => ({
            role: m.sender === 'ai' ? 'assistant' : 'user',
            content: m.text
          }))
        })
      });

      if (res.ok) {
        const data = await res.json();
        setChatMessages((prev) => [
          ...prev,
          {
            sender: 'ai',
            text: data.answer || 'No response received from Groq SRE Copilot.',
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
        return;
      }
    } catch {
      // fallback below
    } finally {
      setIsChatLoading(false);
    }

    setChatMessages((prev) => [
      ...prev,
      {
        sender: 'ai',
        text: `Unable to reach /api/incidents/${incident.id}/chat. Ensure the dashboard backend is running.`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%' }}>
      {incidents.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
            padding: '0.75rem 1rem',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '10px'
          }}
        >
          <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Target Incident Context:
          </span>
          <select
            className="clean-select"
            style={{ minWidth: '280px', maxWidth: '520px' }}
            value={selectedIncidentId || incident.id}
            onChange={(e) => onSelectIncident?.(e.target.value)}
          >
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.id} · {inc.container || 'app'} — {(inc.error_message || '').slice(0, 60)}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="clean-chat-card is-full-view">
        <div className="clean-card-title-row">
          <div className="clean-title-with-icon">
            <Bot size={18} className="clean-icon-purple" />
            <div>
              <h3>Interactive SRE Copilot</h3>
              <p className="clean-chat-card-subtitle">
                Ask questions, query live logs, or request step-by-step remediation guidance
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="clean-chat-scope-tag font-mono">Scoped to {incident.id}</span>
            <span className="clean-model-chip">LLaMA 3.3 70B</span>
          </div>
        </div>

        <div className="clean-chat-chips-row">
          {QUICK_CHIPS.map((chip, idx) => (
            <motion.button
              key={idx}
              type="button"
              className="clean-chat-chip"
              onClick={() => handleSendMessage(chip)}
              disabled={isChatLoading}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <Sparkles size={11} className="clean-chip-sparkle" />
              <span>{chip}</span>
            </motion.button>
          ))}
        </div>

        <div className="clean-chat-stream is-full-height">
          <AnimatePresence initial={false}>
            {chatMessages.map((msg, idx) => {
              const isAi = msg.sender === 'ai';
              return (
                <motion.div
                  key={idx}
                  className={`clean-chat-bubble-row ${isAi ? 'is-ai' : 'is-user'}`}
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="clean-chat-avatar">
                    {isAi ? <Bot size={15} /> : <User size={15} />}
                  </div>
                  <div className="clean-chat-bubble">
                    <div className="clean-chat-bubble-meta">
                      <span className="clean-chat-sender">{isAi ? 'Groq SRE Copilot' : 'Developer'}</span>
                      <span className="clean-chat-timestamp">{msg.time}</span>
                    </div>
                    <div className="clean-chat-text">
                      {renderFormattedMessage(msg.text)}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
          {isChatLoading && (
            <div className="clean-chat-bubble-row is-ai">
              <div className="clean-chat-avatar">
                <Bot size={15} />
              </div>
              <div className="clean-chat-bubble">
                <div className="clean-chat-loading-dots">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            </div>
          )}
        </div>

        <form
          className="clean-chat-input-bar"
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
        >
          <input
            type="text"
            placeholder="Ask a question about this incident (e.g. 'Why did port 5432 fail?', 'How to rollback?')..."
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            disabled={isChatLoading}
          />
          <button
            type="submit"
            className="clean-chat-send-btn"
            disabled={!chatInput.trim() || isChatLoading}
          >
            <Send size={14} />
            <span>Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
}
