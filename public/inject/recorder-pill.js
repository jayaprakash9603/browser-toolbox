/**
 * Floating recording toolbar + annotation overlay (isolated world).
 * Session is stamped with executeScript `func` args — chrome.storage.session is blocked
 * in content scripts unless the SW grants untrusted access. Keep this file synchronous
 * so executeScript `files` actually paints the toolbar.
 */
;(function () {
  const HOST_ID = 'toolbox-recorder-toolbar'
  const OVERLAY_ID = 'toolbox-recorder-overlay'
  const WEBCAM_ID = 'toolbox-recorder-webcam'
  const SPOT_ID = 'toolbox-recorder-spotlight'
  const COLORS = ['#ef4444', '#fbbf24', '#10b981', '#3b82f6', '#a855f7']
  const WIDTHS = { thin: 2, medium: 3.5, thick: 6 }
  const g = globalThis
  const w = window
  const initial = g.__tbxRecorderPillSession
  const initialPrefs = g.__tbxRecorderToolbarPrefs || {}
  try {
    g.__tbxRecorderPillSession = undefined
    g.__tbxRecorderToolbarPrefs = undefined
  } catch (e) {}
  if (!initial) return

  if (w.__tbxRecorderPill) {
    w.__tbxRecorderPill(initial, initialPrefs)
    return
  }
  document.getElementById(HOST_ID)?.remove()
  document.getElementById(OVERLAY_ID)?.remove()
  document.getElementById(WEBCAM_ID)?.remove()
  document.getElementById(SPOT_ID)?.remove()

  const send = function (message) {
    try {
      void chrome.runtime.sendMessage(message).catch(function () {})
    } catch (e) {
      /* extension reloaded */
    }
  }

  const clamp = function (value, min, max) {
    return Math.min(max, Math.max(min, value))
  }

  let session = initial
  let prefs = Object.assign(
    {
      compact: false,
      autoHide: false,
      opacity: 0.95,
      size: 'md',
      showTimer: true,
      showIndicator: true,
      showAnnotations: true,
      showCursorTools: true,
      showAudioControls: true,
      showWebcam: true,
      rememberPosition: true,
      position: null,
      color: '#ef4444',
      brush: 'medium',
      mic: false,
      source: session.source,
    },
    initialPrefs,
  )

  let tool = 'pointer'
  let cursorMode = 'pointer'
  let color = prefs.color
  let brush = prefs.brush
  let collapsed = false
  let paletteOpen = false
  let emojiOpen = false
  let webcamOn = false
  let micMuted = Boolean(session.micMuted)
  let numberSeq = 1
  let shapes = []
  let undo = []
  let redo = []
  let drawing = null
  let erasing = false
  let erasedThisStroke = false
  let hideTimer = 0
  let lastActivity = Date.now()
  let lastPointer = { x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight / 2) }

  const svgNs = 'http://www.w3.org/2000/svg'
  const overlayHost = document.createElement('div')
  overlayHost.id = OVERLAY_ID
  overlayHost.style.cssText =
    'all:initial;position:fixed;inset:0;z-index:2147483645;pointer-events:none;touch-action:none;'
  const overlayRoot = overlayHost.attachShadow({ mode: 'closed' })
  const overlayStyle = document.createElement('style')
  overlayStyle.textContent =
    'svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}' +
    '.ripple{position:absolute;width:28px;height:28px;border:3px solid #fff;border-radius:50%;transform:translate(-50%,-50%);pointer-events:none;z-index:9;box-shadow:0 0 0 2px #2563eb,0 0 18px rgba(37,99,235,.55);animation:rip .9s ease-out forwards}' +
    '@keyframes rip{from{width:24px;height:24px;opacity:1}to{width:108px;height:108px;opacity:0}}' +
    '.trail{position:absolute;width:28px;height:28px;margin:-14px 0 0 -14px;border:2px solid rgba(37,99,235,.85);border-radius:50%;box-shadow:0 0 18px rgba(37,99,235,.35);pointer-events:none}' +
    '.blur{position:absolute;border-radius:10px;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);background:rgba(255,255,255,.08);border:1px dashed rgba(15,23,42,.35);pointer-events:none}' +
    '.note{position:absolute;font:700 14px/1.2 cursive,sans-serif;white-space:pre;pointer-events:none;text-shadow:0 1px 2px rgba(0,0,0,.35)}' +
    '.badge{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;color:#fff;font:700 11px/22px system-ui;text-align:center;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.25)}' +
    '.stamp{position:absolute;font-size:22px;transform:translate(-50%,-50%);pointer-events:none}' +
    '.eraser-brush{position:absolute;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;border:2px solid rgba(15,23,42,.55);background:rgba(255,255,255,.42);box-shadow:0 0 0 1px rgba(255,255,255,.85);pointer-events:none;display:none}' +
    'textarea{position:absolute;z-index:5;min-width:160px;min-height:28px;font:700 14px/1.2 cursive,sans-serif;background:rgba(255,255,255,.96);border:1px solid #cbd5e1;border-radius:8px;padding:4px 6px;color:#111;pointer-events:auto;resize:both}'
  const drawSvg = document.createElementNS(svgNs, 'svg')
  const trail = document.createElement('div')
  trail.className = 'trail'
  trail.style.display = 'none'
  const eraserBrush = document.createElement('div')
  eraserBrush.className = 'eraser-brush'
  overlayRoot.append(overlayStyle, drawSvg, trail, eraserBrush)
  document.documentElement.appendChild(overlayHost)

  const spotlight = document.createElement('div')
  spotlight.id = SPOT_ID
  spotlight.style.cssText =
    'display:none;position:fixed;inset:0;z-index:2147483646;pointer-events:none;' +
    'background:radial-gradient(circle 110px at 50% 50%, transparent 0 90px, rgba(0,0,0,.55) 130px);'

  const host = document.createElement('div')
  host.id = HOST_ID
  host.style.cssText =
    'all:initial;position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;'
  const root = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent =
    ':host{all:initial}' +
    '.dock{display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.95);color:#334155;font:600 12px/1 system-ui,sans-serif;' +
    'border:1px solid rgba(226,232,240,.9);border-radius:16px;padding:8px 12px;box-shadow:0 20px 45px -10px rgba(0,0,0,.25);user-select:none}' +
    '.dock.sm{transform:scale(.9);transform-origin:bottom center}' +
    '.dock.lg{transform:scale(1.08);transform-origin:bottom center}' +
    '.grip{cursor:grab;color:#94a3b8;padding:4px;display:flex}' +
    '.grip:hover{color:#475569}' +
    '.collapsed .dock.dragging,.grip:active{cursor:grabbing}' +
    '.collapsed .dock button{cursor:pointer}' +
    '.timer{display:flex;align-items:center;gap:8px;font-variant-numeric:tabular-nums;font-weight:700;color:#334155;min-width:64px}' +
    '.dot{width:14px;height:14px;border-radius:4px;background:#ef4444;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 3px rgba(239,68,68,.18)}' +
    '.dot i{width:6px;height:6px;border-radius:50%;background:#fff}' +
    '.paused .dot{background:#f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.2)}' +
    'button{all:unset;cursor:pointer;width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#475569;position:relative}' +
    'button:hover{background:#f1f5f9;color:#0f172a}' +
    'button.active{background:#e2e8f0;color:#0f172a}' +
    'button.danger:hover{background:#fef2f2;color:#dc2626}' +
    'button.cam{color:#2563eb}' +
    '.split{width:1px;height:20px;background:#e2e8f0;margin:0 4px}' +
    '.cursors{display:flex;align-items:center;gap:2px;background:#f1f5f9;border-radius:999px;padding:2px;border:1px solid #e2e8f0}' +
    '.cursors button{border-radius:999px;width:28px;height:28px}' +
    '.cursors button.active{background:#cbd5e1}' +
    '.badge{position:absolute;top:-2px;right:-2px;width:8px;height:8px;border-radius:50%;border:1px solid #fff}' +
    '.live{position:absolute;top:2px;right:2px;width:8px;height:8px;border-radius:50%;background:#ef4444;box-shadow:0 0 0 3px rgba(239,68,68,.25)}' +
    '.palette,.emoji{position:absolute;bottom:calc(100% + 10px);left:50%;transform:translateX(-50%);background:rgba(255,255,255,.96);border:1px solid #e2e8f0;border-radius:16px;padding:8px 12px;display:flex;align-items:center;gap:8px;box-shadow:0 12px 30px rgba(0,0,0,.16);white-space:nowrap}' +
    '.swatch{width:22px;height:22px;border-radius:50%;border:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)}' +
    '.swatch.on{box-shadow:0 0 0 2px #fff, 0 0 0 4px currentColor}' +
    '.size{width:20px;height:20px;border-radius:6px;display:flex;align-items:center;justify-center;justify-content:center}' +
    '.size.on{background:#f1f5f9;box-shadow:inset 0 0 0 1px #cbd5e1}' +
    '.size i{display:block;border-radius:50%;background:#1e293b}' +
    '.full,.mini{align-items:center;gap:4px}' +
    '.full{display:flex;gap:6px}' +
    '.mini{display:none}' +
    '.collapsed .dock{padding:6px 8px;border-radius:999px;gap:2px;cursor:grab;touch-action:none}' +
    'svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    '.fill svg{fill:currentColor;stroke:none}' +
    '.tt{font:800 13px/1 Georgia,serif;letter-spacing:-.04em}' +
    '.tt span{font-size:10px}' +
    '.compact .extra{display:none}' +
    '.wrap{opacity:.42;transition:opacity .18s ease}' +
    '.wrap.idle{opacity:.28}' +
    '.wrap:hover,.wrap:focus-within,.wrap.dragging{opacity:1}'
  const wrap = document.createElement('div')
  wrap.className = 'wrap'
  wrap.style.position = 'relative'
  const dock = document.createElement('nav')
  dock.className = 'dock'
  dock.setAttribute('role', 'toolbar')
  dock.setAttribute('aria-label', 'Recording toolbar')

  const icon = function (path, view) {
    return (
      '<svg viewBox="' +
      (view || '0 0 24 24') +
      '">' +
      path +
      '</svg>'
    )
  }
  const btn = function (title, html, extraClass) {
    const el = document.createElement('button')
    el.type = 'button'
    el.title = title
    el.setAttribute('aria-label', title)
    if (extraClass) el.className = extraClass
    el.innerHTML = html
    return el
  }

  const grip = document.createElement('div')
  grip.className = 'grip'
  grip.title = 'Drag to reposition'
  grip.innerHTML = icon(
    '<circle cx="6" cy="5" r="1.5" fill="currentColor" stroke="none"/><circle cx="14" cy="5" r="1.5" fill="currentColor" stroke="none"/><circle cx="6" cy="10" r="1.5" fill="currentColor" stroke="none"/><circle cx="14" cy="10" r="1.5" fill="currentColor" stroke="none"/><circle cx="6" cy="15" r="1.5" fill="currentColor" stroke="none"/><circle cx="14" cy="15" r="1.5" fill="currentColor" stroke="none"/>',
    '0 0 20 20',
  )

  const timerWrap = document.createElement('div')
  timerWrap.className = 'timer'
  timerWrap.title = 'Recording time elapsed'
  const recDot = document.createElement('span')
  recDot.className = 'dot'
  recDot.innerHTML = '<i></i>'
  const timeEl = document.createElement('span')
  timeEl.textContent = '00:00:00'
  timerWrap.append(recDot, timeEl)

  const pauseBtn = btn('Pause recording', icon('<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/>'))
  const stopBtn = btn(
    'Stop recording',
    icon('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>'),
    'danger',
  )
  const restartBtn = btn(
    'Restart recording',
    icon('<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>'),
    'extra',
  )
  const discardBtn = btn(
    'Discard recording',
    icon('<path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" fill="currentColor" stroke="none"/>'),
    'danger extra',
  )

  const split = function () {
    const el = document.createElement('div')
    el.className = 'split'
    return el
  }

  const cursorGroup = document.createElement('div')
  cursorGroup.className = 'cursors extra'
  const pointerBtn = btn('Standard cursor', icon('<path d="M3 3l7 18 3-7 7-3L3 3z" fill="currentColor" stroke="none"/>'), 'active')
  const clickBtn = btn('Click highlight (click again to turn off)', icon('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7" stroke-dasharray="2 2"/>'))
  const trailBtn = btn('Cursor focus trail (click again to turn off)', icon('<path d="M10 14a5 5 0 100-10 5 5 0 000 10z"/><path d="M21 21l-7.35-7.35"/>'))
  const spotBtn = btn('Spotlight glow (click again to turn off)', icon('<path d="M12 2l1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5z" fill="currentColor" stroke="none"/>'))
  cursorGroup.append(pointerBtn, clickBtn, trailBtn, spotBtn)

  const regionBtn = btn('Region highlight / box (click again to turn off)', icon('<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="2 2"/><path d="M15 15l4 4"/>'))
  const textBtn = btn('Insert text box (click again to turn off)', '<span class="tt">T<span>t</span></span>')
  const blurBtn = btn(
    'Blur / pixelate area (click again to turn off)',
    icon(
      '<circle cx="5" cy="5" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="5" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="5" r="1.5" fill="currentColor" stroke="none"/><circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="5" cy="19" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="19" r="1.5" fill="currentColor" stroke="none"/>',
    ),
    'extra',
  )
  const penBtn = btn(
    'Annotation pen (click again to turn off)',
    icon('<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/>'),
  )
  const colorBadge = document.createElement('span')
  colorBadge.className = 'badge'
  penBtn.appendChild(colorBadge)
  const stampBtn = btn('Add stamp or emoji (click again to turn off)', icon('<circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01"/><path d="M9.5 15a3.5 3.5 0 005 0"/>'), 'extra')
  const eraserBtn = btn('Erase annotations (click again to turn off)', icon('<path d="M16.24 3.56l4.95 4.94c.78.79.78 2.05 0 2.84L12 20.53a4 4 0 01-5.66 0L2.81 17c-.78-.79-.78-2.05 0-2.84l9.19-9.19c.79-.79 2.05-.79 2.84 0z" fill="currentColor" stroke="none"/>'))
  const micBtn = btn('Mute microphone', icon('<path d="M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3z"/><path d="M19 10v1a7 7 0 01-14 0v-1"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>'))
  const camBtn = btn(
    'Toggle webcam overlay',
    icon('<path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z" fill="currentColor" stroke="none"/>'),
    'cam extra',
  )
  const liveDot = document.createElement('span')
  liveDot.className = 'live'
  liveDot.style.display = 'none'
  camBtn.appendChild(liveDot)
  const collapseBtn = btn('Collapse floating toolbar', icon('<polyline points="15 18 9 12 15 6"/>'))

  const mini = document.createElement('div')
  mini.className = 'mini'
  const miniPause = btn(
    'Pause recording',
    icon('<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/>'),
  )
  const miniStop = btn('Stop recording', icon('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>'), 'danger')
  mini.append(miniPause, miniStop)

  const full = document.createElement('div')
  full.className = 'full'
  full.append(
    grip,
    timerWrap,
    pauseBtn,
    stopBtn,
    restartBtn,
    discardBtn,
    split(),
    cursorGroup,
    regionBtn,
    textBtn,
    blurBtn,
    penBtn,
    stampBtn,
    eraserBtn,
    micBtn,
    split(),
    camBtn,
  )
  dock.append(full, mini, collapseBtn)

  const palette = document.createElement('div')
  palette.className = 'palette'
  palette.style.display = 'none'
  palette.innerHTML = '<span style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">Color</span>'
  const swatches = COLORS.map(function (hex) {
    const el = document.createElement('button')
    el.className = 'swatch'
    el.style.background = hex
    el.style.color = hex
    el.title = hex
    el.addEventListener('click', function (event) {
      event.stopPropagation()
      color = hex
      syncPalette()
    })
    palette.appendChild(el)
    return el
  })
  const sizeWrap = document.createElement('div')
  sizeWrap.style.cssText = 'display:flex;gap:4px;margin-left:6px'
  ;['thin', 'medium', 'thick'].forEach(function (key) {
    const el = document.createElement('button')
    el.className = 'size'
    el.title = key
    const i = document.createElement('i')
    i.style.width = (key === 'thin' ? 6 : key === 'medium' ? 10 : 14) + 'px'
    i.style.height = i.style.width
    el.appendChild(i)
    el.addEventListener('click', function (event) {
      event.stopPropagation()
      brush = key
      syncPalette()
    })
    sizeWrap.appendChild(el)
  })
  palette.appendChild(sizeWrap)

  const emoji = document.createElement('div')
  emoji.className = 'emoji'
  emoji.style.display = 'none'
  ;['✅', '⚠️', '⭐', '🔥', '💡', '👍', '❗', '🎯'].forEach(function (mark) {
    const el = document.createElement('button')
    el.textContent = mark
    el.style.fontSize = '16px'
    el.addEventListener('click', function (event) {
      event.stopPropagation()
      tool = 'stamp'
      pendingStamp = mark
      emojiOpen = false
      emoji.style.display = 'none'
      setActiveToolButtons()
    })
    emoji.appendChild(el)
  })

  wrap.append(palette, emoji, dock)
  root.append(style, wrap)
  document.documentElement.appendChild(host)

  let pendingStamp = '⭐'
  let pendingText = null

  const strokeWidth = function () {
    return WIDTHS[brush] || 3.5
  }

  const drawingEnabled = function () {
    return tool !== 'pointer' && cursorMode === 'pointer' || ['pen', 'rect', 'ellipse', 'arrow', 'line', 'text', 'number', 'blur', 'eraser', 'stamp', 'region'].indexOf(tool) >= 0
  }

  const overlayCaptures = function () {
    return ['pen', 'rect', 'ellipse', 'arrow', 'line', 'text', 'number', 'blur', 'eraser', 'stamp', 'region'].indexOf(tool) >= 0
  }

  const overlayTracksPointer = function () {
    return overlayCaptures() || cursorMode === 'trail' || cursorMode === 'spotlight' || cursorMode === 'click'
  }

  const pushUndo = function () {
    undo.push(
      shapes.map(function (s) {
        return Object.assign({}, s, {
          points: (s.points || []).map(function (p) {
            return { x: p.x, y: p.y }
          }),
        })
      }),
    )
    if (undo.length > 40) undo.shift()
    redo = []
  }

  const pointsToPath = function (points, smooth) {
    if (!points || !points.length) return ''
    if (!smooth || points.length < 3) {
      let d = ''
      for (let i = 0; i < points.length; i += 1) {
        d += (i ? 'L' : 'M') + points[i].x + ',' + points[i].y
      }
      return d
    }
    let d = 'M' + points[0].x + ',' + points[0].y
    for (let i = 0; i < points.length - 1; i += 1) {
      const p0 = points[i - 1] || points[i]
      const p1 = points[i]
      const p2 = points[i + 1]
      const p3 = points[i + 2] || p2
      const c1x = p1.x + (p2.x - p0.x) / 6
      const c1y = p1.y + (p2.y - p0.y) / 6
      const c2x = p2.x - (p3.x - p1.x) / 6
      const c2y = p2.y - (p3.y - p1.y) / 6
      d += 'C' + c1x + ',' + c1y + ' ' + c2x + ',' + c2y + ' ' + p2.x + ',' + p2.y
    }
    return d
  }

  const strokeLiveEl = function (el, shape) {
    el.setAttribute('fill', 'none')
    el.setAttribute('stroke', shape.color)
    el.setAttribute('stroke-width', String(shape.width))
    el.setAttribute('stroke-linecap', 'round')
    el.setAttribute('stroke-linejoin', 'round')
  }

  const beginLiveStroke = function (shape) {
    drawing.shape = shape
    shapes.push(shape)
    if (shape.kind === 'pen' || shape.kind === 'line' || shape.kind === 'arrow') {
      const path = document.createElementNS(svgNs, 'path')
      strokeLiveEl(path, shape)
      path.setAttribute('d', pointsToPath(shape.points, shape.kind === 'pen'))
      drawSvg.appendChild(path)
      drawing.el = path
      return
    }
    if (shape.kind === 'rect' || shape.kind === 'region') {
      const rect = document.createElementNS(svgNs, 'rect')
      strokeLiveEl(rect, shape)
      rect.setAttribute('x', String(shape.x))
      rect.setAttribute('y', String(shape.y))
      rect.setAttribute('width', String(shape.w || 0))
      rect.setAttribute('height', String(shape.h || 0))
      rect.setAttribute('rx', '10')
      if (shape.kind === 'region') rect.setAttribute('stroke-dasharray', '6 4')
      drawSvg.appendChild(rect)
      drawing.el = rect
      return
    }
    if (shape.kind === 'ellipse') {
      const el = document.createElementNS(svgNs, 'ellipse')
      strokeLiveEl(el, shape)
      el.setAttribute('cx', String(shape.x))
      el.setAttribute('cy', String(shape.y))
      el.setAttribute('rx', '0')
      el.setAttribute('ry', '0')
      drawSvg.appendChild(el)
      drawing.el = el
      return
    }
    if (shape.kind === 'blur') {
      const el = document.createElement('div')
      el.className = 'blur'
      overlayRoot.appendChild(el)
      drawing.el = el
    }
  }

  const updateLiveStroke = function (x, y) {
    if (!drawing || !drawing.shape) return
    const shape = drawing.shape
    if (drawing.tool === 'pen') {
      const last = drawing.points[drawing.points.length - 1]
      if (last && Math.hypot(x - last.x, y - last.y) < 2.8) return
      const nx = last ? last.x * 0.28 + x * 0.72 : x
      const ny = last ? last.y * 0.28 + y * 0.72 : y
      drawing.points.push({ x: nx, y: ny })
      shape.points = drawing.points
      if (drawing.el) drawing.el.setAttribute('d', pointsToPath(drawing.points, true))
      return
    }
    const x0 = Math.min(drawing.x, x)
    const y0 = Math.min(drawing.y, y)
    const wdt = Math.abs(x - drawing.x)
    const hgt = Math.abs(y - drawing.y)
    if (drawing.tool === 'line' || drawing.tool === 'arrow') {
      shape.points = [
        { x: drawing.x, y: drawing.y },
        { x: x, y: y },
      ]
      if (drawing.el) drawing.el.setAttribute('d', pointsToPath(shape.points))
      return
    }
    shape.x = x0
    shape.y = y0
    shape.w = wdt
    shape.h = hgt
    if (drawing.tool === 'blur') {
      if (!drawing.el) return
      drawing.el.style.left = x0 + 'px'
      drawing.el.style.top = y0 + 'px'
      drawing.el.style.width = wdt + 'px'
      drawing.el.style.height = hgt + 'px'
      return
    }
    if (drawing.tool === 'ellipse') {
      if (!drawing.el) return
      drawing.el.setAttribute('cx', String(x0 + wdt / 2))
      drawing.el.setAttribute('cy', String(y0 + hgt / 2))
      drawing.el.setAttribute('rx', String(Math.abs(wdt / 2)))
      drawing.el.setAttribute('ry', String(Math.abs(hgt / 2)))
      return
    }
    if (!drawing.el) return
    drawing.el.setAttribute('x', String(x0))
    drawing.el.setAttribute('y', String(y0))
    drawing.el.setAttribute('width', String(wdt))
    drawing.el.setAttribute('height', String(hgt))
  }

  const commitPendingText = function () {
    if (!pendingText) return
    const area = pendingText
    const value = area.value.trim()
    const x = parseFloat(area.style.left) || 0
    const y = parseFloat(area.style.top) || 0
    pendingText = null
    area.remove()
    if (!value) return
    pushUndo()
    shapes.push({ kind: 'text', x: x, y: y, color: color, text: value })
    redraw()
  }

  const redraw = function () {
    while (drawSvg.firstChild) drawSvg.removeChild(drawSvg.firstChild)
    overlayRoot.querySelectorAll('.blur,.note,.badge,.stamp').forEach(function (el) {
      el.remove()
    })
    shapes.forEach(function (shape) {
      if (shape.kind === 'blur') {
        const el = document.createElement('div')
        el.className = 'blur'
        el.style.left = shape.x + 'px'
        el.style.top = shape.y + 'px'
        el.style.width = shape.w + 'px'
        el.style.height = shape.h + 'px'
        overlayRoot.appendChild(el)
        return
      }
      if (shape.kind === 'text') {
        const el = document.createElement('div')
        el.className = 'note'
        el.style.left = shape.x + 'px'
        el.style.top = shape.y + 'px'
        el.style.color = shape.color
        el.textContent = shape.text
        overlayRoot.appendChild(el)
        return
      }
      if (shape.kind === 'number') {
        const el = document.createElement('div')
        el.className = 'badge'
        el.style.left = shape.x + 'px'
        el.style.top = shape.y + 'px'
        el.style.background = shape.color
        el.textContent = String(shape.n)
        overlayRoot.appendChild(el)
        return
      }
      if (shape.kind === 'stamp') {
        const el = document.createElement('div')
        el.className = 'stamp'
        el.style.left = shape.x + 'px'
        el.style.top = shape.y + 'px'
        el.textContent = shape.text
        overlayRoot.appendChild(el)
        return
      }
      if (shape.kind === 'pen' || shape.kind === 'line' || shape.kind === 'arrow') {
        const path = document.createElementNS(svgNs, 'path')
        path.setAttribute('d', pointsToPath(shape.points, shape.kind === 'pen'))
        path.setAttribute('fill', 'none')
        path.setAttribute('stroke', shape.color)
        path.setAttribute('stroke-width', String(shape.width))
        path.setAttribute('stroke-linecap', 'round')
        path.setAttribute('stroke-linejoin', 'round')
        drawSvg.appendChild(path)
        if (shape.kind === 'arrow' && shape.points.length >= 2) {
          const a = shape.points[shape.points.length - 2]
          const b = shape.points[shape.points.length - 1]
          const ang = Math.atan2(b.y - a.y, b.x - a.x)
          const poly = document.createElementNS(svgNs, 'polygon')
          const p1 = b.x - 10 * Math.cos(ang - 0.4) + ',' + (b.y - 10 * Math.sin(ang - 0.4))
          const p2 = b.x + ',' + b.y
          const p3 = b.x - 10 * Math.cos(ang + 0.4) + ',' + (b.y - 10 * Math.sin(ang + 0.4))
          poly.setAttribute('points', p1 + ' ' + p2 + ' ' + p3)
          poly.setAttribute('fill', shape.color)
          drawSvg.appendChild(poly)
        }
        return
      }
      if (shape.kind === 'rect' || shape.kind === 'region') {
        const rect = document.createElementNS(svgNs, 'rect')
        rect.setAttribute('x', String(shape.x))
        rect.setAttribute('y', String(shape.y))
        rect.setAttribute('width', String(shape.w))
        rect.setAttribute('height', String(shape.h))
        rect.setAttribute('rx', '10')
        rect.setAttribute('fill', 'none')
        rect.setAttribute('stroke', shape.color)
        rect.setAttribute('stroke-width', String(shape.width))
        if (shape.kind === 'region') rect.setAttribute('stroke-dasharray', '6 4')
        drawSvg.appendChild(rect)
        return
      }
      if (shape.kind === 'ellipse') {
        const el = document.createElementNS(svgNs, 'ellipse')
        el.setAttribute('cx', String(shape.x + shape.w / 2))
        el.setAttribute('cy', String(shape.y + shape.h / 2))
        el.setAttribute('rx', String(Math.abs(shape.w / 2)))
        el.setAttribute('ry', String(Math.abs(shape.h / 2)))
        el.setAttribute('fill', 'none')
        el.setAttribute('stroke', shape.color)
        el.setAttribute('stroke-width', String(shape.width))
        drawSvg.appendChild(el)
      }
    })
  }

  const distToSegment = function (x, y, a, b) {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len2 = dx * dx + dy * dy
    if (!len2) return Math.hypot(x - a.x, y - a.y)
    let t = ((x - a.x) * dx + (y - a.y) * dy) / len2
    t = Math.max(0, Math.min(1, t))
    return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy))
  }

  const hitsShape = function (s, x, y) {
    const radius = 22
    if (s.kind === 'stamp') {
      return Math.hypot((s.x || 0) - x, (s.y || 0) - y) < 28
    }
    if (s.kind === 'number') {
      return Math.hypot((s.x || 0) - x, (s.y || 0) - y) < 20
    }
    if (s.kind === 'text') {
      const lines = String(s.text || '').split('\n')
      let longest = 4
      for (let i = 0; i < lines.length; i += 1) {
        if (lines[i].length > longest) longest = lines[i].length
      }
      const w = Math.max(40, longest * 8.2)
      const h = Math.max(22, lines.length * 18)
      return x >= s.x - 10 && x <= s.x + w + 10 && y >= s.y - 10 && y <= s.y + h + 10
    }
    if (s.kind === 'blur' || s.kind === 'rect' || s.kind === 'region' || s.kind === 'ellipse') {
      return x >= s.x - 8 && x <= s.x + (s.w || 0) + 8 && y >= s.y - 8 && y <= s.y + (s.h || 0) + 8
    }
    if (s.points && s.points.length) {
      const r = Math.max(radius, (s.width || 3) + 14)
      for (let i = 0; i < s.points.length; i += 1) {
        if (Math.hypot(s.points[i].x - x, s.points[i].y - y) < r) return true
        if (i && distToSegment(x, y, s.points[i - 1], s.points[i]) < r) return true
      }
    }
    return false
  }

  const eraseAt = function (x, y) {
    const kept = []
    let removed = false
    for (let i = 0; i < shapes.length; i += 1) {
      if (hitsShape(shapes[i], x, y)) removed = true
      else kept.push(shapes[i])
    }
    if (!removed) return false
    if (!erasedThisStroke) {
      pushUndo()
      erasedThisStroke = true
    }
    shapes = kept
    redraw()
    return true
  }

  const syncCursorHighlights = function (x, y) {
    lastPointer = { x: x, y: y }
    if (tool === 'eraser') {
      eraserBrush.style.display = 'block'
      eraserBrush.style.left = x + 'px'
      eraserBrush.style.top = y + 'px'
    } else {
      eraserBrush.style.display = 'none'
    }
    if (cursorMode === 'trail') {
      trail.style.display = 'block'
      trail.style.left = x + 'px'
      trail.style.top = y + 'px'
      return
    }
    trail.style.display = 'none'
    if (cursorMode === 'spotlight') {
      if (!spotlight.isConnected) document.documentElement.appendChild(spotlight)
      spotlight.style.display = 'block'
      spotlight.style.background =
        'radial-gradient(circle 110px at ' +
        x +
        'px ' +
        y +
        'px, transparent 0 90px, rgba(0,0,0,.55) 130px)'
      return
    }
    spotlight.style.display = 'none'
  }

  const setActiveToolButtons = function () {
    ;[pointerBtn, clickBtn, trailBtn, spotBtn].forEach(function (el) {
      el.classList.toggle('active', false)
    })
    if (cursorMode === 'pointer') pointerBtn.classList.add('active')
    if (cursorMode === 'click') clickBtn.classList.add('active')
    if (cursorMode === 'trail') trailBtn.classList.add('active')
    if (cursorMode === 'spotlight') spotBtn.classList.add('active')
    ;[regionBtn, textBtn, blurBtn, penBtn, stampBtn, eraserBtn].forEach(function (el) {
      el.classList.remove('active')
    })
    if (tool === 'pen') penBtn.classList.add('active')
    if (tool === 'region') regionBtn.classList.add('active')
    if (tool === 'text') textBtn.classList.add('active')
    if (tool === 'blur') blurBtn.classList.add('active')
    if (tool === 'stamp') stampBtn.classList.add('active')
    if (tool === 'eraser') eraserBtn.classList.add('active')
    const drawUiActive = host.style.display === 'none'
    overlayHost.style.pointerEvents = drawUiActive ? 'none' : overlayTracksPointer() ? 'auto' : 'none'
    overlayHost.style.cursor = overlayCaptures()
      ? tool === 'eraser'
        ? 'none'
        : 'crosshair'
      : cursorMode === 'click'
        ? 'default'
        : 'none'
    overlayHost.style.display = prefs.showAnnotations === false && !overlayTracksPointer() ? 'none' : ''
    if (tool !== 'eraser') eraserBrush.style.display = 'none'
    if (cursorMode === 'spotlight' || cursorMode === 'trail') {
      syncCursorHighlights(lastPointer.x, lastPointer.y)
    } else {
      trail.style.display = 'none'
      spotlight.style.display = 'none'
    }
    paletteOpen = tool === 'pen'
    palette.style.display = paletteOpen && !collapsed ? 'flex' : 'none'
  }

  const syncPalette = function () {
    colorBadge.style.background = color
    swatches.forEach(function (el) {
      el.classList.toggle('on', el.style.background === color || el.title === color)
    })
    sizeWrap.querySelectorAll('.size').forEach(function (el) {
      el.classList.toggle('on', el.title === brush)
    })
  }

  const applyPrefs = function () {
    dock.classList.toggle('sm', prefs.size === 'sm')
    dock.classList.toggle('lg', prefs.size === 'lg')
    dock.classList.toggle('compact', Boolean(prefs.compact) || window.innerWidth < 900)
    cursorGroup.style.display = prefs.showCursorTools === false ? 'none' : ''
    micBtn.style.display = prefs.showAudioControls === false ? 'none' : ''
    camBtn.style.display = prefs.showWebcam === false ? 'none' : ''
    timerWrap.style.display = prefs.showTimer === false ? 'none' : ''
    recDot.style.display = prefs.showIndicator === false ? 'none' : ''
    overlayHost.style.display = prefs.showAnnotations === false && !overlayTracksPointer() ? 'none' : ''
    if (prefs.position) {
      host.style.left = prefs.position.left + 'px'
      host.style.top = prefs.position.top + 'px'
      host.style.bottom = 'auto'
      host.style.transform = 'none'
    }
    color = prefs.color || color
    brush = prefs.brush || brush
    syncPalette()
  }

  const fmt = function (ms) {
    const t = Math.max(0, Math.floor(ms / 1000))
    const h = Math.floor(t / 3600)
    const m = Math.floor((t % 3600) / 60)
    const s = t % 60
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0')
  }
  const countdownSec = function (s) {
    if (!s.countdownUntil || s.countdownUntil <= Date.now()) return 0
    return Math.ceil((s.countdownUntil - Date.now()) / 1000)
  }
  const elapsed = function (s) {
    if (s.phase === 'pending' || !s.startedAt) return 0
    const end = s.phase === 'paused' || s.phase === 'stopping' ? s.pausedAt : Date.now()
    return Math.max(0, end - s.startedAt - s.pausedMs)
  }

  const render = function () {
    if (!session) return
    const stopping = session.phase === 'stopping'
    const cd = countdownSec(session)
    dock.classList.toggle('paused', session.phase === 'paused' || stopping)
    wrap.classList.toggle('collapsed', collapsed)
    dock.classList.toggle('collapsed', collapsed)
    full.style.display = collapsed ? 'none' : 'flex'
    mini.style.display = collapsed ? 'flex' : 'none'
    if (collapsed && grip.parentElement !== mini) mini.insertBefore(grip, mini.firstChild)
    if (!collapsed && grip.parentElement !== full) full.insertBefore(grip, full.firstChild)
    dock.title = collapsed ? 'Drag to reposition' : ''
    collapseBtn.title = collapsed ? 'Expand toolbar' : 'Collapse floating toolbar'
    collapseBtn.setAttribute('aria-label', collapseBtn.title)
    collapseBtn.innerHTML = collapsed
      ? icon('<polyline points="9 18 15 12 9 6"/>')
      : icon('<polyline points="15 18 9 12 15 6"/>')
    const label =
      cd > 0 ? String(cd) : session.phase === 'pending' ? '…' : stopping ? 'Saving' : fmt(elapsed(session))
    timeEl.textContent = label
    const pauseHtml =
      session.phase === 'paused'
        ? icon('<polygon points="8,5 20,12 8,19" fill="currentColor" stroke="none"/>')
        : icon('<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/>')
    const pauseTitle = session.phase === 'paused' ? 'Resume recording' : 'Pause recording'
    pauseBtn.title = pauseTitle
    pauseBtn.setAttribute('aria-label', pauseTitle)
    pauseBtn.innerHTML = pauseHtml
    miniPause.title = pauseTitle
    miniPause.setAttribute('aria-label', pauseTitle)
    miniPause.innerHTML = pauseHtml
    micMuted = Boolean(session.micMuted)
    micBtn.title = micMuted ? 'Unmute microphone' : 'Mute microphone'
    micBtn.style.color = micMuted ? '#dc2626' : ''
    liveDot.style.display = webcamOn ? 'block' : 'none'
    const hideControls = session.phase === 'pending' || stopping || cd > 0
    pauseBtn.style.visibility = hideControls ? 'hidden' : 'visible'
    stopBtn.style.visibility = hideControls ? 'hidden' : 'visible'
    miniPause.style.visibility = hideControls ? 'hidden' : 'visible'
    miniStop.style.visibility = hideControls ? 'hidden' : 'visible'
    palette.style.display = paletteOpen && !collapsed ? 'flex' : 'none'
    emoji.style.display = emojiOpen && !collapsed ? 'flex' : 'none'
  }

  const keepInView = function () {
    const rect = host.getBoundingClientRect()
    const left = clamp(rect.left, 8, Math.max(8, window.innerWidth - rect.width - 8))
    const top = clamp(rect.top, 8, Math.max(8, window.innerHeight - rect.height - 8))
    host.style.left = left + 'px'
    host.style.top = top + 'px'
    host.style.bottom = 'auto'
    host.style.transform = 'none'
    return { left: left, top: top }
  }

  let drag = null
  let ignoreNextClick = false
  const startDragFrom = function (event, captureEl) {
    if (event.button) return
    const rect = host.getBoundingClientRect()
    drag = {
      dx: event.clientX - rect.left,
      dy: event.clientY - rect.top,
      sx: event.clientX,
      sy: event.clientY,
      pointerId: event.pointerId,
      moved: false,
      captureEl: captureEl,
    }
    lastActivity = Date.now()
  }
  const onDragMove = function (event) {
    if (!drag || event.pointerId !== drag.pointerId) return
    if (!drag.moved) {
      if (Math.abs(event.clientX - drag.sx) < 4 && Math.abs(event.clientY - drag.sy) < 4) return
      drag.moved = true
      dock.classList.add('dragging')
      wrap.classList.add('dragging')
      try {
        drag.captureEl.setPointerCapture(event.pointerId)
      } catch (e) {}
    }
    host.style.left = event.clientX - drag.dx + 'px'
    host.style.top = event.clientY - drag.dy + 'px'
    host.style.bottom = 'auto'
    host.style.transform = 'none'
    keepInView()
    lastActivity = Date.now()
  }
  const onDragEnd = function (event) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return
    const moved = drag.moved
    const captureEl = drag.captureEl
    drag = null
    dock.classList.remove('dragging')
    wrap.classList.remove('dragging')
    try {
      captureEl.releasePointerCapture(event.pointerId)
    } catch (e) {}
    if (moved) {
      ignoreNextClick = true
      const pos = keepInView()
      send({ type: 'RECORDER_TOOLBAR_MOVED', left: pos.left, top: pos.top })
    }
  }
  grip.addEventListener('pointerdown', function (event) {
    event.stopPropagation()
    startDragFrom(event, grip)
  })
  dock.addEventListener('pointerdown', function (event) {
    if (!collapsed) return
    startDragFrom(event, dock)
  })
  dock.addEventListener('pointermove', onDragMove)
  dock.addEventListener('pointerup', onDragEnd)
  dock.addEventListener('pointercancel', onDragEnd)
  grip.addEventListener('pointermove', onDragMove)
  grip.addEventListener('pointerup', onDragEnd)
  grip.addEventListener('pointercancel', onDragEnd)
  dock.addEventListener(
    'click',
    function (event) {
      if (!ignoreNextClick) return
      ignoreNextClick = false
      event.preventDefault()
      event.stopPropagation()
    },
    true,
  )

  pauseBtn.addEventListener('click', function (e) {
    e.stopPropagation()
    send({ type: session && session.phase === 'paused' ? 'RECORDER_RESUME' : 'RECORDER_PAUSE' })
  })
  stopBtn.addEventListener('click', function (e) {
    e.stopPropagation()
    send({ type: 'RECORDER_STOP' })
  })
  restartBtn.addEventListener('click', function (e) {
    e.stopPropagation()
    send({ type: 'RECORDER_RESTART' })
  })
  discardBtn.addEventListener('click', function (e) {
    e.stopPropagation()
    send({ type: 'RECORDER_DISCARD' })
  })
  miniPause.addEventListener('click', function (e) {
    e.stopPropagation()
    send({ type: session && session.phase === 'paused' ? 'RECORDER_RESUME' : 'RECORDER_PAUSE' })
  })
  miniStop.addEventListener('click', function (e) {
    e.stopPropagation()
    send({ type: 'RECORDER_STOP' })
  })
  const stopOnDock = function () {
    send({ type: 'RECORDER_STOP' })
  }
  recDot.addEventListener('dblclick', stopOnDock)
  collapseBtn.addEventListener('click', function (e) {
    e.stopPropagation()
    collapsed = !collapsed
    render()
  })
  micBtn.addEventListener('click', function () {
    send({ type: 'RECORDER_SET_MIC_MUTED', muted: !micMuted })
  })

  const setCursor = function (mode, force) {
    if (!force && mode !== 'pointer' && cursorMode === mode) mode = 'pointer'
    cursorMode = mode
    tool = 'pointer'
    emojiOpen = false
    emoji.style.display = 'none'
    setActiveToolButtons()
  }
  pointerBtn.addEventListener('click', function () { setCursor('pointer') })
  clickBtn.addEventListener('click', function () { setCursor('click') })
  trailBtn.addEventListener('click', function () { setCursor('trail') })
  spotBtn.addEventListener('click', function () { setCursor('spotlight') })
  const clearTransientPanels = function () {
    emojiOpen = false
    emoji.style.display = 'none'
    if (pendingText) commitPendingText()
  }
  const setTool = function (next, force) {
    if (!force && tool === next) {
      tool = 'pointer'
      cursorMode = 'pointer'
      clearTransientPanels()
      setActiveToolButtons()
      return
    }
    tool = next
    cursorMode = 'pointer'
    clearTransientPanels()
    if (next === 'stamp' && !force) {
      emojiOpen = true
      emoji.style.display = 'flex'
    }
    setActiveToolButtons()
  }
  penBtn.addEventListener('click', function () { setTool('pen') })
  regionBtn.addEventListener('click', function () { setTool('region') })
  textBtn.addEventListener('click', function () { setTool('text') })
  blurBtn.addEventListener('click', function () { setTool('blur') })
  stampBtn.addEventListener('click', function () { setTool('stamp') })
  eraserBtn.addEventListener('click', function () { setTool('eraser') })

  const ensureWebcam = function () {
    let frame = document.getElementById(WEBCAM_ID)
    if (frame) return frame
    frame = document.createElement('iframe')
    frame.id = WEBCAM_ID
    frame.allow = 'camera'
    frame.src = chrome.runtime.getURL('recorder.html?mode=webcam')
    frame.style.cssText =
      'all:initial;position:fixed;right:24px;bottom:24px;width:144px;height:144px;border:4px solid rgba(99,102,241,.8);border-radius:999px;overflow:hidden;z-index:2147483647;background:#1e1b4b;box-shadow:0 20px 40px rgba(0,0,0,.35);'
    document.documentElement.appendChild(frame)
    return frame
  }
  camBtn.addEventListener('click', function () {
    webcamOn = !webcamOn
    const frame = ensureWebcam()
    frame.style.display = webcamOn ? 'block' : 'none'
    liveDot.style.display = webcamOn ? 'block' : 'none'
  })

  const startTextAt = function (x, y) {
    if (pendingText) commitPendingText()
    const area = document.createElement('textarea')
    area.style.left = x + 'px'
    area.style.top = y + 'px'
    area.style.color = color
    area.placeholder = 'Type, then Enter'
    overlayRoot.appendChild(area)
    pendingText = area
    area.addEventListener('keydown', function (keyEvent) {
      keyEvent.stopPropagation()
      if (keyEvent.key === 'Enter' && !keyEvent.shiftKey) {
        keyEvent.preventDefault()
        commitPendingText()
      }
      if (keyEvent.key === 'Escape') {
        keyEvent.preventDefault()
        area.remove()
        pendingText = null
      }
    })
    area.addEventListener('blur', function () {
      window.setTimeout(function () {
        if (pendingText === area) commitPendingText()
      }, 0)
    })
    window.setTimeout(function () {
      area.focus()
    }, 0)
  }

  const beginToolAt = function (x, y, captureId) {
    if (cursorMode === 'click' && !overlayCaptures()) {
      showClickRipple(x, y)
      return
    }
    if (!overlayCaptures()) return
    if (tool === 'eraser') {
      erasing = true
      eraseAt(x, y)
      if (captureId != null) overlayHost.setPointerCapture(captureId)
      return
    }
    if (tool === 'stamp') {
      pushUndo()
      shapes.push({ kind: 'stamp', x: x, y: y, text: pendingStamp })
      redraw()
      return
    }
    if (tool === 'number') {
      pushUndo()
      shapes.push({ kind: 'number', x: x, y: y, color: color, n: numberSeq++ })
      redraw()
      return
    }
    if (tool === 'text') {
      startTextAt(x, y)
      return
    }
    pushUndo()
    drawing = { tool: tool, x: x, y: y, points: [{ x: x, y: y }] }
    const width = strokeWidth()
    if (tool === 'pen' || tool === 'line' || tool === 'arrow') {
      beginLiveStroke({
        kind: tool,
        color: color,
        width: width,
        points: drawing.points,
      })
    } else if (tool === 'blur') {
      beginLiveStroke({ kind: 'blur', x: x, y: y, w: 0, h: 0 })
    } else {
      beginLiveStroke({
        kind: tool === 'ellipse' ? 'ellipse' : tool,
        x: x,
        y: y,
        w: 0,
        h: 0,
        color: color,
        width: width,
      })
    }
    if (captureId != null) overlayHost.setPointerCapture(captureId)
  }

  overlayRoot.addEventListener('pointerdown', function (event) {
    if (event.target && event.target.tagName === 'TEXTAREA') return
    if (cursorMode === 'click' && !overlayCaptures()) {
      onClickHighlightPointer(event)
      return
    }
    beginToolAt(event.clientX, event.clientY, event.pointerId)
  })
  overlayRoot.addEventListener('pointermove', function (event) {
    syncCursorHighlights(event.clientX, event.clientY)
    if (erasing) {
      eraseAt(event.clientX, event.clientY)
      return
    }
    if (!drawing) return
    updateLiveStroke(event.clientX, event.clientY)
  })
  overlayHost.addEventListener('pointermove', function (event) {
    if (erasing) {
      eraseAt(event.clientX, event.clientY)
      return
    }
    if (!drawing) return
    updateLiveStroke(event.clientX, event.clientY)
  })
  const endPointer = function () {
    if (drawing) {
      drawing = null
      redraw()
    }
    erasing = false
    erasedThisStroke = false
  }
  overlayHost.addEventListener('pointerup', endPointer)
  overlayRoot.addEventListener('pointerup', endPointer)
  overlayHost.addEventListener('pointercancel', endPointer)
  overlayRoot.addEventListener('pointercancel', endPointer)

  const fromRecorderChrome = function (event) {
    try {
      const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target]
      for (let i = 0; i < path.length; i += 1) {
        const n = path[i]
        if (n === host || n === wrap || (n && n.id === HOST_ID)) return true
      }
      const t = event.target
      if (t && t.nodeType === 1 && t.closest && t.closest('#' + HOST_ID)) return true
    } catch (e) {}
    return false
  }

  let lastRippleAt = 0
  const showClickRipple = function (x, y) {
    const now = Date.now()
    if (now - lastRippleAt < 40) return
    lastRippleAt = now
    const ripple = document.createElement('div')
    ripple.className = 'ripple'
    ripple.style.left = x + 'px'
    ripple.style.top = y + 'px'
    overlayRoot.appendChild(ripple)
    window.setTimeout(function () {
      ripple.remove()
    }, 1000)
  }

  let clickPass = null
  const finishClickPass = function () {
    window.removeEventListener('pointerup', finishClickPass, true)
    window.removeEventListener('pointercancel', finishClickPass, true)
    overlayHost.style.pointerEvents = overlayTracksPointer() ? 'auto' : 'none'
    const el = clickPass && clickPass.under
    clickPass = null
    if (!el || el === overlayHost || el === host) return
    if (host.contains(el) || overlayHost.contains(el)) return
    if (typeof el.click === 'function') {
      try {
        el.click()
      } catch (e) {}
    }
  }

  const onClickHighlightPointer = function (event) {
    if (cursorMode !== 'click' || event.button) return
    if (fromRecorderChrome(event)) return
    event.preventDefault()
    showClickRipple(event.clientX, event.clientY)
    if (clickPass) return
    overlayHost.style.pointerEvents = 'none'
    const under = document.elementFromPoint(event.clientX, event.clientY)
    overlayHost.style.pointerEvents = 'auto'
    clickPass = { under: under }
    window.addEventListener('pointerup', finishClickPass, true)
    window.addEventListener('pointercancel', finishClickPass, true)
  }

  overlayHost.addEventListener('pointerdown', function (event) {
    if (cursorMode === 'click' && !overlayCaptures()) onClickHighlightPointer(event)
  })
  document.addEventListener(
    'pointerdown',
    function (event) {
      if (cursorMode !== 'click' || overlayCaptures()) return
      if (fromRecorderChrome(event)) return
      if (event.button) return
      if (overlayHost.style.pointerEvents === 'auto') return
      showClickRipple(event.clientX, event.clientY)
    },
    true,
  )
  window.addEventListener(
    'pointermove',
    function (event) {
      lastActivity = Date.now()
      syncCursorHighlights(event.clientX, event.clientY)
    },
    true,
  )
  window.addEventListener('keydown', function (event) {
    if (pendingText || (overlayRoot.activeElement && overlayRoot.activeElement.tagName === 'TEXTAREA')) {
      return
    }
    if (event.key === 'Escape' && (cursorMode !== 'pointer' || tool !== 'pointer')) {
      event.preventDefault()
      setCursor('pointer')
      return
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      if (event.shiftKey) {
        if (!redo.length) return
        undo.push(shapes)
        shapes = redo.pop()
      } else {
        if (!undo.length) return
        redo.push(shapes)
        shapes = undo.pop()
      }
      redraw()
    }
  })

  const tick = window.setInterval(function () {
    render()
    wrap.classList.toggle(
      'idle',
      Boolean(prefs.autoHide) && Date.now() - lastActivity > 3000 && !drag,
    )
  }, 400)

  applyPrefs()
  setActiveToolButtons()
  render()

  const applyStyleCmd = function (cmd) {
    if (cmd.color) color = String(cmd.color)
    if (cmd.brush) brush = String(cmd.brush)
    if (cmd.stamp) pendingStamp = String(cmd.stamp)
    syncPalette()
  }

  const pointerFromCmd = function (cmd) {
    const x = Number(cmd.x) || 0
    const y = Number(cmd.y) || 0
    lastPointer = { x: x, y: y }
    lastActivity = Date.now()
    syncCursorHighlights(x, y)
    if (cmd.phase === 'move') {
      if (erasing) eraseAt(x, y)
      else if (drawing) updateLiveStroke(x, y)
      return
    }
    if (cmd.phase === 'up' || cmd.phase === 'cancel') {
      endPointer()
      return
    }
    if (cmd.phase !== 'down') return
    if (tool === 'text') return
    beginToolAt(x, y)
  }

  w.__tbxRecorderOverlayCmd = function (cmd) {
    if (!cmd || typeof cmd !== 'object') return
    if (cmd.op === 'dock') {
      host.style.display = cmd.on ? '' : 'none'
      host.setAttribute('aria-hidden', cmd.on ? 'false' : 'true')
      setActiveToolButtons()
      return
    }
    if (cmd.op === 'cursor') {
      setCursor(String(cmd.mode || 'pointer'), true)
      return
    }
    if (cmd.op === 'tool') {
      applyStyleCmd(cmd)
      if (!cmd.tool || cmd.tool === 'pointer') {
        setCursor('pointer', true)
        return
      }
      setTool(String(cmd.tool), true)
      return
    }
    if (cmd.op === 'style') {
      applyStyleCmd(cmd)
      return
    }
    if (cmd.op === 'addText') {
      const value = String(cmd.text || '').trim()
      if (!value) return
      pushUndo()
      shapes.push({
        kind: 'text',
        x: Number(cmd.x) || 0,
        y: Number(cmd.y) || 0,
        color: cmd.color || color,
        text: value,
      })
      redraw()
      return
    }
    if (cmd.op === 'webcam') {
      webcamOn = !webcamOn
      const frame = ensureWebcam()
      frame.style.display = webcamOn ? 'block' : 'none'
      liveDot.style.display = webcamOn ? 'block' : 'none'
      return
    }
    if (cmd.op === 'ripple') {
      showClickRipple(Number(cmd.x) || 0, Number(cmd.y) || 0)
      return
    }
    if (cmd.op === 'pointer') pointerFromCmd(cmd)
  }

  w.__tbxRecorderPill = function (next, nextPrefs) {
    session = next
    if (nextPrefs) {
      prefs = Object.assign(prefs, nextPrefs)
      applyPrefs()
    }
    if (!next) {
      window.clearInterval(tick)
      host.remove()
      overlayHost.remove()
      spotlight.remove()
      document.getElementById(WEBCAM_ID)?.remove()
      delete w.__tbxRecorderOverlayCmd
      delete w.__tbxRecorderPill
      return
    }
    render()
  }
})()
