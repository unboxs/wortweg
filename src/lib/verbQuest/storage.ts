import type { VerbQuestState } from './types';

const STORAGE_KEY = 'wortweg.verbQuest.v1';

export const DEFAULT_STATE: VerbQuestState = {
  xp: 0,
  hearts: 5,
  unlockedLevels: [1],
  badges: [],
  selectedVerbIdx: 0,
  selectedPronounId: 'ich',
  soundOn: true,
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** 从 localStorage 读取状态；缺失或损坏时回退到默认值（按字段合并）。 */
export function loadState(): VerbQuestState {
  if (typeof window === 'undefined') return { ...DEFAULT_STATE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return { ...DEFAULT_STATE };
    return {
      xp: typeof parsed.xp === 'number' ? parsed.xp : DEFAULT_STATE.xp,
      hearts: typeof parsed.hearts === 'number' ? parsed.hearts : DEFAULT_STATE.hearts,
      unlockedLevels: Array.isArray(parsed.unlockedLevels)
        ? (parsed.unlockedLevels as number[]).filter((n) => typeof n === 'number')
        : [...DEFAULT_STATE.unlockedLevels],
      badges: Array.isArray(parsed.badges)
        ? (parsed.badges as string[]).filter((s) => typeof s === 'string')
        : [...DEFAULT_STATE.badges],
      selectedVerbIdx:
        typeof parsed.selectedVerbIdx === 'number'
          ? parsed.selectedVerbIdx
          : DEFAULT_STATE.selectedVerbIdx,
      selectedPronounId:
        typeof parsed.selectedPronounId === 'string'
          ? (parsed.selectedPronounId as VerbQuestState['selectedPronounId'])
          : DEFAULT_STATE.selectedPronounId,
      soundOn: typeof parsed.soundOn === 'boolean' ? parsed.soundOn : DEFAULT_STATE.soundOn,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

/** 持久化状态；写入失败静默忽略（隐私模式等）。 */
export function saveState(state: VerbQuestState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}
