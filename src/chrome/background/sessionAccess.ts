/** Content scripts cannot read chrome.storage.session until this is granted. */
export function exposeSessionStorageToContentScripts(): void {
  const session = chrome.storage?.session as chrome.storage.SessionStorageArea & {
    setAccessLevel?: (access: { accessLevel: 'TRUSTED_CONTEXTS' | 'TRUSTED_AND_UNTRUSTED_CONTEXTS' }) => Promise<void>
  }
  if (typeof session?.setAccessLevel !== 'function') return
  void session.setAccessLevel({ accessLevel: 'TRUSTED_AND_UNTRUSTED_CONTEXTS' }).catch(() => undefined)
}
