import type { ExpoConfig } from 'expo/config';

// Plain-HTTP API (local dev: http://10.0.2.2:8081) needs cleartext traffic in Android builds.
// Production uses HTTPS and leaves it off.
const apiBase = process.env.EXPO_PUBLIC_API_BASE ?? 'http://10.0.2.2:8081';
const cleartext = apiBase.startsWith('http://');

const config: ExpoConfig = {
  name: 'HAGROTECHHS',
  slug: 'hagrotechhs',
  scheme: 'hagrotechhs',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  // French first: the iOS app language list and the permission prompts.
  locales: { fr: './locales/fr.json', en: './locales/en.json' },
  ios: {
    bundleIdentifier: 'com.holdyngs.hagrotechhs',
    supportsTablet: false,
    infoPlist: {
      CFBundleDevelopmentRegion: 'fr',
      NSLocationWhenInUseUsageDescription:
        'HAGROTECHHS utilise votre position pour centrer la carte sur votre parcelle et enregistrer son contour pendant le relevé GPS.',
    },
  },
  android: {
    package: 'com.holdyngs.hagrotechhs',
    adaptiveIcon: {
      backgroundColor: '#14532D',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    // Foreground location only: no background location (avoids the Play Store review for it).
    permissions: ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION'],
    blockedPermissions: ['ACCESS_BACKGROUND_LOCATION'],
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-sqlite',
    'expo-sharing',
    'expo-web-browser',
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'HAGROTECHHS utilise votre position pour centrer la carte sur votre parcelle et enregistrer son contour pendant le relevé GPS.',
        isAndroidBackgroundLocationEnabled: false,
        isIosBackgroundLocationEnabled: false,
      },
    ],
    ['expo-build-properties', { android: { usesCleartextTraffic: cleartext } }],
  ],
  experiments: { typedRoutes: false },
};

export default config;
