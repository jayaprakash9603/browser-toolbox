/**
 * Page world, document_start. Stops "ClickFix" / fake-CAPTCHA attacks: the page silently
 * copies a PowerShell or shell command and tells the user to press Win+R and paste it.
 *
 * A copy is only blocked when the text looks like a shell command AND it is not visibly shown
 * on the page, so "copy" buttons next to install instructions keep working.
 */
import { looksLikeShellCommand } from '@/core/protection/heuristics'
import { commandVisibleIn } from '@/core/protection/clipboardVisibility'

import { signalIsolated } from './pageBridge'

type GuardedWindow = Window & { __toolboxClipboardGuard?: boolean }

function renderedFieldValues(): string[] {
  const values: string[] = []
  for (const field of document.querySelectorAll('textarea, input')) {
    if (!(field instanceof HTMLTextAreaElement) && !(field instanceof HTMLInputElement)) continue
    const style = getComputedStyle(field)
    if (style.display === 'none' || style.visibility === 'hidden') continue
    if (field.value) values.push(field.value)
  }
  return values
}

function visiblePageTexts(): string[] {
  const texts = renderedFieldValues()
  if (document.body) texts.push(document.body.innerText)
  return texts
}

function shouldBlock(text: string): boolean {
  if (!looksLikeShellCommand(text)) return false
  if (commandVisibleIn(text, visiblePageTexts())) return false
  signalIsolated('clipboard')
  return true
}

function patchClipboardApi(): void {
  const proto = (window as Window & { Clipboard?: { prototype: Clipboard } }).Clipboard?.prototype
  if (!proto) return
  const nativeWriteText = proto.writeText
  proto.writeText = function (this: Clipboard, text: string) {
    if (shouldBlock(String(text))) return Promise.resolve()
    return nativeWriteText.call(this, text)
  }
  const nativeWrite = proto.write
  if (nativeWrite) {
    proto.write = async function (this: Clipboard, items: ClipboardItems) {
      for (const item of items) {
        if (!item.types.includes('text/plain')) continue
        const text = await (await item.getType('text/plain')).text()
        if (shouldBlock(text)) return
      }
      return nativeWrite.call(this, items)
    }
  }
}

function selectedText(): string {
  const active = document.activeElement
  if (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) {
    const { selectionStart, selectionEnd, value } = active
    if (selectionStart != null && selectionEnd != null && selectionEnd > selectionStart) {
      return value.slice(selectionStart, selectionEnd)
    }
  }
  return window.getSelection()?.toString() ?? ''
}

function patchExecCommand(): void {
  const native = Document.prototype.execCommand
  Document.prototype.execCommand = function (
    this: Document,
    command: string,
    showUI?: boolean,
    value?: string,
  ) {
    if (command.toLowerCase() === 'copy' && shouldBlock(selectedText())) return false
    return native.call(this, command, showUI, value)
  }
}

function patchSetData(): void {
  const native = DataTransfer.prototype.setData
  DataTransfer.prototype.setData = function (this: DataTransfer, format: string, data: string) {
    if (/^text(\/plain)?$/i.test(format) && shouldBlock(String(data))) return
    native.call(this, format, data)
  }
}

const guarded = window as GuardedWindow
if (!guarded.__toolboxClipboardGuard) {
  guarded.__toolboxClipboardGuard = true
  patchClipboardApi()
  patchExecCommand()
  patchSetData()
}
