'use strict'
const film=document.getElementById('film')
const start=document.getElementById('start')
const quality=document.getElementById('quality')
const chooser=document.getElementById('chapters')
const notice=document.getElementById('notice')
const chapters=[
  [0,'Celestial Gate'],[5.77,'Treehouse'],[22.07,'Starlight Conservatory'],[31.67,'Beyond the gate'],
  [42.24,'Cael'],[63.37,'Imani'],[86.4,'Onyx'],[110.4,'Kaden Wells'],[117.14,'Briar Ward'],
  [144,'Frost'],[159.37,'Valor'],[174.74,'Vector'],[190.07,'Vesper'],[205.44,'Aurelia'],
  [221.44,'Sable'],[237.44,'Rook'],[253.44,'Ren'],[269.44,'Idris'],[285.44,'Mei'],
  [301.44,'Lyra'],[317.44,'Maris'],[333.44,'Bria'],[349.44,'Thrill Mode'],[362.44,'Tour Mode'],[375.44,'Music credits']
]
for(const [t,name] of chapters){
  const clock=Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
  chooser.add(new Option(clock+' · '+name,String(t)))
}
const master='index.m3u8'
const native=!!film.canPlayType('application/vnd.apple.mpegurl')
const useHls=window.Hls?.isSupported() && !(native && /Apple/.test(navigator.vendor))
let player,active=false,pending=0
function warn(message){
  notice.textContent=message
  notice.hidden=false
}
function begin(){
  start.hidden=true
  film.controls=true
  film.play().catch(err=>{
    if(err.name!=='AbortError' && film.paused)start.hidden=false
  })
}
function selectQuality(){
  if(!player||!player.levels.length)return
  const index=player.levels.findIndex(l=>String(l.height)===quality.value)
  player.capLevelToPlayerSize=quality.value==='auto'
  if(index!==player.currentLevel || quality.value==='auto')player.currentLevel=index
}
function loadNative(seek,play){
  film.src=quality.value==='auto'?master:quality.value+'/film.m3u8'
  film.addEventListener('loadedmetadata',()=>{if(seek)film.currentTime=seek},{once:true})
  if(play)begin()
}
function openFilm(time=0){
  notice.hidden=true
  pending=time
  if(active){
    if(film.readyState)film.currentTime=time
    else if(player)player.startLoad(time)
    begin()
    return
  }
  active=true
  if(useHls){
    player=new Hls({autoStartLoad:false,capLevelToPlayerSize:quality.value==='auto',maxBufferLength:18,backBufferLength:12})
    player.on(Hls.Events.MANIFEST_PARSED,()=>{
      const idx=player.levels.findIndex(l=>String(l.height)===quality.value)
      if(idx>=0){player.startLevel=idx;player.loadLevel=idx}
      player.startLoad(pending)
    })
    player.on(Hls.Events.ERROR,(_,data)=>{
      if(!data.fatal)return
      player.destroy()
      player=null
      active=false
      start.hidden=false
      warn('Playback stopped. Choose 1080p or press play to try again.')
    })
    player.loadSource(master)
    player.attachMedia(film)
    begin()
  }else if(native){
    loadNative(pending,true)
  }else{
    warn('This browser cannot play this stream. Try a current version of Safari, Chrome, Firefox or Edge.')
  }
}
film.controls=false
start.hidden=false
start.addEventListener('click',()=>openFilm(film.currentTime||pending))
film.addEventListener('playing',()=>{start.hidden=true;notice.hidden=true})
film.addEventListener('timeupdate',()=>{
  if(document.activeElement===chooser)return
  const index=chapters.reduce((n,[t],i)=>t<=film.currentTime+.035?i:n,0)
  chooser.selectedIndex=index
})
chooser.addEventListener('change',()=>openFilm(Number(chooser.value)))
quality.addEventListener('change',()=>{
  if(!active)return
  if(player)selectQuality()
  else if(native)loadNative(film.currentTime,!film.paused)
})
film.addEventListener('error',()=>{
  if(native&&!useHls){active=false;start.hidden=false;warn('Could not play this stream. Select 1080p and try again.')}
})
