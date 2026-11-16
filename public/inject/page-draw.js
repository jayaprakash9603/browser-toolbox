;(function () {
  var opts = window.__TBX_PAGE_DRAW__
  delete window.__TBX_PAGE_DRAW__
  if (!opts) return

  var HOST_ID = 'one-panel-page-draw-host'
  var existing = document.getElementById(HOST_ID)

  if (!opts.enabled) {
    if (existing) existing.remove()
    return
  }

  if (existing) return

  var text = opts.text || {}
  var opaqueFill = String(opts.fill || '#ffffff')
  var seeThrough = opts.seeThrough === true
  var clickThrough = false
  var host = document.createElement('div')
  host.id = HOST_ID
  host.setAttribute('data-one-panel', 'page-draw')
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
    var fill = seeThrough || clickThrough ? 'transparent' : opaqueFill
    host.style.background = fill
    wrap.style.background = fill
    iframe.style.background = fill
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

  function setClickThrough(on) {
    clickThrough = on
    wrap.setAttribute('data-click-through', on ? 'true' : 'false')
    iframe.style.pointerEvents = on ? 'none' : 'auto'
    iframe.style.visibility = on ? 'hidden' : 'visible'
    iframe.setAttribute('aria-hidden', on ? 'true' : 'false')
    chip.style.display = on ? 'flex' : 'none'
    paintFill()
  }

  function setSeeThrough(on) {
    seeThrough = on
    wrap.setAttribute('data-see-through', on ? 'true' : 'false')
    paintFill()
  }

  function unmount() {
    window.removeEventListener('message', onMessage)
    if (host.parentNode) host.parentNode.removeChild(host)
    try {
      chrome.runtime.sendMessage({ type: 'PAGE_DRAW_TAB_STATE', enabled: false })
    } catch (err) {}
  }

  function onMessage(event) {
    if (event.source !== iframe.contentWindow) return
    var data = event.data
    if (!data || data.source !== 'one-panel-page-draw') return
    if (data.action === 'close') unmount()
    if (data.action === 'clickThrough') setClickThrough(data.on !== false)
    if (data.action === 'seeThrough') setSeeThrough(data.on === true)
  }

  resumeBtn.addEventListener('click', function () {
    setClickThrough(false)
  })
  closeBtn.addEventListener('click', unmount)
  window.addEventListener('message', onMessage)
})()
