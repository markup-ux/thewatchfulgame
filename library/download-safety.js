'use strict'
window.setupFileChecks = function(models,report,reportURL) {
  const byId = id => document.getElementById(id)
  const dialog = byId('scan-dialog')
  const result = byId('scan-result')
  const match = byId('scan-match')
  const picker = byId('scan-file')
  const choice = byId('scan-choice')
  const progress = byId('scan-progress')
  const copy = byId('copy-hash')
  const main = byId('verify-library')
  const current = byId('verify-asset')
  const available = report?.version===1 && report.files && Array.isArray(report.held) &&
    Number.isFinite(Date.parse(report.completed)) && Date.parse(report.completed)<=Date.now()+300000
  const held = new Set(available ? report.held : [])
  const all = new Map(), clear = new Map()
  for (const model of models) {
    for (const file of model.files) {
      all.set(file.sha256, file)
      const record = available && report.files[file.sha256]
      file.scanned = Array.isArray(record) && record[0]===file.bytes && !held.has(file.sha256)
      if (file.scanned) clear.set(file.sha256,file)
    }
  }
  const complete = files => files.every(f=>f.scanned)
  let worker, selected, timer
  function reset() {
    worker?.terminate()
    worker = null
    picker.value = ''
    progress.hidden = true
    match.textContent = ''
    delete match.dataset.state
    clearTimeout(timer)
    copy.textContent = 'Copy hash'
  }
  function select() {
    reset()
    selected = choice.selectedIndex>=0 ? all.get(choice.value) : null
    byId('scan-digest').textContent = selected?.sha256 || ''
    byId('scan-description').textContent = selected ?
      'Choose your copy of this original to compare checksums. Your file stays on this device.' :
      'Choose a downloaded original to compare its SHA-256 checksum with the scanned files. Your file stays on this device.'
  }
  function open(asset) {
    const files = asset ? asset.files : [...all.values()]
    const list = files.filter(f=>f.scanned)
    const ok = complete(files)
    const count = list.length.toLocaleString()
    result.textContent = !available ? 'Scan report unavailable' : ok ?
      'No threats found in '+count+(list.length===1?' file':' files') :
      count+' of '+files.length.toLocaleString()+' files cleared for download'
    dialog.classList.toggle('scan-hold', !ok)
    byId('scan-when').textContent = available ? 'Microsoft Defender · '+new Date(report.completed).toLocaleString(undefined,
      {dateStyle:'medium',timeStyle:'short'}) : 'Downloads are on hold. Reload the page to try again.'
    byId('scan-engine').textContent = available ? 'Engine '+report.engine+' · Definitions '+report.definitions : ''
    byId('scan-report').href = reportURL
    byId('scan-report').hidden = !available
    byId('scan-record').hidden = !asset || !list.length
    byId('scan-picker').hidden = !list.length
    choice.replaceChildren(...(asset ? list.map(f=>new Option(f.name,f.sha256)) : []))
    choice.disabled = list.length<=1
    select()
    dialog.showModal()
    dialog.scrollTop = 0
  }
  function finish(text,state) {
    worker?.terminate()
    worker = null
    progress.hidden = true
    match.dataset.state = state
    match.textContent = text
  }
  picker.onchange = () => {
    const file = picker.files[0]
    if (!file) return
    reset()
    const failed = () => finish('Could not read this file. Try again or compare the SHA-256 checksum manually.','error')
    try {
      worker = new Worker('verify-file.js?v=6')
      progress.value = 0
      progress.hidden = false
      match.textContent = 'Checking '+file.name+'…'
      worker.onmessage = ({data}) => {
        if (data.error) return failed()
        if (data.loaded!==undefined) {
          progress.value = data.loaded/file.size*100
          return
        }
        const found = clear.get(data.hash)
        if (found && (!selected || selected.sha256===data.hash)) {
          finish('Exact match · '+(selected||found).name+' matches the scanned original.','ok')
        } else if (found) {
          finish('Different file. This copy matches '+found.name+' instead. Check the selected original.','error')
        } else {
          finish('No match. Do not open this copy. Download the original again or check the extracted files if this is a collection ZIP.','error')
        }
      }
      worker.onerror = failed
      worker.postMessage(file)
    } catch { failed() }
  }
  choice.onchange = select
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(selected.sha256)
      copy.textContent = 'Copied'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(byId('scan-digest'))
      getSelection().removeAllRanges()
      getSelection().addRange(range)
      copy.textContent = 'Hash selected'
    }
    clearTimeout(timer)
    timer = setTimeout(()=>copy.textContent='Copy hash',2000)
  }
  byId('scan-close').onclick = () => dialog.close()
  dialog.addEventListener('click',e=>{ if(e.target===dialog) dialog.close() })
  dialog.addEventListener('close',reset)
  main.hidden = false
  main.classList.toggle('scan-hold',!complete([...all.values()]))
  if (main.classList.contains('scan-hold')) {
    main.querySelector('span').textContent = available ? 'Some files on hold' : 'Downloads on hold'
    main.querySelector('b').textContent = 'Scan details'
  }
  main.onclick = () => open(null)
  window.showScanStatus = asset => {
    const ok = complete(asset.files)
    current.hidden = false
    current.classList.toggle('scan-hold',!ok)
    current.querySelector('span').textContent = ok ? 'No threats found' : 'Downloads on hold'
    current.querySelector('b').textContent = ok ? 'Verify' : 'Scan details'
    current.onclick = () => open(asset)
  }
}
