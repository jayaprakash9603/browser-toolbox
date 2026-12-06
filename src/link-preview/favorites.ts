import { useEffect, useState } from 'react'

/** Favourites are stored by the extension page itself (extension pages can use chrome.storage). */
export const FAVORITES_KEY = 'linkPreviewFavorites'

export interface FavoriteEntry {
  url: string
  title: string
}

export function useFavorites(url: string | undefined, title: string) {
  const [list, setList] = useState<FavoriteEntry[]>([])
  useEffect(() => {
    void chrome.storage.local.get(FAVORITES_KEY).then((result) => {
      setList(
        Array.isArray(result[FAVORITES_KEY]) ? (result[FAVORITES_KEY] as FavoriteEntry[]) : [],
      )
    })
  }, [])
  const saved = Boolean(url && list.some((item) => item.url === url))
  const toggle = () => {
    if (!url) return
    const next = saved ? list.filter((item) => item.url !== url) : [{ url, title }, ...list]
    setList(next)
    void chrome.storage.local.set({ [FAVORITES_KEY]: next })
  }
  return { saved, toggle }
}
