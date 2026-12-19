;(function () {
  var opts = window.__TBX_PAGE_DRAW__
  delete window.__TBX_PAGE_DRAW__
  if (!opts) return

  var HOST_ID = 'one-panel-page-draw-host'
  var UPDATE_EVENT = 'one-panel-page-draw-update'
  var COVER_CLASS = 'one-panel-page-draw-cover'
  var COVER_STYLE_ID = 'one-panel-page-draw-cover-style'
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
    existing.dispatchEvent(
      new CustomEvent(UPDATE_EVENT, {
        detail: { unmount: true, fromRecordingEnd: opts.recordingEnd === true },
      }),
    )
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
  var passThrough = false
  var toolbarHovered = false
  var toolbarRects = []
  var host = document.createElement('div')
  host.id = HOST_ID
  host.setAttribute('data-one-panel', 'page-draw')
  if (recording) host.setAttribute('data-recording', 'true')
  if (opts.ownedByRecording) host.setAttribute('data-owned-by-recording', 'true')
  host.style.cssText =
    'all:initial;display:block;box-sizing:border-box;position:fixed;top:0;left:0;width:100vw;height:100vh;height:100dvh;z-index:2147483646;pointer-events:none;overflow:hidden;background:' +
    (seeThrough ? 'transparent' : opaqueFill)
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
  wrap.setAttribute('data-page-pinned', recording && seeThrough ? 'true' : 'false')
  wrap.style.cssText =
    'display:block;position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden'

  var iframe = document.createElement('iframe')
  iframe.setAttribute('allowtransparency', 'true')
  iframe.setAttribute('allow', 'clipboard-read; clipboard-write')
  iframe.title = text.drawing || 'Draw'
  iframe.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;border:0;color-scheme:none;pointer-events:auto;background:' +
    (seeThrough ? 'transparent' : opaqueFill) +
    (seeThrough ? ';opacity:0' : '')
  function revealSeeThroughIframe() {
    iframe.style.opacity = ''
  }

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

  function setPageCover(on) {
    var html = document.documentElement
    if (!html) return
    if (on) {
      if (!document.getElementById(COVER_STYLE_ID)) {
        var css = document.createElement('style')
        css.id = COVER_STYLE_ID
        css.textContent =
          'html.one-panel-page-draw-cover,html.one-panel-page-draw-cover body{overflow:hidden!important;overscroll-behavior:none!important;scrollbar-width:none!important;scrollbar-gutter:auto!important}' +
          'html.one-panel-page-draw-cover::-webkit-scrollbar,html.one-panel-page-draw-cover body::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}'
        ;(document.head || html).appendChild(css)
      }
      html.classList.add(COVER_CLASS)
      return
    }
    html.classList.remove(COVER_CLASS)
    var css = document.getElementById(COVER_STYLE_ID)
    if (css && css.parentNode) css.parentNode.removeChild(css)
  }

  function paintFill() {
    var fill = seeThrough || clickThrough ? 'transparent' : opaqueFill
    host.style.background = fill
    wrap.style.background = fill
    iframe.style.background = fill
    setPageCover(!(seeThrough || clickThrough))
  }

  function syncPinAttr() {
    wrap.setAttribute('data-page-pinned', recording && seeThrough && !clickThrough ? 'true' : 'false')
  }

  function pageScrollOffset() {
    var se = document.scrollingElement || document.documentElement
    return {
      left: se && se.scrollLeft != null ? se.scrollLeft : window.scrollX || 0,
      top: se && se.scrollTop != null ? se.scrollTop : window.scrollY || 0,
    }
  }

  function onPageScroll() {
    var offset = pageScrollOffset()
    notifyIframe('pageScroll', { left: offset.left, top: offset.top })
  }

  function normalizeDelta(delta, mode, pageSize) {
    delta = Number(delta) || 0
    if (mode === 1) return delta * 16
    if (mode === 2) return delta * pageSize
    return delta
  }

  function applyScrollBy(dx, dy, mode) {
    var se = document.scrollingElement || document.documentElement
    var pageH = window.innerHeight || (se && se.clientHeight) || 1
    var pageW = window.innerWidth || (se && se.clientWidth) || 1
    dx = normalizeDelta(dx, mode, pageW)
    dy = normalizeDelta(dy, mode, pageH)
    var offset = pageScrollOffset()
    applyScrollTo(offset.left + dx, offset.top + dy)
  }

  function applyScrollTo(left, top) {
    left = Number(left)
    top = Number(top)
    if (!Number.isFinite(left)) left = pageScrollOffset().left
    if (!Number.isFinite(top)) top = pageScrollOffset().top
    var se = document.scrollingElement || document.documentElement
    if (se) {
      se.scrollLeft = left
      se.scrollTop = top
    }
    onPageScroll()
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

  function hideRecorderDock() {
    recorderCmd({ op: 'dock', on: false })
  }

  var resumeBtn = makeBtn(text.resume || 'Resume drawing', true)
  var closeBtn = makeBtn(text.close || 'Close', false)
  chip.appendChild(resumeBtn)
  chip.appendChild(closeBtn)

  wrap.appendChild(iframe)
  wrap.appendChild(chip)
  shadow.appendChild(style)
  shadow.appendChild(wrap)
  paintFill()
  ;(document.documentElement || document.body).appendChild(host)
  iframe.src = String(opts.src || '')
  if (recording) hideRecorderDock()

  function setClickThrough(on) {
    clickThrough = on
    wrap.setAttribute('data-click-through', on ? 'true' : 'false')
    syncIframePointer()
    iframe.style.visibility = on ? 'hidden' : 'visible'
    iframe.setAttribute('aria-hidden', on ? 'true' : 'false')
    chip.style.display = on ? 'flex' : 'none'
    paintFill()
    syncPinAttr()
    if (!on) onPageScroll()
  }

  function setSeeThrough(on) {
    seeThrough = on
    wrap.setAttribute('data-see-through', on ? 'true' : 'false')
    if (!on) iframe.style.opacity = ''
    paintFill()
    syncPinAttr()
    if (recording && on) onPageScroll()
  }

  function setRecording(on, owned) {
    recording = on
    wrap.setAttribute('data-recording', on ? 'true' : 'false')
    if (on) host.setAttribute('data-recording', 'true')
    else host.removeAttribute('data-recording')
    if (owned) host.setAttribute('data-owned-by-recording', 'true')
    if (on) setSeeThrough(true)
    paintFill()
    syncPinAttr()
    notifyIframe('recording', { on: on })
    if (on) hideRecorderDock()
    if (on) onPageScroll()
  }

  function unmount(fromRecordingEnd) {
    window.removeEventListener('message', onMessage)
    window.removeEventListener('pointermove', onHostPointerMove, true)
    window.removeEventListener('scroll', onPageScroll, true)
    iframe.removeEventListener('load', onPageScroll)
    host.removeEventListener(UPDATE_EVENT, onUpdate)
    if (recording && !fromRecordingEnd) {
      try {
        chrome.runtime.sendMessage({ type: 'RECORDER_STOP' })
      } catch (err) {}
    }
    setPageCover(false)
    if (host.parentNode) host.parentNode.removeChild(host)
    try {
      chrome.runtime.sendMessage({ type: 'PAGE_DRAW_TAB_STATE', enabled: false })
    } catch (err) {}
  }

  function syncIframePointer() {
    var pageReceivesInput = clickThrough || (passThrough && !toolbarHovered)
    iframe.style.pointerEvents = pageReceivesInput ? 'none' : 'auto'
  }

  function pointInToolbar(x, y) {
    for (var i = 0; i < toolbarRects.length; i++) {
      var rect = toolbarRects[i]
      if (x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height) return true
    }
    return false
  }

  function onHostPointerMove(event) {
    if (!passThrough || clickThrough || toolbarHovered) return
    if (!pointInToolbar(event.clientX, event.clientY)) return
    toolbarHovered = true
    syncIframePointer()
  }

  function pageClickAt(x, y) {
    iframe.style.pointerEvents = 'none'
    var el = document.elementFromPoint(x, y)
    syncIframePointer()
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
    if (data.action === 'ready') revealSeeThroughIframe()
    if (data.action === 'recorderOverlay' && data.command) recorderCmd(data.command)
    if (data.action === 'recorderPointer') recorderCmd(Object.assign({ op: 'pointer' }, data))
    if (data.action === 'pageClick') pageClickAt(Number(data.x) || 0, Number(data.y) || 0)
    if (data.action === 'scrollBy') applyScrollBy(data.dx, data.dy, data.deltaMode)
    if (data.action === 'scrollTo') applyScrollTo(data.left, data.top)
    if (data.action === 'requestScroll') onPageScroll()
    if (data.action === 'passThrough') {
      passThrough = data.on === true
      if (!passThrough) toolbarHovered = false
      syncIframePointer()
    }
    if (data.action === 'toolbarRects') toolbarRects = Array.isArray(data.rects) ? data.rects : []
    if (data.action === 'toolbarHover') {
      toolbarHovered = data.on === true
      syncIframePointer()
    }
  }

  function onUpdate(event) {
    var next = (event && event.detail) || {}
    if (next.unmount) {
      unmount(next.fromRecordingEnd === true)
      return
    }
    if (next.recording === false) {
      setRecording(false)
      return
    }
    // The recorder re-injects this overlay on every tab activation and pill sync. Re-running
    // setRecording here would post a 'recording' message that resets the canvas cover the user
    // just toggled, so only apply recording once and leave the live state alone afterwards.
    if (next.recording === true) {
      if (!recording) setRecording(true, next.ownedByRecording === true)
      else if (next.ownedByRecording === true) host.setAttribute('data-owned-by-recording', 'true')
      return
    }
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
  window.addEventListener('pointermove', onHostPointerMove, true)
  window.addEventListener('scroll', onPageScroll, true)
  iframe.addEventListener('load', onPageScroll)
  host.addEventListener(UPDATE_EVENT, onUpdate)
  syncPinAttr()
  onPageScroll()
})()
