// True in the static GitHub Pages build (`npm run build:example`). That build has no server,
// so screens read the bundled sample data directly and the Identity Agent replays recorded answers.
export const HOSTED_EXAMPLE = process.env.NEXT_PUBLIC_HOSTED_EXAMPLE === 'true';
