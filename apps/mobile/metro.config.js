const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// expo-sqlite web support (per Expo SDK 58 SQLite docs): allow .wasm assets so
// Metro can resolve the web wa-sqlite build during bundling, and set COOP/COEP
// headers so the web runtime can use SharedArrayBuffer. The localStorage shim
// itself is a no-op on web, but Metro still resolves the web build at bundle time.
config.resolver.assetExts.push("wasm");

config.server = config.server || {};
config.server.enhanceMiddleware = (middleware) => {
  return (req, res, next) => {
    res.setHeader("Cross-Origin-Embedder-Policy", "credentialless");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    return middleware(req, res, next);
  };
};

module.exports = withNativeWind(config, { input: "./src/global.css" });
