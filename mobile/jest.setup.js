/* Native modules the screens touch, replaced with small fakes. */

jest.mock('react-native-webview', () => {
  const R = require('react');
  const { View } = require('react-native');
  const WebView = R.forwardRef((props, _ref) => R.createElement(View, { testID: props.testID ?? 'webview' }));
  return { __esModule: true, WebView, default: WebView };
});

jest.mock('expo-location', () => {
  const fix = { coords: { latitude: 12.3714, longitude: -1.5197, accuracy: 5 }, timestamp: 1 };
  const state = { watchCb: null };
  return {
    __state: state,
    Accuracy: { High: 4, BestForNavigation: 6 },
    getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
    requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
    getLastKnownPositionAsync: jest.fn(async () => null),
    getCurrentPositionAsync: jest.fn(async () => fix),
    watchPositionAsync: jest.fn(async (_o, cb) => {
      state.watchCb = cb;
      return { remove: () => { state.watchCb = null; } };
    }),
  };
});

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}));

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(async () => ({ type: 'dismiss' })) }));

jest.mock('expo-secure-store', () => {
  const m = new Map();
  return {
    getItemAsync: jest.fn(async (k) => m.get(k) ?? null),
    setItemAsync: jest.fn(async (k, v) => { m.set(k, v); }),
    deleteItemAsync: jest.fn(async (k) => { m.delete(k); }),
  };
});

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: { cache: '/cache' } }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn() }));

// expo-router: a recordable router; params set per test through `__setParams`.
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  let params = {};
  return {
    __router: router,
    __setParams: (p) => { params = p; },
    useRouter: () => router,
    useLocalSearchParams: () => params,
    useFocusEffect: (cb) => { require('react').useEffect(cb, [cb]); },
    Redirect: () => null,
  };
});
