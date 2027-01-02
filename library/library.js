'use strict'
const $ = id => document.getElementById(id)
const dialog = $('details')
const query = $('query')
const order = $('order')
const video = $('movie')
const audio = $('audio')
const storageKey = 'watchful:library:saved'
const onDisk = location.protocol === 'file:'
const libraryTitle = document.title
const assetHash = asset => '#asset=' + encodeURIComponent(asset.id)
const linkedId = () => new URLSearchParams(location.hash.slice(1)).get('asset')
const pageSize = 24
const latestCount = 7
const latestList = $('latest-list')
const grid = $('asset-grid')
const categories = ['Characters','Vehicles','Objects','Equipment','Environments','Wildlife','Animations','Textures','Materials','Effects','Audio','Artwork','Films']
const saved = new Set()
let savedOnly = false
let category = ''
let limit = pageSize
let active

try {
  const previous = JSON.parse(localStorage.getItem(storageKey) || '[]')
  for (const asset of models) if (previous.includes(asset.id)) saved.add(asset.id)
} catch { /* Some browsers restrict storage on local pages. */ }

function el(tag, text, style) {
  const element = document.createElement(tag)
  if (text !== undefined) element.textContent = text
  if (style) element.className = style
  return element
}
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  const use = document.createElementNS(ns, 'use')
  use.setAttribute('href', '#'+name)
  svg.setAttribute('aria-hidden','true')
  svg.append(use)
  return svg
}
function size(bytes) {
  const units = ['B','KB','MB','GB']
  let i = 0
  while (bytes >= 1000 && i < units.length-1) { bytes /= 1000; i++ }
  return bytes.toFixed(i && bytes < 100 ? 1 : 0) + ' ' + units[i]
}
function plain(text) { return text.toLowerCase().replace(/[_·./-]+/g,' ').trim() }
function match(full, term) { return plain(term).split(/\s+/).every(word => full.includes(word)) }
function fileText(file) { return plain(file.label + ' ' + file.name + ' ' + file.ext) }

const featured = [
  'Imani','Equipment/Wyrm helmet','Environments/The Celestial Gate','Wildlife/Sun fox',
  'Objects/Flowering cherry','Materials/Onyx materials','Animations/Cael animations','Audio/Mirrorwater',
  'Textures/Mural · Mosaic','Effects/Briar Ward','Artwork/World atlas','Films/Dream and Time · 4K',
  'Equipment/Seven-string lyre','Environments/The Watchful world','Objects/Wharf tug','Sable'
]
for (const asset of models) {
  const rank = featured.indexOf(asset.id)
  asset.rank = rank === -1 ? featured.length : rank
  asset.bytes = asset.files.reduce((sum,f) => sum+f.bytes,0)
  asset.text = plain([asset.name,asset.category,asset.parent,asset.description,asset.keywords,
    ...(asset.clips || []),...asset.files.map(fileText)].join(' '))
}
const sorters = {
  featured: (a,b) => a.rank-b.rank,
  name: (a,b) => a.name.localeCompare(b.name),
  files: (a,b) => b.files.length-a.files.length,
  size: (a,b) => a.bytes-b.bytes
}

