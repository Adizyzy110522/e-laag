// What the tests can see on `env`: the Worker's own bindings plus the migrations list.
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    PHOTOS: R2Bucket;
    TOKEN_SECRET: string;
    OWNER_PASSWORD_HASH: string;
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
  }
  // Lets `exports.default.fetch` in tests know it's our Worker.
  interface GlobalProps {
    mainModule: typeof import("../src/index");
  }
}
