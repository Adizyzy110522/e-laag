// E-laag: Dev is its own app. The only code it borrows from outside this folder is ../shared
// (plain TypeScript with no imports), so Metro just needs to be allowed to read that folder.
// Never point this at ../mobile: that would bundle a second copy of React Native.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, "../shared")];



// Lets the offline map (assets/map/region8.pmtiles) and its label font (*.pbf) be bundled.
config.resolver.assetExts.push("pmtiles", "pbf");
module.exports = config;
