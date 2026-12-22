import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Download, FileUp, Monitor, Moon, Sun, Trash2, Volume2 } from 'lucide-react'
import { THEME_LABEL, THEME_ORDER, normalizeTheme } from '../lib/theme-mode'
import { useStore, exportMasteredCSV } from '../store'
import { BACKUP_MEDIA_NOTE, CLEAR_IMPORTED_FAILED_MESSAGE } from '../lib/apkg/messages'
import { forgetAllImported, reloadImportedDecks } from '../hooks/useImportedDecks'
import { revokeAllObjectUrls } from '../lib/apkg/playback'

const AnkiPanel = lazy(() => import('../components/AnkiPanel'))
import { useGermanVoices, useSpeech } from '../hooks/useSpeech'
import { PROXY_STATUS_EVENT, armProxyPreview, isMobileSpeechDevice, readProxyStatus, type ProxyStatus } from '../lib/tts'
import { ELEVEN_VOICES, VOICERSS_VOICES, voiceForSource } from '../../functions/tts-contract.ts'
import { Modal, SectionTitle } from '../components/ui'
import { useWordBank } from '../hooks/useWordBank'
import type { SchedulerModel, TtsSource } from '../types'
import { schedulerModelOf } from '../lib/bank-scheduler'
import { loadAnswerEvents, shadowStats } from '../lib/bank-answer-events'
import {
  SYNC_AUTO_STORAGE_KEY,
  SYNC_CODE_STORAGE_KEY,
  SYNC_HASH_STORAGE_KEY,
  SYNC_LAST_STORAGE_KEY,
  autoSyncEnabled,
  collectProgressSnapshot,
  describeSnapshot,
  restoreProgressSnapshot,
  snapshotHash,
  type ProgressSnapshot,
} from '../lib/progress-sync'
import { downloadProgress, uploadProgress } from '../lib/sync-client'
import { generateSyncCode, normalizeSyncCode } from '../lib/sync-crypto'

const VOICE_LABEL: Record<string, string> = {
  Hanna: 'Hanna（女）',
  Lina: 'Lina（女）',
  Jonas: 'Jonas（男）',
  Lily: 'Lily（女）',
  Charlotte: 'Charlotte（女）',
  Daniel: 'Daniel（男）',
}

const SOURCE_HINT: Record<TtsSource, string> = {
  system: '用操作系统/浏览器自带语音。离线可用，音质取决于已装的德语语音包。',
  voicerss:
    'VoiceRSS 德语音色（Hanna / Lina / Jonas）。浏览器只向本站要音频，由 Cloudflare 去调用 VoiceRSS，密钥留在服务端。慢速用播放倍速。失败时回落系统语音。',
  elevenlabs:
    'ElevenLabs 德语合成（Lily / Charlotte / Daniel）。同样只请求本站代理，密钥不进浏览器。慢速用播放倍速。失败时回落系统语音。',
}

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

const stamp = () => new Date().toISOString().slice(0, 10)
const PREVIEW_PHRASE = 'Guten Tag! Ich lerne gern Deutsch.'

function useProxyStatus(): ProxyStatus | null {
  const [status, setStatus] = useState<ProxyStatus | null>(() => readProxyStatus())
  useEffect(() => {
    const onStatus = (event: Event) => {
      const detail = (event as CustomEvent<ProxyStatus>).detail
      setStatus(detail?.state === 'ready' ? null : detail)
    }
    window.addEventListener(PROXY_STATUS_EVENT, onStatus)
    return () => window.removeEventListener(PROXY_STATUS_EVENT, onStatus)
  }, [])
  return status
}

