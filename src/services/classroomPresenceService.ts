export type ClassroomPresenceUser = any;
export type ClassroomPresenceHandle = {
  disconnect: () => void;
  updatePresenceMeta?: (...args: any[]) => void;
  broadcastCursor?: (...args: any[]) => void;
  sendCursorMove: (xPct: number, yPct: number, isPressed?: boolean) => void;
  sendCursorLeave: () => void;
};
export type RealtimeConnectionStatus = 'connected' | 'connecting' | 'offline' | string;
export type RemoteCursorPosition = any;

export const DEFAULT_CURSOR_STALE_MS = 5000;

const PALETTE = ['#4f46e5', '#0d9488', '#d97706', '#e11d48', '#7c3aed', '#0284c7'];

export function pickParticipantColor(seed: string = ''): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}

export function normalizePointerToPercent(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number }
): { xPct: number; yPct: number } | null {
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  const xPct = ((clientX - rect.left) / rect.width) * 100;
  const yPct = ((clientY - rect.top) / rect.height) * 100;
  if (xPct < 0 || xPct > 100 || yPct < 0 || yPct > 100) return null;
  return { xPct, yPct };
}

export function applyCursorBroadcast(
  prev: Record<string, any> = {},
  payload: Record<string, any> | null,
  selfParticipantId: string,
  now: number = Date.now()
): Record<string, any> {
  if (!payload || !payload.participantId || payload.participantId === selfParticipantId) {
    return prev;
  }
  return {
    ...prev,
    [payload.participantId]: {
      ...payload,
      updatedAt: now,
    },
  };
}

export function removeCursorByParticipant(
  prev: Record<string, any> = {},
  participantId: string
): Record<string, any> {
  if (!prev[participantId]) return prev;
  const next = { ...prev };
  delete next[participantId];
  return next;
}

export function pruneStaleCursors(
  prev: Record<string, any> = {},
  now: number = Date.now(),
  staleMs: number = DEFAULT_CURSOR_STALE_MS
): Record<string, any> {
  const next: Record<string, any> = {};
  for (const [k, v] of Object.entries(prev)) {
    if (v && typeof v.updatedAt === 'number' && now - v.updatedAt <= staleMs) {
      next[k] = v;
    }
  }
  return next;
}

export function subscribeClassroomPresence(config: {
  roomCodeOrId?: string;
  selfUser?: any;
  onStatusChange?: (status: RealtimeConnectionStatus) => void;
  onPeersChange?: (peers: any[]) => void;
  onCursorMove?: (payload: any) => void;
  onCursorLeave?: (participantId: string) => void;
}): ClassroomPresenceHandle {
  config?.onStatusChange?.('offline');
  return {
    disconnect: () => {},
    updatePresenceMeta: () => {},
    broadcastCursor: () => {},
    sendCursorMove: () => {},
    sendCursorLeave: () => {},
  };
}

export function joinClassroomPresence(..._args: any[]) {}
export function leaveClassroomPresence(..._args: any[]) {}
export function updateCursorPosition(..._args: any[]) {}
