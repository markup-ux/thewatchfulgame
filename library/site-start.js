// Production entry point. Only complete and verified cards appear in the index.
(async () => {
  const origin='https://the-watchful-asset-library.aridlatte34.chatgpt.site'
  const message = document.getElementById('loading-library')
  const checksums=document.getElementById('checksums')
  try {
    const response=await fetch(origin+'/library.json',{cache:'no-store',credentials:'omit',redirect:'error'})
    if (!response.ok) throw Error('Asset index unavailable')
    const data=await response.json()
    if (!data.models?.length || !data.previews) throw Error('No published entries')
    const sums=new Map()
    for(const entry of data.models) {
      const paths=[...entry.views,entry.film,entry.audio,...(data.previews[entry.id]||[])]
      for (const f of entry.files) {
        paths.push(f.url)
        if(!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('Invalid checksum')
        sums.set(f.zipPath,f.sha256)
      }
      for (const url of paths.filter(Boolean)) {
        if(!url.startsWith(origin+'/files/'))throw Error('Unexpected asset source')
      }
    }
    window.models=data.models
    window.previews=data.previews
    const lines=Array.from(sums,([path,sha])=>sha+'  '+path+'\n').sort()
    checksums.href=URL.createObjectURL(new Blob(lines,{type:'text/plain;charset=utf-8'}))
    checksums.hidden=false
    const main=document.createElement('script')
    main.src='library.js?v=3'
    await new Promise((resolve,reject)=>{
      main.addEventListener('load',resolve)
      main.addEventListener('error',reject)
      document.head.append(main)
    })
    message.hidden=true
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
