// Signs release builds with the owner's private release key. Each time `expo prebuild` regenerates
// android/, this puts back the line in android/app/build.gradle that applies the shared signing
// setup (shared/android/release-signing.gradle explains where the key lives).
const { withAppBuildGradle } = require("expo/config-plugins");
const { addReleaseSigning } = require("../../shared/android/releaseSigning.cjs");

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    c.modResults.contents = addReleaseSigning(c.modResults.contents);
    return c;
  });
};
