;(function () {
  var opts = window.__TBX_PAGE_DRAW__
  delete window.__TBX_PAGE_DRAW__
  if (!opts) return

  var HOST_ID = 'one-panel-page-draw-host'
  var UPDATE_EVENT = 'one-panel-page-draw-update'
  var existing = document.getElementById(HOST_ID)

  function recorderCmd(command) {
    try {
      if (typeof window.__tbxRecorderOverlayCmd === 'function') {
        window.__tbxRecorderOverlayCmd(command)
      }
    } catch (err) {}
  }

  if (!opts.enabled) {
    if (!existing) return
    if (opts.recordingEnd && existing.getAttribute('data-owned-by-recording') !== 'true') {
      existing.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: { recording: false } }))
      return
    }
    existing.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: { unmount: true } }))
    if (existing.parentNode) existing.parentNode.removeChild(existing)
    return
  }

  if (existing) {
    existing.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: opts }))
    return
  }

  var text = opts.text || {}
  var opaqueFill = String(opts.fill || '#ffffff')
  var seeThrough = opts.seeThrough === true
  var recording = opts.recording === true
  var clickThrough = false
  var host = document.createElement('div')
  host.id = HOST_ID
  host.setAttribute('data-one-panel', 'page-draw')
  if (recording) host.setAttribute('data-recording', 'true')
  if (opts.ownedByRecording) host.setAttribute('data-owned-by-recording', 'true')
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none'
  var shadow = host.attachShadow({ mode: 'open' })

  var style = document.createElement('style')
  style.textContent =
    '[data-chip] button:focus-visible{outline:2px solid #4f46e5;outline-offset:2px}' +
    '[data-chip] button{min-height:36px}'

  var wrap = document.createElement('div')
  wrap.setAttribute('part', 'root')
  wrap.setAttribute('data-click-through', 'false')
  wrap.setAttribute('data-see-through', seeThrough ? 'true' : 'false')
  wrap.setAttribute('data-recording', recording ? 'true' : 'false')
  wrap.style.cssText = 'position:fixed;inset:0;pointer-events:none'

  var iframe = document.createElement('iframe')
  iframe.src = String(opts.src || '')
  iframe.setAttribute('allowtransparency', 'true')
  iframe.setAttribute('allow', 'clipboard-read; clipboard-write')
  iframe.title = text.drawing || 'Draw'
  iframe.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;border:0;color-scheme:none;pointer-events:auto'

  var chip = document.createElement('div')
  chip.setAttribute('data-chip', '')
  chip.setAttribute('role', 'toolbar')
  chip.setAttribute('aria-label', text.drawing || 'Draw')
  chip.style.cssText =
    'display:none;position:fixed;top:16px;right:16px;left:auto;bottom:auto;transform:none;pointer-events:auto;z-index:2;align-items:center;gap:8px;padding:4px;border-radius:999px;background:#fff;box-shadow:0 8px 28px rgba(15,23,42,.18);font:12px/1.2 system-ui,sans-serif;color:#0f172a'

  function makeBtn(label, primary) {
    var btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = label
    btn.style.cssText =
      'appearance:none;border:0;cursor:pointer;border-radius:999px;padding:8px 14px;font:600 12px/1.2 system-ui,sans-serif;' +
      (primary ? 'background:#0f172a;color:#fff' : 'background:#f1f5f9;color:#0f172a')
    return btn
  }

  function paintFill() {
    var fill = seeThrough || clickThrough || recording ? 'transparent' : opaqueFill
    host.style.background = fill
    wrap.style.background = fill
    iframe.style.background = fill
  }

  function notifyIframe(action, extra) {
    extra = extra || {}
    try {
      if (iframe.contentWindow) {
        iframe.contentWindow.postMessage(
          Object.assign({ source: 'one-panel-page-draw-host', action: action }, extra),
          '*',
        )
      }
    } catch (err) {}
  }

  function setRecorderDock(on) {
    recorderCmd({ op: 'dock', on: on })
  }

  var resumeBtn = makeBtn(text.resume || 'Resume drawing', true)
  var closeBtn = makeBtn(text.close || 'Close', false)
  chip.appendChild(resumeBtn)
  chip.appendChild(closeBtn)

  wrap.appendChild(iframe)
  wrap.appendChild(chip)
  shadow.appendChild(style)
  shadow.appendChild(wrap)
  ;(document.documentElement || document.body).appendChild(host)
  paintFill()
  if (recording) setRecorderDock(false)

  function setClickThrough(on) {
    clickThrough = on
    wrap.setAttribute('data-click-through', on ? 'true' : 'false')
    iframe.style.pointerEvents = on ? 'none' : 'auto'
    iframe.style.visibility = on ? 'hidden' : 'visible'
    iframe.setAttribute('aria-hidden', on ? 'true' : 'false')
    chip.style.display = on ? 'flex' : 'none'
    paintFill()
    if (recording) setRecorderDock(on)
  }

  function setSeeThrough(on) {
    seeThrough = on
    wrap.setAttribute('data-see-through', on ? 'true' : 'false')
    paintFill()
  }

  function setRecording(on, owned) {
    recording = on
    wrap.setAttribute('data-recording', on ? 'true' : 'false')
    if (on) host.setAttribute('data-recording', 'true')
    else host.removeAttribute('data-recording')
    if (owned) host.setAttribute('data-owned-by-recording', 'true')
    if (on) setSeeThrough(true)
    paintFill()
    notifyIframe('recording', { on: on })
    if (!clickThrough) setRecorderDock(!on)
  }

  function unmount() {
    window.removeEventListener('message', onMessage)
    host.removeEventListener(UPDATE_EVENT, onUpdate)
    setRecorderDock(true)
    if (host.parentNode) host.parentNode.removeChild(host)
    try {
      chrome.runtime.sendMessage({ type: 'PAGE_DRAW_TAB_STATE', enabled: false })
    } catch (err) {}
  }

  function pageClickAt(x, y) {
    iframe.style.pointerEvents = 'none'
    var el = document.elementFromPoint(x, y)
    iframe.style.pointerEvents = clickThrough ? 'none' : 'auto'
    if (!el || el === host || (host.contains && host.contains(el))) return
    if (typeof el.click === 'function') {
      try {
        el.click()
      } catch (err) {}
    }
  }

  function onMessage(event) {
    if (event.source !== iframe.contentWindow) return
    var data = event.data
    if (!data || data.source !== 'one-panel-page-draw') return
    if (data.action === 'close') unmount()
    if (data.action === 'clickThrough') setClickThrough(data.on !== false)
    if (data.action === 'seeThrough') setSeeThrough(data.on === true)
    if (data.action === 'recorderOverlay' && data.command) recorderCmd(data.command)
    if (data.action === 'recorderPointer') recorderCmd(Object.assign({ op: 'pointer' }, data))
    if (data.action === 'pageClick') pageClickAt(Number(data.x) || 0, Number(data.y) || 0)
  }

  function onUpdate(event) {
    var next = (event && event.detail) || {}
    if (next.unmount) {
      unmount()
      return
    }
    if (next.recording === false) {
      setRecording(false)
      return
    }
    if (next.recording === true) setRecording(true, next.ownedByRecording === true)
    if (next.seeThrough === true) setSeeThrough(true)
    if (typeof next.src === 'string' && next.src && iframe.getAttribute('src') !== next.src) {
      /* keep the live board; recording is applied through postMessage */
    }
  }

  resumeBtn.addEventListener('click', function () {
    setClickThrough(false)
  })
  closeBtn.addEventListener('click', unmount)
  window.addEventListener('message', onMessage)
  host.addEventListener(UPDATE_EVENT, onUpdate)
})()
