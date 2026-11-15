;(function () {
  if (window.__tbxClipboardCapture) return
  window.__tbxClipboardCapture = true

  var MAX = 200000
  var MAX_IMAGE = 1200000
  var MAX_URLS = 8

  function selectedText() {
    var active = document.activeElement
    var field = active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')
    if (field && active.type !== 'password') {
      var start = active.selectionStart
      var end = active.selectionEnd
      if (start != null && end != null && end > start) return active.value.slice(start, end)
    }
    var selection = window.getSelection()
    return selection ? selection.toString() : ''
  }

  function safeUrl(raw) {
    var src = String(raw || '').trim()
    if (!src) return ''
    if (src.indexOf('data:image/') === 0) return src.length <= MAX_IMAGE ? src : ''
    try {
      var parsed = new URL(src, location.href)
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href
    } catch (error) {}
    return ''
  }

  function extractFromHtml(html) {
    var urls = []
    var image = null
    if (!html) return { urls: urls, image: image }
    var re = /<img\b[^>]*?\bsrc\s*=\s*(["'])([^"']+)\1/gi
    var match
    while ((match = re.exec(html))) {
      var src = safeUrl(match[2])
      if (!src) continue
      if (src.indexOf('data:image/') === 0) {
        if (!image && src.length <= MAX_IMAGE) {
          var mime = src.slice(5, src.indexOf(';')) || 'image/png'
          image = { mime: mime, dataUrl: src }
        }
        continue
      }
      if (urls.indexOf(src) === -1) urls.push(src)
      if (urls.length >= MAX_URLS) break
    }
    return { urls: urls, image: image }
  }

  function drawImg(img) {
    try {
      var w = img.naturalWidth || img.width
      var h = img.naturalHeight || img.height
      if (!w || !h || w * h > 12000000) return ''
      var canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      var ctx = canvas.getContext('2d')
      if (!ctx) return ''
      ctx.drawImage(img, 0, 0)
      return canvas.toDataURL('image/png')
    } catch (error) {
      return ''
    }
  }

  function collectImg(img, urls) {
    if (!img) return { dataUrl: '', mime: '' }
    var src = safeUrl(img.currentSrc || img.src || '')
    var dataUrl = ''
    var mime = 'image/png'
    if (src.indexOf('data:image/') === 0) {
      dataUrl = src
      mime = src.slice(5, src.indexOf(';')) || mime
    } else if (src && urls.indexOf(src) === -1) {
      urls.push(src)
      dataUrl = drawImg(img)
      if (dataUrl) mime = 'image/png'
    } else if (!src) {
      dataUrl = drawImg(img)
    }
    return { dataUrl: dataUrl, mime: mime }
  }

  function imagesFromSelection() {
    var urls = []
    var dataUrl = ''
    var mime = 'image/png'
    var sel = window.getSelection()
    if (sel && sel.rangeCount) {
      for (var i = 0; i < sel.rangeCount; i++) {
        var contents = sel.getRangeAt(i).cloneContents()
        var imgs = contents.querySelectorAll ? contents.querySelectorAll('img') : []
        for (var k = 0; k < imgs.length; k++) {
          var captured = collectImg(imgs[k], urls)
          if (!dataUrl && captured.dataUrl) {
            dataUrl = captured.dataUrl
            mime = captured.mime
          }
        }
      }
    }
    var active = document.activeElement
    if (active && active.tagName === 'IMG') {
      var fromActive = collectImg(active, urls)
      if (!dataUrl && fromActive.dataUrl) {
        dataUrl = fromActive.dataUrl
        mime = fromActive.mime
      }
    }
    if (!dataUrl && lastContextImg) {
      var fromCtx = collectImg(lastContextImg, urls)
      if (fromCtx.dataUrl) {
        dataUrl = fromCtx.dataUrl
        mime = fromCtx.mime
      }
    }
    return { urls: urls, dataUrl: dataUrl, mime: mime }
  }

  function fileFromClipboard(data) {
    if (!data) return null
    if (data.items) {
      for (var i = 0; i < data.items.length; i++) {
        var item = data.items[i]
        if (item.type && item.type.indexOf('image/') === 0 && item.getAsFile) {
          var file = item.getAsFile()
          if (file) return file
        }
      }
    }
    if (data.files && data.files.length) {
      for (var j = 0; j < data.files.length; j++) {
        if (data.files[j] && data.files[j].type && data.files[j].type.indexOf('image/') === 0) {
          return data.files[j]
        }
      }
    }
    return null
  }

  function fileToDataUrl(file, done) {
    try {
      var reader = new FileReader()
      reader.onload = function () {
        done(typeof reader.result === 'string' ? reader.result : '')
      }
      reader.onerror = function () {
        done('')
      }
      reader.readAsDataURL(file)
    } catch (error) {
      done('')
    }
  }

  var lastKey = ''
  var lastAt = 0
  var lastContextImg = null

  document.addEventListener(
    'contextmenu',
    function (event) {
      var target = event.target
      if (!target) {
        lastContextImg = null
        return
      }
      lastContextImg =
        target.tagName === 'IMG' ? target : target.closest ? target.closest('img') : null
    },
    true,
  )

  function report(payload) {
    var text = payload && payload.text ? String(payload.text) : ''
    var image = payload && payload.image ? payload.image : null
    var imageUrls = payload && payload.imageUrls ? payload.imageUrls.slice() : []
    if (text && text.length > MAX) text = text.slice(0, MAX)
    if (text && (!image || !imageUrls.length)) {
      var extracted = extractFromHtml(text)
      if (!image && extracted.image) image = extracted.image
      extracted.urls.forEach(function (url) {
        if (imageUrls.indexOf(url) === -1) imageUrls.push(url)
      })
    }
    if (image && image.dataUrl && String(image.dataUrl).length > MAX_IMAGE) image = null
    if (imageUrls.length > MAX_URLS) imageUrls = imageUrls.slice(0, MAX_URLS)
    if (!text.trim() && !image && !imageUrls.length) return
    var key = image && image.dataUrl
      ? 'img:' + image.dataUrl.length + ':' + String(image.dataUrl).slice(18, 64)
      : text
    var now = Date.now()
    if (key === lastKey && now - lastAt < 800) return
    lastKey = key
    lastAt = now
    var message = { type: 'CLIPBOARD_CAPTURED' }
    if (text) message.text = text
    if (image && image.dataUrl) message.image = { mime: image.mime || 'image/png', dataUrl: image.dataUrl }
    if (imageUrls.length) message.imageUrls = imageUrls
    try {
      chrome.runtime.sendMessage(message).catch(function () {})
    } catch (error) {
      /* extension reloaded */
    }
  }

  function readClipboardImageApi(fallback) {
    if (!navigator.clipboard || !navigator.clipboard.read) {
      report(fallback)
      return
    }
    navigator.clipboard.read().then(function (items) {
      var found = null
      var pending = []
      Array.prototype.forEach.call(items || [], function (item) {
        var types = item.types || []
        for (var i = 0; i < types.length; i++) {
          if (String(types[i]).indexOf('image/') === 0) {
            ;(function (imageType) {
              pending.push(
                item.getType(imageType).then(function (blob) {
                  return new Promise(function (resolve) {
                    fileToDataUrl(blob, function (dataUrl) {
                      if (dataUrl) found = { mime: blob.type || imageType, dataUrl: dataUrl }
                      resolve()
                    })
                  })
                }),
              )
            })(types[i])
            break
          }
        }
      })
      Promise.all(pending)
        .then(function () {
          if (found) fallback.image = found
          report(fallback)
        })
        .catch(function () {
          report(fallback)
        })
    }).catch(function () {
      report(fallback)
    })
  }

  function onEdit(event) {
    var data = event.clipboardData
    var custom = data && data.getData('text/plain')
    var html = data && data.getData('text/html')
    var text = custom || (event.defaultPrevented ? '' : selectedText())
    var extracted = extractFromHtml(html || '')
    var fromDom = imagesFromSelection()
    var imageUrls = extracted.urls.slice()
    fromDom.urls.forEach(function (url) {
      if (imageUrls.indexOf(url) === -1) imageUrls.push(url)
    })
    var image = extracted.image
    if (!image && fromDom.dataUrl) image = { mime: fromDom.mime, dataUrl: fromDom.dataUrl }
    var file = fileFromClipboard(data)
    var payload = { text: text, image: image, imageUrls: imageUrls }
    if (file) {
      fileToDataUrl(file, function (dataUrl) {
        if (dataUrl) payload.image = { mime: file.type || 'image/png', dataUrl: dataUrl }
        report(payload)
      })
      return
    }
    if (!payload.image && !String(text || '').trim() && lastContextImg) {
      readClipboardImageApi(payload)
      return
    }
    report(payload)
  }

  document.addEventListener('__tbx_clipboard_write', function (event) {
    var detail = event.detail
    if (typeof detail === 'string') {
      report({ text: detail })
      return
    }
    if (detail && typeof detail === 'object') report(detail)
  })

  document.addEventListener('copy', onEdit)
  document.addEventListener('cut', onEdit)
})()
