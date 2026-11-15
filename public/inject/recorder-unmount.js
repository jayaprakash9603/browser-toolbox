/**
 * Removes recorder countdown, toolbar, annotations, webcam, and region picker.
 * Plain JS — executeScript `files` only.
 */
;(function () {
  document.getElementById('toolbox-recorder-countdown')?.remove()
  document.getElementById('toolbox-recorder-region')?.remove()
  const live = window
  if (typeof live.__tbxRecorderRegionLive === 'function') live.__tbxRecorderRegionLive(null)
  else document.getElementById('toolbox-recorder-region-live')?.remove()
  document.getElementById('toolbox-recorder-region-hole')?.remove()
  delete live.__tbxRecorderRegionLive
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