function setPin(button, asset) {
  const on = saved.has(asset.id)
  button.setAttribute('aria-pressed', on)
  button.title = on ? 'Remove ' + asset.name + ' from saved assets' : 'Save ' + asset.name
  button.setAttribute('aria-label', button.title)
}
function createCard(asset) {
  const card = $('card').content.firstElementChild.cloneNode(true)
  const pin = card.querySelector('.pin')
  const inspect = card.querySelector('.inspect')
  if (asset.studio) card.classList.add('studio')
  const first=previews[asset.id]?.[0]
  card.querySelector('img').src = first && !isMovie(first) ? first : asset.views[0]
  const action=card.querySelector('.action')
  if (isMovie(first) || asset.category==='Films') {
    action.replaceChildren(icon('play'))
    action.title='Preview video'
  } else if (glbs(asset).length || packModels[asset.id]) {
    action.replaceChildren(icon('box'))
    action.title='3D preview available'
  }
  const title = card.querySelector('.title')
  title.textContent = asset.name
  if (asset.name.length > 16) title.classList.add('long')
  const formats = [...new Set(asset.files.map(f=>f.ext))]
  const meta = asset.category === 'Animations' ? asset.stats.Clips+' clips' :
    asset.category === 'Materials' && asset.swatches ? asset.swatches.length+' swatches' :
    formats.length > 2 ? asset.files.length+' files' : formats.join(' / ')
  card.querySelector('.meta').textContent = asset.category + ' · ' + meta
  inspect.setAttribute('aria-label','Preview and download '+asset.name+' · '+asset.category)
  inspect.href = assetHash(asset)
  inspect.onclick = event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    openAsset(asset)
  }
  setPin(pin,asset)
  pin.onclick = () => {
    const index = Array.from(grid.children).indexOf(card)
    if (saved.has(asset.id)) saved.delete(asset.id)
    else saved.add(asset.id)
    try { localStorage.setItem(storageKey,JSON.stringify([...saved])) } catch { /* Session only. */ }
    setPin(pin,asset)
    $('saved-count').textContent = saved.size
    if (savedOnly) {
      render()
      const visible = grid.children
      const next = visible[Math.min(index, visible.length-1)]
      const target = next ? next.querySelector('.pin') : $('saved')
      target.focus({preventScroll:true})
    }
  }
  return card
}

