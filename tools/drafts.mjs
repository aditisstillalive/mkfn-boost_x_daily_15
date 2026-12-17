// Checks the drafts in POST_TEXT.md (boost-x-daily-20261217-2000) before anything is posted.
// usage: node tools/drafts.mjs [POST_TEXT.md]
//
// A draft is a "**Q<n>.**" heading line naming the make.fun post it quotes (x.com/makefunai/status/<id>), its text as
// "> " lines, and a "[Quote it](...)" link. Rules checked per draft:
//   length   X-weighted length incl. the quote link X appends (23 + space) inside 185-215 (and so under 280)
//   shape    3 lines: opener (no "?"), "@makefunai <code>", closing question; exactly one "?", at the end
//   voice    "lo" not "lu"; opener first words all different; at most one "wkwk" across the set
//   codes    one of this bounty's 4 play codes, each used once; quoted post >= pool floor, each quoted once
//   overlap  distinct-word overlap < 25% vs every post of _09.._14 and vs the other drafts, words read as the house
//            does (links, make.fun, @mentions, play codes set aside; case and punctuation ignored)
//   link     the Quote-it link equals the intent URL built from the text and the quoted post
import { readFileSync } from 'node:fs';

const FILE = process.argv[2] ?? new URL('../POST_TEXT.md', import.meta.url).pathname;
const FLOOR = 2130763312912814529n;
const CODES = ['makefun-atrium-steeple-toboggan', 'makefun-jukebox-flipper-wicker', 'makefun-mantis-trout-apple', 'makefun-map-whale-hive'];
const PAST = ['09', '10', '11', '12', '13', '14'].map((n) => `${process.env.HOME}/workspace/mkfn-boost_x_daily_${n}/POST_TEXT.md`);
const URL_RE = /https?:\/\/\S+/g;
const CODE_RE = /makefun-[a-z]+-[a-z]+-[a-z]+/gi;

const xLength = (text) => {
  let n = 0;
  for (const ch of text.replace(URL_RE, () => { n += 23; return ''; })) {
    const c = ch.codePointAt(0);
    n += c <= 0x10ff || (c >= 0x2000 && c <= 0x200d) || (c >= 0x2010 && c <= 0x201f) || (c >= 0x2032 && c <= 0x2037) ? 1 : 2;
  }
  return n;
};

const words = (text) => new Set(
  text.replace(URL_RE, ' ').replace(CODE_RE, ' ').replace(/@\w+/g, ' ').replace(/\bmake\.fun\b/gi, ' ').toLowerCase()
    .match(/[\p{L}\p{N}$][\p{L}\p{N}$.,']*[\p{L}\p{N}]|[\p{L}\p{N}]/gu) ?? [],
);

const overlap = (a, b) => {
  const shared = [...a].filter((w) => b.has(w));
  return { share: shared.length / (new Set([...a, ...b]).size || 1), shared };
};

// Every run of "> " lines in a markdown file is one post's text.
const quoteBlocks = (text) => {
  const out = [];
  let cur = null;
  for (const line of [...text.split('\n'), '']) {
    if (line.startsWith('> ')) (cur ??= []).push(line.slice(2));
    else if (cur) { out.push(cur.join('\n')); cur = null; }
  }
  return out;
};

const intent = (text, id) =>
  `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(`https://x.com/makefunai/status/${id}`)}`;

const md = readFileSync(FILE, 'utf8');
const drafts = md.split(/^(?=\*\*Q\d+\.\*\*)/m).slice(1).map((sec) => ({
  name: sec.match(/^\*\*(Q\d+)\./)[1],
  id: sec.split('\n')[0].match(/makefunai\/status\/(\d+)/)?.[1] ?? sec.match(/makefunai\/status\/(\d+)/)?.[1],
  text: quoteBlocks(sec)[0] ?? '',
  link: sec.match(/\[Quote it\]\(([^)]+)\)/)?.[1],
}));
const past = PAST.flatMap((f) => { try { return quoteBlocks(readFileSync(f, 'utf8')).map((t) => ({ f, t })); } catch { return []; } })
  .filter(({ t }) => !/\[[^\]]*\]/.test(t));

let bad = 0;
const err = (d, msg) => { bad++; console.log(`  FAIL ${d.name}: ${msg}`); };
const usedCodes = new Set(), usedIds = new Set(), openers = new Set();
let wkwk = 0;

for (const d of drafts) {
  const len = xLength(d.text) + 24;
  const lines = d.text.split('\n');
  console.log(`${d.name} quotes ${d.id}: ${len} weighted chars`);
  if (len < 185 || len > 215) err(d, `length ${len} outside 185-215`);
  if (lines.length !== 3) err(d, `${lines.length} lines, want 3`);
  if ((d.text.match(/\?/g) ?? []).length !== 1 || !d.text.endsWith('?')) err(d, 'needs exactly one "?", at the end');
  const code = lines[1]?.match(/^@makefunai (makefun-[a-z]+-[a-z]+-[a-z]+)$/)?.[1];
  if (!code || !CODES.includes(code)) err(d, 'line 2 must be "@makefunai <play code>"');
  else if (usedCodes.has(code)) err(d, `code ${code} used twice`); else usedCodes.add(code);
  if (!d.id || BigInt(d.id) < FLOOR) err(d, 'quoted post missing or below the pool floor');
  else if (usedIds.has(d.id)) err(d, 'make.fun post quoted twice'); else usedIds.add(d.id);
  if (/\blu\b/i.test(d.text)) err(d, 'uses "lu"');
  const first = lines[0].split(/\s+/)[0].toLowerCase();
  if (openers.has(first)) err(d, `opener word "${first}" repeats`); else openers.add(first);
  wkwk += (d.text.match(/wkwk/gi) ?? []).length;
  if (d.link !== intent(d.text, d.id)) err(d, 'Quote-it link does not match the text');
  const w = words(d.text);
  for (const p of past) {
    const o = overlap(w, words(p.t));
    if (o.share >= 0.25) err(d, `${(o.share * 100).toFixed(0)}% overlap with ${p.f.split('/').at(-2)}: ${o.shared.join(' ')}`);
  }
  for (const e of drafts) {
    if (e === d) continue;
    const o = overlap(w, words(e.text));
    if (o.share >= 0.25) err(d, `${(o.share * 100).toFixed(0)}% overlap with ${e.name}`);
  }
  const worst = Math.max(0, ...past.map((p) => overlap(w, words(p.t)).share));
  console.log(`  worst overlap vs past posts ${(worst * 100).toFixed(0)}%`);
}
if (wkwk > 1) { bad++; console.log(`  FAIL: ${wkwk} "wkwk" across the set`); }
console.log(`${past.length} past posts compared; ${drafts.length} drafts; ${bad ? `${bad} failures` : 'all pass'}`);
process.exit(bad ? 1 : 0);
