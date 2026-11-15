/**
 * Drag a rectangle on the current tab, then confirm a cropped recording region.
 * Plain JS — loaded via chrome.scripting.executeScript `files`.
 */
;(function () {
  const msg = function (key, fallback) {
    try {
      var value = chrome.i18n.getMessage(key)
      return value || fallback
    } catch (e) {
      return fallback
    }
  }
  const HOST_ID = 'toolbox-recorder-region'
  if (document.getElementById(HOST_ID)) return

  const host = document.createElement('div')
  host.id = HOST_ID
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483646;'
  const root = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent =
    ':host{all:initial}' +
    '.mask{position:fixed;inset:0;background:rgba(15,23,42,.45);cursor:crosshair;font:600 13px/1.4 system-ui,sans-serif}' +
    '.hint{position:fixed;top:16px;left:50%;transform:translateX(-50%);background:#fff;color:#0f172a;padding:8px 14px;border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.2);z-index:2}' +
    '.box{position:fixed;border:2px dashed #ef4444;background:rgba(239,68,68,.12);pointer-events:none}' +
    '.actions{position:fixed;display:flex;gap:8px;z-index:2}' +
    'button{all:unset;cursor:pointer;padding:8px 14px;border-radius:10px;background:#111827;color:#fff;font:600 12px system-ui}' +
    'button.ok{background:#2563eb}' +
    'button:hover{filter:brightness(1.08)}'
  const mask = document.createElement('div')
  mask.className = 'mask'
  const hint = document.createElement('div')
  hint.className = 'hint'
  hint.textContent = msg('recorderRegionPickerHint', 'Drag to select a region. Esc cancels.')
  const box = document.createElement('div')
  box.className = 'box'
  box.style.display = 'none'
  const actions = document.createElement('div')
  actions.className = 'actions'
  actions.style.display = 'none'
  const cancelBtn = document.createElement('button')
  cancelBtn.textContent = msg('recorderRegionCancel', 'Cancel')
  const okBtn = document.createElement('button')
  okBtn.className = 'ok'
  okBtn.textContent = msg('recorderRegionRecord', 'Record region')
  actions.append(cancelBtn, okBtn)
  mask.append(hint, box, actions)
  root.append(style, mask)
  document.documentElement.appendChild(host)

  let start = null
  let rect = null

  const send = function (crop) {
    try {
      void chrome.runtime.sendMessage({ type: 'RECORDER_REGION_RESULT', crop }).catch(function () {})
    } catch (e) {
      /* extension reloaded */
    }
    host.remove()
  }

  const updateBox = function (next) {
    rect = next
    if (!next) {
      box.style.display = 'none'
      actions.style.display = 'none'
      return
    }
    box.style.display = 'block'
    box.style.left = next.left + 'px'
    box.style.top = next.top + 'px'
    box.style.width = next.width + 'px'
    box.style.height = next.height + 'px'
    actions.style.display = 'flex'
    actions.style.left = Math.max(8, next.left) + 'px'
    actions.style.top = Math.min(window.innerHeight - 48, next.top + next.height + 8) + 'px'
  }

  const toCrop = function (next) {
    const vw = Math.max(1, window.innerWidth)
    const vh = Math.max(1, window.innerHeight)
    return {
      x: next.left / vw,
      y: next.top / vh,
      width: next.width / vw,
      height: next.height / vh,
    }
  }

  mask.addEventListener('pointerdown', function (event) {
    if (event.target.tagName === 'BUTTON') return
    start = { x: event.clientX, y: event.clientY }
    mask.setPointerCapture(event.pointerId)
    updateBox({ left: start.x, top: start.y, width: 1, height: 1 })
  })
  mask.addEventListener('pointermove', function (event) {
    if (!start) return
    const left = Math.min(start.x, event.clientX)
    const top = Math.min(start.y, event.clientY)
    updateBox({
      left: left,
      top: top,
      width: Math.abs(event.clientX - start.x),
      height: Math.abs(event.clientY - start.y),
    })
  })
  mask.addEventListener('pointerup', function () {
    start = null
  })
  cancelBtn.addEventListener('click', function (event) {
    event.stopPropagation()
    send(null)
  })
  okBtn.addEventListener('click', function (event) {
    event.stopPropagation()
    if (!rect || rect.width < 8 || rect.height < 8) return
    send(toCrop(rect))
  })
  window.addEventListener(
    'keydown',
    function onKey(event) {
      if (event.key !== 'Escape') return
      window.removeEventListener('keydown', onKey, true)
      send(null)
    },
    true,
  )
})()
