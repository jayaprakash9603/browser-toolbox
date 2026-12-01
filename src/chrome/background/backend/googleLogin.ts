import { applyAuthTokens, backendFetch, getPublicState } from './runtime'
import { problemThrowMessage } from '@/core/backend/problem'

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/u, '')
}

async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const verifier = base64Url(bytes)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return { verifier, challenge: base64Url(new Uint8Array(digest)) }
}

function parseRedirectCode(redirectUrl: string): string {
  const url = new URL(redirectUrl)
  const error = url.searchParams.get('error')
  if (error) {
    throw new Error(url.searchParams.get('error_description') || 'Google sign-in was cancelled.')
  }
  const code = url.searchParams.get('code')
  if (!code) throw new Error('Google did not return a sign-in code.')
  return code
}

export async function googleLogin(remember: boolean): Promise<ReturnType<typeof getPublicState>> {
  const identity = globalThis.chrome?.identity
  if (!identity?.launchWebAuthFlow || !identity.getRedirectURL) {
    throw new Error('Google sign-in is not available in this browser.')
  }

  const configResponse = await backendFetch('/api/v1/auth/config')
  if (!configResponse.ok) throw new Error(problemThrowMessage(await configResponse.text()))
  const config = (await configResponse.json()) as {
    methods?: string[]
    google_client_id?: string | null
  }
  const clientId = config.google_client_id
  if (!clientId || !config.methods?.includes('google')) {
    throw new Error('Google sign-in is not configured on this backend.')
  }

  const redirectUri = identity.getRedirectURL()
  const { verifier, challenge } = await pkcePair()
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  authUrl.searchParams.set('client_id', clientId)
  authUrl.searchParams.set('redirect_uri', redirectUri)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('scope', 'openid email profile')
  authUrl.searchParams.set('code_challenge', challenge)
  authUrl.searchParams.set('code_challenge_method', 'S256')
  authUrl.searchParams.set('prompt', 'select_account')

  const redirectUrl = await identity.launchWebAuthFlow({
    url: authUrl.toString(),
    interactive: true,
  })
  if (!redirectUrl) throw new Error('Google sign-in was cancelled.')

  const response = await backendFetch('/api/v1/auth/oauth/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: parseRedirectCode(redirectUrl),
      code_verifier: verifier,
      redirect_uri: redirectUri,
      remember,
    }),
  })
  if (!response.ok) throw new Error(problemThrowMessage(await response.text()))
  const body = (await response.json()) as Parameters<typeof applyAuthTokens>[0]
  await applyAuthTokens(body)
  return getPublicState()
}
