// Adds the line that makes an app's android/app/build.gradle use the shared release signing
// (release-signing.gradle, next to this file). Both apps' withReleaseSigning config plugins call
// it, so `expo prebuild` puts the line back every time it regenerates android/.

// android/app → android → the app's folder → the repo root.
const APPLY_LINE = 'apply from: "../../../shared/android/release-signing.gradle"';

function addReleaseSigning(gradle) {
  if (gradle.includes(APPLY_LINE)) return gradle;
  const body = gradle.endsWith("\n") ? gradle : `${gradle}\n`;
  return `${body}\n${APPLY_LINE}\n`;
}

module.exports = { addReleaseSigning, APPLY_LINE };
