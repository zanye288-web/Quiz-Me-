/**
 * Automated Unit Tests for Background Sync Service
 * Tests offline queueing, XP coalescing, deduplication, online reconnect flush,
 * and partial Firestore/Supabase failure recovery.
 */

import {
  configureSyncAdapters,
  enqueueQuizCompletionSync,
  enqueueXpUpdateSync,
  flushPendingSync,
  getBackgroundSyncStatus,
  getPendingSyncItems,
  removePendingQuizHistorySync,
  resetOutboxForTests,
  resetSyncAdapters,
  startBackgroundSyncService,
  stopBackgroundSyncService,
} from '../services/backgroundSyncService';
import { QuizHistoryRecord } from '../components/HistoryView';

function makeMockQuizRecord(id: string, title: string, xpEarned: number): QuizHistoryRecord {
  return {
    id,
    quizTitle: title,
    date: 'Nov 18, 2026',
    score: 8,
    total: 10,
    percentage: 80,
    timeSpentSeconds: 95,
    xpEarned,
    difficulty: 'Intermediate',
    persona: 'Student',
    quizData: {
      app_name: 'Quiz Me!',
      persona: 'Student',
      quiz_title: title,
      summary: 'Offline practice session',
      difficulty: 'Intermediate',
      questions: [],
    },
    answers: [
      { questionId: 1, isCorrect: true, userAnswer: 'A' },
      { questionId: 2, isCorrect: false, userAnswer: 'B' },
    ],
  };
}

