import { getWorldArtUrl, getWorldHeroArtwork } from '../utils/worldArtwork';
import { VISUAL_WORLDS } from '../utils/visualWorlds';
import {
  HOME_WIDGET_CATALOG,
  createDefaultHomeWidgetLayout,
  moveHomeWidget,
  toggleHomeWidgetVisibility,
} from '../utils/dashboardWidgets';

export function runStepFOverhaulTests(): { passed: number; failed: number } {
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

  console.log('\nRunning Step F Overhaul Tests (Artwork & Dashboard Widgets)...');

  for (const world of VISUAL_WORLDS) {
    const artUrl = getWorldArtUrl(world.id);
    const hero = getWorldHeroArtwork(world.id);
    assert(artUrl.startsWith('data:image/svg+xml'), `getWorldArtUrl(${world.id}) returns self-contained SVG data URI`);
    assert(
      Boolean(hero.imageSrc && hero.scrimDark && hero.scrimLight && hero.worldTagline),
      `getWorldHeroArtwork(${world.id}) provides artwork, scrims, and tagline`
    );
  }

  const defaultLayout = createDefaultHomeWidgetLayout();
  assert(
    defaultLayout.order.length === HOME_WIDGET_CATALOG.length && defaultLayout.hidden.length === 0,
    'createDefaultHomeWidgetLayout includes all widgets visible by default'
  );

  const movedDown = moveHomeWidget(defaultLayout, defaultLayout.order[0], 'down');
  assert(movedDown.order[1] === defaultLayout.order[0], 'moveHomeWidget moves top widget down by 1 slot');

  const movedOutOfBounds = moveHomeWidget(defaultLayout, defaultLayout.order[0], 'up');
  assert(movedOutOfBounds.order[0] === defaultLayout.order[0], 'moveHomeWidget ignores out-of-bounds move');

  const hiddenToggle = toggleHomeWidgetVisibility(defaultLayout, 'daily_missions');
  assert(hiddenToggle.hidden.includes('daily_missions'), 'toggleHomeWidgetVisibility hides target widget');

  const shownToggle = toggleHomeWidgetVisibility(hiddenToggle, 'daily_missions');
  assert(!shownToggle.hidden.includes('daily_missions'), 'toggleHomeWidgetVisibility restores hidden widget');

  console.log(`  Step F Overhaul Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
