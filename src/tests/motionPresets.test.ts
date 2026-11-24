import {
  shouldAnimateUI,
  getSpringTransition,
  getViewTransitionProps,
  getStaggerCardProps,
  getQuestionStageProps,
  getPopoverSpringProps,
  getInteractiveTileProps,
} from '../utils/motionPresets';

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

  test('shouldAnimateUI respects reducedMotion, minimal, simple, and OS reduce flags', () => {
    assert(shouldAnimateUI({}) === true, 'default should animate');
    assert(shouldAnimateUI({ animationStyle: 'bouncy', graphicsMode: 'medium' }) === true, 'bouncy + medium should animate');
    assert(shouldAnimateUI({ reducedMotion: true }) === false, 'reducedMotion disables animations');
    assert(shouldAnimateUI({ osReducedMotion: true }) === false, 'osReducedMotion disables animations');
    assert(shouldAnimateUI({ animationStyle: 'minimal' }) === false, 'minimal style disables animations');
    assert(shouldAnimateUI({ graphicsMode: 'simple' }) === false, 'simple graphics disables animations');
  });

  test('getSpringTransition returns distinct responsive spring tunings', () => {
    const bouncy = getSpringTransition('bouncy', 0.05);
    const snappy = getSpringTransition('snappy', 0);
    const smooth = getSpringTransition('smooth', 0.1);
    assert(bouncy.type === 'spring' && bouncy.delay === 0.05, 'bouncy delay preserved');
    assert(snappy.stiffness > bouncy.stiffness, 'snappy has higher stiffness');
    assert(smooth.damping > bouncy.damping, 'smooth has higher damping');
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

  test('getQuestionStageProps, getPopoverSpringProps, and getInteractiveTileProps collapse cleanly when disabled', () => {
    assert(getQuestionStageProps({ graphicsMode: 'simple' }).initial === false, 'question stage honors simple mode');
    assert(getPopoverSpringProps({ osReducedMotion: true }).initial === false, 'popover honors OS reduce');
    assert(Object.keys(getInteractiveTileProps({ animationStyle: 'minimal' })).length === 0, 'tile props empty when minimal');
    const tileProps = getInteractiveTileProps({ animationStyle: 'bouncy' });
    assert(Boolean(tileProps.whileHover) && Boolean(tileProps.whileTap), 'tile hover/tap active in bouncy mode');
  });

  console.log(`Motion Presets Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
