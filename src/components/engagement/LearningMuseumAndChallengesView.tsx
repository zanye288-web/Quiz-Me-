import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Compass,
  Crown,
  Frame,
  Layers,
  Lock,
  Palette,
  Play,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { BADGE_CATALOG } from '../../types/badges';
import type { UserStats } from '../../types/quiz';
import type {
  AchievementShowcaseRoom,
  CustomChallengeRules,
  EngagementWorkspaceState,
  MilestoneAnimationStyle,
} from '../../types/engagement';
import {
  addItemToShowcaseRoom,
  COMMUNITY_CHALLENGE_CALENDAR,
  COSMETIC_WORKSHOP_CATALOG,
  createPersonalChallenge,
  createShowcaseRoom,
  hydrateEngagementState,
  joinCommunityChallengeEvent,
  KNOWLEDGE_CARDS_CATALOG,
  loadEngagementStateLocally,
  persistEngagementStateEverywhere,
  purchaseOrEquipCosmetic,
  resolveMilestoneAnimationBehavior,
  SEASONAL_COLLECTION_SETS,
  UNLOCKABLE_STUDY_ENVIRONMENTS,
  unlockOrEquipStudyEnvironment,
  validateChallengeRules,
} from '../../services/engagementEngine';

type MuseumSubTab =
  | 'cards'
  | 'showcase'
  | 'museum'
  | 'environments'
  | 'challenges'
  | 'workshop';

interface LearningMuseumAndChallengesViewProps {
  stats: UserStats;
  onLaunchChallengePractice?: (subject: string, topic: string, questionCount: number) => void;
  onOpenAchievementsTab?: () => void;
}

