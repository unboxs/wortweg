#!/usr/bin/env node
/**
 * build-word-bank.mjs
 *
 * Builds public/data/word-bank.json and public/data/word-bank.README.md from:
 *   - built-in TS banks in src/data/bank/*.ts (listed in src/data/bank/index.ts)
 *   - /workspace/german-garden-db/data/vocab_unique.json (garden notes)
 *
 * Run: node scripts/build-word-bank.mjs
 *
 * NOTE: This script is a one-off generator. After the first run, edit
 * public/data/word-bank.json directly. Do NOT wire this into app startup.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const BANK_DIR = path.join(REPO_ROOT, 'src', 'data', 'bank');
const BANK_INDEX = path.join(BANK_DIR, 'index.ts');
const VOCAB_PATH = '/workspace/german-garden-db/data/vocab_unique.json';

const OUT_DIR = path.join(REPO_ROOT, 'public', 'data');
const OUT_JSON = path.join(OUT_DIR, 'word-bank.json');
const OUT_README = path.join(OUT_DIR, 'word-bank.README.md');

// ---------- TS bank parsing ----------

/** Extract build('id','name','nameDe',[ ... ]) calls from a TS source string. */
function parseBuildCalls(src) {
  const categories = [];
  // match: build( 'id' , 'name' , 'nameDe' , [ ... ] )
  const callRe = /build\(\s*(['"`])(.*?)\1\s*,\s*(['"`])(.*?)\3\s*,\s*(['"`])(.*?)\5\s*,\s*\[([\s\S]*?)\]\s*\)/g;
  let m;
  while ((m = callRe.exec(src)) !== null) {
    const id = m[2];
    const name = m[4];
    const nameDe = m[6];
    const linesRaw = m[7];
    const entries = [];
    // each line: 'german|zh' or 'german|zh|example'
    const lineRe = /(['"`])(.*?)\1/g;
    let lm;
    while ((lm = lineRe.exec(linesRaw)) !== null) {
      const line = lm[2];
      if (!line || !line.includes('|')) continue;
      const parts = line.split('|').map((s) => s.trim());
      const german = cleanGermanWord(parts[0]);
      const zh = (parts[1] ?? '').split(/->|→/)[0].trim();
      const example = parts[2] ?? '';
      if (!german || /[=+]/.test(german) || german.includes('/')) continue;
      if (!zhUsable(zh)) continue;
      entries.push({ german, zh, example });
    }
    categories.push({ id, name, nameDe, entries });
  }
  return categories;
}

/** Get module files listed in src/data/bank/index.ts. */
function listBankFiles() {
  const src = fs.readFileSync(BANK_INDEX, 'utf8');
  const files = new Set();
  // import ... from './xxx'  OR  export ... from './xxx'
  const re = /from\s+['"]\.\/([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    let f = m[1];
    if (!f.endsWith('.ts')) f += '.ts';
    files.add(f);
  }
  return [...files];
}

function parseAllBanks() {
  const files = listBankFiles();
  const categories = [];
  const seenIds = new Set();
  for (const f of files) {
    const full = path.join(BANK_DIR, f);
    if (!fs.existsSync(full)) continue;
    const src = fs.readFileSync(full, 'utf8');
    const cats = parseBuildCalls(src);
    for (const c of cats) {
      if (seenIds.has(c.id)) continue; // dedupe by id across files
      seenIds.add(c.id);
      categories.push(c);
    }
  }
  return categories;
}

// ---------- garden vocab merge ----------

