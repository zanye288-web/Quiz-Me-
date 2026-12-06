import {
  DEFAULT_CURSOR_STALE_MS,
  pickParticipantColor,
  normalizePointerToPercent,
  applyCursorBroadcast,
  removeCursorByParticipant,
  pruneStaleCursors,
  subscribeClassroomPresence,
  RealtimeConnectionStatus,
} from '../services/classroomPresenceService';

export function runClassroomPresenceTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, message: string) => {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`  [FAIL] ${message}`);
    }
  };

  console.log('\nRunning Classroom Presence Tests...');

  const colorA = pickParticipantColor('student-1');
  const colorA2 = pickParticipantColor('student-1');
  assert(colorA.startsWith('#') && colorA === colorA2, 'pickParticipantColor is deterministic per seed');

  const validPct = normalizePointerToPercent(150, 50, { left: 100, top: 0, width: 200, height: 100 });
  assert(validPct !== null && validPct.xPct === 25 && validPct.yPct === 50, 'normalizePointerToPercent maps pointer to 0-100 percentage');

  const outOfBounds = normalizePointerToPercent(50, 50, { left: 100, top: 0, width: 200, height: 100 });
  assert(outOfBounds === null, 'normalizePointerToPercent returns null outside bounds');

  const zeroRect = normalizePointerToPercent(10, 10, { left: 0, top: 0, width: 0, height: 100 });
  assert(zeroRect === null, 'normalizePointerToPercent guards zero-width bounding rects');

  const now = 10000;
  let cursors = applyCursorBroadcast(
    {},
    { participantId: 'self-1', displayName: 'Me', role: 'student', color: '#4f46e5', xPct: 10, yPct: 10 },
    'self-1',
    now
  );
  assert(Object.keys(cursors).length === 0, 'applyCursorBroadcast ignores self participant cursor');

  cursors = applyCursorBroadcast(
    cursors,
    { participantId: 'peer-1', displayName: 'Ada', role: 'teacher', color: '#0d9488', xPct: 42, yPct: 68, isPressed: true },
    'self-1',
    now
  );
  assert(
    Boolean(cursors['peer-1'] && cursors['peer-1'].xPct === 42 && cursors['peer-1'].isPressed),
    'applyCursorBroadcast stores remote peer cursor position'
  );

  const pruned = pruneStaleCursors(cursors, now + DEFAULT_CURSOR_STALE_MS + 100, DEFAULT_CURSOR_STALE_MS);
  assert(!pruned['peer-1'], 'pruneStaleCursors evicts stale cursors past threshold');

  const removed = removeCursorByParticipant(cursors, 'peer-1');
  assert(!removed['peer-1'], 'removeCursorByParticipant deletes cursor immediately');

  let observedStatus: RealtimeConnectionStatus | null = null;
  const handle = subscribeClassroomPresence({
    roomCodeOrId: 'ROOM42',
    selfUser: {
      participantId: 'self-1',
      uid: 'u-1',
      displayName: 'Test Scholar',
      role: 'student',
      color: '#4f46e5',
      joinedAt: new Date(now).toISOString(),
    },
    onStatusChange: (status) => {
      observedStatus = status;
    },
    onPeersChange: () => {},
    onCursorMove: () => {},
    onCursorLeave: () => {},
  });
  assert(
    observedStatus === 'offline' && typeof handle.disconnect === 'function',
    'subscribeClassroomPresence returns valid offline handle when Supabase is unconfigured'
  );
  handle.disconnect();

  console.log(`  Classroom Presence Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
