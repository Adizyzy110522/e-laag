// Lets the bundled offline map (assets/map/region8.pmtiles), road graph
// (assets/map/region8-roads.bin) and label font (assets/map/glyphs/*.pbf)
// be required as assets.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push("pmtiles", "mbtiles", "bin", "pbf");

// E-Laag shares a few rules with E-laag: Dev and the backend (place shape, amenities) from ../shared.
// It never imports anything from ../dev.
config.watchFolders = [path.resolve(__dirname, "../shared")];

module.exports = config;
