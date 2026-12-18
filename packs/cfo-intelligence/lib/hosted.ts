// True in the static GitHub Pages build (`npm run build:example`). That build has no server,
// so every screen reads the bundled capture and AI actions replay their captured samples.
export const HOSTED_EXAMPLE = process.env.NEXT_PUBLIC_HOSTED_EXAMPLE === 'true';
