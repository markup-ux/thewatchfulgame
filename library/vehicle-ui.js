'use strict'

// The original download remains a normal file link. The two custom downloads
// use the bytes already fetched by the viewer and the current paint draft.
window.vehicleUI = (() => {
  const byId = id => document.getElementById(id)
  const dialog = byId('details')
  const tools = byId('vehicle-tools')
  const palette = byId('vehicle-palette')
  const downloads = byId('vehicle-export')
  const status = byId('vehicle-notice')
  const ids = new Map(Object.entries(window.VehicleExport?.names || {}).map(([id,name])=>[name,id]))
  let editor, session

  function paintChanged(colors) {
    if (!session) return
    session.colors = colors
    status.textContent = ''
    for (const chip of palette.children) {
      chip.style.backgroundColor = colors[chip.dataset.key] || chip.dataset.original
    }
    session.invalidate()
  }

  function endEditing() {
    dialog.classList.remove('vehicle-editing')
    tools.append(downloads)
    if (!session) return
    session.angle('front')
    dialog.scrollTop = session.scroll
    dialog.querySelector('.info').scrollTop = session.infoScroll
  }

  byId('vehicle-customize').onclick = () => {
    if (!session || editor.isOpen) return
    session.scroll = dialog.scrollTop
    session.infoScroll = dialog.querySelector('.info').scrollTop
    byId('finishEditor').append(downloads)
    dialog.classList.add('vehicle-editing')
    dialog.scrollTop = 0
    editor.open()
  }
  dialog.addEventListener('cancel', event => {
    if (!editor?.isOpen) return
    event.preventDefault()
    editor.close()
  })

  function download(ext) {
    if (!session) return
    const hex = byId('feHex')
    if (editor.isOpen && hex.getAttribute('aria-invalid') === 'true') {
      hex.focus()
      return
    }
    try {
      const {source,id,name,colors,THREE} = session
      const result = VehicleExport.create({source,id,name,colors,THREE,withZip:ext==='zip'})
      const type = ext==='zip' ? 'application/zip' : 'model/gltf-binary'
      const url = URL.createObjectURL(new Blob([result[ext]],{type}))
      const link = document.createElement('a')
      link.download = result.filename+'.'+ext
      link.href = url
      link.hidden = true
      downloads.append(link)
      link.click()
      link.remove()
      // Leave long enough for mobile browsers to consume the blob.
      setTimeout(()=>URL.revokeObjectURL(url),60000)
      status.textContent = 'Download started for '+link.download
    } catch (error) {
      console.warn('Custom vehicle download failed',error)
      status.textContent = 'Couldn’t prepare the custom file. Try again or download the original.'
    }
  }
  byId('vehicle-glb').onclick = () => download('glb')
  byId('vehicle-zip').onclick = () => download('zip')

  function mount({name,source,THREE,model,dimensions,center,view,invalidate,resetView}) {
    const id = ids.get(name)
    if (!id || !window.createVehiclePaint || !window.createFinishEditor || !window.VehicleExport) return
    const root = model.children[0]
    const painter = createVehiclePaint(root,id)
    if (!painter.parts.length) return
    const canopy = root.getObjectByName('Canopy')
    const {driverPelvis,canopyAngleZ,canopyHinge,canopyRise,doorSwing,openSeat} = root.userData
    const side = driverPelvis?.[2]>0 ? 1 : -1
    const door = root.getObjectByName(side>0?'Door_R':'Door_L')
    const home = center.clone()
    let cabin = false

    function angle(key,refresh=true) {
      cabin = key==='cabin'
      if (canopy) {
        canopy.position.y = canopyHinge[1]+(cabin?canopyRise:0)
        canopy.rotation.z = cabin?canopyAngleZ:0
      }
      if (door) door.rotation.y = cabin?side*doorSwing:0
      center.copy(home)
      if (cabin) {
        center.fromArray(driverPelvis)
        center.x += openSeat ? .22 : .17
        center.y += openSeat ? .14 : .31
        view.set(openSeat ? -.48 : -.22,door ? .25 : .94,side)
      } else if (key==='rear') view.set(-1,.32,-.67)
      else if (key==='side') view.set(0,.16,-1)
      // Start on the same flank as each Meridian vehicle's rendered card.
      else if (id==='selene') view.set(1,.28,.86)
      else if (id==='auric') view.set(.69,.14,1)
      else view.set(.86,.35,-1)
      view.normalize()
      if (refresh) resetView()
    }

    function distance(aspect) {
      // Fit the horizontal footprint and leave room for controls above
      // and below the car on a wide, short phone screen.
      const {x,y,z} = dimensions
      const span = cabin ? 1.92 : x*Math.abs(view.z)+z*Math.abs(view.x)
      const rise = cabin ? 1.53 : y+.29*x
      return Math.max(span/aspect,rise)*2.72+(cabin ? .26 : x*.21)
    }

    function dispose() {
      session = null
      if (editor.isOpen) editor.close()
      tools.hidden = true
      byId('feSaved').hidden = true
      palette.replaceChildren()
      status.textContent = ''
    }

    editor ??= createFinishEditor({
      target:dialog.querySelector('.split'), onView:key=>session?.angle(key),
      onChange:paintChanged, onClose:endEditing
    })
    byId('finishEditor').querySelector('[data-angle="cabin"]').textContent = openSeat ? 'Saddle' : 'Cabin'
    angle('front',false)
    session = {id,name,colors:{},painter,angle,source,THREE,invalidate}
    for (const {key,color} of painter.parts.slice(0,3)) {
      const chip = document.createElement('i')
      chip.dataset.key = key
      chip.dataset.original = color
      palette.append(chip)
    }
    // The shared editor lives as long as the page. Don't retain a closed
    // viewer's materials, geometry or original GLB between sessions.
    editor.bind({parts:painter.parts,apply:applyDraft},id,name)
    tools.hidden = false
    return {dispose,distance}
  }
  function applyDraft(colors) { session?.painter.apply(colors) }
  return {mount}
})()