function choose(value) {
  category = value
  const vehicles = value==='Vehicles' && !savedOnly && !query.value.trim()
  if (vehicles && location.hash!=='#vehicles') history.replaceState(history.state,'','#vehicles')
  else if (!vehicles && location.hash==='#vehicles') history.replaceState(history.state,'',location.pathname+location.search)
  limit = pageSize
  render()
}
const setBundle = window.publicBundle
if (!onDisk) setBundle($('everything'),models,'Download entire library free')
$('category').add(new Option('All categories',''))
for (const name of categories) {
  const count = models.filter(m=>m.category===name).length
  if (!count) continue
  const button = el('button',name)
  button.title = count+' entries'
  button.onclick = () => choose(category === name ? '' : name)
  $('categories').append(button)
  $('category').add(new Option(name+' ('+count+')',name))
}
$('category').onchange = event=>choose(event.target.value)
function updateLatestControls() {
  const end = latestList.scrollWidth - latestList.clientWidth
  $('latest-controls').hidden = end <= 1
  $('latest-prev').disabled = latestList.scrollLeft <= 1
  $('latest-next').disabled = latestList.scrollLeft >= end - 1
}
function scrollLatest(direction) {
  const cards = latestList.children
  if (cards.length < 2) return
  const step = cards[1].offsetLeft - cards[0].offsetLeft
  const visible = Math.max(1, Math.floor(latestList.clientWidth / step))
  latestList.scrollBy({left:direction * step * visible,
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'})
}
$('latest-prev').onclick = () => scrollLatest(-1)
$('latest-next').onclick = () => scrollLatest(1)
latestList.addEventListener('scroll',updateLatestControls,{passive:true})
new ResizeObserver(updateLatestControls).observe(latestList)
function render(append=false) {
  // The publisher puts each new release first. Keep its order for Newest first.
  const result = models.filter(m => (!savedOnly || saved.has(m.id)) &&
    (!category || m.category===category) && match(m.text,query.value))
  if (order.value !== 'newest') result.sort(sorters[order.value])
  $('all').setAttribute('aria-pressed',!savedOnly)
  $('saved').setAttribute('aria-pressed',savedOnly)
  $('total').textContent = models.length
  $('saved-count').textContent = saved.size
  $('category').value = category
  for (const button of $('categories').children) button.setAttribute('aria-pressed',button.textContent===category)
  const home = !savedOnly && !category && !query.value.trim() && order.value==='newest'
  const leading = home ? Math.min(latestCount,result.length) : 0
  if (!append) {
    $('latest').hidden = !leading
    $('more-title').hidden = !leading || result.length<=leading
    latestList.replaceChildren(...result.slice(0,leading).map(asset=>{
      const card=createCard(asset)
      card.querySelector('.meta').textContent=asset.category
      return card
    }))
    latestList.scrollLeft=0
    grid.replaceChildren()
    updateLatestControls()
  }
  const previous = grid.children.length
  grid.append(...result.slice(leading+previous,limit).map(createCard))
  const count = result.length
  $('more').hidden = count<=limit
  $('more').textContent = 'Show '+Math.min(pageSize, count-limit)+' more  ·  '+(count-limit)+' remaining'
  $('status').classList.toggle('sr',!count || !(query.value || category || savedOnly))
  $('status').textContent = count + (count===1 ? ' result' : ' results') + (category ? ' in '+category : '')
  $('bundle').hidden = true
  if (!onDisk && !$('status').classList.contains('sr')) {
    setBundle($('bundle'),result,savedOnly?'Download saved for free':'Download results for free')
  }
  $('empty').hidden = count>0
  if (!count) {
    const noPins = savedOnly && !saved.size
    const request = $('request-missing')
    request.hidden = noPins
    if (!noPins) {
      const term = query.value.trim()
      request.href = $('request-asset').href + (term ? '#q=' + encodeURIComponent(term) : '')
    }
    $('empty').querySelector('h2').textContent = noPins ? 'No saved assets yet' : 'No matching assets'
    $('empty').querySelector('p').textContent = noPins ?
      'Use the bookmark on an asset to save it in this browser.' : 'Try another name or clear your filters.'
  }
  if (append) grid.children[previous]?.querySelector('.inspect').focus({preventScroll:true})
}
$('more').onclick = () => { limit += pageSize; render(true) }
$('all').onclick = () => { savedOnly=false; query.value=''; choose('') }
$('saved').onclick = () => { savedOnly=true; query.value=''; choose('') }
$('reset').onclick = () => { $('all').click(); query.focus({preventScroll:true}) }
query.oninput = order.onchange = () => choose(category)

function stop(media) {
  media.pause()
  if (media.hasAttribute('src')) {
    media.removeAttribute('src')
    media.load()
  }
}
const casts = {
  'Glacier Hammer':'Frost', Sunbreaker:'Valor', 'Rail Driver':'Vector', Shuttle:'Vesper',
  'Fire Wings':'Aurelia', 'Wind Shear':'Sable', 'Quill Throw':'Rook', 'Wyrm Claws':'Ren', 'Axis Mundi':'Idris'
}
const isMovie = url => /\.mp4$/i.test(url)
const glbs = asset => asset.files.filter(f=>f.ext==='GLB')
const characters = models.filter(m=>m.category==='Characters' && m.parent===m.name)
const areas = models.filter(m=>m.category==='Environments' && glbs(m).length)
const court = areas.filter(m=>m.description.includes('Winter Court'))
const packModels = {
  'Characters/Shared hero roster': characters.filter(m=>m.name!=='Onyx'),
  'Wildlife/Wildlife Studio': models.filter(m=>m.category==='Wildlife' && glbs(m).length),
  'Environments/The Watchful world': areas,
  'Environments/Winter Court': court,
  'Materials/Winter Court shader': court,
  'Materials/World materials': models.filter(m=>['Environments','Objects','Wildlife'].includes(m.category) && glbs(m).length)
}
function modelOptions(asset) {
  const {category,parent,id} = asset
  if (packModels[id]) return packModels[id].map(m=>({...modelOptions(m)[0],label:m.name}))
  if (category==='Animations') {
    return asset.files.slice(1).map(({label},clip)=>{
      const hero = parent==='Heroes' ? casts[label] : parent
      const rig = characters.find(m=>m.name===hero)
      const extra = parent==='Heroes' || asset.name==='Onyx powers animations' ? asset.files[0].url : null
      return {category,hero,clip,extra,url:glbs(rig)[0].url,label}
    })
  }
  return glbs(asset).map(({url,label})=>({category,url,label,hero:category==='Characters' ? parent : null,
    vehicle:category==='Vehicles' ? asset.name : null}))
}
function mediaName(url,index) {
  if (active.category==='Animations') return active.files[index+1].label
  if (!index && active.category==='Environments') return active.name
  return decodeURIComponent(url.split('/').at(-1)).replace(/\.\w+$/,'')
    .replace(/^(dev|web|tour)-/,'').replace(' - ',' · ').replaceAll('-',' ')
    .replace(/\b[a-z]/g,c=>c.toUpperCase())
}
let options, media, item, variant, mode3D, viewer, pending, queued
function cancelViewer(keepRig=false) {
  cancelAnimationFrame(queued)
  pending?.abort()
  if (!keepRig) viewer?.clear()
  $('orbit').hidden=true
  $('media-status').hidden=true
}
function statusMessage(text) {
  $('media-status').textContent=text
  $('media-status').hidden=false
}
function openModel(option) {
  if (onDisk) return statusMessage('Open Library.cmd enables 3D viewing.')
  const controller = pending = new AbortController()
  const {signal} = controller
  statusMessage('Loading 3D model…')
  queued=requestAnimationFrame(async()=>{
    try {
    viewer = await import('./viewer.js?v=11')
      signal.throwIfAborted()
      await viewer.display(option,signal)
      signal.throwIfAborted()
      $('media-status').hidden=true
      $('orbit').hidden=false
      $('still').hidden=true
      viewer.resize()
    } catch (error) {
      if (signal.aborted) return
      viewer?.clear()
      console.warn('Model preview unavailable',error)
      $('orbit').hidden=true
      $('still').hidden=false
      statusMessage('3D unavailable. Try a browser with WebGL 2.')
    }
  })
}
function updatePicker(values,selected) {
  const picker=$('view-choice')
  $('sequence').hidden=values.length<2
  if (values.length<2) return
  picker.replaceChildren(...values.map((label,i)=>new Option((i+1)+' / '+values.length+'   ·   '+label,i)))
  picker.value=selected
}
function preview(url, label, mode, sourceButton) {
  mode3D = mode==='3d'
  const animation = active.category==='Animations'
  const index = media.indexOf(url)
  if (index>=0) item=index
  if (mode3D && animation) variant=item
  cancelViewer(mode3D && animation)
  if (mode !== 'audio') stop(audio)
  if (mode !== 'film') stop(video)
  $('still').hidden = mode==='film'
  $('player').hidden = mode!=='audio'
  video.hidden = mode!=='film'
  const still = mode==='image' ? url : active.views[0]
  $('still').classList.toggle('rendered',!!active.studio && still===active.views[0])
  $('still').src = still
  $('still').alt = mode==='image' ? label : active.name
  $('full-size').hidden = mode!=='image' || !['Environments','Effects'].includes(active.category)
  $('full-size').href=still
  if (mode3D) {
    updatePicker(options.map(o=>o.label),variant)
    openModel(options[variant])
  } else if (index>=0) updatePicker(media.map(mediaName),item)
  else $('sequence').hidden=true
  for (const button of dialog.querySelectorAll('[data-preview]')) {
    const key=button.dataset.preview
    const selected=key==='3d' ? mode3D : key==='media' ? index>=0 : key===url
    button.setAttribute('aria-pressed',selected)
  }
  if (mode==='audio' || mode==='film') {
    const player = mode==='audio' ? audio : video
    if (mode==='film') {
      video.loop = index>=0
      video.preload = video.loop ? 'auto' : 'metadata'
      video.poster=active.views[0]
    }
    player.src = url
    player.setAttribute('aria-label',label)
    $('now-playing').textContent = label
    if (sourceButton || (index>=0 && !matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      player.play().catch(()=>{})
    }
  }
  if (sourceButton && matchMedia('(max-width:740px)').matches) dialog.scrollTop=0
}
function choosePreview(i,button) {
  if (mode3D) {
    variant=i
    if (active.category==='Animations') item=i
    preview('3d',active.name,'3d',button)
  } else {
    const url=media[i]
    preview(url,mediaName(url,i),isMovie(url)?'film':'image',button)
  }
}
$('view-choice').onchange=e=>choosePreview(+e.target.value,e.target)
for (const [id,step] of [['previous-view',-1],['next-view',1]]) {
  $(id).onclick=()=>{
    const select=$('view-choice')
    choosePreview((select.selectedIndex+step+select.length)%select.length,$(id))
  }
}
video.onerror=()=>{
  if (video.hasAttribute('src') && !video.hidden) statusMessage('Video unavailable. Choose another preview.')
}
function setViews(asset) {
  const angles=$('angles')
  options=modelOptions(asset)
  media=previews[asset.id] || []
  variant=item=0
  if (asset.category==='Animations' && query.value) {
    const matched=asset.files.slice(1).findIndex(f=>match(fileText(f),query.value))
    if (matched>=0 && media[matched]) item=matched
  }
  const vehicle=asset.category==='Vehicles'
  const names=vehicle ? ['Studio','Rear'] : asset.studio ? ['Still','In context'] : asset.character ? ['Portrait','Full','Back'] :
    asset.category==='Environments' ? ['Original'] : ['Image','In game']
  angles.replaceChildren()
  if (options.length) {
    const button=previewButton('3d',vehicle?'3D + colors':'3D','3d')
    button.title=vehicle?'Rotate in 3D and customize colors':'Rotate in 3D'
    button.setAttribute('aria-label',button.title)
    angles.append(button)
  }
  if (media.length) {
    const label=vehicle?'Video':asset.category==='Environments' ? 'Area' : asset.category==='Animations' ? 'Video' : 'Effects'
    const button=el('button',label)
    button.dataset.preview='media'
    button.onclick=()=>{mode3D=false;choosePreview(item,button)}
    angles.append(button)
  }
  angles.append(...asset.views.map((v,i)=>previewButton(v,names[i]||'View '+(i+1),'image')))
  if (asset.film) angles.append(previewButton(asset.film,'Film','film'))
  angles.hidden=angles.children.length<2
}
function previewButton(file, label, mode, compact) {
  const button = el('button')
  button.dataset.preview = file
  button.title = (mode==='image'?'View ':'Play ')+label
  button.setAttribute('aria-label',button.title)
  if (compact) button.append(icon(mode==='image'?'grid':'play'))
  else button.textContent = label
  button.onclick = () => preview(file,label,mode,button)
  return button
}
function fileRow(file,index) {
  const wrapper = el('div',undefined,'source-row')
  wrapper.dataset.text = fileText(file)
  if (file.scanned===false) {
    wrapper.append(el('div',file.label+' · Download on hold','held-file'))
    return wrapper
  }
  const link = el('a',undefined,'file')
  link.href = file.url + (onDisk?'':'?download')
  if (onDisk) {
    link.target = '_blank'
    link.rel = 'noopener'
  }
  link.download = file.name
  link.title = file.name
  link.setAttribute('aria-label','Download '+file.name+' for free')
  const label = el('span',file.label,'file-label')
  label.append(el('small',file.ext))
  link.append(label,el('span',size(file.bytes),'size'),icon('down'))
  const mode = ['WAV','MP3'].includes(file.ext) ? 'audio' :
    ['PNG','JPG','WEBP','GIF','SVG'].includes(file.ext) ? 'image' : file.ext==='MP4' ? 'film' : null
  if (mode) wrapper.append(previewButton(file.url,file.label,mode,true))
  if (active.category==='Animations' && index && media[index-1]) {
    wrapper.append(previewButton(media[index-1],file.label,'film',true))
  }
  wrapper.append(link)
  return wrapper
}
function filterFiles() {
  const rows = Array.from($('downloads').children)
  for (const row of rows) row.hidden = !match(row.dataset.text,$('file-filter').value)
  $('no-files').hidden = rows.some(row=>!row.hidden)
}
$('file-filter').oninput = filterFiles
function openAsset(asset) {
  // A related asset replaces the current dialog. Back still returns to the grid.
  if (dialog.open) history.replaceState(history.state, '', assetHash(asset))
  else history.pushState({fromLibrary:true}, '', assetHash(asset))
  showDetails(asset)
}

let copyTimer
function resetCopy() {
  clearTimeout(copyTimer)
  $('copy-label').textContent='Copy link'
  $('asset-link').hidden=true
}
$('copy-asset').onclick=async()=>{
  const asset=active
  const url='https://thewatchfulgame.com/library/'+assetHash(asset)
  resetCopy()
  try {
    await navigator.clipboard.writeText(url)
    if (!dialog.open || active!==asset) return
    $('copy-label').textContent='Copied!'
    copyTimer=setTimeout(resetCopy,2200)
  } catch {
    if (!dialog.open || active!==asset) return
    const field=$('asset-link')
    field.value=url
    field.hidden=false
    field.focus()
    field.select()
  }
}

function showDetails(asset) {
  active=asset
  resetCopy()
  document.title=asset.name+' · '+libraryTitle
  stop(video)
  stop(audio)
  $('model-name').textContent = asset.name
  $('type').textContent = asset.category
  $('description').textContent = asset.description
  const stats = asset.stats || {Files:asset.files.length, 'Total size':size(asset.bytes)}
  $('stats').replaceChildren(...Object.entries(stats).map(([key,value])=>{
    const pair=el('div')
    pair.append(el('dt',key),el('dd',value))
    return pair
  }))
  setViews(asset)
  $('files-title').textContent = asset.category==='Vehicles' ? 'Download original' :
    asset.files.length===1 ? 'Download free' : 'Free downloads · '+asset.files.length
  $('downloads').replaceChildren(...asset.files.map(fileRow))
  window.showScanStatus?.(asset)
  $('file-filter').value=''
  $('file-filter').hidden=asset.files.length<7
  $('no-files').hidden=true
  const list = asset.clips || asset.swatches
  const details=dialog.querySelector('details')
  details.hidden = !list
  details.open = false
  $('list-title').textContent = asset.clips ? 'Included animations' : 'Material names'
  $('animations').replaceChildren(...(list||[]).map(name=>el('li',name.replaceAll('_',' '))))
  $('related').replaceChildren()
  if (asset.parent) {
    const related=models.filter(m=>m.id!==asset.id && m.parent===asset.parent && m.category!==asset.category &&
      (asset.parent==='Meridian Hall and Circuit'||['Characters','Materials','Animations','Equipment'].includes(m.category)))
    if (related.length) $('related').append(el('h3','Related assets'))
    for (const target of related) {
      const next=el('button',target.name+' ↗')
      next.onclick=()=>openAsset(target)
      $('related').append(next)
    }
  }
  if (asset.category==='Vehicles' && options.length && !onDisk) preview('3d',asset.name,'3d')
  else if (asset.audio) preview(asset.audio,asset.files.find(f=>f.url===asset.audio)?.label||asset.name,'audio')
  else if (media[item]) {
    mode3D=false
    choosePreview(item)
  }
  else if (asset.studio && options.length && !onDisk) preview('3d',asset.name,'3d')
  else preview(asset.views[0],asset.name,'image')
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop=0
  dialog.querySelector('.info').scrollTop=0
  $('close').focus({preventScroll:true})
}

const menu = $('menu')
menu.onclick = () => menu.setAttribute('aria-expanded',menu.getAttribute('aria-expanded')!=='true')
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && menu.getAttribute('aria-expanded')==='true') {
    menu.setAttribute('aria-expanded',false)
    menu.focus()
  }
})
document.addEventListener('click',event=>{
  if (!menu.contains(event.target)) menu.setAttribute('aria-expanded',false)
})
const smallScreen = matchMedia('(max-width: 420px)')
function updateHint() {
  query.placeholder = smallScreen.matches ? 'Search library' : 'Search assets and files'
}
smallScreen.addEventListener('change',updateHint)
updateHint()
$('close').onclick=()=>dialog.close()
dialog.addEventListener('click',event=>{ if(event.target===dialog)dialog.close() })
dialog.addEventListener('close',()=>{
  if (dialog.open) return
  document.title=libraryTitle
  resetCopy()
  // A pasted link may have come from another site. Keep those visitors here.
  if (linkedId()===active?.id) {
    if (history.state?.fromLibrary) history.back()
    else history.replaceState(history.state,'',location.pathname+location.search)
  }
  cancelViewer()
  stop(video)
  stop(audio)
  $('still').removeAttribute('src')
})
dialog.querySelector('details').ontoggle=event=>{
  if(event.target.open)event.target.scrollIntoView({block:'nearest'})
}

