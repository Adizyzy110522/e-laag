// In tests, the built-in snapshot is the sample places, never the live backend's data,
// so tests don't change when the owner edits places in Dev.
const { places } = require("../src/data/mock");
module.exports = { version: 0, places };
