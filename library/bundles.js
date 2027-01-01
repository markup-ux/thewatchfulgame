/* Production only. Load before library.js on the static /library/ page. */
(() => {
  'use strict'
  const scope = '/library/'
  const script = location.origin+scope+'bundle-worker.js'
  const links = new Set()
  let workers, target
  try { workers = navigator.serviceWorker } catch { /* Storage access may be disabled. */ }
  let available = window.isSecureContext && workers && window.ReadableStream &&
    window.AbortController && DataView.prototype.setBigUint64 &&
    'download' in HTMLAnchorElement.prototype && location.pathname.startsWith(scope)

  function disable() {
    available = false
    for (const link of links) link.hidden = true
    return false
  }
  async function start() {
    await workers.register(script,{scope})
    if (workers.controller?.scriptURL === script) return true
    return new Promise(resolve => {
      const finish = () => {
        clearTimeout(timer)
        workers.removeEventListener('controllerchange',check)
        resolve(workers.controller?.scriptURL === script || disable())
      }
      const check = () => { if (workers.controller?.scriptURL === script) finish() }
      const timer = setTimeout(finish,15000)
      workers.addEventListener('controllerchange',check)
      check()
    })
  }
  const ready = available && start().catch(disable)

  function submit(files) {
    // A native navigation lets the browser save a streaming attachment without
    // allocating a Blob for the ZIP or persisting the selection in the worker.
    if (!target) {
      target = document.createElement('iframe')
      target.name = 'watchful-zip'
      target.hidden = true
      target.title = 'Asset download'
      document.body.append(target)
    }
    const form = document.createElement('form')
    form.hidden = true
    form.action = scope+'collection.zip'
    form.method = 'post'
    form.target = target.name
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = 'files'
    input.value = JSON.stringify(files)
    form.append(input)
    document.body.append(form)
    try { form.submit() } finally { form.remove() }
  }

  function humanSize(bytes) {
    const units = ['B','KB','MB','GB','TB']
    let i = 0
    while (bytes>=1000 && i<units.length-1) {bytes/=1000; i++}
    return bytes.toFixed(i && bytes<100 ? 1 : 0)+' '+units[i]
  }

  window.publicBundle = function (link,entries,label) {
    link.hidden = true
    if (!available || !entries.length) return
    const unique = new Map()
    let total = 0
    for (const entry of entries) {
      for (const file of entry.files) {
        if (file.scanned!==true) return
        const {zipPath,bytes,crc32} = file
        if (!zipPath || !Number.isSafeInteger(bytes) || bytes < 0 ||
            !Number.isInteger(crc32) || crc32 < 0 || crc32 > 0xffffffff) return
        if (unique.has(zipPath)) continue
        const url = file.url.replace(/\?download(?:=1)?$/,'')
        unique.set(zipPath,{url,bytes,crc32,zipPath})
        total += bytes
      }
    }
    if (!unique.size) return
    links.add(link)
    const caption = link.querySelector('span') || link
    caption.textContent = label+' · '+humanSize(total)+' ZIP'
    link.title = 'Originals scanned with Microsoft Defender. Your browser builds the ZIP.'
    link.hidden = false
    link.removeAttribute('download')
    link.setAttribute('href','#')
    link.setAttribute('role','button')
    link.onkeydown = event => {
      if (event.key === ' ') {
        event.preventDefault()
        link.click()
      }
    }
    link.onclick = async event => {
      event.preventDefault()
      if (link.hasAttribute('aria-busy')) return
      link.setAttribute('aria-busy','true')
      try {
        if (await ready && workers.controller?.scriptURL === script) submit([...unique.values()])
        else disable()
      } finally { link.removeAttribute('aria-busy') }
    }
  }
})()
