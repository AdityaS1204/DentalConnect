// Minimal Reanimated stand-in for Jest. jest-expo resolves Reanimated's `.native`
// entry, which needs a native runtime (and the package's own mock imports that
// entry), so tests use this instead: animations jump straight to their end value.
const React = require('react');
const RN = require('react-native');

const ID = (x) => x;
const NOOP = () => {};

// Layout-animation builders: any chain (FadeIn.duration(160).easing(e)...) returns itself.
const builder = () =>
  new Proxy(function () {}, {
    get: (_t, prop) => (prop === 'build' ? () => ({}) : () => builder()),
    apply: () => builder(),
  });

const createAnimatedComponent = (Component) => {
  const Wrapped = React.forwardRef(
    ({ entering, exiting, layout, animatedProps, style, ...rest }, ref) =>
      React.createElement(Component, {
        ...rest,
        ...(animatedProps ?? {}),
        style: flattenAnimatedStyle(style),
        ref,
      }),
  );
  Wrapped.displayName = `Animated(${Component.displayName ?? Component.name ?? 'Component'})`;
  return Wrapped;
};

function flattenAnimatedStyle(style) {
  if (Array.isArray(style)) return style.map(flattenAnimatedStyle);
  return style;
}

const useSharedValue = (init) => {
  const ref = React.useRef(null);
  if (ref.current === null) ref.current = { value: init, get: () => ref.current.value, set: (v) => (ref.current.value = v) };
  return ref.current;
};

const withCallback = (value, cb) => {
  if (typeof cb === 'function') cb(true);
  return value;
};

const Easing = {
  bezier: () => ID,
  bezierFn: () => ID,
  linear: ID,
  ease: ID,
  quad: ID,
  cubic: ID,
  in: () => ID,
  out: () => ID,
  inOut: () => ID,
};

const Animated = {
  View: createAnimatedComponent(RN.View),
  Text: createAnimatedComponent(RN.Text),
  Image: createAnimatedComponent(RN.Image),
  ScrollView: createAnimatedComponent(RN.ScrollView),
  FlatList: createAnimatedComponent(RN.FlatList),
  createAnimatedComponent,
};

const layoutNames = [
  'FadeIn',
  'FadeOut',
  'FadeInUp',
  'FadeInDown',
  'FadeOutUp',
  'FadeOutDown',
  'ZoomIn',
  'ZoomOut',
  'SlideInDown',
  'SlideOutDown',
  'LinearTransition',
  'Layout',
];
const layouts = Object.fromEntries(layoutNames.map((n) => [n, builder()]));

module.exports = {
  __esModule: true,
  default: Animated,
  ...Animated,
  ...layouts,
  Easing,
  ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
  Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' },
  useSharedValue,
  useAnimatedStyle: (fn) => fn(),
  useAnimatedProps: (fn) => fn(),
  useDerivedValue: (fn) => ({ value: fn() }),
  useAnimatedReaction: NOOP,
  useReducedMotion: () => false,
  withTiming: (v, _c, cb) => withCallback(v, cb),
  withSpring: (v, _c, cb) => withCallback(v, cb),
  withDelay: (_d, v) => v,
  withSequence: (...vs) => vs[vs.length - 1],
  withRepeat: (v) => v,
  cancelAnimation: NOOP,
  interpolate: (_x, _input, output) => output[0],
  interpolateColor: (_x, _input, output) => output[0],
  runOnJS: (fn) => fn,
  runOnUI: (fn) => fn,
  // Used by react-native-gesture-handler when Reanimated is present.
  isSharedValue: (v) => !!v && typeof v === 'object' && 'value' in v && typeof v.get === 'function',
  useEvent: (cb) => cb,
  useHandler: () => ({ context: {}, doDependenciesDiffer: false, useWeb: true }),
  useComposedEventHandler: (handlers) => (e) => handlers.forEach((h) => h && h(e)),
  setGestureState: NOOP,
};

