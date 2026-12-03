;(function () {
  var opts = window.__TBX_WEB_NOTES__
  delete window.__TBX_WEB_NOTES__
  if (!opts) return

  var HOST_ID = 'one-panel-web-notes-host'
  var UPDATE_EVENT = 'one-panel-web-notes-update'
  var existing = document.getElementById(HOST_ID)

  if (!opts.enabled) {
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing)
    return
  }

  if (existing) {
    existing.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: opts }))
    var frame = existing.shadowRoot && existing.shadowRoot.querySelector('iframe')
    if (frame && opts.src && frame.getAttribute('src') !== opts.src) frame.setAttribute('src', opts.src)
    return
  }

  var host = document.createElement('div')
  host.id = HOST_ID
  host.setAttribute('data-one-panel', 'web-notes')
  host.style.cssText =
    'all:initial;display:block;box-sizing:border-box;position:fixed;top:0;left:0;width:100vw;height:100vh;height:100dvh;z-index:2147483644;pointer-events:none;overflow:hidden;background:transparent'

  var shadow = host.attachShadow({ mode: 'open' })
  var wrap = document.createElement('div')
  wrap.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'

  var iframe = document.createElement('iframe')
  iframe.setAttribute('allowtransparency', 'true')
  iframe.title = 'Page Comments'
  iframe.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent;pointer-events:none;color-scheme:none;z-index:2'
  if (opts.src) iframe.src = opts.src

  wrap.appendChild(iframe)
  shadow.appendChild(wrap)
  ;(document.documentElement || document.body).appendChild(host)

  var hits = []
  var selecting = false
  var lastX = 0
  var lastY = 0

  function pointInHit(x, y) {
    for (var i = 0; i < hits.length; i += 1) {
      var r = hits[i]
      if (x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h) return true
    }
    return false
  }

  function releaseIframe() {
    selecting = false
    iframe.style.pointerEvents = 'none'
  }

  function applyPointer(x, y) {
    lastX = x
    lastY = y
    iframe.style.pointerEvents = !selecting && pointInHit(x, y) ? 'auto' : 'none'
  }

  function onPadEnter() {
    if (selecting) return
    iframe.style.pointerEvents = 'auto'
  }

  function syncPads(rects) {
    var old = wrap.querySelectorAll('[data-wn-hit]')
    for (var i = 0; i < old.length; i += 1) {
      if (old[i].parentNode) old[i].parentNode.removeChild(old[i])
    }
    for (var j = 0; j < rects.length; j += 1) {
      var r = rects[j]
      if (!r || r.w < 1 || r.h < 1) continue
      var pad = document.createElement('div')
      pad.setAttribute('data-wn-hit', '')
      pad.style.cssText =
        'position:absolute;left:' +
        Math.round(r.x) +
        'px;top:' +
        Math.round(r.y) +
        'px;width:' +
        Math.round(r.w) +
        'px;height:' +
        Math.round(r.h) +
        'px;pointer-events:auto;background:transparent;z-index:0'
      pad.addEventListener('pointerenter', onPadEnter)
      pad.addEventListener('mouseenter', onPadEnter)
      wrap.appendChild(pad)
    }
  }

  function pageTarget(x, y) {
    var stack = []
    try {
      if (typeof document.elementsFromPoint === 'function') stack = document.elementsFromPoint(x, y)
      else if (typeof document.elementFromPoint === 'function') stack = [document.elementFromPoint(x, y)]
    } catch (err) {
      return null
    }
    for (var i = 0; i < stack.length; i += 1) {
      var el = stack[i]
      if (!el) continue
      if (el.id === HOST_ID || (el.closest && el.closest('#' + HOST_ID))) continue
      if (el === host || (shadow && shadow.contains(el))) continue
      return el
    }
    return null
  }

  function replayPointer(x, y) {
    releaseIframe()
    var node = pageTarget(x, y)
    if (!node) return
    var down = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: x,
      clientY: y,
      button: 0,
      buttons: 1,
      pointerId: 1,
      pointerType: 'mouse',
    }
    var up = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: x,
      clientY: y,
      button: 0,
      buttons: 0,
      pointerId: 1,
      pointerType: 'mouse',
    }
    try {
      if (typeof PointerEvent === 'function') {
        node.dispatchEvent(new PointerEvent('pointerdown', down))
        node.dispatchEvent(new PointerEvent('pointerup', up))
      }
      node.dispatchEvent(new MouseEvent('mousedown', down))
      node.dispatchEvent(new MouseEvent('mouseup', up))
      node.dispatchEvent(new MouseEvent('click', up))
    } catch (err) {}
  }

  document.addEventListener(
    'mousedown',
    function (event) {
      if (event.button !== 0) return
      if (pointInHit(event.clientX, event.clientY)) {
        selecting = false
        return
      }
      selecting = true
      iframe.style.pointerEvents = 'none'
    },
    true,
  )
  document.addEventListener(
    'mouseup',
    function (event) {
      selecting = false
      applyPointer(event.clientX, event.clientY)
    },
    true,
  )
  document.addEventListener(
    'mousemove',
    function (event) {
      applyPointer(event.clientX, event.clientY)
    },
    { passive: true },
  )
  iframe.addEventListener('pointerleave', releaseIframe)

  window.addEventListener('message', function (event) {
    var data = event.data
    if (!data || data.source !== 'one-panel-web-notes') return
    if (data.action === 'hits' && Array.isArray(data.rects)) {
      hits = data.rects
      syncPads(hits)
      applyPointer(lastX, lastY)
      return
    }
    if (data.action === 'pointer' && data.payload) {
      applyPointer(Number(data.payload.x) || 0, Number(data.payload.y) || 0)
      return
    }
    if (data.action === 'blank' && data.payload) {
      replayPointer(Number(data.payload.x) || 0, Number(data.payload.y) || 0)
      return
    }
    if (data.action === 'close') {
      if (host.parentNode) host.parentNode.removeChild(host)
    }
  })
})()
