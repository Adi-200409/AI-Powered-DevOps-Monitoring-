import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Flame,
  HardDrive,
  Clock,
  RotateCcw,
  ChevronUp,
  ChevronDown,
  Terminal,
  Activity,
  CheckCircle,
  Database,
  Cpu,
  Zap,
} from 'lucide-react';
import {
  triggerChaosDbFailure,
  triggerChaosHttp500,
  triggerChaosCpuSpike,
  triggerChaosMemorySpike,
  triggerChaosLatency,
  resetChaos,
  fetchChaosStatus,
} from '../services/api';

export default function ChaosPanel() {
  const [isOpen, setIsOpen] = useState(false);
  const [chaosStatus, setChaosStatus] = useState(null);
  const [loadingAction, setLoadingAction] = useState(null);
  const [lastLog, setLastLog] = useState(null);

  // Parameter inputs
  const [cpuSeconds, setCpuSeconds] = useState(30);
  const [memoryMb, setMemoryMb] = useState(200);
  const [latencyMs, setLatencyMs] = useState(3000);

  const refreshStatus = async () => {
    try {
      const data = await fetchChaosStatus();
      setChaosStatus(data);
    } catch (e) {
      // Backend may be returning 503 or unreachable
    }
  };

  useEffect(() => {
    refreshStatus();
    const interval = setInterval(refreshStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleAction = async (actionName, apiCall, params = {}) => {
    setLoadingAction(actionName);
    try {
      const result = await apiCall();
      setLastLog({
        type: 'success',
        action: actionName,
        timestamp: new Date().toLocaleTimeString(),
        data: result,
      });
    } catch (err) {
      setLastLog({
        type: 'error',
        action: actionName,
        timestamp: new Date().toLocaleTimeString(),
        data: { message: err.message },
      });
    } finally {
      setLoadingAction(null);
      refreshStatus();
    }
  };

  const hasActiveIncidents =
    chaosStatus?.db_failure_active ||
    chaosStatus?.latency_ms > 0 ||
    chaosStatus?.allocated_memory_mb > 0 ||
    chaosStatus?.cpu_spike_active;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-slate-900 border-t border-slate-700 shadow-2xl transition-all duration-300">
      
      {/* Top Banner / Toggle Bar */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between cursor-pointer select-none text-white hover:bg-slate-800/80 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-600 text-white shadow-sm shadow-rose-600/40">
            <Zap className="h-4 w-4" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-400">
              Chaos Engineering Panel
            </span>
            <span className="text-xs text-slate-400 hidden sm:inline">
              (Live Fault Injection for Prometheus, Loki & AI RCA)
            </span>
          </div>

          {/* Incident Status Pill */}
          {hasActiveIncidents ? (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse">
              <AlertTriangle className="h-3 w-3 text-rose-400" />
              Incidents Active
            </span>
          ) : (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              <CheckCircle className="h-3 w-3 text-emerald-400" />
              Normal Baseline
            </span>
          )}
        </div>

        <div className="flex items-center gap-4 text-xs">
          {chaosStatus && (
            <div className="hidden md:flex items-center gap-3 text-slate-300 font-mono text-[11px]">
              <span className={chaosStatus.db_failure_active ? 'text-rose-400 font-bold' : ''}>
                DB: {chaosStatus.db_failure_active ? 'FAILED (503)' : 'UP'}
              </span>
              <span>•</span>
              <span className={chaosStatus.latency_ms > 0 ? 'text-amber-400 font-bold' : ''}>
                Delay: {chaosStatus.latency_ms}ms
              </span>
              <span>•</span>
              <span className={chaosStatus.allocated_memory_mb > 0 ? 'text-amber-400 font-bold' : ''}>
                RAM Buffer: {chaosStatus.allocated_memory_mb.toFixed(0)}MB
              </span>
              <span>•</span>
              <span className={chaosStatus.cpu_spike_active ? 'text-rose-400 font-bold' : ''}>
                CPU Spike: {chaosStatus.cpu_spike_active ? 'ACTIVE' : 'IDLE'}
              </span>
            </div>
          )}

          <div className="flex items-center gap-1 text-slate-400">
            <span className="text-[11px] font-semibold">{isOpen ? 'Hide' : 'Expand'}</span>
            {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </div>
        </div>
      </div>

      {/* Expanded Controls Drawer */}
      {isOpen && (
        <div className="max-w-7xl mx-auto px-4 pb-5 pt-3 border-t border-slate-800 text-slate-200">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            
            {/* 1. Database Failure Fault */}
            <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700/80 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-400 flex items-center gap-1.5">
                    <Database className="h-4 w-4" /> 1. Database Connection Drop
                  </span>
                  <span className="text-[10px] font-mono bg-slate-900 px-1.5 py-0.5 rounded text-rose-300">
                    HTTP 503
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Simulates PostgreSQL socket failure & generates authentic psycopg2 stack trace for Loki & AI RCA.
                </p>
              </div>
              <button
                onClick={() => handleAction('DB Failure', triggerChaosDbFailure)}
                disabled={loadingAction === 'DB Failure'}
                className="mt-3 w-full py-1.5 px-3 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors"
              >
                {loadingAction === 'DB Failure' ? 'Injecting Fault...' : 'Trigger DB Outage (503)'}
              </button>
            </div>

            {/* 2. Unhandled HTTP 500 Fault */}
            <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700/80 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4" /> 2. Unhandled Exception
                  </span>
                  <span className="text-[10px] font-mono bg-slate-900 px-1.5 py-0.5 rounded text-amber-300">
                    HTTP 500
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Triggers runtime calculation failure with Python file/line traceback to test error rate alerts.
                </p>
              </div>
              <button
                onClick={() => handleAction('HTTP 500', triggerChaosHttp500)}
                disabled={loadingAction === 'HTTP 500'}
                className="mt-3 w-full py-1.5 px-3 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors"
              >
                {loadingAction === 'HTTP 500' ? 'Triggering...' : 'Trigger 500 Error'}
              </button>
            </div>

            {/* 3. CPU Spike Fault */}
            <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700/80 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-orange-400 flex items-center gap-1.5">
                    <Cpu className="h-4 w-4" /> 3. Container CPU Saturation
                  </span>
                  <span className="text-[10px] font-mono bg-slate-900 px-1.5 py-0.5 rounded text-orange-300">
                    cAdvisor
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-[11px] text-slate-400">Duration (sec):</span>
                  <input
                    type="number"
                    min="5"
                    max="180"
                    value={cpuSeconds}
                    onChange={(e) => setCpuSeconds(Number(e.target.value))}
                    className="w-16 px-2 py-0.5 bg-slate-900 text-white text-xs rounded border border-slate-700 text-center font-mono"
                  />
                </div>
              </div>
              <button
                onClick={() => handleAction('CPU Spike', () => triggerChaosCpuSpike(cpuSeconds))}
                disabled={loadingAction === 'CPU Spike'}
                className="mt-3 w-full py-1.5 px-3 bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors"
              >
                {loadingAction === 'CPU Spike' ? 'Saturating CPU...' : `Spike CPU (${cpuSeconds}s)`}
              </button>
            </div>

            {/* 4. Memory Spike Fault */}
            <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700/80 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-purple-400 flex items-center gap-1.5">
                    <HardDrive className="h-4 w-4" /> 4. Container RAM Pressure
                  </span>
                  <span className="text-[10px] font-mono bg-slate-900 px-1.5 py-0.5 rounded text-purple-300">
                    OOM / Alerts
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-[11px] text-slate-400">Allocate (MB):</span>
                  <input
                    type="number"
                    min="50"
                    max="800"
                    step="50"
                    value={memoryMb}
                    onChange={(e) => setMemoryMb(Number(e.target.value))}
                    className="w-16 px-2 py-0.5 bg-slate-900 text-white text-xs rounded border border-slate-700 text-center font-mono"
                  />
                </div>
              </div>
              <button
                onClick={() => handleAction('Memory Spike', () => triggerChaosMemorySpike(memoryMb))}
                disabled={loadingAction === 'Memory Spike'}
                className="mt-3 w-full py-1.5 px-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors"
              >
                {loadingAction === 'Memory Spike' ? 'Allocating...' : `Spike Memory (+${memoryMb}MB)`}
              </button>
            </div>

            {/* 5. API Latency Fault */}
            <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700/80 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-cyan-400 flex items-center gap-1.5">
                    <Clock className="h-4 w-4" /> 5. Latency Degradation
                  </span>
                  <span className="text-[10px] font-mono bg-slate-900 px-1.5 py-0.5 rounded text-cyan-300">
                    p99 / Histogram
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-[11px] text-slate-400">Delay (ms):</span>
                  <input
                    type="number"
                    min="500"
                    max="15000"
                    step="500"
                    value={latencyMs}
                    onChange={(e) => setLatencyMs(Number(e.target.value))}
                    className="w-20 px-2 py-0.5 bg-slate-900 text-white text-xs rounded border border-slate-700 text-center font-mono"
                  />
                </div>
              </div>
              <button
                onClick={() => handleAction('Latency Delay', () => triggerChaosLatency(latencyMs))}
                disabled={loadingAction === 'Latency Delay'}
                className="mt-3 w-full py-1.5 px-3 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors"
              >
                {loadingAction === 'Latency Delay' ? 'Applying...' : `Inject Delay (${latencyMs}ms)`}
              </button>
            </div>

            {/* 6. Reset System State */}
            <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700/80 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                    <RotateCcw className="h-4 w-4" /> 6. Recover & Reset
                  </span>
                  <span className="text-[10px] font-mono bg-slate-900 px-1.5 py-0.5 rounded text-emerald-300">
                    Baseline
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Re-enables database connectivity, cancels CPU spikes, clears allocated RAM, and resets latency to 0ms.
                </p>
              </div>
              <button
                onClick={() => handleAction('Reset Baseline', resetChaos)}
                disabled={loadingAction === 'Reset Baseline'}
                className="mt-3 w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{loadingAction === 'Reset Baseline' ? 'Recovering...' : 'Reset All Faults to Normal'}</span>
              </button>
            </div>
          </div>

          {/* Incident Log / Console Output */}
          {lastLog && (
            <div className="mt-3 p-2.5 bg-slate-950 rounded-lg border border-slate-800 text-[11px] font-mono flex items-start gap-2">
              <Terminal className="h-3.5 w-3.5 text-sky-400 flex-shrink-0 mt-0.5" />
              <div className="overflow-x-auto w-full">
                <span className="text-slate-400">[{lastLog.timestamp}]</span>{' '}
                <span className="text-sky-400 font-semibold">{lastLog.action}:</span>{' '}
                <span className={lastLog.type === 'error' ? 'text-rose-400' : 'text-slate-300'}>
                  {JSON.stringify(lastLog.data)}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
