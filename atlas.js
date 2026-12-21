import {projection,projectPoint,views} from './atlasProjection.js'

const $=id=>document.getElementById(id)
const canvas=$('relief'),ctx=canvas.getContext('2d'),menu=$('destination')
const play='https://play.thewatchfulgame.com/'
const landmarks=['The Celestial Gate','Winter Court','Ash Pyramid','West Titan Dock','East Titan Dock',
  'Gold Door','Palecrest Mountain','Crown Spires','South Harbor','Aster Hangar','Orchard of Echoes',
  'Vanguard Court','Tideway Pier','Star Library','Hearth Hall','Moss Shrine','Sumir Tideway','Glass House']

function glow(c,x,y,r,color){
  const light=c.createRadialGradient(x,y,0,x,y,r)
  light.addColorStop(0,color)
  light.addColorStop(1,'transparent')
  c.fillStyle=light
  c.fillRect(x-r,y-r,r*2,r*2)
}

function drawTerrain(c,map,terrain,project,w,h,sx,sz){
  const {left,top,step}=map,{width,height,data}=terrain
  const stride=Math.max(1,Math.round(2.8/(step*sx)))
  const rows=Math.max(1,Math.round(2.2/(step*sz)))
  const size=Math.max(1.1,Math.min(1.85,stride*step*sx*.55))
  for(let j=0;j<height;j+=rows){
    const z=top+j*step
    for(let i=0;i<width;i+=stride){
      const k=(j*width+i)*4,value=data[k]
      if(!value) continue
      const x=left+i*step,[u,v]=project(x,z,value-11)
      if(u<0||u>w||v<0||v>h) continue
      const coast=!data[k-4]||!data[k+4]||!data[k-width*4]||!data[k+width*4]
      const dock=Math.abs(x)>800&&z<1000
      c.globalAlpha=coast ? .95 : dock ? .35 : .8
      c.fillStyle=coast||value>75?'#bfefff':value>15?'#73ccff':'#479fea'
      c.fillRect(u,v,size,coast?size:size*.85)
    }
  }
  c.globalAlpha=1
}

function drawScene(c,map,terrain,project,w,h,width,layer,view){
  const frame=projection(views[view])
  const sx=width/frame.width,sz=h*frame.span/frame.depth
  if(layer){
    c.imageSmoothingQuality='high'
    c.drawImage(layer,(w-width)/2,0,width,h)
  }else drawTerrain(c,map,terrain,project,w,h,sx,sz)
  function path(points,color,width,loop=false){
    c.beginPath()
    for(const point of points) c.lineTo(...project(...point))
    if(loop) c.closePath()
    c.lineWidth=width
    c.strokeStyle=color
    c.stroke()
  }
  c.lineCap='round'
  c.lineJoin='round'
  c.setLineDash([2,4])
  for(const points of [...map.bridges,...map.trails]) path(points,'#d9f5ffb3',1)
  c.setLineDash([])
  for(const {kind,points,stops} of map.lines){
    const color=kind==='tram'?'#72eeff':'#ffa05a'
    path(points,'#041a32ad',3,true)
    c.shadowBlur=6
    c.shadowColor=color
    path(points,color+'ed',1.35,true)
    c.shadowBlur=0
    stops.forEach((stop,i)=>{
      const [a,b]=project(...stop),[u,v]=project(...stops[(i+1)%stops.length])
      const lift=Math.min(h*.32,Math.hypot(u-a,v-b)*.44)
      glow(c,a,b,9,color+'cf')
      c.fillStyle='#fff'
      c.fillRect(a-1,b-1,2,2)
      if(view!=='Overview') return
      const line=c.createLinearGradient(a,b,u,v)
      line.addColorStop(0,color+'18')
      line.addColorStop(.5,color+'9d')
      line.addColorStop(1,color+'18')
      c.strokeStyle=line
      c.lineWidth=.8
      c.beginPath()
      c.moveTo(a,b)
      c.quadraticCurveTo((a+u)/2,Math.min(b,v)-lift,u,v)
      c.stroke()
    })
  }
  for(const p of map.places){
    const [x,y]=project(p.x,p.z,p.level)
    if(x<0||x>w||y<0||y>h) continue
    const density=Math.min(1,sx*1.45)
    glow(c,x,y,6+10*density,'#ff8b1d')
    c.fillStyle='#fff3bc'
    c.strokeStyle='#633415'
    c.lineWidth=1.3
    c.beginPath()
    c.arc(x,y,2+1.8*density,0,Math.PI*2)
    c.fill()
    c.stroke()
  }
}

