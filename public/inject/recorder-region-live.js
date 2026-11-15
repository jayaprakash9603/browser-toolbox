/**
 * Live dashed frame for a cropped tab recording. Guide chrome lives on
 * documentElement (outside body) so Element Capture can drop it. A transparent
 * hole in body is the CropTarget — only that interior is recorded, and Chrome
 * tracks it as the user drags. Session crop is stamped with executeScript args.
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
  const HOST_ID = 'toolbox-recorder-region-live'
  const HOLE_ID = 'toolbox-recorder-region-hole'
  const INSET = 16
  const g = globalThis
  const w = window
  const initial = g.__tbxRecorderRegionCrop
  try {
    g.__tbxRecorderRegionCrop = undefined
  } catch (e) {}

  if (w.__tbxRecorderRegionLive) {
    if (initial) w.__tbxRecorderRegionLive(initial)
    return
  }
  if (!initial) return

  const clamp = function (value, min, max) {
    return Math.min(max, Math.max(min, value))
  }
  const vw = function () {
    return Math.max(1, window.innerWidth)
  }
  const vh = function () {
    return Math.max(1, window.innerHeight)
  }
  const toBox = function (crop) {
    return {
      left: crop.x * vw(),
      top: crop.y * vh(),
      width: crop.width * vw(),
      height: crop.height * vh(),
    }
  }
  const toCrop = function (box) {
    return {
      x: box.left / vw(),
      y: box.top / vh(),
      width: box.width / vw(),
      height: box.height / vh(),
    }
  }
  const send = function (type, payload) {
    try {
      void chrome.runtime.sendMessage(Object.assign({ type: type }, payload)).catch(function () {})
    } catch (e) {}
  }
  const withViewport = function (next) {
    return {
      x: next.x,
      y: next.y,
      width: next.width,
      height: next.height,
      viewportWidth: vw(),
      viewportHeight: vh(),
      devicePixelRatio: window.devicePixelRatio || 1,
    }
  }

  const host = document.createElement('div')
  host.id = HOST_ID
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483645;pointer-events:none;'
  const root = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent =
    ':host{all:initial}' +
    '.dim{position:fixed;background:rgba(15,23,42,.32);pointer-events:none}' +
    '.frame{position:fixed;box-sizing:border-box;outline:2px dashed #ef4444;outline-offset:3px;box-shadow:0 0 0 3px #fff;pointer-events:none}' +
    '.label{position:fixed;transform:translateX(-50%);background:#0f172a;color:#fff;font:600 11px/1.2 system-ui,sans-serif;padding:5px 10px;border-radius:999px;pointer-events:none;white-space:nowrap}' +
    '.hit{position:absolute;pointer-events:auto}' +
    '.hit.move{cursor:move}' +
    '.hit.n,.hit.s{left:10px;right:10px;height:12px}' +
    '.hit.e,.hit.w{top:10px;bottom:10px;width:12px}' +
    '.hit.n{top:-6px;cursor:ns-resize}' +
    '.hit.s{bottom:-6px;cursor:ns-resize}' +
    '.hit.e{right:-6px;cursor:ew-resize}' +
    '.hit.w{left:-6px;cursor:ew-resize}' +
    '.hit.nw,.hit.ne,.hit.sw,.hit.se{width:12px;height:12px;background:#fff;border:2px solid #ef4444;border-radius:2px}' +
    '.hit.nw{top:-6px;left:-6px;cursor:nwse-resize}' +
    '.hit.ne{top:-6px;right:-6px;cursor:nesw-resize}' +
    '.hit.sw{bottom:-6px;left:-6px;cursor:nesw-resize}' +
    '.hit.se{bottom:-6px;right:-6px;cursor:nwse-resize}' +
    '.hit.move-bar{left:18px;right:18px;top:-6px;height:14px;cursor:move}'
  const dimTop = document.createElement('div')
  dimTop.className = 'dim'
  const dimLeft = document.createElement('div')
  dimLeft.className = 'dim'
  const dimRight = document.createElement('div')
  dimRight.className = 'dim'
  const dimBottom = document.createElement('div')
  dimBottom.className = 'dim'
  const frame = document.createElement('div')
  frame.className = 'frame'
  const label = document.createElement('div')
  label.className = 'label'
  label.textContent = msg('recorderRegionLiveLabel', 'Recording this region · drag to move')
  const hits = ['move-bar', 'n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'].map(function (name) {
    const el = document.createElement('div')
    el.className = 'hit ' + (name === 'move-bar' ? 'move-bar move' : name)
    el.dataset.handle = name === 'move-bar' ? 'move' : name
    frame.appendChild(el)
    return el
  })
  root.append(style, dimTop, dimLeft, dimRight, dimBottom, frame, label)
  document.documentElement.appendChild(host)

  let crop = initial
  let box = toBox(crop)
  let drag = null
  let lastSent = 0
  let cropTargetSent = false
  let restrictionSent = false

  const place = function (el, left, top, width, height) {
    el.style.left = left + 'px'
    el.style.top = top + 'px'
    el.style.width = width + 'px'
    el.style.height = height + 'px'
  }

  const ensureHole = function () {
    let hole = document.getElementById(HOLE_ID)
    if (hole) return hole
    if (!document.body) return null
    cropTargetSent = false
    hole = document.createElement('div')
    hole.id = HOLE_ID
    hole.setAttribute('aria-hidden', 'true')
    hole.style.cssText =
      'position:fixed;margin:0;border:0;padding:0;background:transparent;opacity:1;pointer-events:none;z-index:0;overflow:hidden;'
    document.body.appendChild(hole)
    return hole
  }

  const placeHole = function () {
    const hole = ensureHole()
    if (!hole) return
    const width = Math.max(2, box.width - INSET * 2)
    const height = Math.max(2, box.height - INSET * 2)
    hole.style.left = box.left + INSET + 'px'
    hole.style.top = box.top + INSET + 'px'
    hole.style.width = width + 'px'
    hole.style.height = height + 'px'
    publishCropTarget(hole)
  }

  const publishRestriction = function () {
    if (restrictionSent || !document.body) return
    const RestrictionTargetCtor = w.RestrictionTarget
    if (!RestrictionTargetCtor || typeof RestrictionTargetCtor.fromElement !== 'function') {
      return
    }
    restrictionSent = true
    Promise.resolve(RestrictionTargetCtor.fromElement(document.body))
      .then(function (restrictionTarget) {
        if (restrictionTarget) send('RECORDER_RESTRICTION_TARGET', { restrictionTarget: restrictionTarget })
      })
      .catch(function () {
        restrictionSent = false
      })
  }

  const publishCropTarget = function (hole) {
    if (cropTargetSent || !hole) return
    const CropTargetCtor = w.CropTarget
    if (!CropTargetCtor || typeof CropTargetCtor.fromElement !== 'function') {
      return
    }
    cropTargetSent = true
    Promise.resolve(CropTargetCtor.fromElement(hole))
      .then(function (cropTarget) {
        if (cropTarget) send('RECORDER_CROP_TARGET', { cropTarget: cropTarget })
      })
      .catch(function () {
        cropTargetSent = false
      })
  }

  const layout = function () {
    const right = box.left + box.width
    const bottom = box.top + box.height
    place(dimTop, 0, 0, vw(), Math.max(0, box.top))
    place(dimLeft, 0, box.top, Math.max(0, box.left), box.height)
    place(dimRight, right, box.top, Math.max(0, vw() - right), box.height)
    place(dimBottom, 0, bottom, vw(), Math.max(0, vh() - bottom))
    place(frame, box.left, box.top, box.width, box.height)
    label.style.left = box.left + box.width / 2 + 'px'
    label.style.top = Math.max(8, box.top - 28) + 'px'
    placeHole()
  }

  const commit = function () {
    const next = toCrop({
      left: clamp(box.left, 0, vw() - 24),
      top: clamp(box.top, 0, vh() - 24),
      width: clamp(box.width, 24, vw()),
      height: clamp(box.height, 24, vh()),
    })
    crop = next
    box = toBox(crop)
    layout()
    send('RECORDER_CROP_UPDATE', { crop: withViewport(crop) })
  }

  const applyHandle = function (handle, dx, dy, start) {
    let left = start.left
    let top = start.top
    let width = start.width
    let height = start.height
    if (handle === 'move' || handle === 'move-bar') {
      left = start.left + dx
      top = start.top + dy
    } else {
      if (handle.indexOf('w') >= 0) {
        left = start.left + dx
        width = start.width - dx
      }
      if (handle.indexOf('e') >= 0) width = start.width + dx
      if (handle.indexOf('n') >= 0) {
        top = start.top + dy
        height = start.height - dy
      }
      if (handle.indexOf('s') >= 0) height = start.height + dy
    }
    if (width < 48) {
      if (handle.indexOf('w') >= 0) left = start.left + start.width - 48
      width = 48
    }
    if (height < 48) {
      if (handle.indexOf('n') >= 0) top = start.top + start.height - 48
      height = 48
    }
    box = {
      left: clamp(left, 0, vw() - width),
      top: clamp(top, 0, vh() - height),
      width: clamp(width, 48, vw()),
      height: clamp(height, 48, vh()),
    }
  }

  hits.forEach(function (el) {
    el.addEventListener('pointerdown', function (event) {
      event.preventDefault()
      event.stopPropagation()
      drag = {
        handle: el.dataset.handle,
        x: event.clientX,
        y: event.clientY,
        start: { left: box.left, top: box.top, width: box.width, height: box.height },
      }
      el.setPointerCapture(event.pointerId)
    })
    el.addEventListener('pointermove', function (event) {
      if (!drag) return
      applyHandle(drag.handle, event.clientX - drag.x, event.clientY - drag.y, drag.start)
      layout()
      if (Date.now() - lastSent > 80) {
        lastSent = Date.now()
        send('RECORDER_CROP_UPDATE', { crop: withViewport(toCrop(box)) })
      }
    })
    el.addEventListener('pointerup', function () {
      if (!drag) return
      drag = null
      commit()
    })
    el.addEventListener('pointercancel', function () {
      drag = null
      commit()
    })
  })

  window.addEventListener('resize', function () {
    box = toBox(crop)
    layout()
  })

  const removeHole = function () {
    const hole = document.getElementById(HOLE_ID)
    if (hole) hole.remove()
    cropTargetSent = false
  }

  w.__tbxRecorderRegionLive = function (next) {
    if (!next) {
      host.remove()
      removeHole()
      delete w.__tbxRecorderRegionLive
      return
    }
    crop = next
    box = toBox(crop)
    layout()
  }

  layout()
  publishRestriction()
  send('RECORDER_CROP_UPDATE', { crop: withViewport(crop) })
})()
