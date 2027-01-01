/* @noble/hashes 2.0.1, bundled with esbuild 0.25.12 for offline use in this worker.
Exports sha256 from sha2.js and bytesToHex from utils.js.

The MIT License (MIT)

Copyright (c) 2022 Paul Miller (https://paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/
'use strict'
var verificationHashes=(()=>{var A=Object.defineProperty;var T=Object.getOwnPropertyDescriptor;var k=Object.getOwnPropertyNames;var O=Object.prototype.hasOwnProperty;var j=(e,t,n)=>t in e?A(e,t,{enumerable:!0,configurable:!0,writable:!0,value:n}):e[t]=n;var W=(e,t)=>{for(var n in t)A(e,n,{get:t[n],enumerable:!0})},M=(e,t,n,o)=>{if(t&&typeof t=="object"||typeof t=="function")for(let r of k(t))!O.call(e,r)&&r!==n&&A(e,r,{get:()=>t[r],enumerable:!(o=T(t,r))||o.enumerable});return e};var $=e=>M(A({},"__esModule",{value:!0}),e);var a=(e,t,n)=>j(e,typeof t!="symbol"?t+"":t,n);var v={};W(v,{bytesToHex:()=>D,sha256:()=>V});function K(e){return e instanceof Uint8Array||ArrayBuffer.isView(e)&&e.constructor.name==="Uint8Array"}function w(e,t,n=""){let o=K(e),r=e?.length,f=t!==void 0;if(!o||f&&r!==t){let s=n&&`"${n}" `,x=f?` of length ${t}`:"",i=o?`length=${r}`:`type=${typeof e}`;throw new Error(s+"expected Uint8Array"+x+", got "+i)}return e}function E(e,t=!0){if(e.destroyed)throw new Error("Hash instance has been destroyed");if(t&&e.finished)throw new Error("Hash#digest() has already been called")}function S(e,t){w(e,void 0,"digestInto() output");let n=t.outputLen;if(e.length<n)throw new Error('"digestInto() output" expected to be of length >='+n)}function y(...e){for(let t=0;t<e.length;t++)e[t].fill(0)}function H(e){return new DataView(e.buffer,e.byteOffset,e.byteLength)}function h(e,t){return e<<32-t|e>>>t}var N=typeof Uint8Array.from([]).toHex=="function"&&typeof Uint8Array.fromHex=="function",R=Array.from({length:256},(e,t)=>t.toString(16).padStart(2,"0"));function D(e){if(w(e),N)return e.toHex();let t="";for(let n=0;n<e.length;n++)t+=R[e[n]];return t}function F(e,t={}){let n=(r,f)=>e(f).update(r).digest(),o=e(void 0);return n.outputLen=o.outputLen,n.blockLen=o.blockLen,n.create=r=>e(r),Object.assign(n,t),Object.freeze(n)}var I=e=>({oid:Uint8Array.from([6,9,96,134,72,1,101,3,4,2,e])});function G(e,t,n){return e&t^~e&n}function _(e,t,n){return e&t^e&n^t&n}var m=class{constructor(t,n,o,r){a(this,"blockLen");a(this,"outputLen");a(this,"padOffset");a(this,"isLE");a(this,"buffer");a(this,"view");a(this,"finished",!1);a(this,"length",0);a(this,"pos",0);a(this,"destroyed",!1);this.blockLen=t,this.outputLen=n,this.padOffset=o,this.isLE=r,this.buffer=new Uint8Array(t),this.view=H(this.buffer)}update(t){E(this),w(t);let{view:n,buffer:o,blockLen:r}=this,f=t.length;for(let s=0;s<f;){let x=Math.min(r-this.pos,f-s);if(x===r){let i=H(t);for(;r<=f-s;s+=r)this.process(i,s);continue}o.set(t.subarray(s,s+x),this.pos),this.pos+=x,s+=x,this.pos===r&&(this.process(n,0),this.pos=0)}return this.length+=t.length,this.roundClean(),this}digestInto(t){E(this),S(t,this),this.finished=!0;let{buffer:n,view:o,blockLen:r,isLE:f}=this,{pos:s}=this;n[s++]=128,y(this.buffer.subarray(s)),this.padOffset>r-s&&(this.process(o,0),s=0);for(let c=s;c<r;c++)n[c]=0;o.setBigUint64(r-8,BigInt(this.length*8),f),this.process(o,0);let x=H(t),i=this.outputLen;if(i%4)throw new Error("_sha2: outputLen must be aligned to 32bit");let d=i/4,u=this.get();if(d>u.length)throw new Error("_sha2: outputLen bigger than state");for(let c=0;c<d;c++)x.setUint32(4*c,u[c],f)}digest(){let{buffer:t,outputLen:n}=this;this.digestInto(t);let o=t.slice(0,n);return this.destroy(),o}_cloneInto(t){t||(t=new this.constructor),t.set(...this.get());let{blockLen:n,buffer:o,length:r,finished:f,destroyed:s,pos:x}=this;return t.destroyed=s,t.finished=f,t.length=r,t.pos=x,r%n&&t.buffer.set(o),t}clone(){return this._cloneInto()}},b=Uint32Array.from([1779033703,3144134277,1013904242,2773480762,1359893119,2600822924,528734635,1541459225]);var J=Uint32Array.from([1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298]),l=new Uint32Array(64),B=class extends m{constructor(t){super(64,t,8,!1)}get(){let{A:t,B:n,C:o,D:r,E:f,F:s,G:x,H:i}=this;return[t,n,o,r,f,s,x,i]}set(t,n,o,r,f,s,x,i){this.A=t|0,this.B=n|0,this.C=o|0,this.D=r|0,this.E=f|0,this.F=s|0,this.G=x|0,this.H=i|0}process(t,n){for(let c=0;c<16;c++,n+=4)l[c]=t.getUint32(n,!1);for(let c=16;c<64;c++){let g=l[c-15],p=l[c-2],C=h(g,7)^h(g,18)^g>>>3,L=h(p,17)^h(p,19)^p>>>10;l[c]=L+l[c-7]+C+l[c-16]|0}let{A:o,B:r,C:f,D:s,E:x,F:i,G:d,H:u}=this;for(let c=0;c<64;c++){let g=h(x,6)^h(x,11)^h(x,25),p=u+g+G(x,i,d)+J[c]+l[c]|0,L=(h(o,2)^h(o,13)^h(o,22))+_(o,r,f)|0;u=d,d=i,i=x,x=s+p|0,s=f,f=r,r=o,o=p+L|0}o=o+this.A|0,r=r+this.B|0,f=f+this.C|0,s=s+this.D|0,x=x+this.E|0,i=i+this.F|0,d=d+this.G|0,u=u+this.H|0,this.set(o,r,f,s,x,i,d,u)}roundClean(){y(l)}destroy(){this.set(0,0,0,0,0,0,0,0),y(this.buffer)}},U=class extends B{constructor(){super(32);a(this,"A",b[0]|0);a(this,"B",b[1]|0);a(this,"C",b[2]|0);a(this,"D",b[3]|0);a(this,"E",b[4]|0);a(this,"F",b[5]|0);a(this,"G",b[6]|0);a(this,"H",b[7]|0)}};var V=F(()=>new U,I(1));return $(v);})();

// Hash local files in bounded slices, including multi-gigabyte original models.
// A new file supersedes any unfinished verification in this worker.
const sliceSize = 2 * 1024 * 1024
let current = 0
self.onmessage = async ({data: file}) => {
  const run = ++current
  try {
    if (!(file instanceof Blob) || !Number.isSafeInteger(file.size)) throw Error('Invalid file')
    const hash = verificationHashes.sha256.create()
    let loaded = 0
    while (loaded < file.size) {
      const end = Math.min(loaded + sliceSize, file.size)
      const bytes = new Uint8Array(await file.slice(loaded, end).arrayBuffer())
      if (run !== current) return
      if (bytes.length !== end - loaded) throw Error('Incomplete file')
      hash.update(bytes)
      loaded = end
      self.postMessage({loaded})
    }
    self.postMessage({hash: verificationHashes.bytesToHex(hash.digest())})
  } catch {
    if (run === current) self.postMessage({error: true})
  }
}