function previewArea(name){
  const button=$('areaPreview'),status=button.querySelector('span')
  if(button.dataset.place===name) return
  button.dataset.place=name
  button.disabled=true
  button.setAttribute('aria-label',`Enlarge preview of ${name}`)
  button.querySelector('img')?.remove()
  status.textContent='Loading preview…'
  const image=new Image()
  image.alt=`In-game view of ${name}`
  image.hidden=true
  image.onload=()=>{
    if(image.parentNode!==button) return
    status.textContent=''
    image.hidden=false
    button.disabled=false
  }
  image.onerror=()=>{
    if(image.parentNode!==button) return
    status.textContent='Preview unavailable'
    button.setAttribute('aria-label',`Preview unavailable for ${name}`)
  }
  button.prepend(image)
  const slug=name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/ +/g,'-')
  image.src=`/area-previews/${slug}.jpg`
  button.onclick=()=>{
    $('areaName').textContent=name
    const dialog=$('areaDialog')
    dialog.querySelector('img').src=image.src
    dialog.showModal()
  }
}

async function init(){
  const response=await fetch('/world-atlas.json')
  if(!response.ok) throw Error('Atlas unavailable')
  const map=await response.json(),image=new Image()
  image.src=map.heightmap
  await image.decode()
  const raster=document.createElement('canvas')
  raster.width=image.width
  raster.height=image.height
  const pixels=raster.getContext('2d')
  pixels.drawImage(image,0,0)
  const terrain=pixels.getImageData(0,0,image.width,image.height)
  const base=document.createElement('canvas')
  const layers=new Map()
  let pins=[],selected=map.places[0],w,h,view

  function render(){
    w=canvas.clientWidth
    h=canvas.clientHeight
    const dpr=Math.min(Math.max(devicePixelRatio,1.5),2)
    base.width=canvas.width=Math.round(w*dpr)
    base.height=canvas.height=Math.round(h*dpr)
    const c=base.getContext('2d')
    c.scale(dpr,dpr)
    const frame=projection(views[view])
    const width=Math.min(w*.96,h*2.62)
    function project(x,z,y=0){
      const [u,v]=projectPoint(frame,x,z,y)
      return [(w-width)/2+u*width,v*h]
    }
    const layer=layers.get(view)
    drawScene(c,map,terrain,project,w,h,width,layer,view)
    canvas.dataset.surface=layer?views[view].file:'terrain'
    pins=Array.from(menu.options,option=>{
      const p=map.places.find(p=>p.name===option.value)
      const [x,y]=project(p.x,p.z,p.level)
      return {p,x,y}
    })
    showPlace()
  }

  function showPlace(){
    menu.value=selected.name
    previewArea(selected.name)
    $('placeText').textContent=selected.description
    $('placeCoords').textContent=`X ${selected.x}  ·  Z ${selected.z}`+
      (selected.level==null?'':`  ·  Elevation ${Number(selected.level.toFixed(2))} m`)
    $('visit').href=play+'?visit='+encodeURIComponent(selected.name)
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(base,0,0)
    const current=pins.find(pin=>pin.p===selected)
    ctx.save()
    ctx.scale(canvas.width/w,canvas.height/h)
    ctx.translate(current.x,current.y)
    glow(ctx,0,0,28,'#ffac35b0')
    ctx.shadowColor='#ffb452'
    ctx.shadowBlur=10
    ctx.strokeStyle='#fff0c4'
    ctx.lineWidth=2
    ctx.beginPath()
    ctx.arc(0,0,10,0,Math.PI*2)
    ctx.stroke()
    ctx.fillStyle='#fff8cc'
    ctx.beginPath()
    ctx.arc(0,0,4,0,Math.PI*2)
    ctx.fill()
    ctx.restore()
    $('signal').style.left=current.x+'px'
    $('signal').style.top=current.y+'px'
    $('signal').hidden=false
    const labels=$('pinLabels'),boxes=[]
    labels.replaceChildren()
    for(const name of new Set([selected.name,...landmarks])){
      if(view==='Overview'&&labels.childElementCount>=5) break
      const pin=pins.find(pin=>pin.p.name===name)
      if(!pin) continue
      const button=document.createElement('button')
      button.textContent=name
      button.setAttribute('aria-pressed',pin===current)
      labels.append(button)
      const width=button.offsetWidth,height=button.offsetHeight
      const x=Math.max(5,Math.min(w-width-5,pin.x-width/2))
      const offset=pin===current&&w>620?34:17
      let y=pin.y-height-offset
      const overlaps=boxes.some(b=>x<b.right&&x+width>b.left&&y<b.bottom&&y+height>b.top)
      if(pin===current&&(overlaps||y<0)) y=pin.y+offset
      if(pin!==current&&(y<0||overlaps
        ||pins.some(other=>other.x>x-5&&other.x<x+width+5&&other.y>y-5&&other.y<y+height+5))){
        button.remove()
        continue
      }
      boxes.push({left:x-10,right:x+width+10,top:y-6,bottom:y+height+6})
      button.style.left=x+width/2+'px'
      button.style.top=Math.max(height,y+height)+'px'
      if(pin===current){
        button.classList.toggle('below',y>pin.y)
        button.style.setProperty('--anchor',pin.x-x+'px')
        button.style.setProperty('--leader',offset-10+'px')
      }
      button.onclick=()=>{
        selected=pin.p
        showPlace()
        labels.firstElementChild.focus({preventScroll:true})
      }
    }
  }

  function region(name){
    view=name
    for(const button of $('sectors').children) button.setAttribute('aria-pressed',button.textContent===name)
    const [left,top,right,bottom]=views[name].bounds
    const places=map.places.filter(p=>p.x>=left&&p.x<=right&&p.z>=top&&p.z<=bottom)
    if(!places.includes(selected)) selected=places[0]
    menu.replaceChildren(...places.sort((a,b)=>a.name.localeCompare(b.name)).map(p=>new Option(p.name,p.name)))
    render()
    if(!layers.has(name)){
      layers.set(name,null)
      const layer=new Image()
      layer.src=`/relief/${views[name].file}.webp`
      layer.decode().then(()=>{
        layers.set(name,layer)
        if(view===name) render()
      }).catch(()=>layers.delete(name))
    }
  }
  for(const name in views){
    const button=document.createElement('button')
    button.textContent=name
    button.onclick=()=>region(name)
    $('sectors').append(button)
  }
  menu.onchange=()=>{
    selected=map.places.find(p=>p.name===menu.value)
    showPlace()
  }
  function nearest(event){
    let distance=16,result
    for(const {p,x,y} of pins){
      const d=Math.hypot(event.offsetX-x,event.offsetY-y)
      if(d<distance){distance=d;result=p}
    }
    return result
  }
  canvas.onpointermove=event=>{
    const p=nearest(event)
    canvas.style.cursor=p?'pointer':'default'
    canvas.title=p?.name??''
  }
  canvas.onclick=event=>{
    const place=nearest(event)
    if(place){selected=place;showPlace()}
  }
  region('Overview')
  $('mapHint').hidden=true
  for(const id of ['sectors','mapPanel','lineKey']) $(id).hidden=false
  if(location.hash==='#world-map') $('world-map').scrollIntoView({block:'start'})
  new ResizeObserver(()=>{
    if(w!==canvas.clientWidth||h!==canvas.clientHeight) render()
  }).observe(canvas)
}

init().catch(error=>{
  console.error(error)
  $('mapHint').textContent='World map unavailable. Reload to try again, or use Play above.'
})
