/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/jest/setup.js'],
  moduleNameMapper: {
    // The packages' own mocks import their native entries, which need a native
    // runtime under jest-expo. expo-router's test helper mocks with these paths,
    // so point them at small local mocks (jest/setup.js mocks the bare names).
    '^react-native-reanimated/mock$': '<rootDir>/jest/reanimated-mock.js',
    '^react-native-worklets/src/mock$': '<rootDir>/jest/worklets-mock.js',
    '^@solar-icons/react-native/.*$': '<rootDir>/jest/icon-stub.js',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testMatch: ['**/__tests__/**/*.test.{ts,tsx}'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/.*|native-base|react-native-svg|react-native-safe-area-context|nativewind|react-native-css-interop|@solar-icons/.*|@dc/.*|standard-navigation))',
  ],
};