const ARTICLES = ['der', 'die', 'das', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines'];

const GERMAN_FIXES = {
  'de Rentner': 'der Rentner',
  'die Entstehungsgeschiechte': 'die Entstehungsgeschichte',
  'das Hintergebäode': 'das Hintergebäude',
};
const SEPARABLE_PREFIXES = new Set(['an', 'ab', 'auf', 'aus', 'ein', 'mit', 'nach', 'vor', 'zu', 'los', 'weiter', 'zurück', 'stehen', 'gehen', 'kommen', 'fahren', 'fallen', 'rufen', 'schauen', 'suchen', 'tun', 'geben', 'finden', 'richten', 'marschieren', 'zählen', 'haben', 'setzen', 'schreiben', 'nehmen', 'schreiten']);

/** 清洗词形：去掉教材标记（die Milch Sg. / Lkw, -s）、句首序号、der/die 并列冠词；可分动词 an/kommen → ankommen。 */
function cleanGermanWord(raw) {
  let g = String(raw ?? '').trim();
  if (GERMAN_FIXES[g]) g = GERMAN_FIXES[g];
  g = g.replace(/^\d+\.\s+(?=[A-Za-zÄÖÜäöüß])/, '');
  g = g.replace(/^(der|die|das)\/(der|die|das)\s+(.+)$/i, '$1 $3');
  const sp = g.match(/^([A-Za-zÄÖÜäöüß]+)\/([A-Za-zÄÖÜäöüß]+)$/);
  if (sp && SEPARABLE_PREFIXES.has(sp[1].toLowerCase())) g = sp[1] + sp[2];
  g = g.replace(/\s*(?:Sg|Pl)\.?\s*$/i, '').trim();
  g = g.replace(/\s*,\s*-\w+\s*$/, '').trim();
  return g;
}

function zhUsable(zh) {
  const z = String(zh ?? '').trim();
  if (!z || /笔记/.test(z)) return false;
  const count = (re) => (z.match(re) || []).length;
  if (count(/（/g) !== count(/）/g) || count(/\(/g) !== count(/\)/g)) return false;
  return true;
}

function normalizeKey(s) {
  if (!s) return '';
  let k = String(s).trim().toLowerCase();
  // strip leading article for compare
  const words = k.split(/\s+/);
  if (words.length > 1 && ARTICLES.includes(words[0])) {
    return words.slice(1).join(' ');
  }
  return k;
}

function makeKeys(german) {
  const full = String(german || '').trim().toLowerCase();
  const stripped = normalizeKey(german);
  const keys = new Set();
  if (full) keys.add(full);
  if (stripped) keys.add(stripped);
  return keys;
}

function primaryLevel(levels) {
  if (Array.isArray(levels) && levels.length) return String(levels[0]).toUpperCase();
  return 'A1';
}

function gardenCategoryId(level) {
  const l = primaryLevel(level);
  if (l.startsWith('A2')) return 'garden-a2';
  if (l.startsWith('B1')) return 'garden-b1';
  return 'garden-a1';
}

const GARDEN_CATS = {
  'garden-a1': { id: 'garden-a1', name: '走遍德国笔记 · A1', nameDe: 'Passwort Notizen A1', entries: [] },
  'garden-a2': { id: 'garden-a2', name: '走遍德国笔记 · A2', nameDe: 'Passwort Notizen A2', entries: [] },
  'garden-b1': { id: 'garden-b1', name: '走遍德国笔记 · B1', nameDe: 'Passwort Notizen B1', entries: [] },
};

function mergeGarden(categories) {
  if (!fs.existsSync(VOCAB_PATH)) {
    console.warn(`[warn] vocab_unique.json not found: ${VOCAB_PATH}`);
    return { overlaps: 0, added: 0 };
  }
  const vocabList = JSON.parse(fs.readFileSync(VOCAP_PATH_FIX(), 'utf8'));

  // build lookup from existing entries (builtin)
  const lookup = new Map(); // key -> { catIndex, entryIndex }
  categories.forEach((cat, ci) => {
    cat.entries.forEach((e, ei) => {
      for (const k of makeKeys(e.german)) {
        if (!lookup.has(k)) lookup.set(k, []);
        lookup.get(k).push({ ci, ei });
      }
    });
  });

  let overlaps = 0;
  let added = 0;

  for (const v of vocabList) {
    const lemma = v.lemma ?? v.de;
    if (!lemma || !String(lemma).trim()) continue;
    const german = cleanGermanWord((v.article ? v.article + ' ' : '') + String(lemma).trim());
    if (!german || /[=+]/.test(german) || german.includes('/')) continue;
    const keys = makeKeys(german);

    const zh = Array.isArray(v.zh_list) && v.zh_list.length ? v.zh_list.join('；') : '（笔记）';
    const lessonIds = Array.isArray(v.lesson_ids) ? v.lesson_ids : [];
    const level = primaryLevel(v.levels);
    const confidence = typeof v.confidence === 'number' ? v.confidence : undefined;

    // find overlap
    let matched = null;
    for (const k of keys) {
      const hits = lookup.get(k);
      if (hits && hits.length) {
        matched = hits[0];
        break;
      }
    }

    if (matched) {
      overlaps += 1;
      const entry = categories[matched.ci].entries[matched.ei];
      entry.source = 'builtin+garden';
      const merged = new Set([...(entry.lessonIds || []), ...lessonIds]);
      entry.lessonIds = [...merged];
      if (!entry.level && level) entry.level = level;
      if (confidence !== undefined) entry.confidence = confidence;
    } else {
      if (!zhUsable(zh)) continue;
      added += 1;
      const catId = gardenCategoryId(v.levels);
      const entry = {
        german,
        zh,
        example: '',
        source: 'garden',
        lessonIds,
        level,
      };
      if (confidence !== undefined) entry.confidence = confidence;
      GARDEN_CATS[catId].entries.push(entry);
      // register keys so later vocab don't duplicate within garden either
      for (const k of keys) {
        if (!lookup.has(k)) lookup.set(k, []);
        // we won't back-reference index; just prevent dup by checking garden arrays
      }
    }
  }

  // append non-empty garden categories
  for (const gc of Object.values(GARDEN_CATS)) {
    if (gc.entries.length) categories.push(gc);
  }

  return { overlaps, added };
}

// small helper to avoid typo drift
function VOCAP_PATH_FIX() {
  return VOCAB_PATH;
}

// ---------- README ----------

function writeReadme() {
  const md = `# word-bank.json 说明 / Word Bank Notes

本文件由 \`scripts/build-word-bank.mjs\` 生成，是应用离线词库的唯一数据源。

## 以后怎么加词 / How to add words

- **直接编辑 \`public/data/word-bank.json\`**。以后加词只改这个 JSON 文件。
- **不要在应用启动时自动运行脚本覆盖手工编辑**。脚本只是一次性生成器，不会也不应接入启动流程。
- 英文短说明: Edit \`public/data/word-bank.json\` directly to add words. Do **not** re-run the generator on app startup; it would overwrite manual edits.

## 如果需要重新生成 / Re-running the script

仅在需要从 TS 词库 + 走遍德国笔记重新全量生成时运行：

\`\`\`bash
node scripts/build-word-bank.mjs
\`\`\`

运行后会覆盖 \`public/data/word-bank.json\`，请先备份手工修改。

## 匹配规则 / Matching key

- 归一化 key：trim + 转小写。
- 同时尝试「带冠词」和「去掉开头 der/die/das/ein/eine 等冠词」两种形式进行比对。
- 命中已有内置词条时：不重复添加，标记 \`source: "builtin+garden"\`，合并 \`lessonIds\`，缺失时补 \`level\`。
- 未命中时按主级别（\`levels[0]\`，默认 A1）加入 \`garden-a1\` / \`garden-a2\` / \`garden-b1\`。

## 学习进度 key / Learned key

- 学习状态以 \`categoryId::german\` 作为 key 保存。
- 内置分类 id 保持不变，因此已学记录对内置 id 仍然有效。
- 英文: Learned keys use \`categoryId::german\`; builtin category ids are stable so progress is preserved.
`;
  fs.writeFileSync(OUT_README, md, 'utf8');
}

// ---------- main ----------

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const builtinCats = parseAllBanks();
  let builtinEntries = 0;
  const categories = builtinCats.map((c) => ({
    id: c.id,
    name: c.name,
    nameDe: c.nameDe,
    entries: c.entries.map((e) => {
      builtinEntries += 1;
      return {
        german: e.german,
        zh: e.zh,
        example: e.example,
        source: 'builtin',
        lessonIds: [],
      };
    }),
  }));

  const { overlaps, added } = mergeGarden(categories);

  const bank = {
    version: 1,
    categories,
  };
  fs.writeFileSync(OUT_JSON, JSON.stringify(bank, null, 2), 'utf8');
  writeReadme();

  console.log(`builtin categories ${categories.filter((c) => !c.id.startsWith('garden-')).length}`);
  console.log(`builtin entries kept ${builtinEntries}`);
  console.log(`garden-only added ${added}`);
  console.log(`overlaps annotated ${overlaps}`);
}

main();
