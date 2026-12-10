import type { Pronoun, PronounId, Verb } from './types';

/** 各人称的规则词尾 */
export const ENDINGS: Record<PronounId, string> = {
  ich: 'e',
  du: 'st',
  er: 't',
  ihr: 't',
  wir: 'en',
};

/**
 * 纯函数：根据动词规则与人称返回变位形式。
 * 规则（与 demo 显微镜逻辑一致）：
 * - sein → 直接取 forms[pronounId]
 * - add-e + du/er/ihr → 词干 + e + 词尾（词干以 t/d 结尾）
 * - drop-s + du → 词干 + t（词干以 s/ß/z/x 结尾，缩掉 s）
 * - umlaut-a + du/er → 词干 a→ä + 词尾
 * - 其余 → 词干 + 词尾
 */
export function conjugateForm(verb: Verb, pronounId: PronounId): string {
  if (verb.ruleType === 'sein' && verb.forms) {
    const form = verb.forms[pronounId];
    if (!form) throw new Error(`sein missing form for ${pronounId}`);
    return form;
  }
  const stem = verb.stem;
  const ending = ENDINGS[pronounId];

  if (
    verb.ruleType === 'add-e' &&
    (pronounId === 'du' || pronounId === 'er' || pronounId === 'ihr')
  ) {
    return stem + 'e' + ending;
  }
  if (verb.ruleType === 'drop-s' && pronounId === 'du') {
    return stem + 't';
  }
  if (
    verb.ruleType === 'umlaut-a' &&
    (pronounId === 'du' || pronounId === 'er')
  ) {
    return stem.replace('a', 'ä') + ending;
  }
  return stem + ending;
}

export interface ConjugationExplanation {
  title: string;
  descHtml: string;
  borderColor: string;
  stemDisplay: string;
  endingDisplay: string;
  glueE?: boolean;
  swallowedS?: boolean;
  umlaut?: boolean;
}

/** 生成显微镜式讲解（含词干/词尾拆分与规则说明） */
export function explainConjugation(
  verb: Verb,
  pronoun: Pronoun,
): ConjugationExplanation {
  const pid = pronoun.id;
  const form = conjugateForm(verb, pid);

  if (verb.ruleType === 'sein' && verb.forms) {
    return {
      title: 'sein · 特殊变位',
      descHtml: `<b>sein</b> 是高频特殊动词，需要整体记忆：<code>${form}</code>`,
      borderColor: 'var(--duo-blue)',
      stemDisplay: form,
      endingDisplay: '',
    };
  }

  const ending = ENDINGS[pid];
  let stem = verb.stem;
  let shownEnding = ending;
  let glueE = false;
  let swallowedS = false;
  let umlaut = false;
  let title = '规则变位 · 词干 + 词尾';

  if (
    verb.ruleType === 'add-e' &&
    (pid === 'du' || pid === 'er' || pid === 'ihr')
  ) {
    glueE = true;
    shownEnding = 'e' + ending;
    title = '词干以 t/d 结尾 · 中间加 e';
  } else if (verb.ruleType === 'drop-s' && pid === 'du') {
    swallowedS = true;
    shownEnding = 't';
    title = '词干以 s/ß/z/x 结尾 · 缩掉 s';
  } else if (
    verb.ruleType === 'umlaut-a' &&
    (pid === 'du' || pid === 'er')
  ) {
    umlaut = true;
    stem = stem.replace('a', 'ä');
    title = 'a → ä 变音';
  }

  return {
    title,
    descHtml: `<code>${pronoun.label}</code> + <code>${verb.infinitive}</code> → <b>${form}</b>`,
    borderColor: umlaut
      ? 'var(--duo-purple)'
      : glueE
        ? 'var(--duo-orange)'
        : swallowedS
          ? 'var(--duo-red)'
          : 'var(--duo-green)',
    stemDisplay: stem,
    endingDisplay: shownEnding,
    glueE,
    swallowedS,
    umlaut,
  };
}
