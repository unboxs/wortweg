#!/usr/bin/env node
/**
 * build-passwort-notes.mjs
 *
 * Reads /workspace/german-garden-db/data/lessons.json (184 lessons) and emits:
 *   - public/passwort-notes/index.json
 *   - public/passwort-notes/lessons/<id>.json
 *   - public/passwort-notes/practice/<id>.json
 *   - copies images from german-garden-db/repo/img/ -> public/passwort-notes/img/
 *
 * Run: node scripts/build-passwort-notes.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DB_ROOT = '/workspace/german-garden-db';
const LESSONS_PATH = path.join(DB_ROOT, 'data', 'lessons.json');
const IMG_SRC_ROOT = path.join(DB_ROOT, 'repo', 'img');

const OUT_ROOT = path.join(REPO_ROOT, 'public', 'passwort-notes');
const OUT_LESSONS = path.join(OUT_ROOT, 'lessons');
const OUT_PRACTICE = path.join(OUT_ROOT, 'practice');
const OUT_IMG = path.join(OUT_ROOT, 'img');

// ---------- helpers ----------

/** Encode each path segment for use in a URL, preserving "/" separators. */
function encodeImagePath(relPath) {
  return relPath
    .split('/')
    .map((seg) => encodeURI(seg))
    .join('/');
}

/** Convert a local_file path like "repo/img/Passwort Deutsch/A1/Lektion 1-2/Frage.png"
 *  into the relative path under repo/img, e.g. "Passwort Deutsch/A1/Lektion 1-2/Frage.png". */
function toRelUnderImg(localFile) {
  if (!localFile || typeof localFile !== 'string') return null;
  let p = localFile.replace(/\\/g, '/');
  const marker = 'repo/img/';
  const idx = p.indexOf(marker);
  if (idx !== -1) {
    return p.slice(idx + marker.length);
  }
  // fallback: if it already looks relative under img
  if (p.startsWith('img/')) return p.slice(4);
  // last resort: use as-is
  return p;
}

function withAppSrc(img) {
  if (!img || typeof img !== 'object') return img;
  const rel = toRelUnderImg(img.local_file ?? img.path ?? img.src);
  if (!rel) return img;
  return { ...img, appSrc: '/passwort-notes/img/' + encodeImagePath(rel) };
}

function trimVocab(v) {
  if (!v) return v;
  const out = {};
  if (v.lemma != null) out.lemma = v.lemma;
  if (v.de != null) out.de = v.de;
  if (v.article != null) out.article = v.article;
  if (v.plural != null) out.plural = v.plural;
  if (v.zh != null) out.zh = v.zh;
  if (v.zh_list != null) out.zh_list = v.zh_list;
  if (v.pos != null) out.pos = v.pos;
  return out;
}

function trimPhrase(p) {
  if (!p) return p;
  const out = {};
  if (p.de != null) out.de = p.de;
  if (p.zh != null) out.zh = p.zh;
  if (p.kind != null) out.kind = p.kind;
  return out;
}

function trimSection(sec) {
  return {
    id: sec.id,
    order: sec.order,
    heading: sec.heading,
    level: sec.level,
    heading_path: sec.heading_path,
    kind: sec.kind,
    body_text: sec.body_text,
    notes_zh: sec.notes_zh,
    tables: sec.tables,
    images: Array.isArray(sec.images) ? sec.images.map(withAppSrc) : sec.images,
    blocks: sec.blocks,
    phrases: Array.isArray(sec.phrases) ? sec.phrases.map(trimPhrase) : sec.phrases,
    vocab: Array.isArray(sec.vocab) ? sec.vocab.map(trimVocab) : sec.vocab,
  };
}

// ---------- practice item building ----------

/** Loose POS mapping from vocab.pos to a small controlled set. */
function mapPos(pos) {
  if (!pos) return undefined;
  const p = String(pos).toLowerCase();
  if (p.startsWith('noun') || p === 'n' || p.includes('substantiv')) return 'noun';
  if (p.startsWith('verb') || p === 'v') return 'verb';
  if (p.startsWith('adj')) return 'adj';
  if (p.startsWith('adv')) return 'adv';
  if (p.startsWith('phrase') || p.includes('redewendung')) return 'phrase';
  return pos; // keep original if unmapped
}

