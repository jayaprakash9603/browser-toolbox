export function waitForDataQuiet(
  rowSelector: string,
  maxWaitMs: number,
  quietMs = 600,
): Promise<void> {
  return new Promise((resolve) => {
    let lastCount = -1
    let quietTimer: ReturnType<typeof setTimeout> | null = null

    const finish = () => {
      observer.disconnect()
      if (quietTimer) clearTimeout(quietTimer)
      if (timeoutTimer) clearTimeout(timeoutTimer)
      resolve()
    }

    const check = () => {
      let count: number
      try {
        count = document.querySelectorAll(rowSelector).length
      } catch {
        count = 0
      }
      if (count !== lastCount) {
        lastCount = count
        if (quietTimer) clearTimeout(quietTimer)
        quietTimer = setTimeout(finish, quietMs)
      }
    }

    const observer = new MutationObserver(() => check())
    observer.observe(document.documentElement, { childList: true, subtree: true })
    check()

    const timeoutTimer = setTimeout(finish, maxWaitMs)
  })
}

export async function waitForLazyImages(rowSelector: string, maxWaitMs: number): Promise<void> {
  let images: HTMLImageElement[]
  try {
    images = [...document.querySelectorAll(`${rowSelector} img`)].filter(
      (node): node is HTMLImageElement => node instanceof HTMLImageElement,
    )
  } catch {
    return
  }
  for (const img of images) {
    const lazy = img.getAttribute('data-src') || img.getAttribute('data-lazy-src')
    if (lazy && !img.getAttribute('src')) img.src = lazy
  }
  const decodes = images.map((img) =>
    typeof img.decode === 'function' ? img.decode().catch(() => undefined) : Promise.resolve(),
  )
  await Promise.race([
    Promise.all(decodes),
    new Promise<void>((resolve) => {
      setTimeout(resolve, Math.min(Math.max(0, maxWaitMs), 4000))
    }),
  ])
}
