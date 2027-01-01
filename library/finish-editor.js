// Shared by the mobile garage and the two local game editions.
// The preview is transactional. Only Save writes the vehicle's palette.
function createFinishEditor({target=document.body,onChange=()=>{},onClose=()=>{},onView=()=>{}}={}){
 const el=document.createElement('section')
 el.id='finishEditor'
 el.hidden=true
 el.setAttribute('role','dialog')
 el.setAttribute('aria-labelledby','feTitle')
 el.innerHTML=`
  <div class="feHeader">
   <h2 id="feTitle"></h2>
   <button type="button" id="feTransfer" aria-expanded="false" aria-controls="feCodes">Paint code</button>
   <button type="button" id="feCancel" title="Cancel changes" aria-label="Cancel changes"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 4L16 16M16 4L4 16" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></button>
  </div>
  <div id="fePaint">
   <div class="feAngles" role="group" aria-label="Vehicle view">
    <button type="button" data-angle="front">Front</button><button type="button" data-angle="side">Side</button>
    <button type="button" data-angle="rear">Rear</button><button type="button" data-angle="cabin">Cabin</button>
   </div>
   <div id="feParts" role="group" aria-label="Vehicle feature"></div>
   <div id="feSwatches" role="group" aria-label="Paint swatches"></div>
   <div class="feCustom">
    <label class="fePicker" title="Pick a custom color"><input id="fePicker" type="color" aria-label="Custom color"><span>Custom</span></label>
    <input type="text" id="feHex" aria-label="Hex color" spellcheck="false" autocomplete="off" autocapitalize="characters" maxlength="7" placeholder="#FFFFFF">
    <button type="button" id="feUndo">Reset part</button>
   </div>
  </div>
  <div id="feCodes" hidden>
   <label for="feCode">Take these colors to another device</label>
   <p>Copy this code or paste one for the same vehicle. Select Preview, then save to keep the colors on this device.</p>
   <textarea id="feCode" rows="4" maxlength="360" autocomplete="off" spellcheck="false" autocapitalize="none"></textarea>
   <div class="fePair"><button type="button" id="feCopy">Copy code</button><button type="button" id="feLoad">Preview</button></div>
   <button type="button" id="feBack">Back to colors</button>
  </div>
  <div id="feNotice" role="status"></div>
  <div id="feActions" class="fePair">
   <button type="button" id="feRestore">Reset all</button>
   <button type="button" id="feSave">Save colors</button>
  </div>`
 const toast=document.createElement('div')
 toast.id='feSaved';toast.setAttribute('role','status');toast.hidden=true
 target.append(el,toast)
 const q=id=>el.querySelector('#fe'+id)
 const swatches=[['Porcelain','f7f6ef'],['Titanium','969eac'],['Obsidian','171a22'],['Crimson','d91e3e'],['Ember','fa5426'],['Amber','ffb128'],['Champagne','d6ad6a'],['Jade','22ac70'],['Lagoon','13cbc5'],['Ice','6fe1ff'],['Cobalt','255bec'],['Violet','8451d4'],['Orchid','d15bc9'],['Rose','f07d9d']]
 const memory=new Map()
 const valid=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s)
 let car,id,name,part,base,draft,angle,previous,timer,storageKey
 const btn=(label,host)=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;host.append(b);return b
 }
 const selected=(b,state)=>b.setAttribute('aria-pressed',String(state))
 function notice(message=''){
  q('Notice').textContent=message
  if(message)requestAnimationFrame(()=>{if(!el.hidden&&q('Notice').textContent===message)el.scrollTop=el.scrollHeight})
 }
 function loadSaved(){
  if(memory.has(id))return {...memory.get(id)}
  const saved={}
  try{
   const obj=JSON.parse(localStorage.getItem(storageKey))
   for(const {key} of car.parts)if(valid(obj?.[key]))saved[key]=obj[key].toLowerCase()
  }catch{}
  return saved
 }
 function apply(){
  car.apply(draft);onChange({...draft},id)
 }
 function paint(){
  notice();apply()
  const color=draft[part.key]||part.color
  q('Picker').value=color
  q('Hex').value=color.toUpperCase()
  q('Hex').removeAttribute('aria-invalid')
  for(const b of q('Parts').children){
   const entry=car.parts.find(p=>p.key===b.dataset.part)
   selected(b,part===entry)
   b.style.setProperty('--chip',draft[entry.key]||entry.color)
  }
  for(const b of q('Swatches').children)selected(b,b.dataset.hex===color.toLowerCase())
  q('Undo').disabled=!draft[part.key]
  q('Restore').disabled=!Object.keys(draft).length
 }
 function view(v){
  angle=v
  for(const b of el.querySelectorAll('[data-angle]'))selected(b,b.dataset.angle===v)
  onView(v)
 }
 function focusPart(p){
  part=p;paint()
  const best={interior:'cabin',headlights:'front',taillights:'rear',wheels:'side',wheelLights:'side'}[p.key]
  if(best)view(best)
  else if(angle==='cabin')view('front')
 }
 function tint(hex){
  if(!valid(hex))return
  draft[part.key]=hex.toLowerCase()
  paint()
 }
 for(const [title,rgb] of swatches){
  const b=btn('',q('Swatches'))
  b.dataset.hex='#'+rgb;b.title=title;b.setAttribute('aria-label',title)
  b.style.setProperty('--chip',b.dataset.hex)
  b.onclick=()=>tint(b.dataset.hex)
 }
 for(const b of el.querySelectorAll('[data-angle]'))b.onclick=()=>view(b.dataset.angle)
 q('Picker').oninput=e=>tint(e.target.value)
 q('Picker').onchange=e=>tint(e.target.value)
 q('Hex').onfocus=e=>e.target.select()
 function readHex(){
  let s=q('Hex').value.trim().replace(/^#/,'')
  if(/^[0-9a-f]{3}$/i.test(s))s=[...s].map(c=>c+c).join('')
  if(valid('#'+s)){tint('#'+s);return true}
  q('Hex').setAttribute('aria-invalid','true')
  notice('Use a hex color such as #245BEC.')
  return false
 }
 q('Hex').oninput=e=>{
  const hex=e.target.value.trim().replace(/^#/,'')
  if(/^[0-9a-f]{6}$/i.test(hex))tint('#'+hex)
  else {e.target.removeAttribute('aria-invalid');notice()}
 }
 q('Hex').onchange=()=>{if(q('Hex').value.toLowerCase()!==(draft[part.key]||part.color).toLowerCase())readHex()}
 q('Undo').onclick=()=>{delete draft[part.key];paint()}
 q('Restore').onclick=()=>{draft={};paint()}
 function code(){
  return ['TW1',id,...car.parts.filter(p=>draft[p.key]).map(p=>p.key+'='+draft[p.key].slice(1).toUpperCase())].join('/')
 }
 function toggleCodes(open){
  q('Paint').hidden=q('Actions').hidden=open;q('Codes').hidden=!open
  q('Transfer').setAttribute('aria-expanded',String(open))
  q('Transfer').textContent=open?'Colors':'Paint code'
  notice()
  if(open){q('Code').value=code();q('Code').focus();q('Code').select()}
  el.scrollTop=0
 }
 q('Transfer').onclick=()=>toggleCodes(q('Codes').hidden)
 q('Back').onclick=()=>toggleCodes(false)
 q('Copy').onclick=async()=>{
  const box=q('Code')
  box.focus();box.select()
  try{
   await navigator.clipboard.writeText(box.value)
   notice('Paint code copied.')
  }catch{notice('Select Copy on your device to copy this code.')}
 }
 q('Load').onclick=()=>{
  const [version,model,...values]=q('Code').value.trim().split('/')
  const next={}
  if(version!=='TW1'||model!==id){notice('Use a '+name+' paint code.');return}
  for(const field of values){
   const pair=field.split('='),[k,h]=pair
   if(pair.length!==2||!car.parts.some(p=>p.key===k)||next[k]||!valid('#'+h)){
    notice('Check the paint code and try again.');return
   }
   next[k]='#'+h.toLowerCase()
  }
  draft=next;toggleCodes(false)
  focusPart(car.parts.find(p=>next[p.key])||car.parts[0])
  notice('Previewing the imported colors.')
 }
 function bind(painter,vehicleId,vehicleName){
  if(!el.hidden)close()
  car=painter;id=vehicleId;name=vehicleName;storageKey='watchful.vehiclePaint.v1.'+id
  base=loadSaved();draft={...base};apply()
 }
 function open(firstView='front'){
  if(!car||!el.hidden)return
  previous=document.activeElement
  part=car.parts[0]
  q('Title').textContent=name
  q('Parts').replaceChildren()
  q('Parts').dataset.count=String(car.parts.length)
  for(const entry of car.parts){
   const b=btn(entry.label,q('Parts'))
   b.dataset.part=entry.key;b.onclick=()=>focusPart(entry)
  }
  clearTimeout(timer);toast.hidden=true
  draft={...base};toggleCodes(false)
  el.hidden=false;document.body.classList.add('finishEditing')
  paint();view(firstView)
  q('Parts').firstElementChild.focus({preventScroll:true})
  el.scrollTop=0
 }
 function close(){
  if(el.hidden)return
  draft={...base};apply()
  el.hidden=true;document.body.classList.remove('finishEditing')
  onClose()
  if(previous?.isConnected)previous.focus({preventScroll:true})
 }
 function save(){
  if(q('Hex').getAttribute('aria-invalid')==='true'){q('Hex').focus();return}
  let stored=true
  base={...draft};memory.set(id,base)
  try{
   if(Object.keys(base).length)localStorage.setItem(storageKey,JSON.stringify(base))
   else localStorage.removeItem(storageKey)
  }catch{stored=false}
  close()
  toast.textContent=stored?name+' colors saved on this device':name+' colors applied for this session only'
  toast.hidden=false
  timer=setTimeout(()=>{toast.hidden=true},3200)
 }
 q('Cancel').onclick=close;q('Save').onclick=save
 for(const event of ['pointerdown','pointermove','pointerup','click','wheel','touchstart','touchmove','touchend','contextmenu'])
  el.addEventListener(event,e=>e.stopPropagation())
 document.addEventListener('keydown',e=>{
  if(el.hidden)return
  e.stopImmediatePropagation()
  if(e.key==='Escape'){e.preventDefault();if(!q('Codes').hidden)toggleCodes(false);else close()}
  if(e.key==='Enter'&&e.target===q('Hex')){e.preventDefault();readHex()}
  if(e.key==='Tab'){
   const items=[...el.querySelectorAll('button:enabled,input,textarea')].filter(b=>b.getClientRects().length)
   if(!el.contains(e.target)||(e.shiftKey?e.target===items[0]:e.target===items.at(-1))){
    e.preventDefault();(e.shiftKey?items.at(-1):items[0]).focus()
   }
  }
 },true)
 return {bind,open,close,get isOpen(){return !el.hidden}}
}
