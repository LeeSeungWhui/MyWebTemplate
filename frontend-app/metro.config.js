const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname)

// The catalog is JSX-only. Its type definitions are loaded by src/styles.d.ts.
module.exports = withNativeWind(config, { input: './global.css', typescriptEnvPath: 'src/styles.d.ts' })