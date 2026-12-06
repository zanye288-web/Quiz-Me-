// ============================================================================
// QUIZ-ME! — UNIFIED INTERNAL LEARNING DOMAIN EVENT BUS
// Connects Student -> Learning Activity -> Assessment -> Evaluation ->
// Learning Profile -> Recommendation -> Next Activity without tight coupling.
// ============================================================================

export type LearningDomainEventMap = {
  'learning.activity_started': {
    sessionId: string;
    userId: string;
    activityType: 'quiz' | 'study_notes' | 'flashcards' | 'mistake_review' | 'oral_exam' | 'written_exam';
    subject: string;
    topic: string;
    timestamp: string;
  };
  'assessment.completed': {
    attemptId: string;
    userId: string;
    quizTitle: string;
    subject: string;
    topic: string;
    score: number;
    total: number;
    accuracyPercent: number;
    xpEarned: number;
    gemsEarned: number;
    verifiedEffort: boolean;
    improvedTopics: string[];
    newlyMasteredTopics: string[];
    timestamp: string;
  };
  'profile.mastery_updated': {
    userId: string;
    subject: string;
    topic: string;
    masteryPercent: number;
    stage: string;
    timestamp: string;
  };
  'mistake.reviewed': {
    userId: string;
    subject: string;
    topic: string;
    resolved: boolean;
    timestamp: string;
  };
  'notes.studied': {
    userId: string;
    subject: string;
    topic: string;
    timestamp: string;
  };
  'progression.reward_granted': {
    userId: string;
    sourceType: string;
    xpDelta: number;
    gemsDelta: number;
    newLevel: number;
    timestamp: string;
  };
  'recommendation.refreshed': {
    userId: string;
    topRecommendedTopic?: string;
    topActionType?: string;
    timestamp: string;
  };
};

export type LearningDomainEventName = keyof LearningDomainEventMap;
type EventListener<K extends LearningDomainEventName> = (payload: LearningDomainEventMap[K]) => void;

class DomainEventBus {
  private listeners = new Map<LearningDomainEventName, Set<EventListener<any>>>();
  private recentTrace: Array<{
    event: LearningDomainEventName;
    timestamp: string;
    summary: string;
  }> = [];

  on<K extends LearningDomainEventName>(event: K, listener: EventListener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }

  emit<K extends LearningDomainEventName>(event: K, payload: LearningDomainEventMap[K]): void {
    const summary =
      'quizTitle' in payload
        ? `${payload.quizTitle} (${payload.accuracyPercent}%)`
        : 'topic' in payload
        ? `${payload.subject}: ${payload.topic}`
        : `reward +${(payload as any).xpDelta ?? 0}XP`;

    this.recentTrace.unshift({
      event,
      timestamp: payload.timestamp || new Date().toISOString(),
      summary,
    });
    if (this.recentTrace.length > 50) {
      this.recentTrace.pop();
    }

    const set = this.listeners.get(event);
    if (!set) return;
    set.forEach((listener) => {
      try {
        listener(payload);
      } catch (err) {
        console.warn(`[DomainEventBus] Listener failed for ${event}:`, err);
      }
    });
  }

  getTraceHistory() {
    return [...this.recentTrace];
  }

  clearForTests() {
    this.listeners.clear();
    this.recentTrace = [];
  }
}

export const domainEvents = new DomainEventBus();
