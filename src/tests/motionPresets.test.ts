import {
  shouldAnimateUI,
  getIntensityMultiplier,
  getSpringTransition,
  getCategoryTransition,
  getViewTransitionProps,
  getStaggerCardProps,
  getScrollRevealProps,
  getQuestionStageProps,
  getPopoverSpringProps,
  getModalBackdropProps,
  getModalPanelProps,
  getDrawerPanelProps,
  getInteractiveTileProps,
} from '../utils/motionPresets';
import { computeClampedPupilOffset } from '../components/MascotAvatar';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

export function runMotionPresetsTests() {
  let passed = 0;
  let failed = 0;

  const test = (name: string, fn: () => void) => {
    try {
      fn();
      console.log(`  ✓ ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ✗ ${name}: ${err?.message || err}`);
      failed++;
    }
  };

  console.log('\nRunning Motion Presets Tests...');

  test('shouldAnimateUI respects reducedMotion, minimal, simple, and OS reduce overrides', () => {
    assert(shouldAnimateUI({}) === true, 'default should animate');
    assert(shouldAnimateUI({ animationStyle: 'bouncy', graphicsMode: 'medium' }) === true, 'bouncy + medium should animate');
    assert(shouldAnimateUI({ reducedMotion: true }) === false, 'reducedMotion disables animations');
    assert(shouldAnimateUI({ osReducedMotion: true }) === false, 'osReducedMotion disables animations by default');
    assert(
      shouldAnimateUI({ osReducedMotion: true, respectOsReducedMotion: false }) === true,
      'respectOsReducedMotion: false allows explicit user override over OS flag'
    );
    assert(shouldAnimateUI({ animationStyle: 'minimal' }) === false, 'minimal style disables animations');
    assert(shouldAnimateUI({ graphicsMode: 'simple' }) === false, 'simple graphics disables animations');
  });

  test('getIntensityMultiplier returns calibrated scalars for subtle, normal, and extra', () => {
    assert(getIntensityMultiplier('subtle') === 0.65, 'subtle scalar should be 0.65');
    assert(getIntensityMultiplier('normal') === 1, 'normal scalar should be 1');
    assert(getIntensityMultiplier('extra') === 1.25, 'extra scalar should be 1.25');
  });

  test('getSpringTransition returns distinct responsive spring tunings', () => {
    const bouncy = getSpringTransition('bouncy', 0.05);
    const snappy = getSpringTransition('snappy', 0);
    const smooth = getSpringTransition('smooth', 0.1);
    assert(bouncy.type === 'spring' && bouncy.delay === 0.05, 'bouncy delay preserved');
    assert(snappy.stiffness > bouncy.stiffness, 'snappy has higher stiffness');
    assert(smooth.damping > bouncy.damping, 'smooth has higher damping');
  });

  test('getCategoryTransition tunes subtle, expressive, celebratory, and immersive tiers', () => {
    const subtle = getCategoryTransition('subtle', { animationStyle: 'bouncy' }, 0.04) as any;
    const expressive = getCategoryTransition('expressive', { animationStyle: 'bouncy' }) as any;
    const celebratory = getCategoryTransition('celebratory', { animationStyle: 'bouncy', intensity: 'extra' }) as any;
    const immersive = getCategoryTransition('immersive', { animationStyle: 'smooth' }) as any;
    const disabled = getCategoryTransition('celebratory', { reducedMotion: true }) as any;

    assert(typeof subtle.duration === 'number' && subtle.delay === 0.04, 'subtle uses tween duration');
    assert(expressive.type === 'spring', 'expressive returns spring transition');
    assert(celebratory.type === 'spring' && celebratory.damping < 24, 'celebratory uses lively spring');
    assert(typeof immersive.duration === 'number' && immersive.duration > subtle.duration, 'immersive duration longer than subtle');
    assert(disabled.duration === 0 && disabled.delay === 0, 'disabled category collapses cleanly');
  });

  test('getViewTransitionProps and getStaggerCardProps disable initial offset under reduced motion', () => {
    const disabledView = getViewTransitionProps({ reducedMotion: true });
    assert(disabledView.initial === false, 'view initial disabled when reducedMotion');

    const activeView = getViewTransitionProps({ animationStyle: 'bouncy' });
    assert(typeof activeView.initial === 'object' && activeView.initial !== null, 'active view animates');

    const card0 = getStaggerCardProps(0, { animationStyle: 'bouncy' });
    const card2 = getStaggerCardProps(2, { animationStyle: 'bouncy' });
    const cardHuge = getStaggerCardProps(50, { animationStyle: 'bouncy' }, 0.28);
    assert((card2.transition as any).delay > (card0.transition as any).delay, 'later cards stagger cleanly');
    assert((cardHuge.transition as any).delay <= 0.28, 'stagger delay caps smoothly');
  });

  test('getScrollRevealProps uses once: true viewport and collapses when motion disabled', () => {
    const active = getScrollRevealProps({ animationStyle: 'smooth' }, 2);
    assert(active.viewport.once === true, 'scroll reveal plays once without scroll hijacking');
    assert(typeof active.initial === 'object' && active.initial !== null, 'active scroll reveal sets initial offset');

    const reduced = getScrollRevealProps({ reducedMotion: true }, 2);
    assert(reduced.initial === false, 'reduced scroll reveal skips initial offset');
  });

  test('getModalBackdropProps, getModalPanelProps, and getDrawerPanelProps handle all sides and reduced motion', () => {
    const backdrop = getModalBackdropProps({ animationStyle: 'bouncy' });
    const modal = getModalPanelProps({ animationStyle: 'bouncy' });
    const modalReduced = getModalPanelProps({ reducedMotion: true });
    const drawerLeft = getDrawerPanelProps('left', { animationStyle: 'snappy' });
    const drawerRight = getDrawerPanelProps('right', { animationStyle: 'snappy' });
    const drawerBottom = getDrawerPanelProps('bottom', { animationStyle: 'snappy' });
    const drawerReduced = getDrawerPanelProps('right', { graphicsMode: 'simple' });

    assert(backdrop.initial.opacity === 0 && backdrop.animate.opacity === 1, 'modal backdrop fades smoothly');
    assert((modal.initial as any).scale < 1 && (modal.animate as any).scale === 1, 'modal scales in');
    assert((modalReduced.transition as any).duration <= 0.1, 'reduced modal transitions fast');
    assert((drawerLeft.initial as any).x === '-100%', 'left drawer enters from left edge');
    assert((drawerRight.initial as any).x === '100%', 'right drawer enters from right edge');
    assert((drawerBottom.initial as any).y === '100%', 'bottom drawer enters from bottom edge');
    assert((drawerReduced.transition as any).duration <= 0.1, 'simple mode drawer collapses transition');
  });

  test('getQuestionStageProps, getPopoverSpringProps, and getInteractiveTileProps collapse cleanly when disabled', () => {
    assert(getQuestionStageProps({ graphicsMode: 'simple' }).initial === false, 'question stage honors simple mode');
    assert(getPopoverSpringProps({ osReducedMotion: true }).initial === false, 'popover honors OS reduce');
    assert(Object.keys(getInteractiveTileProps({ animationStyle: 'minimal' })).length === 0, 'tile props empty when minimal');
    assert(
      Object.keys(getInteractiveTileProps({ animationStyle: 'bouncy', cardHoverLiftEnabled: false })).length === 0,
      'tile props empty when cardHoverLiftEnabled is false'
    );
    const tileProps = getInteractiveTileProps({ animationStyle: 'bouncy' });
    assert(Boolean(tileProps.whileHover) && Boolean(tileProps.whileTap), 'tile hover/tap active in bouncy mode');
  });

  test('computeClampedPupilOffset centers tiny deltas and clamps large desktop offsets cleanly', () => {
    const deadzone = computeClampedPupilOffset(1.5, -2.0, 2.6);
    assert(deadzone.x === 0 && deadzone.y === 0, 'deadzone keeps gaze centered for tiny offsets');

    const farRight = computeClampedPupilOffset(1000, 0, 2.6);
    assert(Math.abs(farRight.x - 2.6) < 0.05 && farRight.y === 0, 'far right offset clamps cleanly to maxRadius');

    const diag = computeClampedPupilOffset(-500, 500, 2.4);
    const mag = Math.hypot(diag.x, diag.y);
    assert(mag <= 2.41 && diag.x < 0 && diag.y > 0, 'diagonal offset preserves direction and radius clamp');
  });

  console.log(`Motion Presets Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
