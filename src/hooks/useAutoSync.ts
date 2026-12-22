import { useEffect } from 'react'
import {
  AUTO_SYNC_DEBOUNCE_MS,
  hasUnsyncedChanges,
  installStorageWatcher,
  pullIfClean,
} from '../lib/auto-sync'
import { autoSyncEnabled, SYNC_CODE_STORAGE_KEY } from '../lib/progress-sync'
import { uploadProgress } from '../lib/sync-client'

/** App 生命周期内挂载自动同步：变化去抖上传；打开时干净则拉取并刷新。 */
export function useAutoSync(): void {
  useEffect(() => {
    let timer: number | undefined
    const scheduleUpload = (code: string) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        // uploadProgress 成功后自己记录已同步哈希
        void uploadProgress(code)
      }, AUTO_SYNC_DEBOUNCE_MS)
    }
    const onChange = () => {
      if (!autoSyncEnabled()) return
      const code = localStorage.getItem(SYNC_CODE_STORAGE_KEY)
      if (code) scheduleUpload(code)
    }
    const uninstall = installStorageWatcher(onChange)
    void (async () => {
      const pulled = await pullIfClean()
      if (pulled) {
        window.location.reload()
        return
      }
      // 上次关闭前没来得及上传的改动：重开后补传（从未同步过的设备不会擅自覆盖云端）
      if (
        autoSyncEnabled() &&
        localStorage.getItem(SYNC_CODE_STORAGE_KEY) &&
        (await hasUnsyncedChanges())
      ) {
        onChange()
      }
    })()
    return () => {
      uninstall()
      window.clearTimeout(timer)
    }
  }, [])
}
