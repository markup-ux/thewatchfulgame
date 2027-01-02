// Loaded on demand. All imports and GLBs stay on this computer.
import {
  Scene, PerspectiveCamera, WebGLRenderer, PMREMGenerator, HemisphereLight,
  DirectionalLight, Vector3, Box3, Spherical, AnimationMixer, NoToneMapping, NeutralToneMapping
} from './three/three.module.min.js'
import { GLTFLoader } from './three/GLTFLoader.js'
import { OrbitControls } from './three/OrbitControls.js'
import { RoomEnvironment } from './three/RoomEnvironment.js'
import * as THREE from './three/three.module.min.js'

const node = id => document.getElementById(id)
const canvas = node('model')
const loader = new GLTFLoader()
const scene = new Scene()
const camera = new PerspectiveCamera(24,1,.001,10000)
const cameraBounds = new Box3()
let renderer, current, frame, previousTime

function init() {
  if (renderer) return
  renderer = new WebGLRenderer({canvas, antialias:true, alpha:true})
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room,.03).texture
  room.dispose()
  pmrem.dispose()
  scene.environmentIntensity = .6
  scene.add(new HemisphereLight(0xffffff,0xb7c2db,1.08))
  for (const [x,y,z,p,c] of [[4,8,3,1.96,0xfff1de],[-2,3,-4,2.4,0xb0deff],[-4,2,4,.6,0xefffff]]) {
    const light = new DirectionalLight(c,p)
    light.position.set(x,y,z)
    scene.add(light)
  }
  new ResizeObserver(resize).observe(canvas.parentElement)
  canvas.addEventListener('webglcontextrestored',invalidate)
}

function dispose(root) {
  const resources = new Set()
  root.traverse(object => {
    if (object.geometry) resources.add(object.geometry)
    if (object.skeleton) resources.add(object.skeleton)
    if (object.isInstancedMesh) resources.add(object)
    for (const material of [object.material].flat()) {
      if (!material) continue
      resources.add(material)
      for (const value of Object.values(material)) if (value?.isTexture) {
        resources.add(value)
        resources.add(value.image)
      }
    }
  })
  for (const resource of resources) {
    resource?.dispose?.()
    resource?.close?.()
  }
}

export function clear() {
  cancelAnimationFrame(frame)
  frame = previousTime = 0
  if (!current) return
  const {controls,mixer,model} = current
  current.vehicle?.dispose()
  current = null
  controls.dispose()
  mixer?.stopAllAction()
  mixer?.uncacheRoot(model)
  scene.remove(model)
  dispose(model)
  renderer.renderLists.dispose()
}

function draw(now) {
  frame = 0
  if (!current) return
  if (current.vehicle) {
    // Nocturne's paint and door backing are only millimetres apart. Fit the
    // depth range to the car in camera space, even after panning or zooming.
    camera.updateMatrixWorld()
    cameraBounds.copy(current.bounds).applyMatrix4(camera.matrixWorldInverse)
    const margin = current.scale*.02
    camera.near = Math.max(current.scale*.002, -cameraBounds.max.z-margin)
    camera.far = Math.max(current.scale, -cameraBounds.min.z+margin)
    camera.updateProjectionMatrix()
  }
  if (current.playing) {
    current.mixer.update(previousTime ? Math.min((now-previousTime)/1000,.1) : 0)
    previousTime = now
    invalidate()
  }
  renderer.render(scene,camera)
}
function invalidate() {
  if (current && !frame) frame = requestAnimationFrame(draw)
}

export function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!current || !w || !h) return
  const {center,view,scale,controls,fit} = current
  renderer.setPixelRatio(window.devicePixelRatio || 1)
  renderer.setSize(w,h,false)
  camera.aspect = w/h
  if (current.vehicle) {
    // Switching to or from the cabin moves a door or canopy and resets the view.
    current.bounds.setFromObject(current.model)
  } else {
    camera.near = scale*.002
    camera.far = scale*30
    camera.updateProjectionMatrix()
  }
  const clearance = h<415 ? 1.15 : 1
  const distance = current.vehicle ? current.vehicle.distance(camera.aspect) :
    scale*fit*clearance/Math.min(1,camera.aspect)
  // Preserve a manually chosen angle on resize and recalculate the home view.
  controls.minDistance = scale*.035
  controls.maxDistance = distance*5
  controls.target0.copy(center)
  controls.position0.copy(view).multiplyScalar(distance).add(center)
  if (!current.distance) controls.reset()
  else camera.position.sub(controls.target).multiplyScalar(distance/current.distance).add(controls.target)
  current.distance = distance
  controls.update()
  invalidate()
}

function zoom(factor) {
  if (!current) return
  const {target} = current.controls
  camera.position.sub(target).multiplyScalar(factor).add(target)
  current.controls.update()
}
node('zoom-in').onclick = () => zoom(.8)
node('zoom-out').onclick = () => zoom(1.25)
node('recenter').onclick = () => current?.controls.reset()
canvas.ondblclick = () => current?.controls.reset()
canvas.onkeydown = e => {
  if (!current || e.metaKey || e.altKey || e.ctrlKey) return
  const {controls} = current
  const offset = camera.position.clone().sub(controls.target)
  const sphere = new Spherical().setFromVector3(offset)
  const step = Math.PI/12
  switch (e.key) {
    case 'ArrowRight': sphere.theta -= step; break
    case 'ArrowLeft': sphere.theta += step; break
    case 'ArrowUp': sphere.phi -= step; break
    case 'ArrowDown': sphere.phi += step; break
    case '+': case '=': sphere.radius *= .8; break
    case '-': sphere.radius *= 1.25; break
    case 'Home': controls.reset(); e.preventDefault(); return
    default: return
  }
  e.preventDefault()
  camera.position.setFromSpherical(sphere.makeSafe()).add(controls.target)
  controls.update()
}