// Support stays separate from every file link, including the complete library.
const support = $('support')
const gift = $('gift')
const custom = $('custom-value')
const address = gift.elements.business.value
$('zelle-address').textContent = address
function updateGift() {
  const value = gift.elements.choice.value
  const other = value === 'custom'
  $('custom-gift').hidden = custom.disabled = !other
  const raw = other ? custom.value.trim().replace(',','.') : value
  const valid = /^\d+(?:\.\d{1,2})?$/.test(raw) && Number(raw)>0
  custom.setCustomValidity(other && !valid ? 'Enter a positive amount with up to two decimal places.' : '')
  gift.elements.amount.disabled = !valid
  gift.elements.amount.value = valid ? Number(raw).toFixed(2) : ''
  $('paypal').textContent = valid ? 'Continue to PayPal · $'+gift.elements.amount.value : 'Continue to PayPal'
}
gift.addEventListener('formdata',event=>event.formData.delete('choice'))
gift.addEventListener('change',event=>{
  updateGift()
  if (event.target.value==='custom') custom.focus()
})
custom.addEventListener('input',updateGift)
gift.addEventListener('submit',event=>{
  updateGift()
  if (!gift.reportValidity() || gift.elements.amount.disabled) event.preventDefault()
})
for (const button of document.querySelectorAll('.support-link')) {
  button.onclick = () => {
    if (dialog.open) { audio.pause(); video.pause() }
    gift.reset()
    updateGift()
    $('zelle').open=false
    $('copy-result').textContent=''
    $('return-library').textContent=dialog.open?'Back to free downloads':'Keep browsing'
    support.showModal()
    support.scrollTop=0
  }
}
$('return-library').onclick = $('close-support').onclick = () => support.close()
support.addEventListener('click',event=>{ if (event.target===support) support.close() })
support.addEventListener('close',()=>{
  if (!dialog.open && document.activeElement === document.body && menu.offsetWidth) menu.focus()
})
$('copy-zelle').onclick=async()=>{
  try {
    await navigator.clipboard.writeText(address)
    $('copy-result').textContent='Address copied.'
  } catch {
    const range=document.createRange()
    range.selectNodeContents($('zelle-address'))
    const selection=window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    $('copy-result').textContent='Address selected. Use Copy to save it.'
  }
}
render()
function openLinkedAsset() {
  if (location.hash==='#support') {
    history.replaceState(history.state,'',location.pathname+location.search)
    if (!support.open) document.querySelector('.support-link').click()
    return
  }
  if (location.hash==='#vehicles') {
    if (dialog.open) dialog.close()
    if (category!=='Vehicles' || savedOnly || query.value) {
      savedOnly=false
      query.value=''
      choose('Vehicles')
    }
    return
  }
  const id=linkedId()
  const target=models.find(m=>m.id===id)
  if (target) {
    if (!dialog.open || active!==target) showDetails(target)
  } else if (dialog.open) dialog.close()
}
addEventListener('popstate',openLinkedAsset)
addEventListener('hashchange',openLinkedAsset)
openLinkedAsset()
