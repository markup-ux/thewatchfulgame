// Production entry point. Only complete and verified cards appear in the index.
(async () => {
  const origin='https://the-watchful-asset-library.aridlatte34.chatgpt.site'
  const message = document.getElementById('loading-library')
  const checksums=document.getElementById('checksums')
  try {
    async function getCatalog(url){
      const response=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error'})
      if(!response.ok)throw Error('Asset index unavailable')
      return response.json()
    }
    // Prefer the current game models. Keep the older on-site collection as a fallback.
    const reportURL=origin+'/library-scans.json'
    const [data,vehicles,report]=await Promise.all([
      getCatalog(origin+'/library.json').catch(()=>({models:[],previews:{}})),
      getCatalog('vehicles.json').catch(()=>[]),
      getCatalog(reportURL).catch(()=>null)
    ])
    if(!data.previews||!Array.isArray(data.models))throw Error('Invalid catalog')
    const names=new Set(Object.values(window.VehicleExport.names))
    const sameOrigin=new Set()
    for(const car of vehicles){
      if(!names.delete(car.name)||car.id!=='Vehicles/'+car.name||car.category!=='Vehicles'||
        car.files.length!==1||car.files[0].url!=='vehicles/'+car.name+'.glb'||
        car.views.length!==2||car.views[0]!=='vehicles/'+car.name+'-front.png'||
        car.views[1]!=='vehicles/'+car.name+'-rear.png')throw Error('Invalid vehicle card')
      const local=path=>{
        const url=new URL(path,location.origin+'/library/').href
        sameOrigin.add(url)
        return url
      }
      car.files[0].url=local(car.files[0].url)
      car.views=car.views.map(local)
    }
    const fleet=new Map(vehicles.map(m=>[m.id,m]))
    for(const m of data.models)if(m.category==='Vehicles'){
      if(!Object.values(window.VehicleExport.names).includes(m.name)||m.id!=='Vehicles/'+m.name||
         m.files.length!==1||m.files[0].ext!=='GLB'||m.views.length!==2)throw Error('Invalid fleet update')
      fleet.set(m.id,m)
    }
    const partial=!data.models.length||fleet.size<Object.keys(window.VehicleExport.names).length
    data.models=[...fleet.values(),...data.models.filter(m=>m.category!=='Vehicles')]
    if (!data.models.length) throw Error('No published entries')
    const sums=new Map()
    for(const entry of data.models) {
      const paths=[...entry.views,entry.film,entry.audio,...(data.previews[entry.id]||[])]
      for (const f of entry.files) {
        paths.push(f.url)
        if(!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('Invalid checksum')
        if(!sameOrigin.has(f.url)&&!f.url.startsWith(origin+'/files/'+f.sha256+'/'))throw Error('Unexpected file ID')
        sums.set(f.zipPath,f.sha256)
      }
      for (const url of paths.filter(Boolean)) {
        if(!sameOrigin.has(url)&&!url.startsWith(origin+'/files/'))throw Error('Unexpected asset source')
      }
    }
    window.models=data.models
    window.previews=data.previews
    window.setupFileChecks(data.models,report,reportURL)
    const lines=Array.from(sums,([path,sha])=>sha+'  '+path+'\n').sort()
    checksums.href=URL.createObjectURL(new Blob(lines,{type:'text/plain;charset=utf-8'}))
    checksums.hidden=false
    const main=document.createElement('script')
    main.src='library.js?v=11'
    await new Promise((resolve,reject)=>{
      main.addEventListener('load',resolve)
      main.addEventListener('error',reject)
      document.head.append(main)
    })
    if(partial)message.textContent='Some collections are unavailable. Reload to try again.'
    else message.hidden=true
    document.querySelector('#models').removeAttribute('inert')
  } catch {
    message.textContent='The library couldn’t load. '
    const retry=document.createElement('a')
    retry.href=location.href
    retry.textContent='Try again'
    retry.style.textDecoration='underline'
    message.append(retry)
  }
})()
