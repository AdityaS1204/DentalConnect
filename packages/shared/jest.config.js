/** @type {import('jest').Config} */
module.exports = {
  // Pure TypeScript logic — a plain Node environment, not the jest-expo preset
  // (which installs the Expo "winter" runtime and breaks outside an app).
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.ts'],
  transform: {
    '^.+\\.(t|j)sx?$': ['babel-jest', { presets: ['babel-preset-expo'] }],
  },
};
