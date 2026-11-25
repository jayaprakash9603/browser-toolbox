'use strict'
;(function () {
  var root = document.getElementById('app')
  var status = document.getElementById('status')
  var form = document.getElementById('reset-form')
  var mode = root.getAttribute('data-mode')
  var api = root.getAttribute('data-api')
  var minLength = Number(root.getAttribute('data-min-length') || '10')
  var token = new URLSearchParams(window.location.hash.slice(1)).get('token') || ''
  if (window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname)
  }

  function say(text, tone) {
    status.textContent = text
    status.setAttribute('data-tone', tone || 'info')
  }

  function post(path, body) {
    return fetch(api + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    }).then(function (response) {
      if (response.status === 204) return { ok: true, data: null }
      return response
        .json()
        .catch(function () {
          return null
        })
        .then(function (data) {
          return { ok: response.ok, data: data }
        })
    })
  }

  function detail(result, fallback) {
    return (result.data && result.data.detail) || fallback
  }

  function offline() {
    say('Could not reach the server. Check your connection and try again.', 'error')
  }

  if (!token) {
    say('This link is incomplete. Open the newest link from your email.', 'error')
    return
  }

  if (mode === 'verify') {
    say('Confirming your email…')
    post('/email/verify', { token: token })
      .then(function (result) {
        if (result.ok) say('Your email address is confirmed. You can return to the extension.', 'success')
        else say(detail(result, 'This link is not valid.'), 'error')
      })
      .catch(offline)
    return
  }

  say('Checking your link…')
  post('/password/reset/validate', { token: token })
    .then(function (result) {
      if (!result.ok) {
        say(detail(result, 'This link is not valid.'), 'error')
        return
      }
      say('Choose a new password for ' + result.data.email + '.')
      form.hidden = false
      form.elements.password.focus()
    })
    .catch(offline)

  form.addEventListener('submit', function (event) {
    event.preventDefault()
    var password = form.elements.password.value
    var confirm = form.elements.confirm.value
    if (password.length < minLength) {
      say('Use at least ' + minLength + ' characters.', 'error')
      return
    }
    if (password !== confirm) {
      say('The two passwords do not match.', 'error')
      return
    }
    var submit = form.elements.submit
    submit.disabled = true
    post('/password/reset', {
      token: token,
      password: password,
      sign_out_everywhere: form.elements.signout.checked,
    })
      .then(function (result) {
        if (result.ok) {
          form.reset()
          form.hidden = true
          say('Your password was updated. Return to the extension and sign in.', 'success')
          return
        }
        say(detail(result, 'Could not update the password.'), 'error')
      })
      .catch(offline)
      .then(function () {
        submit.disabled = false
      })
  })
})()
