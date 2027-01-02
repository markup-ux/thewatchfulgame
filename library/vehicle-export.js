// Load paint.js first. The page passes its existing Three.js module to create().
;(function(){
  'use strict'
  const encoder=new TextEncoder()
  const vehicles={
    red:'Redline',orange:'Sundog',steel:'Bastion',suv:'Nocturne',
    amaranth:'Amaranth',aureole:'Aureole',citrine:'Citrine',nautilus:'Nautilus',
    selene:'Selene',auric:'Auric'
  }
  function check(ok,message){
    if(!ok)throw new Error(message)
  }

  // Work on the JSON chunk only. Keep all subsequent chunks, including the
  // complete geometry and any embedded images, in their original byte form.
  function readModel(source){
    const type=Object.prototype.toString.call(source)
    check(type==='[object ArrayBuffer]'||type==='[object Uint8Array]','Expected GLB bytes')
    const bytes=ArrayBuffer.isView(source)?
      new Uint8Array(source.buffer,source.byteOffset,source.byteLength):new Uint8Array(source)
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    const word=at=>view.getUint32(at,true)
    check(bytes.length>=20&&word(0)===0x46546c67&&word(4)===2&&word(8)===bytes.length,'Invalid GLB header')
    const end=20+word(12)
    check(end<=bytes.length&&end%4===0&&word(16)===0x4e4f534a,'Invalid GLB JSON chunk')
    for(let at=end;at<bytes.length;){
      check(at+8<=bytes.length&&word(at)%4===0&&at+8+word(at)<=bytes.length,'Invalid GLB chunk size')
      at+=8+word(at)
    }
    const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(20,end)))
    check(doc.asset?.version==='2.0'&&doc.materials?.length&&doc.meshes?.length,'Missing vehicle materials')
    function encode(){
      const json=encoder.encode(JSON.stringify(doc))
      const size=Math.ceil(json.length/4)*4
      const result=new Uint8Array(20+size+bytes.length-end)
      result.set(bytes.subarray(0,20))
      const header=new DataView(result.buffer)
      header.setUint32(8,result.length,true)
      header.setUint32(12,size,true)
      result.set(json,20)
      result.fill(32,20+json.length,20+size)
      result.set(bytes.subarray(end),20+size)
      return result
    }
    return {doc,bytes,encode}
  }

  // The vehicle builder exports one mesh per named moving group. Project its
  // materials into the same interface as the live editor without instantiating
  // the vertex buffers, textures, skeletons or animation tracks.
  function paintModel(doc,id,colors,THREE){
    const sources=doc.materials.map(def=>{
      const material=new THREE.MeshStandardMaterial()
      material.name=def.name||''
      material.color.fromArray(def.pbrMetallicRoughness?.baseColorFactor||[1,1,1])
      material.emissive.fromArray(def.emissiveFactor||[0,0,0])
      material.emissiveIntensity=def.extensions?.KHR_materials_emissive_strength?.emissiveStrength??1
      return material
    })
    const meshes=doc.meshes.map(mesh=>({
      name:mesh.name,isMesh:true,
      material:mesh.primitives.map(p=>p.material==null?null:sources[p.material])
    }))
    const painter=createVehiclePaint({traverse:visit=>meshes.forEach(visit)},id)
    check(painter.parts.some(p=>p.key==='body'),'Vehicle ID does not match the GLB')
    const selection={}
    for(const {key} of painter.parts){
      const value=colors?.[key]
      if(typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value))selection[key]=value.toLowerCase()
    }
    painter.apply(selection)

    // A single GLB material can be used on the SUV grille and all four rims.
    // Group by actual resulting color, keeping the original index for any
    // unpainted uses and adding a definition only for a distinct finish.
    const uses=sources.map(()=>new Map())
    meshes.forEach((mesh,i)=>mesh.material.forEach((m,j)=>{
      const primitive=doc.meshes[i].primitives[j]
      const index=primitive.material
      if(index==null)return
      check(m,'Invalid GLB material reference')
      const factory=sources[index]
      const unchanged=m.color.equals(factory.color)&&m.emissive.equals(factory.emissive)
      const key=unchanged?'factory':JSON.stringify([...m.color.toArray(),...m.emissive.toArray()])
      const variants=uses[index]
      if(!variants.has(key))variants.set(key,{m,primitives:[]})
      variants.get(key).primitives.push(primitive)
    }))
    let changed=false
    uses.forEach((variants,index)=>{
      const source=doc.materials[index],factory=sources[index]
      let occupied=variants.has('factory')
      for(const [key,{m,primitives}] of variants){
        if(key==='factory')continue
        const def={...source}
        if(!m.color.equals(factory.color)){
          const pbr=source.pbrMetallicRoughness
          def.pbrMetallicRoughness={...pbr,baseColorFactor:[...m.color.toArray(),pbr?.baseColorFactor?.[3]??1]}
        }
        if(!m.emissive.equals(factory.emissive)){
          // glTF bounds emissiveFactor to [0,1]. A brighter light guide can
          // exceed the reference LED. Carry its extra energy in the standard
          // strength extension so it renders exactly as in the live editor.
          const rgb=m.emissive.toArray(),scale=Math.max(1,...rgb)
          def.emissiveFactor=rgb.map(v=>v/scale)
          if(scale>1){
            const ext='KHR_materials_emissive_strength'
            def.extensions={...source.extensions,[ext]:{...source.extensions?.[ext],emissiveStrength:scale*m.emissiveIntensity}}
            doc.extensionsUsed??=[]
            if(!doc.extensionsUsed.includes(ext))doc.extensionsUsed.push(ext)
          }
        }
        const slot=occupied?doc.materials.length:index
        doc.materials[slot]=def
        for(const p of primitives)p.material=slot
        occupied=changed=true
      }
    })
    return {selection,changed}
  }

  // ZIP32 with stored entries. One allocation, no worker or network requests.
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let bit=0;bit<8;bit++)n=(n>>>1)^((n&1)?0xedb88320:0)
    return n
  })
  function crc32(data){
    let c=0xffffffff
    for(let i=0;i<data.length;i++)c=(c>>>8)^crcTable[(c^data[i])&255]
    return (c^0xffffffff)>>>0
  }
  function archive(entries){
    const files=entries.map(([name,data])=>({name:encoder.encode(name),data,crc:crc32(data)}))
    const directory=files.reduce((sum,f)=>sum+30+f.name.length+f.data.length,0)
    const size=files.reduce((sum,f)=>sum+46+f.name.length,0)
    check(directory+size+22<0xffffffff,'Vehicle is too large for a ZIP32 archive')
    const zip=new Uint8Array(directory+size+22),view=new DataView(zip.buffer)
    let pos=0
    function u16(n){view.setUint16(pos,n,true);pos+=2}
    function u32(n){view.setUint32(pos,n,true);pos+=4}
    function put(bytes){zip.set(bytes,pos);pos+=bytes.length}
    function common(f){
      u16(20);u16(0x800);u16(0);u16(0);u16(0x21) // UTF-8, stored, 1980-01-01
      u32(f.crc);u32(f.data.length);u32(f.data.length);u16(f.name.length);u16(0)
    }
    for(const f of files){
      f.offset=pos
      u32(0x04034b50);common(f);put(f.name);put(f.data)
    }
    for(const f of files){
      u32(0x02014b50);u16(20);common(f)
      u16(0);u16(0);u16(0);u32(0);u32(f.offset);put(f.name)
    }
    u32(0x06054b50);u16(0);u16(0);u16(files.length);u16(files.length)
    u32(size);u32(directory);u16(0)
    return zip
  }

  function create({source,id,name,colors={},THREE=globalThis.THREE,withZip=true}){
    check(Object.prototype.hasOwnProperty.call(vehicles,id),'Unknown vehicle')
    check(THREE?.MeshStandardMaterial&&typeof createVehiclePaint==='function','Load Three.js and paint.js before vehicle export')
    const model=readModel(source)
    // Different vehicles may use the same material names. A matching paint
    // group alone no longer proves that the code belongs to this vehicle.
    check(model.doc.nodes?.[0]?.name===vehicles[id],'Vehicle ID does not match the GLB')
    const {selection,changed}=paintModel(model.doc,id,colors,THREE)
    const glb=changed?model.encode():model.bytes.slice()
    const code=['TW1',id,...Object.entries(selection).map(([key,value])=>key+'='+value.slice(1).toUpperCase())].join('/')
    const title=String(name||'').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,96)||vehicles[id]
    const stem=title.replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,48).replace(/^[-_]+|[-_]+$/g,'')||vehicles[id]
    const filename=stem+'-custom'
    const config=JSON.stringify({format:'TW1',id,name:title,model:filename+'.glb',code,colors:selection},null,2)+'\n'
    const info=[
      'The Watchful | '+title,'',
      'Open '+filename+'.glb in a glTF 2.0 viewer or import it into Blender.',
      'The chosen colors are already in the model. The JSON file lists the colors and paint code.','',
      'To use this finish in The Watchful, select '+vehicles[id]+' and open Colors.',
      'Choose Paint code, paste the line below, then choose Preview and Save colors.',
      'Parts omitted from the code use their factory finish.','',code,''
    ].join('\r\n')
    // A GLB-only download needn't allocate a second copy of the 4K maps.
    const zip=withZip?archive([[filename+'.glb',glb],[filename+'.json',encoder.encode(config)],['README.txt',encoder.encode(info)]]):undefined
    return {glb,code,config,zip,filename}
  }
  globalThis.VehicleExport={create,names:Object.freeze(vehicles)}
})()