async function read(url,signal) {
  const response = await fetch(url,{signal})
  if (!response.ok) throw Error('GLB unavailable')
  const bytes = await response.arrayBuffer()
  signal.throwIfAborted()
  const gltf = await loader.parseAsync(bytes,'')
  try {
    signal.throwIfAborted()
    if (gltf.scene.children[0]?.name==='Auric') {
      await prepareAuricFinish(gltf,THREE)
      signal.throwIfAborted()
    }
  } catch (error) {
    dispose(gltf.scene)
    throw error
  }
  // Retain the exact downloaded bytes only for the active vehicle exporter.
  return {scene:gltf.scene,animations:gltf.animations,bytes}
}

// These details share a plane with the backing even at full depth precision.
// Bias only their preview materials, leaving the GLB and custom exports intact.
const raisedDetails = new Map([
  ['Redline', new Set(['Woven composite', 'Intake blackout', 'Polished blade'])],
  ['Sundog', new Set(['Buggy / Brushed nickel', 'Buggy / Exposed primer', 'Buggy / Sunlit edges'])]
])

function styleModel(model,hero,vehicle) {
  const details = raisedDetails.get(vehicle)
  model.traverse(o => {
    if (o.isSkinnedMesh) o.frustumCulled = false
    if (details?.has(o.material?.name)) {
      // Keep flush trim, fasteners and scuffs stable at grazing angles.
      o.material.polygonOffset = true
      o.material.polygonOffsetFactor = -.01
      o.material.polygonOffsetUnits = -4
    }
    if (hero === 'Kaden Wells') {
      const key = o.name.toLowerCase().replace(/[^a-z]/g,'')
      if (['eclipse','resistance','solstice'].includes(o.userData.Wardrobe)) {
        o.visible = o.userData.Wardrobe === 'resistance' && !key.includes('beard')
      }
      if (key.includes('cutjaw') || o.userData.UnderHelmet) o.visible = true
      if ((key.includes('beard') && key.includes('shadow')) || o.userData.Helmet) o.visible = false
    }
    if (o.material?.name === 'Tempest / Aurora') Object.assign(o.material,{
      blending:2, transparent:true, depthWrite:false, toneMapped:false, opacity:1
    })
  })
}

function play(enabled) {
  current.playing = enabled
  previousTime = 0
  node('motion-toggle').textContent = enabled ? 'Pause' : 'Play'
  invalidate()
}
node('motion-toggle').onclick = () => { if (current?.mixer) play(!current.playing) }

function animate(index) {
  const {mixer,actions} = current
  mixer.stopAllAction()
  const action = actions[index]
  if (!action) throw Error('Unknown motion')
  mixer.clipAction(action).reset().play()
  mixer.update(0)
  play(!matchMedia('(prefers-reduced-motion: reduce)').matches)
}

// Reuse the rig and keep the user's camera position when switching actions.
export async function display({url,hero,category,clip,extra,vehicle},signal) {
  init()
  if (current?.url===url && current.extra===extra && current.mixer && clip!=null) {
    animate(clip)
    return
  }
  clear()
  const {scene:model,animations,bytes} = await read(url,signal)
  try {
    let actions = animations
    if (extra) {
      const source = await read(extra,signal)
      actions = source.animations
      for (const action of actions) {
        action.tracks = action.tracks.filter(t=>model.getObjectByName(t.name.split('.')[0]))
      }
      dispose(source.scene)
    }
    signal.throwIfAborted()
    styleModel(model,hero,vehicle)
    const bounds = new Box3().setFromObject(model)
    const center = bounds.getCenter(new Vector3())
    const dimensions = bounds.getSize(new Vector3())
    const scale = Math.max(...dimensions.toArray())
    if (!Number.isFinite(scale) || !scale) throw Error('No geometry')
    const view = new Vector3(.67,.41,1)
    if (category==='Materials') view.set(0,0,1)
    if (category==='Environments') view.set(.64,.96,1)
    if (category==='Equipment') view.set(1,.24,.52)
    if (category==='Wildlife') view.set(.95,.22,.64)
    if (hero) view.set(1,.1,.45)
    view.normalize()
    // Wide, deep areas need extra space around their corners at oblique angles.
    const fit = hero ? (clip!=null ? 2.95 : 2.68) :
      ({Materials:2.62,Environments:3.45,Objects:3.19,Wildlife:3.22})[category] || 2.85
    const meridian = vehicle==='Auric'||vehicle==='Selene'
    renderer.toneMapping = meridian ? THREE.AgXToneMapping :
      category==='Environments' ? NeutralToneMapping : NoToneMapping
    renderer.toneMappingExposure = category==='Environments' ? .72 : 1
    const controls = new OrbitControls(camera,canvas)
    controls.addEventListener('change',invalidate)
    controls.rotateSpeed = .78
    controls.screenSpacePanning = true
    current = {model,controls,url,extra,actions,scale,center,bounds,fit,view}
    scene.add(model)
    if (vehicle && window.vehicleUI) {
      current.vehicle = window.vehicleUI.mount({
        name:vehicle, source:bytes, THREE, model, dimensions, center, view, invalidate,
        resetView() {
          // Recompute home from the selected angle and the live gallery size.
          current.distance = 0
          resize()
        }
      })
    }
    node('motion-toggle').hidden = clip==null
    canvas.setAttribute('aria-label', (hero || node('model-name').textContent)+' in 3D')
    if (clip!=null) {
      current.mixer = new AnimationMixer(model)
      animate(clip)
    }
  } catch (error) {
    if (current?.model===model) clear()
    else dispose(model)
    throw error
  }
}
