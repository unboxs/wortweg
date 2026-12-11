/**
 * 跟读识别方式的选择：本地（浏览器识别）或云端（Cloudflare Whisper）。
 * 默认本地。选择写入 localStorage，下次打开沿用；读写失败都静默回退本地。
 */

export type ShadowEngine = 'local' | 'cloud'

export const SHADOW_ENGINE_KEY = 'wortweg.shadow.engine'

export function normalizeShadowEngine(value: string | null | undefined): ShadowEngine {
  return value === 'cloud' ? 'cloud' : 'local'
}

export function readShadowEngine(
  get: () => string | null = () => localStorage.getItem(SHADOW_ENGINE_KEY),
): ShadowEngine {
  try {
    return normalizeShadowEngine(get())
  } catch {
    return 'local'
  }
}

export function saveShadowEngine(
  engine: ShadowEngine,
  set: (value: string) => void = (value) => localStorage.setItem(SHADOW_ENGINE_KEY, value),
): void {
  try {
    set(engine)
  } catch {
    // 隐私模式等场景下写入失败就算了，本次会话内仍然生效。
  }
}