export const LearningMuseumAndChallengesView: React.FC<LearningMuseumAndChallengesViewProps> = ({
  stats,
  onLaunchChallengePractice,
  onOpenAchievementsTab,
}) => {
  const { user } = useAuth();
  const uid = user?.uid;
  const { setActiveWorld, reducedMotion: themeReducedMotion } = useTheme();
  const osReducedMotion = useReducedMotion();
  const prefersReducedMotion = Boolean(osReducedMotion || themeReducedMotion);

  const [subTab, setSubTab] = useState<MuseumSubTab>('cards');
  const [state, setState] = useState<EngagementWorkspaceState>(() =>
    loadEngagementStateLocally(uid)
  );
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Showcase Room curation state
  const [selectedRoomId, setSelectedRoomId] = useState<string>('room_hall_of_mastery');
  const [newRoomName, setNewRoomName] = useState<string>('');
  const [newRoomTheme, setNewRoomTheme] =
    useState<AchievementShowcaseRoom['themeStyle']>('atelier_warm');
  const [showcaseItemType, setShowcaseItemType] = useState<
    'knowledge_card' | 'badge' | 'museum_artifact'
  >('badge');
  const [showcaseItemId, setShowcaseItemId] = useState<string>('');

  // Challenge Builder form state
  const [chalTitle, setChalTitle] = useState<string>('Focused Accuracy Sprint');
  const [chalDesc, setChalDesc] = useState<string>('');
  const [chalSubject, setChalSubject] = useState<string>('Any Subject');
  const [chalMinQ, setChalMinQ] = useState<number>(6);
  const [chalAccuracy, setChalAccuracy] = useState<number>(85);
  const [chalTimeLimit, setChalTimeLimit] = useState<number>(15);
  const [chalAllowHints, setChalAllowHints] = useState<boolean>(false);
  const [chalCompletions, setChalCompletions] = useState<number>(2);

  // Milestone animation preview
  const [showMilestonePreview, setShowMilestonePreview] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    void hydrateEngagementState(uid).then((hydrated) => {
      if (!cancelled) {
        setState(hydrated);
        if (hydrated.showcaseRooms.length > 0) {
          setSelectedRoomId(hydrated.showcaseRooms[0].id);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const updateAndSave = async (next: EngagementWorkspaceState, message?: string) => {
    setState(next);
    await persistEngagementStateEverywhere(next, uid);
    if (message) setStatusBanner({ type: 'ok', text: message });
  };

  const unlockedBadges = useMemo(
    () => BADGE_CATALOG.filter((b) => b.checkUnlocked(stats)),
    [stats]
  );
  const unlockedBadgeIds = useMemo(
    () => new Set(unlockedBadges.map((b) => b.id)),
    [unlockedBadges]
  );

  const activeSeasonMeta = useMemo(
    () =>
      SEASONAL_COLLECTION_SETS.find((s) => s.seasonId === state.activeSeasonId) ||
      SEASONAL_COLLECTION_SETS[0],
    [state.activeSeasonId]
  );

  const ownedCardMap = useMemo(() => {
    const map = new Map<string, (typeof state.ownedCards)[number]>();
    state.ownedCards.forEach((c) => map.set(c.cardId, c));
    return map;
  }, [state.ownedCards]);

  const currentRoom =
    state.showcaseRooms.find((r) => r.id === selectedRoomId) || state.showcaseRooms[0];

  const animationBehavior = useMemo(
    () => resolveMilestoneAnimationBehavior(state.milestoneAnimation, prefersReducedMotion),
    [state.milestoneAnimation, prefersReducedMotion]
  );

  const challengeValidation = useMemo(
    () =>
      validateChallengeRules({
        targetAccuracyPct: chalAccuracy,
        minQuestions: chalMinQ,
        timeLimitMinutes: chalTimeLimit,
        allowHints: chalAllowHints,
        subjectFocus: chalSubject,
        targetCompletions: chalCompletions,
      }),
    [chalAccuracy, chalMinQ, chalTimeLimit, chalAllowHints, chalSubject, chalCompletions]
  );

  const navTabs: Array<{
    id: MuseumSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'cards', label: 'Knowledge Cards & Seasons', icon: Layers },
    { id: 'showcase', label: 'Showcase Rooms', icon: Crown },
    { id: 'museum', label: 'Learning Museum', icon: Frame },
    { id: 'environments', label: 'Study Environments', icon: Compass },
    { id: 'challenges', label: 'Challenges & Calendar', icon: Calendar },
    { id: 'workshop', label: 'Cosmetic Workshop & FX', icon: Palette },
  ];

  const handleCreateChallenge = async () => {
    const rules: CustomChallengeRules = {
      targetAccuracyPct: chalAccuracy,
      minQuestions: chalMinQ,
      timeLimitMinutes: chalTimeLimit,
      allowHints: chalAllowHints,
      subjectFocus: chalSubject,
      targetCompletions: chalCompletions,
    };
    try {
      const { updatedState, challenge } = createPersonalChallenge(state, {
        title: chalTitle,
        description: chalDesc,
        rules,
      });
      await updateAndSave(
        updatedState,
        `Created challenge "${challenge.title}" (+${challenge.cosmeticTokenReward} Curator Tokens on completion).`
      );
      setChalDesc('');
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to create challenge.',
      });
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <header
        className="p-6 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={{
          backgroundColor: 'var(--qm-card)',
          borderColor: 'var(--qm-border)',
          color: 'var(--qm-text)',
        }}
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider opacity-75">
            <Trophy className="w-4 h-4" />
            <span>Collectibles, Showcase &amp; Personal Challenges</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Learning Museum &amp; Engagement Gallery
          </h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--qm-text-secondary)' }}>
            Collect Knowledge Cards through verified mastery, curate unlocked badges into Showcase
            Rooms, build fair personal challenges, and unlock cosmetic themes with Curator Tokens.
            Cosmetics stay completely separate from academic mastery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            className="px-4 py-2.5 rounded-xl border text-xs space-y-0.5"
            style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
          >
            <div className="font-mono text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
              Active Season
            </div>
            <div className="font-bold">{activeSeasonMeta.name}</div>
          </div>

          <div
            className="px-4 py-2.5 rounded-xl border text-xs space-y-0.5"
            style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
          >
            <div className="font-mono text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
              Curator Tokens
            </div>
            <div className="font-extrabold text-sm">{state.cosmeticTokens} Tokens</div>
          </div>

          {onOpenAchievementsTab && (
            <button
              type="button"
              onClick={onOpenAchievementsTab}
              className="px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer hover:brightness-95"
              style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
            >
              View Achievements Catalog
            </button>
          )}
        </div>
      </header>

      {statusBanner && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl border flex items-center justify-between gap-3 text-xs font-medium"
          style={{
            backgroundColor: 'var(--qm-surface)',
            borderColor: 'var(--qm-border)',
            color: 'var(--qm-text)',
          }}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{statusBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div
        role="tablist"
        aria-label="Engagement gallery sections"
        className="flex flex-wrap gap-2 p-1.5 rounded-2xl border"
        style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
      >
        {navTabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(t.id)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all"
              style={
                active
                  ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                  : { color: 'var(--qm-text-secondary)' }
              }
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Collectible Knowledge Cards & Seasonal Sets */}
      {subTab === 'cards' && (
        <div className="space-y-6">
          {/* Seasonal Collection Progress */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Seasonal Collection Sets</h2>
                <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                  Seasonal sets rotate by calendar quarter while permanently preserving every card
                  you unlock.
                </p>
              </div>
              <span className="text-xs font-mono">
                Owned: {state.ownedCards.length} / {KNOWLEDGE_CARDS_CATALOG.length} Cards
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {SEASONAL_COLLECTION_SETS.map((season) => {
                const isActive = season.seasonId === state.activeSeasonId;
                const collectedInSet = season.cardIds.filter((cid) => ownedCardMap.has(cid)).length;
                const isCompleted = state.completedSeasonSetIds.includes(season.seasonId);
                return (
                  <div
                    key={season.seasonId}
                    className="p-3.5 rounded-xl border space-y-1.5 text-xs"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: isActive ? 'var(--qm-primary)' : 'var(--qm-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{season.name}</span>
                      <span className="font-mono text-[11px]">
                        {isCompleted ? 'Completed' : isActive ? 'Current' : 'Archive'}
                      </span>
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                      {season.tagline}
                    </p>
                    <div className="font-mono text-[11px] pt-1">
                      Set Progress: {collectedInSet}/{season.cardIds.length} · Bonus +
                      {season.completionTokenBonus} Tokens
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Collectible Knowledge Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {KNOWLEDGE_CARDS_CATALOG.map((card) => {
              const owned = ownedCardMap.get(card.id);
              return (
                <div
                  key={card.id}
                  className="p-4 rounded-2xl border flex flex-col justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--qm-card)',
                    borderColor: owned ? 'var(--qm-primary)' : 'var(--qm-border)',
                    opacity: owned ? 1 : 0.85,
                  }}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span>{card.domain}</span>
                      <span>{card.rarity}</span>
                    </div>
                    <h3 className="text-sm font-extrabold leading-snug">{card.title}</h3>
                    <div className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                      {card.subtitle}
                    </div>
                    <p className="text-xs leading-relaxed">{card.factSnippet}</p>
                  </div>

                  <div
                    className="pt-2.5 border-t space-y-1 text-[11px]"
                    style={{ borderColor: 'var(--qm-border)' }}
                  >
                    {owned ? (
                      <>
                        <div className="font-bold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                          <Check className="w-3.5 h-3.5" />
                          <span>Collected ({owned.finishId.replace(/_/g, ' ')})</span>
                        </div>
                        <div style={{ color: 'var(--qm-text-secondary)' }}>
                          Earned {owned.unlockedAt.slice(0, 10)} · +{card.cosmeticTokenValue} Tokens
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="font-semibold flex items-center gap-1.5">
                          <Lock className="w-3 h-3 shrink-0" />
                          <span>Unlock Condition</span>
                        </div>
                        <div style={{ color: 'var(--qm-text-secondary)' }}>
                          {card.unlockRequirementLabel}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Achievement Showcase Rooms */}
      {subTab === 'showcase' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <h2 className="text-base font-bold">Your Showcase Rooms</h2>
            <div className="space-y-2">
              {state.showcaseRooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setSelectedRoomId(room.id)}
                  className="w-full p-3 rounded-xl border text-left text-xs space-y-1 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor:
                      currentRoom?.id === room.id ? 'var(--qm-primary)' : 'var(--qm-border)',
                  }}
                >
                  <div className="font-bold flex items-center justify-between">
                    <span>{room.name}</span>
                    <span className="font-mono text-[11px]">
                      {room.featuredItems.length}/6 slots
                    </span>
                  </div>
                  <div style={{ color: 'var(--qm-text-secondary)' }}>{room.description}</div>
                </button>
              ))}
            </div>

            <div className="pt-3 border-t space-y-2.5 text-xs" style={{ borderColor: 'var(--qm-border)' }}>
              <div className="font-bold">Create Showcase Room</div>
              <input
                type="text"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="Room title (e.g. Calculus Trophy Hall)"
                className="w-full px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <select
                value={newRoomTheme}
                onChange={(e) =>
                  setNewRoomTheme(e.target.value as AchievementShowcaseRoom['themeStyle'])
                }
                className="w-full px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                <option value="gallery_classic">Gallery Classic</option>
                <option value="observatory_night">Observatory Night</option>
                <option value="atelier_warm">Atelier Warm</option>
                <option value="botanical_wing">Botanical Wing</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  const next = createShowcaseRoom(
                    state,
                    newRoomName || 'Scholar Showcase Room',
                    newRoomTheme,
                    'Curated gallery for verified milestones.'
                  );
                  await updateAndSave(next, 'Created new Showcase Room.');
                  setNewRoomName('');
                }}
                className="w-full py-2 rounded-xl font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
              >
                Create Room
              </button>
            </div>
          </div>

          <div
            className="lg:col-span-2 p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            {currentRoom && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold">{currentRoom.name}</h2>
                    <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                      Theme: {currentRoom.themeStyle.replace(/_/g, ' ')} · Lighting:{' '}
                      {state.equippedCosmetics.showcase_lighting.replace(/_/g, ' ')}
                    </p>
                  </div>
                </div>

                {/* Place unlocked item controls */}
                <div
                  className="p-3.5 rounded-xl border grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
                  style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                >
                  <select
                    value={showcaseItemType}
                    onChange={(e) => {
                      setShowcaseItemType(
                        e.target.value as 'knowledge_card' | 'badge' | 'museum_artifact'
                      );
                      setShowcaseItemId('');
                    }}
                    className="px-2.5 py-2 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    <option value="badge">Unlocked Achievement Badge ({unlockedBadges.length})</option>
                    <option value="knowledge_card">Owned Knowledge Card ({state.ownedCards.length})</option>
                    <option value="museum_artifact">Museum Exhibit ({state.museumExhibits.length})</option>
                  </select>

                  <select
                    value={showcaseItemId}
                    onChange={(e) => setShowcaseItemId(e.target.value)}
                    className="px-2.5 py-2 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    <option value="">Select earned item…</option>
                    {showcaseItemType === 'badge' &&
                      unlockedBadges.slice(0, 40).map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} ({b.tier})
                        </option>
                      ))}
                    {showcaseItemType === 'knowledge_card' &&
                      state.ownedCards.map((c) => {
                        const def = KNOWLEDGE_CARDS_CATALOG.find((d) => d.id === c.cardId);
                        return (
                          <option key={c.cardId} value={c.cardId}>
                            {def?.title || c.cardId}
                          </option>
                        );
                      })}
                    {showcaseItemType === 'museum_artifact' &&
                      state.museumExhibits.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.title} ({ex.scoreSummary || ex.subject})
                        </option>
                      ))}
                  </select>

                  <button
                    type="button"
                    disabled={!showcaseItemId}
                    onClick={async () => {
                      if (!showcaseItemId) return;
                      try {
                        const next = addItemToShowcaseRoom(
                          state,
                          currentRoom.id,
                          { itemType: showcaseItemType, itemId: showcaseItemId },
                          unlockedBadgeIds
                        );
                        await updateAndSave(next, 'Added item to Showcase Room.');
                      } catch (err) {
                        setStatusBanner({
                          type: 'err',
                          text: err instanceof Error ? err.message : 'Unable to showcase item.',
                        });
                      }
                    }}
                    className="px-3 py-2 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                  >
                    Place in Gallery
                  </button>
                </div>

                {/* Room Pedestal Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {currentRoom.featuredItems.length === 0 ? (
                    <div
                      className="sm:col-span-2 md:col-span-3 p-6 rounded-xl border text-center text-xs"
                      style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                    >
                      This room has 6 open pedestals. Earn badges or Knowledge Cards and place your
                      favorites here.
                    </div>
                  ) : (
                    currentRoom.featuredItems.map((slot) => {
                      let title = slot.itemId;
                      let sub: string = slot.itemType.replace(/_/g, ' ');
                      if (slot.itemType === 'badge') {
                        const b = BADGE_CATALOG.find((x) => x.id === slot.itemId);
                        if (b) {
                          title = b.title;
                          sub = `${b.tier} Badge`;
                        }
                      } else if (slot.itemType === 'knowledge_card') {
                        const c = KNOWLEDGE_CARDS_CATALOG.find((x) => x.id === slot.itemId);
                        if (c) {
                          title = c.title;
                          sub = `${c.rarity} Knowledge Card`;
                        }
                      } else {
                        const e = state.museumExhibits.find((x) => x.id === slot.itemId);
                        if (e) {
                          title = e.title;
                          sub = e.scoreSummary || e.subject;
                        }
                      }
                      return (
                        <div
                          key={`${slot.itemType}_${slot.itemId}`}
                          className="p-4 rounded-xl border space-y-1.5 text-xs"
                          style={{
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                          }}
                        >
                          <div className="font-mono text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                            Pedestal #{slot.slotIndex + 1} · {sub}
                          </div>
                          <div className="font-extrabold">{title}</div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Personal Learning Museum */}
      {subTab === 'museum' && (
        <div
          className="p-5 rounded-2xl border space-y-4"
          style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Personal Learning Museum</h2>
              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                Preserved academic achievements (80%+ accuracy on 5+ questions), challenge trophies,
                and seasonal relics with verifiable provenance.
              </p>
            </div>
            <span className="font-mono text-xs">
              Active Frame: {state.equippedCosmetics.museum_frame.replace(/_/g, ' ')}
            </span>
          </div>

          {state.museumExhibits.length === 0 ? (
            <div
              className="p-6 rounded-xl border text-center text-xs space-y-1"
              style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
            >
              <div className="font-bold">Museum Archive Empty</div>
              <p style={{ color: 'var(--qm-text-secondary)' }}>
                Score 80% or higher on any 5+ question assessment to curate your first exhibit with
                provenance metadata.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {state.museumExhibits.map((exhibit) => (
                <article
                  key={exhibit.id}
                  className="p-4 rounded-2xl border space-y-2 text-xs"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                  }}
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span>{exhibit.subject}</span>
                    <span>{exhibit.earnedAt.slice(0, 10)}</span>
                  </div>
                  <h3 className="text-sm font-extrabold">{exhibit.title}</h3>
                  <p style={{ color: 'var(--qm-text-secondary)' }}>{exhibit.provenanceSummary}</p>
                  <div className="font-mono text-[11px] pt-1">
                    Frame: {exhibit.frameStyle.replace(/_/g, ' ')}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Unlockable Study Environments */}
      {subTab === 'environments' && (
        <div
          className="p-5 rounded-2xl border space-y-4"
          style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
        >
          <div>
            <h2 className="text-base font-bold">Unlockable Study Environments</h2>
            <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
              Apply earned study worlds across Quiz-Me!. Starter accessibility themes remain freely
              accessible, while prestige worlds unlock through milestones or Curator Tokens.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {UNLOCKABLE_STUDY_ENVIRONMENTS.map((env) => {
              const unlocked = state.unlockedEnvironmentIds.includes(env.id);
              const equipped = state.equippedEnvironmentId === env.id;
              return (
                <div
                  key={env.id}
                  className="p-4 rounded-2xl border flex flex-col justify-between gap-3 text-xs"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: equipped ? 'var(--qm-primary)' : 'var(--qm-border)',
                  }}
                >
                  <div className="space-y-1.5">
                    <div className="font-mono text-[11px] opacity-75">
                      {env.unlockMode.replace(/_/g, ' ')}
                    </div>
                    <h3 className="text-sm font-extrabold">{env.name}</h3>
                    <p style={{ color: 'var(--qm-text-secondary)' }}>{env.description}</p>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const { updatedState, spec } = unlockOrEquipStudyEnvironment(state, env.id);
                        setActiveWorld(spec.worldId);
                        await updateAndSave(
                          updatedState,
                          `Applied "${spec.name}" study environment.`
                        );
                      } catch (err) {
                        setStatusBanner({
                          type: 'err',
                          text: err instanceof Error ? err.message : 'Cannot unlock environment yet.',
                        });
                      }
                    }}
                    className="w-full py-2 rounded-xl font-bold cursor-pointer"
                    style={
                      equipped
                        ? { backgroundColor: 'var(--qm-card)', border: '1px solid var(--qm-border)' }
                        : { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                    }
                  >
                    {equipped
                      ? 'Equipped World'
                      : unlocked
                      ? 'Activate Environment'
                      : env.tokenCost
                      ? `Unlock (${env.tokenCost} Tokens)`
                      : 'Milestone Locked'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: Custom Challenge Rules, Personal Builder & Community Calendar */}
      {subTab === 'challenges' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Personal Challenge Builder */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div>
              <h2 className="text-base font-bold">Personal Challenge Builder &amp; Custom Rules</h2>
              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                Configure fair mastery constraints (65–100% accuracy, 5+ questions) to challenge
                yourself and earn Curator Tokens without affecting exam grades.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <input
                type="text"
                value={chalTitle}
                onChange={(e) => setChalTitle(e.target.value)}
                placeholder="Challenge Title"
                className="w-full px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-semibold">Target Accuracy (%)</span>
                  <input
                    type="number"
                    min={65}
                    max={100}
                    value={chalAccuracy}
                    onChange={(e) => setChalAccuracy(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Minimum Questions</span>
                  <input
                    type="number"
                    min={5}
                    max={50}
                    value={chalMinQ}
                    onChange={(e) => setChalMinQ(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Time Cap (min, 0 = none)</span>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={chalTimeLimit}
                    onChange={(e) => setChalTimeLimit(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Completions Needed</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={chalCompletions}
                    onChange={(e) => setChalCompletions(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  />
                </label>
              </div>
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={chalSubject}
                  onChange={(e) => setChalSubject(e.target.value)}
                  placeholder="Subject focus (or Any Subject)"
                  className="flex-1 px-3 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                />
                <label className="flex items-center gap-1.5 font-semibold cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={chalAllowHints}
                    onChange={(e) => setChalAllowHints(e.target.checked)}
                  />
                  <span>Allow Hints</span>
                </label>
              </div>

              {!challengeValidation.valid && (
                <div className="text-rose-600 font-semibold">{challengeValidation.error}</div>
              )}

              <button
                type="button"
                disabled={!challengeValidation.valid}
                onClick={() => void handleCreateChallenge()}
                className="w-full py-2.5 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
              >
                Create Personal Challenge
              </button>
            </div>

            {/* Active Challenges List */}
            <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--qm-border)' }}>
              <div className="text-xs font-bold">Active &amp; Completed Challenges</div>
              {state.personalChallenges.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                  Create a custom challenge or join a community calendar event to begin.
                </p>
              ) : (
                state.personalChallenges.map((ch) => (
                  <div
                    key={ch.id}
                    className="p-3 rounded-xl border text-xs space-y-1.5"
                    style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{ch.title}</span>
                      <span className="font-mono text-[11px]">
                        {ch.currentCompletions}/{ch.rules.targetCompletions} · {ch.status}
                      </span>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                      {ch.rules.minQuestions}+ Qs · ≥{ch.rules.targetAccuracyPct}% accuracy ·{' '}
                      {ch.rules.allowHints ? 'Hints allowed' : 'No hints'} · +
                      {ch.cosmeticTokenReward} Tokens
                    </div>
                    {ch.status === 'active' && onLaunchChallengePractice && (
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchChallengePractice(
                            ch.rules.subjectFocus === 'Any Subject'
                              ? 'General Studies'
                              : ch.rules.subjectFocus,
                            ch.title,
                            ch.rules.minQuestions
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                        style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
                      >
                        <Play className="w-3 h-3" />
                        <span>Launch Practice Run</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Community Challenge Calendar */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div>
              <h2 className="text-base font-bold">Community Challenge Calendar</h2>
              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                Seasonal study challenges you can opt into alongside peers without duplicating
                live tournament leaderboards.
              </p>
            </div>

            <div className="space-y-3">
              {COMMUNITY_CHALLENGE_CALENDAR.map((ev) => {
                const joined = state.joinedCommunityEventIds.includes(ev.id);
                return (
                  <div
                    key={ev.id}
                    className="p-4 rounded-xl border text-xs space-y-2"
                    style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px]">{ev.weekLabel}</span>
                      <span className="font-mono text-[11px]">+{ev.cosmeticTokenReward} Tokens</span>
                    </div>
                    <div className="text-sm font-extrabold">{ev.title}</div>
                    <p style={{ color: 'var(--qm-text-secondary)' }}>{ev.theme}</p>
                    <div className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                      Rules: ≥{ev.rules.targetAccuracyPct}% accuracy on {ev.rules.minQuestions}+
                      questions ({ev.rules.targetCompletions} run
                      {ev.rules.targetCompletions > 1 ? 's' : ''})
                    </div>
                    <button
                      type="button"
                      disabled={joined}
                      onClick={async () => {
                        const next = joinCommunityChallengeEvent(state, ev.id);
                        await updateAndSave(next, `Joined "${ev.title}" challenge.`);
                      }}
                      className="px-3.5 py-1.5 rounded-xl font-bold cursor-pointer disabled:opacity-60"
                      style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                    >
                      {joined ? 'Joined Challenge' : 'Join Calendar Challenge'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: Cosmetic Customization Workshop & Achievement Milestone Animations */}
      {subTab === 'workshop' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div
            className="lg:col-span-2 p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div>
              <h2 className="text-base font-bold">Cosmetic Customization Workshop</h2>
              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                Customize Knowledge Card foils, Museum frames, showcase lighting, and milestone
                styles using Curator Tokens. Academic scores and grades are never sold or boosted.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {COSMETIC_WORKSHOP_CATALOG.map((item) => {
                const owned = state.ownedCosmeticIds.includes(item.id);
                const equipped = state.equippedCosmetics[item.category] === item.id;
                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl border text-xs flex flex-col justify-between gap-2.5"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: equipped ? 'var(--qm-primary)' : 'var(--qm-border)',
                    }}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] opacity-75">
                          {item.category.replace(/_/g, ' ')}
                        </span>
                        <span
                          className="w-4 h-4 rounded-sm border shrink-0"
                          style={{
                            backgroundColor: item.previewToken,
                            borderColor: 'var(--qm-border)',
                          }}
                        />
                      </div>
                      <div className="font-extrabold">{item.name}</div>
                      <p style={{ color: 'var(--qm-text-secondary)' }}>{item.description}</p>
                    </div>

                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const next = purchaseOrEquipCosmetic(state, item.id);
                          await updateAndSave(next, `Equipped "${item.name}".`);
                        } catch (err) {
                          setStatusBanner({
                            type: 'err',
                            text: err instanceof Error ? err.message : 'Unable to equip cosmetic.',
                          });
                        }
                      }}
                      className="w-full py-1.5 rounded-xl font-bold cursor-pointer"
                      style={
                        equipped
                          ? { backgroundColor: 'var(--qm-card)', border: '1px solid var(--qm-border)' }
                          : { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                      }
                    >
                      {equipped
                        ? 'Equipped'
                        : owned
                        ? 'Equip Cosmetic'
                        : `Unlock (${item.tokenCost} Tokens)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Achievement Milestone Animations & Reduced-Motion Studio */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div>
              <h2 className="text-base font-bold">Milestone Celebration Animations</h2>
              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                Automatically switches to a calm zero-particle fade whenever Reduced Motion is
                enabled in OS or Accessibility settings.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div
                className="p-3 rounded-xl border font-mono text-[11px]"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                Motion Status: {prefersReducedMotion ? 'Reduced Motion Active (Zero Particles)' : 'Standard Motion Enabled'} · Effective preset: {animationBehavior.style} ({animationBehavior.particlesCount} particles, {animationBehavior.durationMs}ms)
              </div>

              <label className="block space-y-1">
                <span className="font-semibold">Preferred Milestone Style</span>
                <select
                  value={state.milestoneAnimation.style}
                  onChange={async (e) => {
                    const next: EngagementWorkspaceState = {
                      ...state,
                      milestoneAnimation: {
                        ...state.milestoneAnimation,
                        style: e.target.value as MilestoneAnimationStyle,
                      },
                      updatedAt: new Date().toISOString(),
                    };
                    await updateAndSave(next, 'Updated milestone animation preference.');
                  }}
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="classic_confetti">Classic Confetti Burst</option>
                  <option value="prismatic_ring">Prismatic Compass Ring</option>
                  <option value="banner_slide">Calm Banner Slide</option>
                  <option value="minimal_fade">Minimal Static Fade (Accessible)</option>
                </select>
              </label>

              <button
                type="button"
                onClick={() => setShowMilestonePreview((v) => !v)}
                className="w-full py-2.5 rounded-xl font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
              >
                {showMilestonePreview ? 'Hide Celebration Preview' : 'Preview Milestone Animation'}
              </button>

              {showMilestonePreview && (
                <motion.div
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: animationBehavior.scaleFrom, y: 8 }
                  }
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: animationBehavior.durationMs / 1000 }}
                  className="p-4 rounded-xl border space-y-1.5 text-center"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-primary)',
                  }}
                >
                  <div className="font-extrabold text-sm">Milestone Celebrated!</div>
                  <div style={{ color: 'var(--qm-text-secondary)' }}>
                    Rendered with {animationBehavior.style.replace(/_/g, ' ')} ·{' '}
                    {animationBehavior.particlesCount} particles
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
