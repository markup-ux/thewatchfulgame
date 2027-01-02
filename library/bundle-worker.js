'use strict'

// This worker handles one same-origin POST. Normal page and asset requests go
// straight to the network. A selection lives only for its download.
const endpoint = new URL('collection.zip', self.registration.scope).href
const assetHost = 'https://the-watchful-asset-library.aridlatte34.chatgpt.site'
const encoder = new TextEncoder()
const max32 = 0xffffffff
const rangeBytes = 24 * 1024 * 1024
const manifestLimit = 4 * 1024 * 1024

function requireValid(ok) {
  if (!ok) throw new Error('Invalid library selection')
}

async function readSelection(request) {
  requireValid(request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))
  const origin = request.headers.get('Origin')
  requireValid(!origin || origin === self.location.origin)
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let length = 0, text = ''
  while (true) {
    const {done, value} = await reader.read()
    if (done) break
    length += value.length
    if (length > manifestLimit) {
      await reader.cancel()
      throw new Error('Selection too large')
    }
    text += decoder.decode(value, {stream:true})
  }
  const input = JSON.parse(new URLSearchParams(text + decoder.decode()).get('files'))
  requireValid(Array.isArray(input) && input.length > 0 && input.length <= 10000)
  const files = new Map()
  for (const {url, bytes, crc32, zipPath} of input) {
    const target = new URL(url)
    const hosted = target.origin === assetHost && url === assetHost + target.pathname &&
      /^\/files\/[a-f0-9]{64}\/[^/]+$/.test(target.pathname)
    const vehicle = url === self.location.origin + target.pathname &&
      /^\/library\/vehicles\/(Nocturne|Redline|Sundog|Bastion|Amaranth|Aureole|Citrine|Nautilus|Selene|Auric)\.glb$/.test(target.pathname)
    requireValid(hosted || vehicle)
    const leaf = decodeURIComponent(target.pathname.split('/').pop())
    requireValid(!/[\\/\x00-\x1f]/.test(leaf))
    requireValid(Number.isSafeInteger(bytes) && bytes >= 0 &&
      Number.isInteger(crc32) && crc32 >= 0 && crc32 <= max32)
    requireValid(typeof zipPath === 'string' && zipPath.length <= 1024 &&
      !/[\\<>:"|?*\x00-\x1f]/.test(zipPath) &&
      zipPath.split('/').every(part => part && !/[. ]$/.test(part)))
    if (!files.has(zipPath)) files.set(zipPath, {url, bytes, crc32, name:encoder.encode(zipPath)})
  }
  return [...files.values()]
}

// ZIP structures use little-endian fields. Keep ordinary sizes and offsets
// where possible and put only overflowing fields in the ZIP64 extra record.
function record(length) {
  const data = new Uint8Array(length)
  const view = new DataView(data.buffer)
  return {
    data,
    u16: (at,n) => view.setUint16(at,n,true),
    u32: (at,n) => view.setUint32(at,n,true),
    u64: (at,n) => view.setBigUint64(at,BigInt(n),true)
  }
}

function header(file, central) {
  const {name, bytes, crc32, offset} = file
  const large = bytes >= max32
  const distant = central && offset >= max32
  const extra = (large ? 16 : 0) + (distant ? 8 : 0)
  const base = central ? 46 : 30
  const {data, u16, u32, u64} = record(base + name.length + (extra ? extra + 4 : 0))
  u32(0,central ? 0x02014b50 : 0x04034b50)
  if (central) {
    u16(4,45)
    u32(42,distant ? max32 : offset)
  }
  const pos = central ? 6 : 4
  u16(pos, extra ? 45 : 20)
  u16(pos+2,0x0800) // UTF-8, STORED, known lengths and CRC
  u16(pos+8,0x21) // 1980-01-01, no file modification dates in the catalog
  u32(pos+10,crc32)
  u32(pos+14,large ? max32 : bytes)
  u32(pos+18,large ? max32 : bytes)
  u16(pos+22,name.length)
  u16(pos+24,extra ? extra+4 : 0)
  data.set(name,base)
  if (extra) {
    const ext = base + name.length
    u16(ext,1)
    u16(ext+2,extra)
    if (large) {
      u64(ext+4,bytes)
      u64(ext+12,bytes)
    }
    if (distant) u64(ext+4+(large ? 16 : 0),offset)
  }
  return data
}

function endRecords(count, length, start) {
  const {data, u16, u32, u64} = record(56+20+22)
  u32(0,0x06064b50)
  u64(4,44)
  u16(12,45)
  u16(14,45)
  u64(24,count)
  u64(32,count)
  u64(40,length)
  u64(48,start)
  u32(56,0x07064b50)
  u64(64,start+length)
  u32(72,1)
  u32(76,0x06054b50)
  u16(84,count)
  u16(86,count)
  u32(88,Math.min(length,max32))
  u32(92,Math.min(start,max32))
  return data
}

// Each request covers at most two storage parts. Resume a failed read at the
// first byte the consumer has not received, without replaying completed files.
async function* contents({url, bytes}, signal) {
  let position = 0
  while (position < bytes) {
    const end = Math.min(position+rangeBytes,bytes)-1
    let attempts = 0
    while (position <= end) {
      const partial = position !== 0 || end !== bytes-1
      const headers = partial ? {Range:'bytes='+position+'-'+end} : {}
      let reader
      try {
        const response = await fetch(url, {
          mode:'cors', credentials:'omit', cache:'no-store', redirect:'error',
          referrerPolicy:'no-referrer', headers, signal
        })
        reader = response.body?.getReader()
        if (!reader || response.status !== (partial ? 206 : 200) ||
            (partial && response.headers.get('Content-Range') !== 'bytes '+position+'-'+end+'/'+bytes)) {
          throw new Error('Unexpected asset response')
        }
        while (true) {
          const {done,value} = await reader.read()
          if (done) break
          if (position+value.length > end+1) throw new Error('Oversized asset response')
          position += value.length
          yield value
        }
        if (position !== end+1) throw new Error('Interrupted asset response')
      } catch (error) {
        if (signal.aborted || position > end || ++attempts > 2) throw error
        await new Promise(resolve=>setTimeout(resolve,attempts*500))
      } finally {
        if (reader) await reader.cancel().catch(()=>{})
      }
    }
  }
}

function archive(files) {
  let start=0, size=0
  for (const file of files) {
    file.offset = start
    file.local = header(file,false)
    file.central = header(file,true)
    start += file.local.length + file.bytes
    size += file.central.length
    requireValid(Number.isSafeInteger(start+size+98))
  }
  const footer = endRecords(files.length,size,start)
  const abort = new AbortController()
  async function* generate() {
    for (const file of files) {
      yield file.local
      yield* contents(file,abort.signal)
    }
    for (const file of files) yield file.central
    yield footer
  }
  const source = generate()
  const stream = new ReadableStream({
    async pull(controller) {
      const {done,value} = await source.next()
      if (done) controller.close()
      else controller.enqueue(value)
    },
    cancel() {
      abort.abort()
      return source.return()
    }
  })
  return new Response(stream,{headers:{
    'Content-Type':'application/zip',
    'Content-Disposition':'attachment; filename="The Watchful - Assets.zip"',
    'Content-Length':String(start+size+footer.length),
    'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff'
  }})
}

self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('fetch',event=>{
  const {request} = event
  if (request.method !== 'POST' || request.url !== endpoint) return
  event.respondWith(readSelection(request).then(archive).catch(()=>
    new Response('This selection could not be downloaded.',{status:400})))
})
