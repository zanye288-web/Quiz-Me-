export type HomeWidgetId =
  | 'kpi_strip'
  | 'daily_learning_streak'
  | 'learning_path_preview'
  | 'daily_missions'
  | 'smart_recommendations'
  | 'sidebar_panels';

export interface HomeWidgetLayoutConfig {
  order: HomeWidgetId[];
  hidden: HomeWidgetId[];
}

const HOME_WIDGET_STORAGE_KEY = 'quizme_home_widget_layout_v2';

export const HOME_WIDGET_CATALOG: Array<{ id: HomeWidgetId; label: string; description: string }> = [
  {
    id: 'kpi_strip',
    label: 'Scholar KPI Strip',
    description: 'View Level XP, verified topic mastery, consistency streak, and 7-day summary',
  },
  {
    id: 'daily_learning_streak',
    label: 'Daily Learning Streak',
    description: 'Track your daily first-quiz streak completion, 7-day momentum, and next milestone',
  },
  {
    id: 'learning_path_preview',
    label: 'Learning Path Preview',
    description: 'Follow your milestone progression from Core Foundations to Scholar Peak',
  },
  {
    id: 'daily_missions',
    label: 'Daily Missions',
    description: 'Track adaptive daily missions and claim bonus XP rewards',
  },
  {
    id: 'smart_recommendations',
    label: 'Recommended Next Activities',
    description: 'See AI-calibrated next practice suggestions based on your mastery history',
  },
  {
    id: 'sidebar_panels',
    label: 'Subjects, Goals & Activity',
    description: 'Monitor subject mastery bars, revision alerts, learning goals, and recent quizzes',
  },
];

const VALID_IDS = new Set<HomeWidgetId>(HOME_WIDGET_CATALOG.map((w) => w.id));

export function createDefaultHomeWidgetLayout(): HomeWidgetLayoutConfig {
  return {
    order: HOME_WIDGET_CATALOG.map((w) => w.id),
    hidden: [],
  };
}

export function loadHomeWidgetLayout(): HomeWidgetLayoutConfig {
  const defaults = createDefaultHomeWidgetLayout();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(HOME_WIDGET_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<HomeWidgetLayoutConfig>;
    const savedOrder = Array.isArray(parsed.order)
      ? parsed.order.filter((id): id is HomeWidgetId => VALID_IDS.has(id as HomeWidgetId))
      : [];
    const missingIds = defaults.order.filter((id) => !savedOrder.includes(id));
    const order = [...savedOrder, ...missingIds];
    const hidden = Array.isArray(parsed.hidden)
      ? parsed.hidden.filter((id): id is HomeWidgetId => VALID_IDS.has(id as HomeWidgetId))
      : [];
    return {
      order: order.length > 0 ? order : defaults.order,
      hidden,
    };
  } catch {
    return defaults;
  }
}

export function saveHomeWidgetLayout(layout: HomeWidgetLayoutConfig): HomeWidgetLayoutConfig {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(HOME_WIDGET_STORAGE_KEY, JSON.stringify(layout));
    } catch {
      // ignore storage errors
    }
  }
  return layout;
}

export function moveHomeWidget(
  layout: HomeWidgetLayoutConfig,
  widgetId: HomeWidgetId,
  direction: 'up' | 'down'
): HomeWidgetLayoutConfig {
  const idx = layout.order.indexOf(widgetId);
  if (idx === -1) return layout;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= layout.order.length) return layout;
  const nextOrder = [...layout.order];
  const [item] = nextOrder.splice(idx, 1);
  nextOrder.splice(targetIdx, 0, item);
  return { ...layout, order: nextOrder };
}

export function toggleHomeWidgetVisibility(
  layout: HomeWidgetLayoutConfig,
  widgetId: HomeWidgetId
): HomeWidgetLayoutConfig {
  const isHidden = layout.hidden.includes(widgetId);
  return {
    ...layout,
    hidden: isHidden ? layout.hidden.filter((id) => id !== widgetId) : [...layout.hidden, widgetId],
  };
}

export function getSavedDashboardWidgets() {
  return loadHomeWidgetLayout().order;
}

export function saveDashboardWidgets(order: HomeWidgetId[]) {
  const current = loadHomeWidgetLayout();
  return saveHomeWidgetLayout({ ...current, order });
}
