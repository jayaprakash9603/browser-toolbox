import { get, set } from '@/core/storage'

const SALT_KEY = 'backend.cryptoSalt'
const REFRESH_KEY = 'backend.refreshCipher'

interface EncryptedPayload {
  iv: string
  cipher: string
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

async function ensureSalt(): Promise<Uint8Array> {
  const stored = await get<string>(SALT_KEY)
  if (stored) return base64ToBytes(stored)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  await set(SALT_KEY, bytesToBase64(salt))
  return salt
}

async function deriveKey(): Promise<CryptoKey> {
  const salt = await ensureSalt()
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(chrome.runtime.id),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  const saltBuffer = new Uint8Array(salt)
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBuffer, iterations: 120_000, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function storeRefreshToken(token: string): Promise<void> {
  const key = await deriveKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(token),
  )
  const payload: EncryptedPayload = {
    iv: bytesToBase64(iv),
    cipher: bytesToBase64(new Uint8Array(cipher)),
  }
  await set(REFRESH_KEY, payload)
}

export async function readRefreshToken(): Promise<string | null> {
  const payload = await get<EncryptedPayload>(REFRESH_KEY)
  if (!payload?.iv || !payload.cipher) return null
  const key = await deriveKey()
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(base64ToBytes(payload.iv)) },
      key,
      new Uint8Array(base64ToBytes(payload.cipher)),
    )
    return new TextDecoder().decode(plain)
  } catch {
    return null
  }
}

export async function clearRefreshToken(): Promise<void> {
  await set(REFRESH_KEY, null)
}