function buildPracticeItems(lesson, unitId) {
  const items = [];
  let vN = 0;
  let pN = 0;
  let lastGerman = null;

  const sections = Array.isArray(lesson.sections) ? lesson.sections : [];
  for (const sec of sections) {
    const vocab = Array.isArray(sec.vocab) ? sec.vocab : [];
    const phrases = Array.isArray(sec.phrases) ? sec.phrases : [];

    // vocab first, then phrases, per section, in original order
    for (const v of vocab) {
      const lemma = v.lemma ?? v.de;
      if (!lemma || !String(lemma).trim()) continue;
      const german = (v.article ? v.article + ' ' : '') + String(lemma).trim();
      if (!german.trim()) continue;
      // dedupe consecutive identical german (case-sensitive trim)
      if (lastGerman !== null && german.trim() === lastGerman) continue;
      lastGerman = german.trim();

      const zh =
        v.zh ||
        (Array.isArray(v.zh_list) && v.zh_list.length ? v.zh_list[0] : null) ||
        '（笔记词汇）';
      vN += 1;
      items.push({
        id: `${unitId}-v${vN}`,
        german,
        zh,
        sentenceDe: german,
        sentenceZh: zh,
        pos: mapPos(v.pos),
      });
    }

    for (const ph of phrases) {
      const de = ph.de;
      if (!de || !String(de).trim()) continue;
      const german = String(de).trim();
      if (lastGerman !== null && german === lastGerman) continue;
      lastGerman = german;

      const zh = ph.zh || '（笔记短语）';
      pN += 1;
      items.push({
        id: `${unitId}-p${pN}`,
        german,
        zh,
        sentenceDe: de,
        sentenceZh: zh,
        pos: 'phrase',
      });
    }
  }

  return items;
}

// ---------- image copying ----------

function copyImages() {
  if (!fs.existsSync(IMG_SRC_ROOT)) {
    console.warn(`[warn] image source not found: ${IMG_SRC_ROOT}`);
    return 0;
  }
  let count = 0;
  const walk = (srcDir, relDir) => {
    const entries = fs.readdirSync(srcDir, { withFileTypes: true });
    for (const e of entries) {
      const srcPath = path.join(srcDir, e.name);
      const relPath = relDir ? path.join(relDir, e.name) : e.name;
      const destPath = path.join(OUT_IMG, relPath);
      if (e.isDirectory()) {
        fs.mkdirSync(destPath, { recursive: true });
        walk(srcPath, relPath);
      } else if (e.isFile()) {
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.copyFileSync(srcPath, destPath);
        count += 1;
      }
    }
  };
  fs.mkdirSync(OUT_IMG, { recursive: true });
  walk(IMG_SRC_ROOT, '');
  return count;
}

// ---------- main ----------

function main() {
  const raw = fs.readFileSync(LESSONS_PATH, 'utf8');
  const lessons = JSON.parse(raw);
  if (!Array.isArray(lessons)) {
    throw new Error('lessons.json top-level is not an array');
  }

  fs.mkdirSync(OUT_LESSONS, { recursive: true });
  fs.mkdirSync(OUT_PRACTICE, { recursive: true });

  const indexLessons = [];
  const levelCounts = {};
  let practiceItemTotal = 0;

  lessons.forEach((lesson, i) => {
    const order = i + 1;
    const unitId = 'pd-' + lesson.id;

    // index entry
    indexLessons.push({
      id: lesson.id,
      level: lesson.level,
      lektion: lesson.lektion,
      teil: lesson.teil,
      title: lesson.title,
      topic: lesson.topic,
      excerpt: lesson.excerpt,
      order,
      imageCount: Array.isArray(lesson.images) ? lesson.images.length : 0,
      sectionCount: Array.isArray(lesson.sections) ? lesson.sections.length : 0,
      unitId,
    });

    levelCounts[lesson.level] = (levelCounts[lesson.level] || 0) + 1;

    // lesson detail (drop full_text, add appSrc on images)
    const detail = {
      id: lesson.id,
      level: lesson.level,
      lektion: lesson.lektion,
      teil: lesson.teil,
      title: lesson.title,
      topic: lesson.topic,
      excerpt: lesson.excerpt,
      categories: lesson.categories,
      tags: lesson.tags,
      date: lesson.date,
      source_url: lesson.source_url,
      images: Array.isArray(lesson.images) ? lesson.images.map(withAppSrc) : lesson.images,
      sections: Array.isArray(lesson.sections) ? lesson.sections.map(trimSection) : lesson.sections,
    };
    fs.writeFileSync(
      path.join(OUT_LESSONS, `${lesson.id}.json`),
      JSON.stringify(detail, null, 2),
      'utf8'
    );

    // practice
    const items = buildPracticeItems(lesson, unitId);
    practiceItemTotal += items.length;
    fs.writeFileSync(
      path.join(OUT_PRACTICE, `${lesson.id}.json`),
      JSON.stringify({ lessonId: lesson.id, unitId, items }, null, 2),
      'utf8'
    );
  });

  const index = {
    version: 1,
    generatedAt: new Date().toISOString(),
    lessons: indexLessons,
  };
  fs.writeFileSync(path.join(OUT_ROOT, 'index.json'), JSON.stringify(index, null, 2), 'utf8');

  const imagesCopied = copyImages();

  // summary
  console.log(`lessons ${lessons.length}`);
  for (const [lvl, n] of Object.entries(levelCounts)) {
    console.log(`  ${lvl}: ${n}`);
  }
  console.log(`images copied ${imagesCopied}`);
  console.log(`practice items total ${practiceItemTotal}`);
}

main();
