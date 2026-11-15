import { findNumberedPageLink, numberedPageSelector } from '@/core/scraper'

import { waitForDataQuiet } from './waitForData'

export async function clickNextButton(
  selector: string,
  rowSelector: string,
  maxWaitMs: number,
): Promise<{ ok: boolean; navigated: boolean }> {
  let el: Element | null
  try {
    el = document.querySelector(selector)
  } catch {
    return { ok: false, navigated: false }
  }
  if (!el || !(el instanceof HTMLElement)) return { ok: false, navigated: false }
  if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') {
    return { ok: false, navigated: false }
  }
  const beforeUrl = location.href
  el.scrollIntoView?.({ block: 'center', behavior: 'instant' })
  el.click()
  await waitForDataQuiet(rowSelector, Math.min(maxWaitMs, 8000))
  const navigated = location.href !== beforeUrl
  return { ok: true, navigated }
}

export async function scrollForMore(
  rowSelector: string,
  maxWaitMs: number,
): Promise<{ ok: boolean; grew: boolean }> {
  let before: number
  try {
    before = document.querySelectorAll(rowSelector).length
  } catch {
    return { ok: false, grew: false }
  }
  window.scrollTo?.({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
  await waitForDataQuiet(rowSelector, maxWaitMs)
  let after: number
  try {
    after = document.querySelectorAll(rowSelector).length
  } catch {
    return { ok: false, grew: false }
  }
  return { ok: true, grew: after > before }
}

export async function clickLoadMore(
  selector: string,
  rowSelector: string,
  maxWaitMs: number,
): Promise<{ ok: boolean; grew: boolean; navigated: boolean }> {
  let before: number
  try {
    before = document.querySelectorAll(rowSelector).length
  } catch {
    return { ok: false, grew: false, navigated: false }
  }
  const clicked = await clickNextButton(selector, rowSelector, maxWaitMs)
  if (!clicked.ok) return { ok: false, grew: false, navigated: false }
  let after: number
  try {
    after = document.querySelectorAll(rowSelector).length
  } catch {
    return { ok: clicked.ok, grew: false, navigated: clicked.navigated }
  }
  return { ok: true, grew: after > before || clicked.navigated, navigated: clicked.navigated }
}

export async function clickNumberedPage(
  page: number,
  rowSelector: string,
  maxWaitMs: number,
): Promise<{ ok: boolean; navigated: boolean }> {
  const el = findNumberedPageLink(page)
  if (!el || !(el instanceof HTMLElement)) return { ok: false, navigated: false }
  const selector = numberedPageSelector(page) ?? ''
  if (selector) return clickNextButton(selector, rowSelector, maxWaitMs)
  const beforeUrl = location.href
  el.scrollIntoView?.({ block: 'center', behavior: 'instant' })
  el.click()
  await waitForDataQuiet(rowSelector, Math.min(maxWaitMs, 8000))
  return { ok: true, navigated: location.href !== beforeUrl }
}
