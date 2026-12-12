// E-laag: Dev is its own app. The only code it borrows from outside this folder is ../shared
// (plain TypeScript), so Metro just needs to be allowed to read that folder.
// Never point this at ../mobile: that would bundle a second copy of React Native.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, "../shared")];
// Compiled ../shared files need small helpers (@babel/runtime) that only live in this app's
// node_modules, so look there too.
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];



// Lets the offline map (assets/map/region8.pmtiles) and its label font (*.pbf) be bundled.
config.resolver.assetExts.push("pmtiles", "pbf");
module.exports = config;
