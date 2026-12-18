// True in the static GitHub Pages build (`npm run build:example`). That build has no server,
// so screens use the bundled sample data and AI panels replay captured answers.
export const HOSTED_EXAMPLE = process.env.NEXT_PUBLIC_HOSTED_EXAMPLE === 'true';
// Prefix for files in public/. Must match basePath in next.config.ts; scripts/build-hosted-example.mjs
// sets NEXT_PUBLIC_BASE_PATH from PAGES_BASE_PATH so the two agree.
export const BASE_PATH = HOSTED_EXAMPLE ? (process.env.NEXT_PUBLIC_BASE_PATH || '/try').replace(/\/+$/, '') : '';
export const REPO = 'https://github.com/sfc-gh-ooral/snow-packs/tree/main/packs/auto-finance-portfolio-analytics';
