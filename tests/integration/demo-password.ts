// The shared password of the seeded demo accounts. There is no built-in default: set DEMO_PASSWORD (the value used as SEED_PASSWORD) before running the integration tests.
export const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? '';
if (!DEMO_PASSWORD) throw new Error('Set DEMO_PASSWORD to the password of the seeded demo accounts before running the integration tests.');
