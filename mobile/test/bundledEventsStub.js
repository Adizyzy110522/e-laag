// In tests, the built-in events are the sample events, never the live backend's data.
const { events } = require("../src/data/mock");
module.exports = { version: 0, events };
