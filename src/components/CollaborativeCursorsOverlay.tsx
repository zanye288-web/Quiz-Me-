import React from 'react';
import { Eye, EyeOff, RefreshCw, Settings2, Users, Wifi, WifiOff } from 'lucide-react';
import {
  ClassroomPresenceUser,
  RealtimeConnectionStatus,
  RemoteCursorPosition,
} from '../services/classroomPresenceService';

interface CollaborativeCursorsOverlayProps {
  cursors: RemoteCursorPosition[];
  visible: boolean;
  disableMotion?: boolean;
}

export const CollaborativeCursorsOverlay: React.FC<CollaborativeCursorsOverlayProps> = ({
  cursors,
  visible,
  disableMotion = false,
}) => {
  if (!visible || !cursors || cursors.length === 0) return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-40 overflow-hidden"
      aria-hidden="true"
    >
      {cursors.map((cursor) => (
        <div
          key={cursor.participantId}
          className={disableMotion ? 'absolute' : 'absolute transition-transform duration-75 ease-out'}
          style={{
            left: `${cursor.xPct}%`,
            top: `${cursor.yPct}%`,
            transform: cursor.isPressed ? 'scale(0.92)' : 'scale(1)',
          }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill={cursor.color || '#4f46e5'}
            stroke="#ffffff"
            strokeWidth="1.75"
            className="drop-shadow-sm"
          >
            <path d="M4 3l16 7-7 2.5L10.5 19z" />
          </svg>
          <div
            className="ml-3 -mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold text-white whitespace-nowrap shadow-sm"
            style={{ backgroundColor: cursor.color || '#4f46e5' }}
          >
            {cursor.displayName}
          </div>
        </div>
      ))}
    </div>
  );
};

interface ClassroomPresenceBarProps {
  connectionStatus: RealtimeConnectionStatus;
  roomLabel: string;
  selfUser: ClassroomPresenceUser;
  peers: ClassroomPresenceUser[];
  activeCursorsCount: number;
  showCursors: boolean;
  onToggleCursors: () => void;
  onRetryConnection: () => void;
  onOpenSupabaseSetup?: () => void;
}

export const ClassroomPresenceBar: React.FC<ClassroomPresenceBarProps> = ({
  connectionStatus,
  roomLabel,
  selfUser,
  peers,
  activeCursorsCount,
  showCursors,
  onToggleCursors,
  onRetryConnection,
  onOpenSupabaseSetup,
}) => {
  const isConnected = connectionStatus === 'connected';
  const statusLabel =
    connectionStatus === 'connected'
      ? 'Live Sync Connected'
      : connectionStatus === 'connecting'
      ? 'Connecting...'
      : connectionStatus === 'error'
      ? 'Sync Unavailable'
      : 'Local Offline Mode';

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 font-bold ${
            isConnected
              ? 'text-emerald-700 dark:text-emerald-400'
              : connectionStatus === 'error'
              ? 'text-rose-700 dark:text-rose-400'
              : 'text-slate-700 dark:text-slate-300'
          }`}
        >
          {isConnected ? (
            <Wifi className="w-3.5 h-3.5" />
          ) : (
            <WifiOff className="w-3.5 h-3.5" />
          )}
          <span>{statusLabel}</span>
        </span>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
          ·
        </span>
        <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
          Room: {roomLabel}
        </span>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
          ·
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 tabular-nums">
          <Users className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>
            {Math.max(1, peers.length)} active ({selfUser.displayName})
            {activeCursorsCount > 0 ? ` · ${activeCursorsCount} live cursors` : ''}
          </span>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleCursors}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 cursor-pointer"
        >
          {showCursors ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>{showCursors ? 'Cursors On' : 'Cursors Off'}</span>
        </button>

        {connectionStatus !== 'connected' && (
          <button
            type="button"
            onClick={onRetryConnection}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        )}

        {onOpenSupabaseSetup && (
          <button
            type="button"
            onClick={onOpenSupabaseSetup}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Realtime Setup</span>
          </button>
        )}
      </div>
    </div>
  );
};