export async function runBackgroundSyncTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✓ ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  console.log('\n--- Running Background Sync Service Test Suite ---');

  try {
    // -------------------------------------------------------------------------
    // Test 1: Offline queueing, XP coalescing & quiz deduplication
    // -------------------------------------------------------------------------
    await resetOutboxForTests();
    let online = false;
    let firestoreQuizCalls = 0;
    let firestoreXpCalls = 0;
    let supabaseQuizCalls = 0;
    let supabaseXpCalls = 0;
    let lastFirestoreXpDelta = 0;
    let lastSupabaseXpTotal = 0;

    configureSyncAdapters({
      checkOnline: () => online,
      pushQuizToFirestore: async () => {
        firestoreQuizCalls++;
      },
      pushXpToFirestore: async (_uid, payload) => {
        firestoreXpCalls++;
        lastFirestoreXpDelta = payload.xpDelta;
      },
      pushQuizToSupabase: async () => {
        supabaseQuizCalls++;
        return true;
      },
      pushXpToSupabase: async (_uid, profile) => {
        supabaseXpCalls++;
        lastSupabaseXpTotal = profile.cumulativeXp;
        return { success: true };
      },
      requestSwSync: async () => false,
    });

    const mockRecord = makeMockQuizRecord('record_offline_1', 'Thermodynamics Mock', 120);
    enqueueQuizCompletionSync({
      userId: 'user_sync_1',
      record: mockRecord,
    });
    // Enqueue same quiz record again to verify deduplication
    enqueueQuizCompletionSync({
      userId: 'user_sync_1',
      record: mockRecord,
    });

    // Enqueue multiple XP gains offline
    enqueueXpUpdateSync({
      userId: 'user_sync_1',
      xpDelta: 120,
      newTotalXp: 520,
      newLevel: 4,
    });
    enqueueXpUpdateSync({
      userId: 'user_sync_1',
      xpDelta: 30,
      newTotalXp: 550,
      newLevel: 4,
    });

    const offlineStatus = getBackgroundSyncStatus();
    const offlineItems = getPendingSyncItems();
    const xpItem = offlineItems.find((i) => i.type === 'xp_update');

    assert(offlineStatus.isOnline === false, 'Status detects device is offline');
    assert(
      offlineStatus.pendingQuizLogsCount === 1,
      'Duplicate quiz completion logs are deduplicated cleanly'
    );
    assert(
      offlineStatus.pendingXpUpdatesCount === 1 &&
        xpItem?.type === 'xp_update' &&
        xpItem.xpDelta === 150 &&
        xpItem.newTotalXp === 550,
      'Consecutive offline XP updates coalesce accurately without losing delta'
    );
    assert(
      firestoreQuizCalls === 0 && supabaseQuizCalls === 0 && firestoreXpCalls === 0 && supabaseXpCalls === 0,
      'No cloud sync calls fire while device is offline'
    );

    // -------------------------------------------------------------------------
    // Test 2: Reconnect flush delivers pending quiz logs & XP to both clouds
    // -------------------------------------------------------------------------
    online = true;
    const flushRes = await flushPendingSync({ force: true });
    const postFlushStatus = getBackgroundSyncStatus();

    assert(flushRes.online === true && flushRes.synced === 2 && flushRes.remaining === 0, 'Online flush drains all pending quiz logs & XP updates');
    assert(firestoreQuizCalls === 1 && supabaseQuizCalls === 1, 'Pending quiz completion pushed to both Firestore and Supabase');
    assert(
      firestoreXpCalls === 1 && supabaseXpCalls === 1 && lastFirestoreXpDelta === 150 && lastSupabaseXpTotal === 550,
      'Pending XP update pushed to both Firestore and Supabase with exact totals'
    );
    assert(postFlushStatus.pendingCount === 0 && postFlushStatus.lastError === null, 'Outbox is empty and error-free after sync');

    // -------------------------------------------------------------------------
    // Test 3: Partial failure recovery (Firestore succeeds, Supabase fails -> retry only Supabase)
    // -------------------------------------------------------------------------
    await resetOutboxForTests();
    firestoreQuizCalls = 0;
    firestoreXpCalls = 0;
    supabaseQuizCalls = 0;
    supabaseXpCalls = 0;
    let failSupabase = true;

    configureSyncAdapters({
      checkOnline: () => true,
      pushQuizToFirestore: async () => {
        firestoreQuizCalls++;
      },
      pushXpToFirestore: async () => {
        firestoreXpCalls++;
      },
      pushQuizToSupabase: async () => {
        supabaseQuizCalls++;
        return !failSupabase;
      },
      pushXpToSupabase: async () => {
        supabaseXpCalls++;
        return failSupabase ? { success: false, error: 'Supabase temporarily unreachable' } : { success: true };
      },
      requestSwSync: async () => false,
    });

    enqueueQuizCompletionSync({
      userId: 'user_sync_2',
      record: makeMockQuizRecord('record_partial_1', 'Cell Biology', 80),
      autoFlush: false,
    });
    enqueueXpUpdateSync({
      userId: 'user_sync_2',
      xpDelta: 80,
      newTotalXp: 880,
      newLevel: 5,
      autoFlush: false,
    });

    const partialRes = await flushPendingSync({ force: true });
    const partialItems = getPendingSyncItems();

    assert(
      partialRes.failed === 2 && partialRes.remaining === 2,
      'Partial failure retains items in outbox when Supabase fails'
    );
    assert(
      partialItems.every((i) => i.firestoreSynced === true && i.supabaseSynced === false),
      'Partial delivery marks Firestore synced while keeping Supabase pending'
    );

    // Recover Supabase and retry
    failSupabase = false;
    const retryRes = await flushPendingSync({ force: true });

    assert(retryRes.synced === 2 && retryRes.remaining === 0, 'Retry drains remaining items once Supabase recovers');
    assert(
      firestoreQuizCalls === 1 && firestoreXpCalls === 1,
      'Firestore is NOT called a second time during Supabase-only retry (idempotent)'
    );
    assert(
      supabaseQuizCalls === 2 && supabaseXpCalls === 2,
      'Supabase retry completes delivery cleanly'
    );

    // -------------------------------------------------------------------------
    // Test 4: Window 'online' event triggers automatic background flush
    // -------------------------------------------------------------------------
    await resetOutboxForTests();
    let testOnline = false;
    let autoFlushedQuiz = 0;
    let autoFlushedXp = 0;

    const hadWindow = typeof (globalThis as any).window !== 'undefined';
    const previousWindow = (globalThis as any).window;
    const listeners: Record<string, Array<(...args: any[]) => void>> = {};

    if (!hadWindow) {
      (globalThis as any).window = {
        addEventListener: (evt: string, fn: (...args: any[]) => void) => {
          listeners[evt] = listeners[evt] || [];
          listeners[evt].push(fn);
        },
        removeEventListener: (evt: string, fn: (...args: any[]) => void) => {
          listeners[evt] = (listeners[evt] || []).filter((f) => f !== fn);
        },
      };
    }

    try {
      configureSyncAdapters({
        checkOnline: () => testOnline,
        pushQuizToFirestore: async () => {
          autoFlushedQuiz++;
        },
        pushXpToFirestore: async () => {
          autoFlushedXp++;
        },
        pushQuizToSupabase: async () => true,
        pushXpToSupabase: async () => ({ success: true }),
        requestSwSync: async () => false,
      });

      startBackgroundSyncService();

      enqueueQuizCompletionSync({
        userId: 'user_sync_3',
        record: makeMockQuizRecord('record_event_1', 'Organic Chemistry', 95),
      });
      enqueueXpUpdateSync({
        userId: 'user_sync_3',
        xpDelta: 95,
        newTotalXp: 995,
        newLevel: 6,
      });

      assert(getPendingSyncItems().length === 2, 'Items stay queued while offline before online event');

      // Simulate browser reconnect
      testOnline = true;
      if (hadWindow) {
        previousWindow.dispatchEvent(new Event('online'));
      } else {
        (listeners['online'] || []).forEach((fn) => fn());
      }

      // Allow microtasks/promises triggered by the event listener to finish
      await new Promise((resolve) => setTimeout(resolve, 30));

      assert(
        autoFlushedQuiz === 1 && autoFlushedXp === 1 && getPendingSyncItems().length === 0,
        'Window online event automatically flushes pending quiz logs and XP updates'
      );
    } finally {
      stopBackgroundSyncService();
      if (!hadWindow) {
        delete (globalThis as any).window;
      }
    }

    // -------------------------------------------------------------------------
    // Test 4: Purging pending quiz history outbox on delete / clear-all
    // -------------------------------------------------------------------------
    await resetOutboxForTests();
    configureSyncAdapters({ checkOnline: () => false });

    enqueueQuizCompletionSync({
      userId: 'user_clear_1',
      record: makeMockQuizRecord('hist_1', 'Cell Biology', 40),
    });
    enqueueQuizCompletionSync({
      userId: 'user_clear_1',
      record: makeMockQuizRecord('hist_2', 'Linear Algebra', 60),
    });
    enqueueXpUpdateSync({
      userId: 'user_clear_1',
      xpDelta: 100,
      newTotalXp: 400,
      newLevel: 3,
    });
    enqueueQuizCompletionSync({
      userId: 'user_other',
      record: makeMockQuizRecord('hist_other', 'World History', 50),
    });

    const singleRemoved = removePendingQuizHistorySync('user_clear_1', 'hist_1');
    assert(
      singleRemoved === 1 &&
        getPendingSyncItems().some((i) => i.type === 'quiz_completion' && i.userId === 'user_clear_1' && i.record.id === 'hist_2'),
      'removePendingQuizHistorySync removes single target record while preserving sibling history items'
    );

    const allUserRemoved = removePendingQuizHistorySync('user_clear_1');
    assert(
      allUserRemoved === 1 &&
        getPendingSyncItems().filter((i) => i.userId === 'user_clear_1' && i.type === 'quiz_completion').length === 0 &&
        getPendingSyncItems().some((i) => i.userId === 'user_clear_1' && i.type === 'xp_update') &&
        getPendingSyncItems().some((i) => i.userId === 'user_other' && i.type === 'quiz_completion'),
      'removePendingQuizHistorySync clears all quiz history items for target user without wiping XP sync or other users'
    );
  } finally {
    await resetOutboxForTests();
    resetSyncAdapters();
  }

  return { passed, failed };
}