export default function Settings() {
  const { categories: BANK, total: bankTotal, status: bankStatus, error: bankError } = useWordBank()

  const settings = useStore((s) => s.settings)
  const scheduler = schedulerModelOf(settings.schedulerModel)
  const shadow = shadowStats(loadAnswerEvents())
  const setSettings = useStore((s) => s.setSettings)
  const importData = useStore((s) => s.importData)
  const resetAll = useStore((s) => s.resetAll)
  const lists = useStore((s) => s.lists)
  const voices = useGermanVoices()
  const { speak } = useSpeech()
  const proxyStatus = useProxyStatus()
  const preview = () => {
    armProxyPreview()
    void speak(PREVIEW_PHRASE)
  }
  const fileRef = useRef<HTMLInputElement>(null)
  const [importMsg, setImportMsg] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)
  const masteredCount = lists.flatMap((l) => l.entries).filter((e) => e.mastered).length

  // ── 跨设备同步 ──
  const [syncCode, setSyncCode] = useState(() => localStorage.getItem(SYNC_CODE_STORAGE_KEY) ?? '')
  const [syncInput, setSyncInput] = useState(() => localStorage.getItem(SYNC_CODE_STORAGE_KEY) ?? '')
  const [syncMsg, setSyncMsg] = useState<string | null>(null)
  const [syncBusy, setSyncBusy] = useState<null | 'up' | 'down'>(null)
  const [pendingSnapshot, setPendingSnapshot] = useState<ProgressSnapshot | null>(null)
  const [confirmNewCode, setConfirmNewCode] = useState(false)
  const [autoOn, setAutoOn] = useState(() => autoSyncEnabled())
  const lastSync = localStorage.getItem(SYNC_LAST_STORAGE_KEY)

  const rememberCode = (code: string) => {
    const normalized = code.trim()
    setSyncCode(normalized)
    setSyncInput(normalized)
    if (normalized) localStorage.setItem(SYNC_CODE_STORAGE_KEY, normalized)
    else localStorage.removeItem(SYNC_CODE_STORAGE_KEY)
  }

  const doUpload = async () => {
    if (!syncCode || syncBusy) return
    setSyncBusy('up')
    setSyncMsg(null)
    const r = await uploadProgress(syncCode)
    setSyncBusy(null)
    setSyncMsg(r.ok ? `✓ 已上传本机进度（${Object.keys(collectProgressSnapshot().entries).length} 项）。另一台设备输入同一个码即可恢复。` : r.error ?? '上传失败')
  }

  const doDownload = async () => {
    if (!syncCode || syncBusy) return
    setSyncBusy('down')
    setSyncMsg(null)
    const r = await downloadProgress(syncCode)
    setSyncBusy(null)
    if (r.ok && r.snapshot) setPendingSnapshot(r.snapshot)
    else setSyncMsg(r.error ?? '下载失败')
  }

  const onFile = async (f: File) => {
    const raw = await f.text()
    let parsed: { importedDecks?: unknown } | null = null
    try {
      parsed = JSON.parse(raw) as { importedDecks?: unknown }
    } catch {
      setImportMsg('导入失败：JSON 解析失败')
      return
    }
    const r = importData(raw)
    if (!r.ok) {
      setImportMsg(`导入失败：${r.error}`)
      return
    }
    if (Array.isArray(parsed.importedDecks) && parsed.importedDecks.length > 0) {
      const { restoreImportedText } = await import('../lib/apkg/backup')
      const restored = await restoreImportedText(parsed.importedDecks)
      setImportMsg(`✓ 导入成功，学习记录已替换。已合并 ${restored.decks} 套牌组的文字（${restored.notes} 条）。音频和图片不在 JSON 备份里。`)
      return
    }
    setImportMsg('✓ 导入成功，数据已替换')
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      {/* 学习 */}
      <section>
        <SectionTitle>学习节奏</SectionTitle>
        <div className="card space-y-6 p-5">
          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <label className="text-sm font-medium">冷却期（蒸馏间隔）</label>
              <span className="text-sm font-semibold tabular-nums text-duo">{settings.cooldownDays} 天</span>
            </div>
            <input
              type="range" min={5} max={30} step={1}
              className="w-full accent-duo"
              value={settings.cooldownDays}
              onChange={(e) => setSettings({ cooldownDays: Number(e.target.value) })}
            />
            <p className="mt-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
              Goldlist 原版为 14 天 —— 短期记忆在此期间自然消退，剩下的才是真会的。修改后所有列表状态即时重算。
            </p>
          </div>
          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <label className="text-sm font-medium">每日目标</label>
              <span className="text-sm font-semibold tabular-nums text-duo">{settings.dailyGoal} 词</span>
            </div>
            <input
              type="range" min={0} max={100} step={5}
              className="w-full accent-duo"
              value={settings.dailyGoal}
              onChange={(e) => setSettings({ dailyGoal: Number(e.target.value) })}
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              有列表可以蒸馏时，计蒸馏检视的词条。还没有可蒸馏的列表时（例如第一份还在冷却），计学习模式里练过的词条，空等不算失败。设为 0 关闭。
            </p>
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium">释义显示语言</label>
            <div className="flex gap-2">
              {([['zh', '中文'], ['en', 'English']] as const).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setSettings({ meaningLang: k })}
                  className={`chip border ${
                    settings.meaningLang === k
                      ? 'border-[#58cc02]/60 bg-duo-soft text-duo'
                      : 'border-zinc-200 text-zinc-500 dark:border-white/10 dark:text-zinc-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
              内置词库以中文释义为主；手动创建的词条可同时填英文，选择 English 时优先显示。
            </p>
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium">背单词复习算法</label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['ladder', '固定阶梯'],
                  ['shadow', '影子对比'],
                  ['stability', '稳定性模型'],
                ] as Array<[SchedulerModel, string]>
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setSettings({ schedulerModel: k })}
                  className={`chip border ${
                    scheduler === k
                      ? 'border-[#58cc02]/60 bg-duo-soft text-duo'
                      : 'border-zinc-200 text-zinc-500 dark:border-white/10 dark:text-zinc-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              {scheduler === 'ladder' &&
                '所有词按 1/3/7/14/30 天固定阶梯到期重温。'}
              {scheduler === 'shadow' &&
                '调度仍走固定阶梯，稳定性模型在旁预测你是否还记得（记录在作答事件里），先验证预测准不准再切换，不改变现有复习安排。'}
              {scheduler === 'stability' &&
                '按遗忘曲线为每个词维护稳定性与难度，到期日由目标保持率 90% 反解；答对越费力、忘得越快时想起来，稳定性涨幅越大。'}
            </p>
            {scheduler !== 'ladder' && shadow.samples > 0 ? (
              <p className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500">
                模型预测 {shadow.samples} 次 · Brier 误差 {shadow.brier.toFixed(3)}（越低越准，0.25 约为乱猜）·
                平均预测答对 {Math.round(shadow.meanPred * 100)}% / 实际 {Math.round(shadow.actualRate * 100)}%
              </p>
            ) : null}
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">答题音效</p>
              <p className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500">
                背单词答对升调、答错低音，不用看屏幕也能感知正误。
              </p>
            </div>
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 accent-duo"
              checked={settings.soundFx !== false}
              onChange={(e) => setSettings({ soundFx: e.target.checked })}
              aria-label="答题音效"
            />
          </div>
        </div>
      </section>

      {/* TTS */}
      <section>
        <SectionTitle>德语发音</SectionTitle>
        <div className="card space-y-5 p-5">
          <div>
            <label className="mb-2 block text-sm font-medium">发音源</label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['system', '系统语音'],
                  ['voicerss', '在线 · VoiceRSS'],
                  ['elevenlabs', '在线 · ElevenLabs'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setSettings({ ttsSource: k })}
                  className={`chip border ${
                    settings.ttsSource === k
                      ? 'border-[#58cc02]/60 bg-duo-soft text-duo'
                      : 'border-zinc-200 text-zinc-500 dark:border-white/10 dark:text-zinc-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {settings.ttsSource !== 'system' && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {(settings.ttsSource === 'voicerss' ? VOICERSS_VOICES : ELEVEN_VOICES).map((v) => (
                  <button
                    key={v}
                    onClick={() => setSettings({ onlineVoice: v })}
                    className={`chip border ${
                      voiceForSource(settings.ttsSource, settings.onlineVoice) === v
                        ? 'border-[#58cc02]/60 bg-duo-soft text-duo'
                        : 'border-zinc-200 text-zinc-500 dark:border-white/10 dark:text-zinc-400'
                    }`}
                  >
                    {VOICE_LABEL[v]}
                  </button>
                ))}
                <button className="btn btn-ghost h-9 shrink-0" onClick={preview}>
                  <Volume2 size={15} /> 试听
                </button>
              </div>
            )}
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              {SOURCE_HINT[settings.ttsSource] ?? SOURCE_HINT.system}
              {settings.ttsSource !== 'system' && ' 试听短语是「Guten Tag! Ich lerne gern Deutsch.」。'}
            </p>
            {proxyStatus?.state === 'unconfigured' && (settings.ttsSource === 'voicerss' || settings.ttsSource === 'elevenlabs') && (
              <p className="mt-2 rounded-lg border border-[#58cc02]/40 bg-duo-soft px-3 py-2 text-[11px] leading-relaxed text-duo-dark dark:text-[#b8f06e]">
                在线发音还没配好。Cloudflare 里还没有 {proxyStatus.secret}，试听和学习朗读暂时用系统语音。写好这个密钥并重新部署后，再点试听才会是在线合成。
              </p>
            )}
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium">
              {settings.ttsSource === 'system' ? '德语语音' : '回落用的系统语音'}
            </label>
            <div className="flex gap-2">
              <select
                className="input flex-1"
                value={settings.voiceURI}
                onChange={(e) => setSettings({ voiceURI: e.target.value })}
              >
                <option value="">自动选择（推荐 de-DE）</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name}（{v.lang}）
                  </option>
                ))}
              </select>
              {settings.ttsSource === 'system' && (
                <button className="btn btn-ghost h-9 shrink-0" onClick={preview}>
                  <Volume2 size={15} /> 试听
                </button>
              )}
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
              {settings.ttsSource === 'system'
                ? '语音列表来自你的操作系统/浏览器。Windows 推荐安装德语语音包以获得最佳音质。试听短语是「Guten Tag! Ich lerne gern Deutsch.」。'
                : '在线发音失败时用这里的系统嗓音接着读。上面的试听针对当前在线发音源。'}
            </p>
            {settings.ttsSource === 'system' && voices.length === 0 && (
              <div className="mt-2 rounded-lg border border-[#58cc02]/50 bg-duo-soft px-3 py-3 text-[12px] leading-relaxed text-duo-dark dark:text-[#e5f8d6]">
                <p className="font-medium">这台设备没有德语系统语音。点朗读不会静默跳过，页面上会说明没读出来。</p>
                <p className="mt-1">可以直接改用在线发音。密钥在 Cloudflare，不在这个网页里。</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="btn btn-gold h-9" onClick={() => setSettings({ ttsSource: 'voicerss', onlineVoice: 'Hanna' })}>
                    改用 VoiceRSS
                  </button>
                  <button type="button" className="btn btn-ghost h-9" onClick={() => setSettings({ ttsSource: 'elevenlabs', onlineVoice: 'Lily' })}>
                    改用 ElevenLabs
                  </button>
                </div>
                <p className="mt-2 text-[11px] opacity-80">
                  {isMobileSpeechDevice()
                    ? '手机通常没有德语系统语音，用上面的在线源即可。'
                    : '也可以在系统里安装德语语音包后重启浏览器。Windows：设置 → 时间和语言 → 添加德语，并勾选语音组件。'}
                </p>
              </div>
            )}
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <label className="text-sm font-medium">常速</label>
                <span className="text-xs tabular-nums text-zinc-400">{settings.rate.toFixed(2)}×</span>
              </div>
              <input type="range" min={0.5} max={1.3} step={0.05} className="w-full accent-duo"
                value={settings.rate} onChange={(e) => setSettings({ rate: Number(e.target.value) })} />
            </div>
            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <label className="text-sm font-medium">慢速</label>
                <span className="text-xs tabular-nums text-zinc-400">{settings.slowRate.toFixed(2)}×</span>
              </div>
              <input type="range" min={0.4} max={0.9} step={0.05} className="w-full accent-duo"
                value={settings.slowRate} onChange={(e) => setSettings({ slowRate: Number(e.target.value) })} />
            </div>
          </div>
          <label className="flex cursor-pointer items-start justify-between gap-4 text-sm">
            <span>
              出现词条时自动朗读
              <span className="mt-1 block text-[11px] font-normal leading-relaxed text-zinc-400 dark:text-zinc-500">
                抄写页：词一出现读常速一遍。抄对后自动再读慢速一遍，读完自己进入下一个，不用点「下一个」。教学和蒸馏也会自动读。有牌组原声时播放原声，慢速是同一段音频的倍速；没有原声才用当前发音源。例句若带了原声，词读完后接着播放，没有就不读。关掉后这些不会自己开始，手动按钮仍然可用。
              </span>
            </span>
            <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-duo"
              checked={settings.autoSpeak} onChange={(e) => setSettings({ autoSpeak: e.target.checked })} />
          </label>
        </div>
      </section>

      {/* 外观 */}
      <section>
        <SectionTitle>外观</SectionTitle>
        <div className="card flex flex-col gap-3 p-5">
          <span className="text-sm">主题 —— 白天、夜晚，或自动跟随手机系统</span>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-200 p-1 dark:border-white/10" role="radiogroup" aria-label="主题">
            {THEME_ORDER.map((mode) => {
              const Icon = mode === 'light' ? Sun : mode === 'dark' ? Moon : Monitor
              const on = normalizeTheme(settings.theme) === mode
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setSettings({ theme: mode })}
                  className={`flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg px-2 py-2 text-sm transition ${on ? 'bg-duo-soft text-duo' : 'text-zinc-400'}`}
                >
                  <Icon size={18} className="shrink-0" aria-hidden />
                  <span className="whitespace-nowrap">{THEME_LABEL[mode]}</span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <Suspense fallback={<p className="text-sm text-zinc-400">正在打开牌组工具…</p>}>
        <AnkiPanel />
      </Suspense>

      {/* 跨设备同步 */}
      <section>
        <SectionTitle>跨设备同步（手机 ↔ 电脑）</SectionTitle>
        <div className="card space-y-3 p-5">
          <p className="text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
            同步码是唯一钥匙：进度用同步码在你的浏览器里加密后才上传，服务端只存密文、看不到码也解不开。
            同一码在另一台设备输入即可恢复；丢了码谁都找不回。Anki 牌组音频/图片不同步。
          </p>
          <div className="flex gap-2">
            <input
              className="w-full min-w-0 rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-sm outline-none focus:border-[#58cc02] dark:border-white/10 dark:bg-zinc-900"
              value={syncInput}
              onChange={(e) => setSyncInput(e.target.value)}
              placeholder="输入或粘贴同步码"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              aria-label="同步码"
            />
            <button
              type="button"
              className="btn btn-ghost shrink-0"
              disabled={normalizeSyncCode(syncInput).length === 0}
              onClick={() => {
                rememberCode(syncInput)
                setSyncMsg('同步码已保存到本机。')
              }}
            >
              使用
            </button>
          </div>
          {syncCode ? (
            <>
              <p className="break-all font-mono text-xs text-zinc-500 dark:text-zinc-400">
                当前同步码：{syncCode}
              </p>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-100 px-3 py-2 dark:border-white/5">
                <div>
                  <p className="text-sm font-medium">自动同步</p>
                  <p className="mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                    本机改动 4 秒后自动上传；打开应用时若本机无新改动，自动拉取云端。
                  </p>
                </div>
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0 accent-duo"
                  checked={autoOn}
                  onChange={(e) => {
                    const on = e.target.checked
                    localStorage.setItem(SYNC_AUTO_STORAGE_KEY, on ? 'on' : 'off')
                    setAutoOn(on)
                  }}
                  aria-label="自动同步"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-gold h-9" disabled={syncBusy !== null} onClick={() => void doUpload()}>
                  {syncBusy === 'up' ? '上传中…' : '上传本机进度'}
                </button>
                <button type="button" className="btn btn-ghost h-9" disabled={syncBusy !== null} onClick={() => void doDownload()}>
                  {syncBusy === 'down' ? '下载中…' : '从云端恢复'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost h-9"
                  onClick={() => void navigator.clipboard?.writeText(syncCode)}
                >
                  复制
                </button>
                <button type="button" className="btn btn-ghost h-9 text-red-600 dark:text-red-300" onClick={() => setConfirmNewCode(true)}>
                  换新码
                </button>
              </div>
              {lastSync ? (
                <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
                  上次上传：{new Date(lastSync).toLocaleString('zh-CN')}
                </p>
              ) : null}
            </>
          ) : (
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => {
                rememberCode(generateSyncCode())
                setSyncMsg('已生成同步码。先在这台设备点「上传本机进度」，再到另一台设备输入同一个码恢复。')
              }}
            >
              生成同步码
            </button>
          )}
          {syncMsg ? <p className="text-xs leading-relaxed text-duo">{syncMsg}</p> : null}
        </div>
      </section>

      {/* 数据 */}
      <section>
        <SectionTitle>数据（学习记录在 localStorage，牌组媒体在 IndexedDB）</SectionTitle>
        <div className="card space-y-3 p-5">
          <p className="text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">{BACKUP_MEDIA_NOTE}</p>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn btn-ghost"
              onClick={() => {
                void import('../lib/apkg/backup').then(({ exportAppBackup }) => exportAppBackup()).then((json) => download(`wortweg-backup-${stamp()}.json`, json, 'application/json'))
              }}
            >
              <Download size={15} /> 导出备份 (JSON，不含牌组音频)
            </button>
            <button className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
              <FileUp size={15} /> 导入备份
            </button>
            <button
              className="btn btn-ghost"
              disabled={masteredCount === 0}
              onClick={() => download(`wortweg-mastered-${stamp()}.csv`, exportMasteredCSV(), 'text/csv;charset=utf-8')}
            >
              <Download size={15} /> 导出已掌握 {masteredCount} 词 (CSV)
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) onFile(f)
                e.target.value = ''
              }}
            />
          </div>
          {importMsg && <p className="text-xs text-duo">{importMsg}</p>}
          {resetError && (
            <p role="alert" className="text-xs leading-relaxed text-red-600 dark:text-red-300">
              {resetError}
            </p>
          )}
          <div className="flex items-center justify-between border-t border-zinc-100 pt-3 dark:border-white/5">
            <span className="text-xs text-zinc-400 dark:text-zinc-500">危险区</span>
            <button className="btn btn-danger h-9" onClick={() => setConfirmReset(true)}>
              <Trash2 size={14} /> 清空全部数据
            </button>
          </div>
        </div>
      </section>

      {/* 关于 */}
      <section>
        <SectionTitle>关于 Wortweg</SectionTitle>
        <div className="card space-y-2 p-5 text-sm text-zinc-500 dark:text-zinc-400">
          <p>
            Wortweg（"词语之路"）用 Goldlist：抄写一份 Headlist → 冷却
            {' '}{settings.cooldownDays} 天 → 蒸馏只留没记住的。面向 B1 和 B2，不闪卡、不逼回忆。
          </p>
          <p>
            内置词库共 {bankStatus === 'ready' ? bankTotal : '…'} 条、{BANK.length} 个主题：
            A1 {BANK.find((c) => c.id === 'a1')?.entries.length ?? 0}、
            A2 {BANK.find((c) => c.id === 'a2')?.entries.length ?? 0}、
            B1–B2 主题 {BANK.filter((c) => !c.id.startsWith('jc') && c.id !== 'a1' && c.id !== 'a2').reduce((s, c) => s + c.entries.length, 0)}、
            教材分类 {BANK.filter((c) => c.id.startsWith('jc')).reduce((s, c) => s + c.entries.length, 0)}。
            不是只有 B2。全部存在本机浏览器。
          </p>
          <p className="text-xs">v1.0 · 学习数据只在本机。在线发音经本站 Cloudflare 代理，密钥不在浏览器里。</p>
        </div>
      </section>

      <Modal
        open={pendingSnapshot !== null}
        title="用云端进度覆盖这台设备？"
        onClose={() => setPendingSnapshot(null)}
        footer={
          <>
            <button className="btn btn-ghost h-9" onClick={() => setPendingSnapshot(null)}>
              取消
            </button>
            <button
              className="btn btn-danger h-9"
              onClick={() => {
                if (!pendingSnapshot) return
                const snap = pendingSnapshot
                const n = restoreProgressSnapshot(snap)
                setPendingSnapshot(null)
                void snapshotHash(snap).then((h) => {
                  localStorage.setItem(SYNC_HASH_STORAGE_KEY, h)
                  setSyncMsg(`✓ 已恢复 ${n} 项数据，正在刷新…`)
                  window.setTimeout(() => window.location.reload(), 400)
                })
              }}
            >
              覆盖并刷新
            </button>
          </>
        }
      >
        {pendingSnapshot ? describeSnapshot(pendingSnapshot) : ''}
        。本机现有进度会被替换（不可撤销），Anki 牌组媒体不受影响。
      </Modal>

      <Modal
        open={confirmNewCode}
        title="换一个新的同步码？"
        onClose={() => setConfirmNewCode(false)}
        footer={
          <>
            <button className="btn btn-ghost h-9" onClick={() => setConfirmNewCode(false)}>
              取消
            </button>
            <button
              className="btn btn-danger h-9"
              onClick={() => {
                rememberCode(generateSyncCode())
                setConfirmNewCode(false)
                setSyncMsg('已换新码。旧码下的云端数据不会自动迁移；需要时可以先从旧码恢复再上传。')
              }}
            >
              换新码
            </button>
          </>
        }
      >
        换码后旧同步码下的云端进度不会自动迁移到新码，也不会被删除。
      </Modal>

      <Modal
        open={confirmReset}
        title="清空全部数据？"
        onClose={() => setConfirmReset(false)}
        footer={
          <>
            <button className="btn btn-ghost h-9" onClick={() => setConfirmReset(false)}>取消</button>
            <button
              className="btn btn-danger h-9"
              onClick={() => {
                setResetError(null)
                void (async () => {
                  try {
                    const { clearAllImported } = await import('../lib/apkg/storage')
                    await clearAllImported()
                    forgetAllImported()
                    await reloadImportedDecks()
                  } catch {
                    setResetError(CLEAR_IMPORTED_FAILED_MESSAGE)
                    await reloadImportedDecks()
                  } finally {
                    revokeAllObjectUrls()
                    resetAll()
                    setConfirmReset(false)
                  }
                })()
              }}
            >
              确认清空
            </button>
          </>
        }
      >
        所有列表、掌握记录、成就与经验值将被删除。建议先导出一份 JSON 备份。
      </Modal>
    </div>
  )
}
