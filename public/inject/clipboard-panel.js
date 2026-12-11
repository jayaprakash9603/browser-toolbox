;(function () {
  var opts = window.__TBX_CLIPBOARD_PANEL__
  delete window.__TBX_CLIPBOARD_PANEL__
  if (!opts || !opts.text) return

  var HOST_ID = 'tbx-clipboard-panel-host'
  var text = opts.text
  var storageKey = opts.storageKey || 'clipboardHistory'
  var query = ''
  var filter = 'all'
  var entries = Array.isArray(opts.entries) ? opts.entries.slice() : []
  var host
  var sh
  var cardEl
  var listEl
  var toastEl
  var searchEl
  var kbdEl
  var filtersEl
  var countEl
  var toastTimer
  var toastLeaveTimer
  var resizeObs
  var railEl
  var thumbEl
  var drag = null
  var lightboxEl = null
  var reduceMotion = false
  try {
    reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch (e) {}

  function copyTextSync(value) {
    try {
      var area = document.createElement('textarea')
      area.value = value
      area.setAttribute('readonly', '')
      area.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0'
      document.documentElement.appendChild(area)
      area.focus()
      area.select()
      area.setSelectionRange(0, value.length)
      var ok = document.execCommand('copy')
      area.remove()
      return ok
    } catch (err) {
      return false
    }
  }

  function copyText(value) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(value).then(function () {
        return true
      }).catch(function () {
        return copyTextSync(value)
      })
    }
    return Promise.resolve(copyTextSync(value))
  }

  function copyImageDataUrl(dataUrl, mime) {
    if (!dataUrl || !navigator.clipboard || !navigator.clipboard.write || typeof ClipboardItem === 'undefined') {
      return Promise.resolve(false)
    }
    return fetch(dataUrl)
      .then(function (res) {
        return res.blob()
      })
      .then(function (blob) {
        var type = mime || blob.type || 'image/png'
        return navigator.clipboard.write([new ClipboardItem({ [type]: blob })])
      })
      .then(function () {
        return true
      })
      .catch(function () {
        return false
      })
  }

  function copyEntry(entry) {
    if (entry.image || entry.kind === 'image') {
      return new Promise(function (resolve) {
        chrome.runtime.sendMessage({ type: 'CLIPBOARD_IMAGE_GET', id: entry.id }).then(function (res) {
          var dataUrl = res && res.ok && res.data && res.data.dataUrl
          if (!dataUrl && entry.image) dataUrl = entry.image.thumbDataUrl
          copyImageDataUrl(dataUrl, entry.image && entry.image.mime).then(resolve)
        }).catch(function () {
          copyImageDataUrl(entry.image && entry.image.thumbDataUrl, entry.image && entry.image.mime).then(resolve)
        })
      })
    }
    return copyText(entry.text || '')
  }

  function closeLightbox() {
    if (!lightboxEl) return
    lightboxEl.remove()
    lightboxEl = null
  }

  function openLightbox(src, label) {
    if (!src || !sh) return
    closeLightbox()
    var box = document.createElement('div')
    box.className = 'lightbox'
    box.setAttribute('role', 'dialog')
    box.setAttribute('aria-modal', 'true')
    box.setAttribute('aria-label', label || text.viewFull || text.showAll)
    var img = document.createElement('img')
    img.src = src
    img.alt = label || ''
    box.appendChild(img)
    var hint = document.createElement('p')
    hint.className = 'lightbox-hint'
    hint.textContent = text.close
    box.appendChild(hint)
    box.addEventListener('click', function () {
      closeLightbox()
    })
    sh.appendChild(box)
    lightboxEl = box
  }

  function viewEntryImage(entry) {
    if (entry.image) {
      chrome.runtime.sendMessage({ type: 'CLIPBOARD_IMAGE_GET', id: entry.id }).then(function (res) {
        var dataUrl = res && res.ok && res.data && res.data.dataUrl
        openLightbox(dataUrl || entry.image.thumbDataUrl, text.viewFull || text.showAll)
      }).catch(function () {
        openLightbox(entry.image.thumbDataUrl, text.viewFull || text.showAll)
      })
      return
    }
    if (entry.imageUrls && entry.imageUrls[0]) openLightbox(entry.imageUrls[0], text.viewFull || text.showAll)
  }

  function formatBytes(size) {
    if (!size || size < 0) return ''
    if (size < 1024) return size + ' B'
    if (size < 1024 * 1024) return Math.round(size / 1024) + ' KB'
    return (size / (1024 * 1024)).toFixed(1) + ' MB'
  }

  function hasImages(entry) {
    return entry.kind === 'image' || Boolean(entry.image) || (entry.imageUrls && entry.imageUrls.length)
  }

  function copiedFlashEl() {
    var el = document.createElement('div')
    el.className = 'copied-flash'
    el.setAttribute('aria-hidden', 'true')
    el.innerHTML =
      '<span class="copied-pill">' +
      '<svg class="copied-check" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 10 17.5 19 7"/></svg>' +
      '<svg class="copied-x" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M7 7l10 10"/><path d="M17 7 7 17"/></svg>' +
      '<span class="copied-label"></span></span>'
    return el
  }

  function clearCopied(item) {
    if (!item) return
    item.classList.remove('just-copied', 'copied-fail', 'copied-leaving')
  }

  function showCopied(item, ok) {
    if (!item) return
    var prev = listEl ? listEl.querySelector('.item.just-copied') : null
    if (prev && prev !== item) clearCopied(prev)
    var label = item.querySelector('.copied-label')
    if (label) label.textContent = ok ? text.copied : text.copyFailed
    item.classList.toggle('copied-fail', !ok)
    item.classList.remove('just-copied', 'copied-leaving')
    void item.offsetWidth
    item.classList.add('just-copied')
    if (toastEl) toastEl.textContent = ok ? text.copied : text.copyFailed
    window.clearTimeout(toastTimer)
    window.clearTimeout(toastLeaveTimer)
    toastTimer = window.setTimeout(function () {
      item.classList.add('copied-leaving')
      toastLeaveTimer = window.setTimeout(function () {
        clearCopied(item)
        if (toastEl) toastEl.textContent = ''
      }, reduceMotion ? 0 : 160)
    }, 1400)
  }

  function classify(value) {
    var v = String(value || '').trim()
    if (!v) return 'text'
    if (/^(#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(?:rgb|hsl)a?\([^)]{3,40}\)|oklch\([^)]{3,40}\))$/i.test(v)) {
      return 'color'
    }
    if (/^(?:https?:\/\/|www\.)\S+$/i.test(v)) return 'link'
    if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v)) return 'email'
    if (/^[\d\s.,:+\-()%/]+$/.test(v) && /\d/.test(v)) return 'number'
    if (v.charAt(0) === '{' || v.charAt(0) === '[') {
      try {
        JSON.parse(v)
        return 'code'
      } catch (err) {}
    }
    if (
      /[{};]\s*$|=>|^\s*(?:const|let|var|function|import|export|return|def|class|if|for|SELECT|<\/?[a-z][\w-]*[\s>])/im.test(v) &&
      (v.indexOf('\n') !== -1 || /[{}();=<>]/.test(v))
    ) {
      return 'code'
    }
    return 'text'
  }

  function entryKind(entry) {
    if (entry.kind === 'image' || (entry.image && String(entry.text || '').trim().length < 80)) return 'image'
    return classify(entry.text)
  }

  function matchesFilter(entry, kind, next) {
    if (next === 'all') return true
    if (next === 'pinned') return !!entry.pinned
    if (next === 'image') return hasImages(entry)
    if (next === 'link') return kind === 'link' || kind === 'email'
    if (next === 'code') return kind === 'code' || kind === 'color'
    return kind === 'text' || kind === 'number'
  }

  function matchesQuery(entry) {
    if (!query.trim()) return true
    var q = query.trim().toLowerCase()
    if (String(entry.text || '').toLowerCase().indexOf(q) !== -1) return true
    if (hasImages(entry) && ('image'.indexOf(q) !== -1 || q === 'png' || q === 'jpg' || q === 'jpeg' || q === 'webp' || q === 'gif')) {
      return true
    }
    if (entry.image && String(entry.image.mime || '').toLowerCase().indexOf(q) !== -1) return true
    return false
  }

  function relativeTime(ms) {
    var sec = Math.max(0, Math.floor((Date.now() - ms) / 1000))
    if (sec < 45) return text.justNow
    var min = Math.floor(sec / 60)
    if (min < 60) return min + ' ' + text.minAgo
    var hr = Math.floor(min / 60)
    if (hr < 24) return hr + (hr === 1 ? ' ' + text.hrAgo : ' ' + text.hrsAgo)
    var day = Math.floor(hr / 24)
    if (day === 1) return text.yesterday
    if (day < 7) return day + ' ' + text.daysAgo
    try {
      return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    } catch (err) {
      return day + ' ' + text.daysAgo
    }
  }

  function startOfDay(now) {
    var d = new Date(now)
    d.setHours(0, 0, 0, 0)
    return d.getTime()
  }

  function dateGroup(ts) {
    var today = startOfDay(Date.now())
    if (ts >= today) return 'today'
    if (ts >= today - 86400000) return 'yesterday'
    return 'earlier'
  }

  function sectionLabel(key) {
    if (key === 'pinned') return text.pinned
    if (key === 'today') return text.today
    if (key === 'yesterday') return text.yesterday
    return text.earlier
  }

  function wordCount(entry) {
    if (typeof entry.wordCount === 'number') return entry.wordCount
    var trimmed = String(entry.text || '').trim()
    return trimmed ? trimmed.split(/\s+/).length : 0
  }

  function charCount(entry) {
    if (typeof entry.charCount === 'number') return entry.charCount
    return String(entry.text || '').length
  }

  function filterCounts() {
    var counts = { all: 0, pinned: 0, image: 0, link: 0, code: 0, text: 0 }
    entries.forEach(function (entry) {
      var kind = entryKind(entry)
      counts.all += 1
      if (matchesFilter(entry, kind, 'pinned')) counts.pinned += 1
      if (matchesFilter(entry, kind, 'image')) counts.image += 1
      if (matchesFilter(entry, kind, 'link')) counts.link += 1
      if (matchesFilter(entry, kind, 'code')) counts.code += 1
      if (matchesFilter(entry, kind, 'text')) counts.text += 1
    })
    return counts
  }

  function visibleEntries() {
    return entries
      .filter(function (entry) {
        return matchesFilter(entry, entryKind(entry), filter) && matchesQuery(entry)
      })
      .sort(function (a, b) {
        if (a.pinned !== b.pinned && filter !== 'pinned') return a.pinned ? -1 : 1
        return b.createdAt - a.createdAt
      })
  }

  function renderFilters() {
    if (!filtersEl) return
    var counts = filterCounts()
    var tabs = [
      { id: 'all', label: text.filterAll, count: counts.all },
      { id: 'pinned', label: text.filterPinned, count: counts.pinned },
      { id: 'image', label: text.filterImages || 'Images', count: counts.image },
      { id: 'link', label: text.filterLinks, count: counts.link },
      { id: 'code', label: text.filterCode, count: counts.code },
      { id: 'text', label: text.filterText, count: counts.text },
    ]
    filtersEl.textContent = ''
    tabs.forEach(function (tab) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'chip'
      btn.setAttribute('aria-pressed', tab.id === filter ? 'true' : 'false')
      var label = document.createElement('span')
      label.textContent = tab.label
      var badge = document.createElement('span')
      badge.className = 'chip-count'
      badge.textContent = String(tab.count)
      btn.appendChild(label)
      btn.appendChild(badge)
      btn.addEventListener('click', function () {
        filter = tab.id
        render()
      })
      filtersEl.appendChild(btn)
    })
  }

  function render() {
    renderFilters()
    if (!listEl) return
    listEl.textContent = ''
    var visible = visibleEntries()
    if (countEl) countEl.textContent = String(visible.length)
    if (!visible.length) {
      var empty = document.createElement('p')
      empty.className = 'empty'
      empty.textContent = query || filter !== 'all' ? text.noMatches : text.empty
      listEl.appendChild(empty)
      syncOverflow()
      return
    }

    var sections = []
    visible.forEach(function (entry) {
      var key = entry.pinned && filter !== 'pinned' ? 'pinned' : dateGroup(entry.createdAt)
      var last = sections[sections.length - 1]
      if (!last || last.key !== key) {
        last = { key: key, items: [] }
        sections.push(last)
      }
      last.items.push(entry)
    })

    sections.forEach(function (section) {
      listEl.appendChild(sectionRow(sectionLabel(section.key), section.items.length))
      section.items.forEach(function (entry) {
        listEl.appendChild(row(entry))
      })
    })
    syncOverflow()
  }

  function viewportCap() {
    var height = window.visualViewport ? window.visualViewport.height : window.innerHeight
    return Math.max(200, height - 24)
  }

  function railMetrics() {
    if (!listEl || !railEl || !thumbEl) return null
    var overflow = Math.max(0, listEl.scrollHeight - listEl.clientHeight)
    var track = railEl.clientHeight
    var thumbH = Math.max(24, Math.round(track * (listEl.clientHeight / Math.max(1, listEl.scrollHeight))))
    var maxThumb = Math.max(0, track - thumbH)
    var top = overflow <= 0 || maxThumb <= 0 ? 0 : Math.round(maxThumb * (listEl.scrollTop / overflow))
    return { overflow: overflow, track: track, thumbH: thumbH, maxThumb: maxThumb, top: top }
  }

  function applyThumb() {
    var metrics = railMetrics()
    if (!metrics || !thumbEl) return
    thumbEl.style.height = metrics.thumbH + 'px'
    thumbEl.style.transform = 'translateY(' + metrics.top + 'px)'
    if (!railEl) return
    var pct = metrics.overflow <= 0 ? 0 : Math.round((listEl.scrollTop / metrics.overflow) * 100)
    railEl.setAttribute('aria-valuenow', String(pct))
  }

  function syncOverflow() {
    if (!listEl || !cardEl) return
    var chrome = cardEl.querySelector('.chrome')
    var chromeH = chrome ? chrome.offsetHeight : 96
    listEl.style.maxHeight = Math.max(120, viewportCap() - chromeH) + 'px'
    var overflow = listEl.scrollHeight > listEl.clientHeight + 2
    listEl.classList.toggle('can-scroll', overflow)
    var atEnd = !overflow || listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 2
    listEl.classList.toggle('at-end', atEnd)
    if (railEl) railEl.hidden = !overflow
    applyThumb()
    if (overflow && railEl && railEl.clientHeight === 0) window.requestAnimationFrame(applyThumb)
  }

  function sectionRow(label, count) {
    var wrap = document.createElement('div')
    wrap.className = 'section'
    var name = document.createElement('span')
    name.textContent = label
    var num = document.createElement('span')
    num.className = 'section-count'
    num.textContent = String(count)
    var line = document.createElement('span')
    line.className = 'section-line'
    wrap.appendChild(name)
    wrap.appendChild(num)
    wrap.appendChild(line)
    return wrap
  }

  function kindMark(kind, value) {
    var el = document.createElement('span')
    el.className = 'kind ' + kind
    el.setAttribute('aria-hidden', 'true')
    if (kind === 'color') {
      el.style.background = value.trim()
      el.classList.add('swatch')
    } else {
      el.innerHTML = kindSvg(kind)
    }
    return el
  }

  function kindSvg(kind) {
    if (kind === 'link' || kind === 'email') {
      return '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.07 0l1.41-1.41a5 5 0 0 0-7.07-7.07L10 5.93"/><path d="M14 11a5 5 0 0 0-7.07 0L5.5 12.41a5 5 0 0 0 7.07 7.07L14 18.07"/></svg>'
    }
    if (kind === 'code') {
      return '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/></svg>'
    }
    if (kind === 'image') {
      return '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 15-5-5L5 19"/></svg>'
    }
    return '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16"/><path d="M4 12h10"/><path d="M4 17h16"/></svg>'
  }

  function appendGallery(parent, urls, expanded) {
    if (!urls || !urls.length) return null
    var gallery = document.createElement('div')
    gallery.className = 'gallery'
    var shown = expanded ? urls : urls.slice(0, 4)
    shown.forEach(function (url) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'gallery-item'
      btn.setAttribute('aria-label', text.viewFull || text.showAll)
      var img = document.createElement('img')
      img.src = url
      img.alt = ''
      img.loading = 'lazy'
      btn.appendChild(img)
      btn.addEventListener('click', function (event) {
        event.stopPropagation()
        openLightbox(url, text.viewFull || text.showAll)
      })
      gallery.appendChild(btn)
    })
    parent.appendChild(gallery)
    return gallery
  }

  function row(entry) {
    var kind = entryKind(entry)
    var imageEntry = Boolean(entry.image) || entry.kind === 'image'
    var wrap = document.createElement('article')
    wrap.className = 'item' + (entry.pinned ? ' pinned' : '') + (imageEntry ? ' has-image' : '')
    var body = document.createElement('button')
    body.type = 'button'
    body.className = 'body'
    body.setAttribute('data-clip-copy', '')
    body.setAttribute('aria-label', imageEntry ? (text.viewFull || text.showAll) : text.copy)
    body.appendChild(kindMark(kind, entry.text))
    var preview = document.createElement('span')
    preview.className = 'preview' + (kind === 'link' || kind === 'email' || kind === 'code' ? ' mono' : '')
    if (imageEntry && entry.image && entry.image.thumbDataUrl) {
      preview.classList.add('visual')
      var thumb = document.createElement('img')
      thumb.className = 'thumb'
      thumb.src = entry.image.thumbDataUrl
      thumb.alt = ''
      preview.appendChild(thumb)
      if (entry.text && entry.text.trim()) {
        var caption = document.createElement('span')
        caption.className = 'caption'
        caption.textContent = entry.text
        preview.appendChild(caption)
      }
    } else {
      preview.textContent = entry.text
    }
    body.appendChild(preview)
    body.addEventListener('click', function () {
      if (imageEntry) {
        viewEntryImage(entry)
        return
      }
      copyEntry(entry).then(function (ok) {
        showCopied(wrap, ok)
      })
    })

    var galleryUrls = entry.imageUrls && entry.imageUrls.length && !imageEntry ? entry.imageUrls : null
    var gallery = null

    var foot = document.createElement('div')
    foot.className = 'foot'
    var meta = document.createElement('p')
    meta.className = 'meta'
    var chars = charCount(entry)
    var words = wordCount(entry)
    var bits = [relativeTime(entry.createdAt)]
    if (entry.image && entry.image.width && entry.image.height) {
      bits.push(entry.image.width + ' × ' + entry.image.height)
      var mime = String(entry.image.mime || '').replace(/^image\//, '').toUpperCase()
      if (mime) bits.push(mime)
      var size = formatBytes(entry.image.byteSize)
      if (size) bits.push(size)
    } else if (entry.imageUrls && entry.imageUrls.length) {
      bits.push(entry.imageUrls.length + ' ' + (text.filterImages || 'images').toLowerCase())
      if (chars) bits.push(chars + ' ' + (chars === 1 ? text.character : text.characters))
    } else {
      bits.push(chars + ' ' + (chars === 1 ? text.character : text.characters))
      if (words > 1) bits.push(words + ' ' + text.words)
    }
    meta.textContent = bits.join(' · ')
    var actions = document.createElement('div')
    actions.className = 'actions'
    actions.appendChild(iconBtn(text.copy, 'copy', function () {
      copyEntry(entry).then(function (ok) {
        showCopied(wrap, ok)
      })
    }))
    actions.appendChild(iconBtn(entry.pinned ? text.unpin : text.pin, entry.pinned ? 'pin on' : 'pin', function () {
      chrome.runtime.sendMessage({
        type: 'CLIPBOARD_PANEL_MUTATE',
        op: 'pin',
        id: entry.id,
        pinned: !entry.pinned,
      }).catch(function () {})
    }))
    actions.appendChild(iconBtn(text.delete, 'delete', function () {
      chrome.runtime.sendMessage({
        type: 'CLIPBOARD_PANEL_MUTATE',
        op: 'delete',
        id: entry.id,
      }).catch(function () {})
    }))
    foot.appendChild(meta)
    var long = chars > 180 || String(entry.text || '').split(/\r?\n/).length > 3
    var canView = imageEntry || (entry.imageUrls && entry.imageUrls.length)
    if (canView || long) {
      var more = document.createElement('button')
      more.type = 'button'
      more.className = 'more'
      more.textContent = canView ? (text.viewFull || text.showAll) : text.showAll
      more.setAttribute('aria-expanded', 'false')
      more.addEventListener('click', function (event) {
        event.stopPropagation()
        if (imageEntry) {
          viewEntryImage(entry)
          return
        }
        var open = preview.classList.toggle('open')
        more.textContent = open ? text.showLess : (canView ? (text.viewFull || text.showAll) : text.showAll)
        more.setAttribute('aria-expanded', open ? 'true' : 'false')
        if (galleryUrls) {
          if (gallery) gallery.remove()
          gallery = appendGallery(wrap, galleryUrls, open)
          wrap.insertBefore(gallery, foot)
        }
        wrap.scrollIntoView({ block: 'nearest' })
        syncOverflow()
      })
      foot.appendChild(more)
    }
    foot.appendChild(actions)
    wrap.appendChild(body)
    if (galleryUrls) gallery = appendGallery(wrap, galleryUrls, false)
    wrap.appendChild(foot)
    wrap.appendChild(copiedFlashEl())
    return wrap
  }

  function iconSvg(kind) {
    if (kind.indexOf('copy') === 0) {
      return '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
    }
    if (kind.indexOf('pin') === 0) {
      return '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 17v5"/><path d="M9 3h6l1 7h4l-5 6H8L3 10h4z"/></svg>'
    }
    return '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>'
  }

  function iconBtn(label, kind, fn) {
    var btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'icon ' + kind
    btn.setAttribute('aria-label', label)
    btn.title = label
    btn.innerHTML = iconSvg(kind)
    btn.addEventListener('click', function (event) {
      event.stopPropagation()
      fn()
    })
    return btn
  }

  function close() {
    closeLightbox()
    if (host) host.remove()
    host = null
    window.clearTimeout(toastTimer)
    window.clearTimeout(toastLeaveTimer)
    if (resizeObs) {
      resizeObs.disconnect()
      resizeObs = null
    }
    if (chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.removeListener(onStorage)
    }
    window.removeEventListener('keydown', onKey, true)
    window.removeEventListener('resize', syncOverflow)
  }

  function copyCards() {
    return listEl ? Array.prototype.slice.call(listEl.querySelectorAll('[data-clip-copy]')) : []
  }

  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (lightboxEl) {
        closeLightbox()
        return
      }
      if (query && document.activeElement === searchEl) {
        query = ''
        searchEl.value = ''
        if (kbdEl) kbdEl.hidden = false
        render()
        return
      }
      close()
      return
    }
    if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      var target = event.target
      if (target && target.closest && target.closest('input, textarea, [contenteditable="true"]')) return
      event.preventDefault()
      searchEl.focus()
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      var cards = copyCards()
      if (!cards.length) return
      if (document.activeElement === searchEl && event.key === 'ArrowDown') {
        event.preventDefault()
        cards[0].focus()
        return
      }
      var index = cards.indexOf(document.activeElement)
      if (index === -1) return
      event.preventDefault()
      var next = index + (event.key === 'ArrowDown' ? 1 : -1)
      if (next < 0) {
        searchEl.focus()
        return
      }
      var card = cards[Math.min(cards.length - 1, next)]
      card.focus()
      var item = card.closest('.item')
      if (item && item.scrollIntoView) item.scrollIntoView({ block: 'nearest' })
    }
  }

  function onStorage(changes, area) {
    if (area !== 'local' || !changes[storageKey]) return
    var next = changes[storageKey].newValue
    if (!Array.isArray(next)) return
    entries = next.slice()
    render()
  }

  function trapWheel(event) {
    event.preventDefault()
    event.stopPropagation()
  }

  var prev = document.getElementById(HOST_ID)
  if (prev) prev.remove()

  host = document.createElement('div')
  host.id = HOST_ID
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483646;display:flex;justify-content:flex-end;align-items:flex-start;padding:12px;pointer-events:none;'

  sh = host.attachShadow({ mode: 'open' })
  sh.innerHTML =
    '<style>' +
    ':host{all:initial}' +
    '*{box-sizing:border-box}' +
    '.card{--surface:#ffffff;--foreground:#111827;--muted-foreground:#64748b;--muted:#eef2f7;--border:#e2e8f0;--input:#cbd5e1;--primary:#4f46e5;--primary-soft:rgba(79,70,229,.1);--ring:#4f46e5;--warning:#d97706;--destructive:#dc2626;--scroll-track:rgba(15,23,42,.06);--scroll-thumb:rgba(15,23,42,.28);--shadow-card:0 1px 2px rgba(15,23,42,.06),0 4px 12px rgba(15,23,42,.04);--shadow-float:0 10px 30px rgba(15,23,42,.16);--radius:10px;--ease:cubic-bezier(.2,.8,.2,1);position:relative;display:flex;flex-direction:column;container-type:inline-size;max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px);border-radius:var(--radius);border:1px solid var(--border);background:var(--surface);color:var(--foreground);box-shadow:var(--shadow-float);font:400 13px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;overflow:hidden}' +
    '.shell{pointer-events:auto;position:relative;width:min(380px,calc(100vw - 24px))}' +
    '.catcher{pointer-events:auto;position:absolute;inset:0;background:rgba(15,23,42,.12)}' +
    '.chrome{flex:none;background:var(--surface)}' +
    '.scroller{position:relative;min-height:0;flex:1 1 auto}' +
    '.head{display:flex;align-items:center;gap:8px;padding:10px 6px 0 14px}' +
    '.title-wrap{flex:1;min-width:0;display:flex;align-items:center;gap:8px}' +
    '.title{margin:0;font-size:13px;font-weight:650;letter-spacing:-.01em;color:var(--foreground)}' +
    '.count{display:inline-flex;align-items:center;height:18px;padding:0 7px;border-radius:999px;background:var(--muted);color:var(--muted-foreground);font-size:10px;font-weight:650;font-variant-numeric:tabular-nums}' +
    '.close,.icon,.chip{cursor:pointer}' +
    '.close{width:28px;height:28px;border:0;border-radius:8px;background:transparent;color:var(--muted-foreground);display:inline-flex;align-items:center;justify-content:center;transition:background-color .15s,color .15s}' +
    '.close:hover{background:var(--muted);color:var(--foreground)}' +
    '.close:focus-visible,.search:focus-visible,.chip:focus-visible,.icon:focus-visible,.body:focus-visible,.gallery-item:focus-visible{outline:2px solid var(--ring);outline-offset:2px}' +
    '.toolbar{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-bottom:1px solid var(--border)}' +
    '.search-wrap{position:relative}' +
    '.search-icon{position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--muted-foreground);display:flex;pointer-events:none}' +
    '.search{width:100%;height:34px;padding:0 34px 0 32px;border-radius:8px;border:1px solid var(--input);background:transparent;color:inherit;font:inherit;font-size:13px;outline:none;transition:border-color .15s,box-shadow .15s}' +
    '.search::placeholder{color:var(--muted-foreground)}' +
    '.search:focus-visible{border-color:var(--ring);box-shadow:0 0 0 3px var(--primary-soft)}' +
    '.kbd{position:absolute;right:8px;top:50%;transform:translateY(-50%);border:1px solid var(--border);background:var(--surface);border-radius:5px;padding:0 6px;font:600 10px/18px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--muted-foreground)}' +
    '.filters{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;padding:3px;border-radius:999px;background:var(--muted)}' +
    '.filters::-webkit-scrollbar{display:none}' +
    '.chip{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 9px 0 10px;border:0;border-radius:999px;background:transparent;color:var(--muted-foreground);font:600 11.5px/1 system-ui,sans-serif;white-space:nowrap;flex-shrink:0;transition:background-color .15s,color .15s,box-shadow .15s}' +
    '.chip:hover{color:var(--foreground)}' +
    '.chip[aria-pressed="true"]{background:var(--surface);color:var(--foreground);box-shadow:var(--shadow-card)}' +
    '.chip-count{min-width:16px;height:16px;padding:0 4px;border-radius:999px;font-size:10px;line-height:16px;text-align:center;background:var(--border);color:var(--muted-foreground);font-variant-numeric:tabular-nums}' +
    '.chip[aria-pressed="true"] .chip-count{background:var(--primary-soft);color:var(--primary)}' +
    '.list{padding:10px 10px 16px;display:flex;flex-direction:column;gap:8px;min-height:0;max-height:calc(100vh - 160px);max-height:calc(100dvh - 160px);overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none}' +
    '.list::-webkit-scrollbar{width:0;height:0}' +
    '.list.can-scroll{padding-right:14px}' +
    '.scroll-rail{position:absolute;top:10px;right:4px;bottom:10px;width:4px;border-radius:99px;background:var(--scroll-track);z-index:3;pointer-events:auto;cursor:pointer;user-select:none;touch-action:none}' +
    '.scroll-rail[hidden]{display:none}' +
    '.scroll-thumb{position:absolute;left:0;right:0;top:0;width:4px;border-radius:99px;background:var(--scroll-thumb);min-height:28px;pointer-events:auto;cursor:grab;transition:background-color .15s}' +
    '.scroll-thumb:hover,.scroll-thumb.dragging{background:var(--muted-foreground)}' +
    '.scroll-thumb.dragging{cursor:grabbing}' +
    '.fade{position:absolute;left:1px;right:12px;bottom:0;height:32px;pointer-events:none;opacity:0;background:linear-gradient(rgba(255,255,255,0),var(--surface));transition:opacity .15s ease}' +
    '.list.can-scroll:not(.at-end)~.fade{opacity:1}' +
    '.section,.item,.empty{flex:none}' +
    '.section{display:flex;align-items:center;gap:8px;padding:6px 2px 0;font-size:10.5px;font-weight:650;letter-spacing:.02em;color:var(--muted-foreground)}' +
    '.section-count{font-variant-numeric:tabular-nums;opacity:.8}' +
    '.section-line{height:1px;flex:1;background:var(--border)}' +
    '.item{position:relative;width:100%;min-width:0;border-radius:var(--radius);border:1px solid var(--border);background:var(--surface);box-shadow:var(--shadow-card);overflow:hidden;transition:border-color .15s,box-shadow .15s}' +
    '.item:hover{border-color:color-mix(in srgb,var(--primary) 40%,var(--border))}' +
    '.item.pinned{border-color:color-mix(in srgb,var(--warning) 40%,var(--border));background:color-mix(in srgb,var(--warning) 6%,var(--surface))}' +
    '.item.just-copied{border-color:var(--primary)}' +
    '.body{display:flex;align-items:flex-start;gap:10px;width:100%;min-width:0;margin:0;padding:10px 12px 4px;border:0;background:transparent;color:inherit;text-align:left;cursor:pointer;border-radius:var(--radius)}' +
    '.kind{display:flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;flex-shrink:0;margin-top:1px;background:var(--primary-soft);color:var(--primary)}' +
    '.kind.link,.kind.email{background:rgba(14,165,233,.12);color:#0284c7}' +
    '.kind.code{background:color-mix(in srgb,var(--warning) 14%,transparent);color:var(--warning)}' +
    '.kind.image{background:rgba(219,39,119,.12);color:#db2777}' +
    '.kind.swatch{border:1px solid var(--border)}' +
    '.preview{min-width:0;flex:1;font-size:13px;line-height:1.45;word-break:break-word;white-space:pre-wrap;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}' +
    '.preview.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}' +
    '.preview.open{display:block;-webkit-line-clamp:unset;max-height:12em;overflow-y:auto;overscroll-behavior:contain;padding-right:4px}' +
    '.preview.visual{display:flex;flex-direction:column;gap:6px;-webkit-line-clamp:unset;overflow:visible}' +
    '.thumb{display:block;max-width:100%;max-height:132px;width:auto;height:auto;border-radius:8px;object-fit:contain;background:var(--muted)}' +
    '.caption{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:11.5px;color:var(--muted-foreground)}' +
    '.preview.open .caption{display:block;-webkit-line-clamp:unset}' +
    '.gallery{display:flex;flex-wrap:wrap;gap:4px;padding:0 12px 8px 44px}' +
    '.gallery-item{width:52px;height:52px;padding:0;border:1px solid var(--border);border-radius:8px;overflow:hidden;background:var(--muted);cursor:pointer}' +
    '.gallery-item img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.lightbox{pointer-events:auto;position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;background:rgba(9,9,11,.76);cursor:pointer}' +
    '.lightbox img{max-width:min(92vw,1100px);max-height:min(86vh,860px);width:auto;height:auto;object-fit:contain;border-radius:10px;box-shadow:0 16px 48px rgba(0,0,0,.4);background:var(--surface)}' +
    '.lightbox-hint{margin:0;font:600 11px/1.3 system-ui,sans-serif;color:#e4e4e7}' +
    '.more{border:0;background:transparent;color:var(--primary);cursor:pointer;font:600 11px/1.2 system-ui,sans-serif;padding:0 4px;flex:none;white-space:nowrap;border-radius:4px}' +
    '.more:hover{text-decoration:underline}' +
    '.more:focus-visible{outline:2px solid var(--ring);outline-offset:2px}' +
    '.foot{display:flex;align-items:center;gap:2px;min-width:0;padding:0 6px 6px 44px}' +
    '.meta{flex:1;min-width:0;margin:0;font-size:11px;line-height:1.3;color:var(--muted-foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}' +
    '.actions{display:flex;gap:2px;flex-shrink:0}' +
    '.icon{width:28px;height:28px;flex:none;border:0;border-radius:8px;background:transparent;color:var(--muted-foreground);display:inline-flex;align-items:center;justify-content:center;transition:background-color .15s,color .15s}' +
    '.icon:hover{background:var(--muted);color:var(--foreground)}' +
    '.icon.on{color:var(--warning)}' +
    '.icon.delete:hover{color:var(--destructive);background:color-mix(in srgb,var(--destructive) 10%,transparent)}' +
    '.empty{margin:0;padding:24px 16px;text-align:center;font-size:12.5px;line-height:1.5;color:var(--muted-foreground)}' +
    '.copied-flash{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--surface) 80%,transparent);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);opacity:0;pointer-events:none;z-index:2}' +
    '.item.just-copied .copied-flash{animation:copied-in .18s var(--ease) forwards}' +
    '.item.just-copied.copied-leaving .copied-flash{animation:copied-out .16s ease-in forwards}' +
    '.copied-pill{display:inline-flex;align-items:center;gap:6px;padding:7px 13px 7px 11px;border-radius:999px;background:var(--primary);color:#fff;font:650 12px/1 system-ui,-apple-system,Segoe UI,sans-serif;box-shadow:0 8px 20px color-mix(in srgb,var(--primary) 30%,transparent);transform:translateY(6px) scale(.88);opacity:0}' +
    '.item.just-copied .copied-pill{animation:copied-pill .42s cubic-bezier(.22,1.15,.36,1) .04s forwards}' +
    '.copied-check,.copied-x{flex:none}' +
    '.copied-x,.item.copied-fail .copied-check{display:none}' +
    '.item.copied-fail .copied-x{display:block}' +
    '.item.copied-fail .copied-pill{background:var(--destructive)}' +
    '.copied-check path{stroke-dasharray:22;stroke-dashoffset:22}' +
    '.item.just-copied:not(.copied-fail) .copied-check path{animation:copied-draw .32s ease-out .12s forwards}' +
    '.live{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}' +
    '@container (max-width: 300px){.kbd{display:none}}' +
    '@keyframes copied-in{to{opacity:1}}' +
    '@keyframes copied-out{from{opacity:1}to{opacity:0}}' +
    '@keyframes copied-pill{0%{transform:translateY(6px) scale(.88);opacity:0}62%{transform:translateY(0) scale(1.04);opacity:1}100%{transform:translateY(0) scale(1);opacity:1}}' +
    '@keyframes copied-draw{to{stroke-dashoffset:0}}' +
    '@media (prefers-reduced-motion:reduce){' +
    '.item.just-copied .copied-flash,.item.just-copied.copied-leaving .copied-flash,.item.just-copied .copied-pill,.item.just-copied:not(.copied-fail) .copied-check path{animation:none}' +
    '.item.just-copied .copied-flash{opacity:1}.item.just-copied.copied-leaving .copied-flash{opacity:0}' +
    '.item.just-copied .copied-pill{transform:none;opacity:1}.copied-check path{stroke-dashoffset:0}' +
    '.close,.chip,.item,.icon,.search,.scroll-thumb,.scroll-rail{transition:none}' +
    '}' +
    '@media (prefers-color-scheme:dark){' +
    '.card{--surface:#1c2022;--foreground:#f8fafc;--muted-foreground:#a1a1aa;--muted:#2a3133;--border:#2a3133;--input:#3f474b;--primary:#818cf8;--primary-soft:rgba(129,140,248,.16);--ring:#818cf8;--warning:#fbbf24;--destructive:#f87171;--scroll-track:rgba(255,255,255,.06);--scroll-thumb:rgba(255,255,255,.26);--shadow-card:0 1px 2px rgba(0,0,0,.3);--shadow-float:0 12px 36px rgba(0,0,0,.5)}' +
    '.catcher{background:rgba(0,0,0,.36)}' +
    '.kind.link,.kind.email{color:#7dd3fc;background:rgba(14,165,233,.16)}' +
    '.kind.code{color:#fcd34d}' +
    '.kind.image{color:#f9a8d4;background:rgba(219,39,119,.18)}' +
    '.lightbox{background:rgba(0,0,0,.8)}' +
    '.copied-pill{background:#6366f1}' +
    '.item.copied-fail .copied-pill{background:#ef4444}' +
    '}' +
    '</style>' +
    '<div class="catcher" data-action="catcher"></div>' +
    '<div class="shell"><div class="card" role="dialog" aria-modal="true" aria-labelledby="tbx-clip-title">' +
    '<div class="chrome"><div class="head"><div class="title-wrap"><h1 class="title" id="tbx-clip-title"></h1><span class="count" aria-live="polite"></span></div>' +
    '<button type="button" class="close" data-action="close">' +
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>' +
    '</button></div>' +
    '<div class="toolbar"><div class="search-wrap">' +
    '<span class="search-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3-3"/></svg></span>' +
    '<input class="search" type="search" autocomplete="off" spellcheck="false" />' +
    '<kbd class="kbd" aria-hidden="true">/</kbd></div>' +
    '<div class="filters" role="group"></div></div></div>' +
    '<div class="scroller"><div class="list" id="tbx-clip-list"></div>' +
    '<div class="scroll-rail" hidden role="scrollbar" aria-controls="tbx-clip-list" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
    '<div class="scroll-thumb"></div></div>' +
    '<div class="fade" aria-hidden="true"></div></div>' +
    '<div class="live" role="status" aria-live="polite"></div></div></div>'

  sh.querySelector('.title').textContent = text.title
  countEl = sh.querySelector('.count')
  searchEl = sh.querySelector('.search')
  searchEl.setAttribute('aria-label', text.search)
  searchEl.setAttribute('placeholder', text.search)
  kbdEl = sh.querySelector('.kbd')
  filtersEl = sh.querySelector('.filters')
  filtersEl.setAttribute('aria-label', text.filterLabel)
  cardEl = sh.querySelector('.card')
  listEl = sh.querySelector('.list')
  toastEl = sh.querySelector('.live')
  railEl = sh.querySelector('.scroll-rail')
  thumbEl = sh.querySelector('.scroll-thumb')
  if (railEl) railEl.setAttribute('aria-label', text.title)
  sh.querySelector('[data-action="close"]').setAttribute('aria-label', text.close)
  sh.querySelector('[data-action="close"]').addEventListener('click', close)
  sh.querySelector('[data-action="catcher"]').addEventListener('click', close)
  sh.querySelector('[data-action="catcher"]').addEventListener('wheel', trapWheel, { passive: false })
  listEl.addEventListener(
    'wheel',
    function (event) {
      event.stopPropagation()
      var inner = event.target && event.target.closest && event.target.closest('.preview.open')
      if (inner && inner.scrollHeight > inner.clientHeight + 1) {
        var innerTop = inner.scrollTop <= 0
        var innerBottom = inner.scrollTop + inner.clientHeight >= inner.scrollHeight - 1
        if (!((event.deltaY < 0 && innerTop) || (event.deltaY > 0 && innerBottom))) return
      }
      var canScroll = listEl.scrollHeight > listEl.clientHeight + 1
      var atTop = listEl.scrollTop <= 0
      var atBottom = listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 1
      if (!canScroll || (event.deltaY < 0 && atTop) || (event.deltaY > 0 && atBottom)) {
        event.preventDefault()
      }
    },
    { passive: false },
  )
  listEl.addEventListener('scroll', syncOverflow, { passive: true })
  listEl.addEventListener(
    'touchmove',
    function (event) {
      event.stopPropagation()
    },
    { passive: true },
  )
  if (railEl && thumbEl) {
    railEl.addEventListener('pointerdown', function (event) {
      if (event.target === thumbEl) return
      var metrics = railMetrics()
      if (!metrics || metrics.maxThumb <= 0) return
      var rect = railEl.getBoundingClientRect()
      var y = event.clientY - rect.top - metrics.thumbH / 2
      var top = Math.min(metrics.maxThumb, Math.max(0, y))
      listEl.scrollTop = (top / metrics.maxThumb) * metrics.overflow
    })
    thumbEl.addEventListener('pointerdown', function (event) {
      event.preventDefault()
      event.stopPropagation()
      var metrics = railMetrics()
      if (!metrics) return
      drag = {
        pointerId: event.pointerId,
        startY: event.clientY,
        startTop: metrics.top,
        maxThumb: metrics.maxThumb,
        overflow: metrics.overflow,
      }
      thumbEl.classList.add('dragging')
      if (thumbEl.setPointerCapture) thumbEl.setPointerCapture(event.pointerId)
    })
    thumbEl.addEventListener('pointermove', function (event) {
      if (!drag || event.pointerId !== drag.pointerId) return
      if (drag.maxThumb <= 0) return
      var top = Math.min(drag.maxThumb, Math.max(0, drag.startTop + (event.clientY - drag.startY)))
      listEl.scrollTop = (top / drag.maxThumb) * drag.overflow
    })
    function endDrag(event) {
      if (!drag || (event && event.pointerId !== drag.pointerId)) return
      drag = null
      thumbEl.classList.remove('dragging')
    }
    thumbEl.addEventListener('pointerup', endDrag)
    thumbEl.addEventListener('pointercancel', endDrag)
  }

  searchEl.addEventListener('input', function () {
    query = searchEl.value
    if (kbdEl) kbdEl.hidden = Boolean(query)
    render()
  })

  document.documentElement.appendChild(host)
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('resize', syncOverflow)
  if (typeof ResizeObserver === 'function') {
    resizeObs = new ResizeObserver(syncOverflow)
    resizeObs.observe(cardEl)
    resizeObs.observe(listEl)
  }
  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(onStorage)
  }
  render()
  window.requestAnimationFrame(syncOverflow)
  if (!reduceMotion && host.animate) {
    host.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' })
  }
  window.setTimeout(function () {
    searchEl.focus()
  }, 0)
})()
