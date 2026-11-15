;(function () {
  if (window.__tbxClipboardMain) return
  window.__tbxClipboardMain = true

  var EVENT = '__tbx_clipboard_write'

  function emit(detail) {
    try {
      if (typeof detail === 'string') {
        if (!detail.trim()) return
        document.dispatchEvent(new CustomEvent(EVENT, { detail: detail }))
        return
      }
      if (!detail || typeof detail !== 'object') return
      var text = typeof detail.text === 'string' ? detail.text : ''
      var image = detail.image
      if (!text.trim() && !(image && image.dataUrl)) return
      document.dispatchEvent(new CustomEvent(EVENT, { detail: detail }))
    } catch (error) {
      /* ignore */
    }
  }

  function selectionText() {
    var active = document.activeElement
    if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT') && active.type !== 'password') {
      var s = active.selectionStart
      var e = active.selectionEnd
      if (s != null && e != null && e > s) return active.value.slice(s, e)
    }
    var sel = window.getSelection()
    return sel ? sel.toString() : ''
  }

  function blobToDataUrl(blob, done) {
    try {
      var reader = new FileReader()
      reader.onload = function () {
        done(typeof reader.result === 'string' ? reader.result : '')
      }
      reader.onerror = function () {
        done('')
      }
      reader.readAsDataURL(blob)
    } catch (error) {
      done('')
    }
  }

  try {
    var clip = navigator.clipboard
    if (clip && typeof clip.writeText === 'function') {
      var writeText = clip.writeText.bind(clip)
      clip.writeText = function (text) {
        emit(String(text))
        var result = writeText(text)
        Promise.resolve(result).then(function () { emit(String(text)) }, function () {})
        return result
      }
    }
    if (clip && typeof clip.write === 'function') {
      var write = clip.write.bind(clip)
      clip.write = function (items) {
        var result = write(items)
        Promise.resolve(result).then(function () {
          try {
            Array.prototype.forEach.call(items || [], function (item) {
              if (!item || !item.types) return
              if (item.types.indexOf('text/plain') !== -1) {
                item.getType('text/plain').then(function (blob) { return blob.text() }).then(emit)
              }
              var imageType = null
              for (var i = 0; i < item.types.length; i++) {
                if (String(item.types[i]).indexOf('image/') === 0) {
                  imageType = item.types[i]
                  break
                }
              }
              if (imageType) {
                item.getType(imageType).then(function (blob) {
                  blobToDataUrl(blob, function (dataUrl) {
                    if (dataUrl) emit({ image: { mime: blob.type || imageType, dataUrl: dataUrl } })
                  })
                })
              }
            })
          } catch (error) {
            /* ignore */
          }
        }, function () {})
        return result
      }
    }
  } catch (error) {
    /* clipboard not patchable */
  }

  try {
    var exec = document.execCommand
    document.execCommand = function (command) {
      var text = ''
      if (typeof command === 'string' && (command.toLowerCase() === 'copy' || command.toLowerCase() === 'cut')) {
        text = selectionText()
      }
      var ok = exec.apply(document, arguments)
      if (ok && text) emit(text)
      return ok
    }
  } catch (error) {
    /* ignore */
  }
})()
