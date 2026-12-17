// Entry for make.fun's boost-x-daily-20261217-2000 ("Boost make.fun's newest posts on X"), Node 22, standard
// library only. The entry is up to 4 quotes by @postduluaja of make.fun posts in the bounty's pool; the house reads
// POSTS.json from the repository and the posts' counts from X, so nothing this program writes is scored.
//
// What it does: reads POSTS.json from the repository root, checks it is {"posts": [...]} naming 1 to 4 distinct
// x.com / twitter.com status addresses, writes the list to /output/POSTS.json, and exits 0. A malformed file fails
// the run (exit 1). Every post must be made inside the bounty's window, but the window can only be read from a
// post's id, so a post outside it is a warning on stderr, never a failure.
//
// Outside the grader's container, MAKEFUN_BOT_DIR and MAKEFUN_OUTPUT_DIR stand in for /bot and /output:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const OPENS = Date.parse('2026-12-17T20:00:00Z');
const CLOSES = Date.parse('2026-12-18T20:00:00Z');
const MAX_POSTS = 4;

// x.com or twitter.com (optionally www. or mobile.), /<handle>/status/<id> or /i/web/status/<id>.
const STATUS_RE = /^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/(?:([A-Za-z0-9_]{1,15})|i\/web)\/status\/(\d{1,20})(?:[?#].*)?$/;

// X's ids are snowflakes: the top bits are milliseconds since 2010-11-04T01:42:54.657Z.
function postedAt(id: string): number {
  return Number(BigInt(id) >> 22n) + 1288834974657;
}

function fail(msg: string): never {
  console.error(`POSTS.json: ${msg}`);
  process.exit(1);
}

let doc: unknown;
try {
  doc = JSON.parse(readFileSync(join(BOT_DIR, 'POSTS.json'), 'utf8'));
} catch (err) {
  fail(`could not be read from ${BOT_DIR}: ${(err as Error).message}`);
}

const posts = (doc as { posts?: unknown })?.posts;
if (!Array.isArray(posts)) fail('must be {"posts": [...]}');
if (posts.length < 1 || posts.length > MAX_POSTS) fail(`names ${posts.length} posts; 1 to ${MAX_POSTS} are allowed`);

// The house refuses a post by @makefunai and a list from more than one account; an /i/web/ address names no handle,
// so it is checked only where one is given.
const seen = new Set<string>();
let account: string | undefined;
for (const [i, url] of posts.entries()) {
  if (typeof url !== 'string') fail(`item ${i + 1} is not a string`);
  const m = STATUS_RE.exec(url);
  if (!m) fail(`item ${i + 1} is not an x.com status address: ${url}`);
  const handle = m[1]?.toLowerCase();
  const id = m[2];
  if (handle === 'makefunai') fail(`item ${i + 1} is make.fun's own post; name our quote of it instead`);
  if (handle && account && handle !== account) fail(`item ${i + 1} is by @${handle}, the list's first post by @${account}`);
  account ??= handle;
  if (seen.has(id)) fail(`item ${i + 1} names post ${id} again`);
  seen.add(id);
  const t = postedAt(id);
  if (t < OPENS || t >= CLOSES) console.error(`warning: post ${id} was made ${new Date(t).toISOString()}, outside the window`);
}

mkdirSync(OUTPUT_DIR, { recursive: true });
writeFileSync(join(OUTPUT_DIR, 'POSTS.json'), JSON.stringify({ posts }) + '\n');
