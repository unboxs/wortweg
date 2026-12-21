/**
 * 同步码的客户端加密：同步码原文永不离开浏览器。
 * - 服务端只存 SHA-256(同步码) 对应的 id；
 * - 快照用同步码经 PBKDF2 派生的 AES-GCM 密钥加密，云端只见密文。
 */

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateSyncCode(): string {
  const bytes = new Uint8Array(20)
  crypto.getRandomValues(bytes)
  let out = ''
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length]
  return (out.match(/.{1,5}/g) ?? []).join('-')
}

/** 去空格/连字符、转大写：用户手输时容错。 */
export function normalizeSyncCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
}

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** 同步码 → 服务端存储 id（64 位十六进制）。 */
export async function syncCodeId(code: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(normalizeSyncCode(code)))
  return hex(new Uint8Array(digest))
}

async function deriveKey(code: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    encoder.encode(`wortweg-sync:${normalizeSyncCode(code)}`),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: encoder.encode('wortweg-sync-salt-v1'), iterations: 150_000, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary)
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

export interface EncryptedPayload {
  v: 1
  iv: string
  ct: string
}

export async function encryptSnapshot(code: string, data: unknown): Promise<EncryptedPayload> {
  const key = await deriveKey(code)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(JSON.stringify(data)))
  return { v: 1, iv: toBase64(iv), ct: toBase64(new Uint8Array(cipher)) }
}

export async function decryptSnapshot(code: string, payload: EncryptedPayload): Promise<unknown> {
  const key = await deriveKey(code)
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(payload.iv) },
    key,
    fromBase64(payload.ct),
  )
  return JSON.parse(decoder.decode(plain))
}
