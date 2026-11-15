/**
 * Removes recorder countdown, toolbar, annotations, webcam, and region picker.
 * Plain JS — executeScript `files` only.
 */
;(function () {
  document.getElementById('toolbox-recorder-countdown')?.remove()
  document.getElementById('toolbox-recorder-region')?.remove()
  document.getElementById('toolbox-recorder-overlay')?.remove()
  document.getElementById('toolbox-recorder-webcam')?.remove()
  document.getElementById('toolbox-recorder-spotlight')?.remove()
  const w = window
  if (typeof w.__tbxRecorderPill === 'function') {
    w.__tbxRecorderPill(null)
    return
  }
  document.getElementById('toolbox-recorder-toolbar')?.remove()
  document.getElementById('toolbox-recorder-pill')?.remove()
  delete w.__tbxRecorderPill
})()
