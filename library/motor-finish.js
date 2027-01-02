// The browser's ordinary ImageBitmap path returns 8-bit channels for a
// grayscale PNG16. Keep the two original bytes of every linear sample in
// one RG texel. Filtering and the linear reconstruction commute.
async function readBurnish16(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  const u=i=>v.getUint32(i)
  if(u(0)!==0x89504e47||u(4)!==0xd0a1a0a||u(12)!==0x49484452||
     u(16)!==4096||u(20)!==4096||u(24)!==0x10000000||v.getUint8(28)!==0)
    throw Error('Expected the original 4096-square grayscale 16-bit burnish map')
  const chunks=[]
  let linear=false
  for(let i=8;i+12<=bytes.length;){
    const len=u(i),tag=u(i+4)
    if(i+12+len>bytes.length)throw Error('Truncated coating map')
    if(tag===0x67414d41)linear=u(i+8)===100000
    if(tag===0x49444154)chunks.push(bytes.subarray(i+8,i+8+len))
    if(tag===0x49454e44)break
    i+=len+12
  }
  if(!linear||!chunks.length)throw Error('Missing linear coating samples')
  const stream=new Blob(chunks).stream().pipeThrough(new DecompressionStream('deflate'))
  const data=new Uint8Array(await new Response(stream).arrayBuffer())
  const stride=8192
  if(data.length!==4096*(stride+1))throw Error('Invalid coating dimensions')
  // tooling.py writes filter 0. Strip only the leading filter byte per row.
  for(let y=0;y<4096;y++){
    const src=y*(stride+1)
    if(data[src]!==0)throw Error('Unexpected PNG filter in coating map')
    data.copyWithin(y*stride,src+1,src+1+stride)
  }
  return data.subarray(0,4096*stride)
}

function burnishSurface(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
    'float roughnessFactor = roughness;\n#ifdef USE_ROUGHNESSMAP\n'+
    'roughnessFactor *= dot(texture2D(roughnessMap, vRoughnessMapUv).rg, vec2(256.0,1.0)/257.0);\n#endif')
}
async function prepareAuricFinish(gltf,THREE){
  const parser=gltf.parser
  const image=parser.json.images?.[0]
  if(!image||parser.json.nodes[0]?.name!=='Auric')return gltf
  const targets=new Set()
  gltf.scene.traverse(o=>{
    if(o.isMesh)for(const m of [].concat(o.material)){
      if(m?.roughnessMap&&['Frame','Bead / bright edge'].includes(m.name))targets.add(m)
    }
  })
  if(!targets.size)throw Error('Missing Auric burnish surfaces')
  const png=new Uint8Array(await parser.getDependency('bufferView',image.bufferView))
  const data=await readBurnish16(png)
  const map=new THREE.DataTexture(data,4096,4096,THREE.RGFormat)
  map.name='Burnish · linear 16-bit'
  map.userData.burnish16=true
  map.generateMipmaps=true
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.magFilter=THREE.LinearFilter
  map.needsUpdate=true
  const old=new Set()
  for(const m of targets){
    old.add(m.roughnessMap)
    m.roughnessMap=map
    // The grayscale source controls roughness only. Keep alloy metalness
    // independent of the 0.148 roughness samples.
    m.metalnessMap=null
    m.onBeforeCompile=burnishSurface
    m.needsUpdate=true
  }
  for(const o of old)o.dispose()
  return gltf
}
