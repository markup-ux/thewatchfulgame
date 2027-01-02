// Classic script, also concatenated into the game. A selection describes the
// entire current finish. Omitted or invalid swatches revert to the factory.
function createVehiclePaint(root,id){
  // Exact GLB material names. The first available finish in each list is the
  // reference swatch. Keep glazing, tyres, brakes and instrument panels out.
  const coachwork={
    body:['Coachwork'],trim:['Frame'],accent:['Accent'],
    headlights:['Projector'],taillights:['Stop lamp']
  }
  const groups={
    amaranth:coachwork,
    selene:coachwork,
    auric:{...coachwork,body:['Coachwork','Deep enamel'],interior:['Upholstery','Side bolsters','Steering grip']},
    aureole:{...coachwork,wheelLights:['Turbine']},
    citrine:{
      ...coachwork,body:['Coachwork','Canyon lower panels'],trim:['Frame','Metallic belt'],
      headlights:['Projector','Shoulder lights'],taillights:['Stop lamp','Perimeter light'],
      interior:['Upholstery','Side bolsters','Steering grip','Carbon black hide','Suede grip']
    },
    nautilus:{...coachwork,body:['Coachwork','Deep enamel']},
    red:{
      body:['Obsidian lacquer','Graphite enamel'],
      trim:['Satin armour','Woven composite'],
      accent:['Burnt titanium','Polished blade'],
      headlights:['Daytime running lights'],
      // These three layers belong to the same rear light clusters.
      taillights:['Tail LED','Hot filament','Crimson running lights']
    },
    orange:{
      body:['Buggy / Marigold lacquer','Buggy / Deep orange','Buggy / Sunlit edges','Buggy / Ochre'],
      trim:['Buggy / Gunmetal','Buggy / Anodized aluminium','Buggy / Galvanised'],
      accent:['Buggy / Hot titanium','Buggy / Heat shield','Buggy / Brushed nickel'],
      headlights:['Buggy / Day running lamp'],
      taillights:['Buggy / Rear position lights','Buggy / Brake light guide']
    },
    steel:{
      body:['Molybdenum armour','Blued steel'],
      trim:['Forged titanium','Rolled graphite','Milled steel'],
      accent:['Copper spring','Burnished alloy','Bright bevel'],
      headlights:['Ice white running lamp'],
      taillights:['Brake lamp']
    },
    suv:{
      body:['Coachwork / Midnight lacquer','Coachwork / Raven upper facets','Coachwork / Onyx','Coachwork / Ridge'],
      trim:['Coachwork / Satin lower armour','Coachwork / Tempered graphite','Coachwork / Shadow chrome',
        'Touring / Piano black','Black chrome','Inset graphite'],
      accent:['Coachwork / Champagne','Coachwork / Burnished gilt','Champagne thread','Brushed bronze'],
      headlights:['Daylight LED','Light guide'],
      taillights:['Coachwork / Ruby LED','Coachwork / Scarlet reflector','Coachwork / Laser red glass','Coachwork / Garnet optical bed'],
      interior:['Perforated nappa','Carbon black hide','Coachwork / Espresso nappa','Coachwork / Lining','Suede grip','Satin ebony']
    }
  }
  const labels={body:'Body',trim:'Trim',accent:'Accents',wheels:'Wheels',wheelLights:'Rim LEDs',
    headlights:'Headlights',taillights:'Taillights',interior:['nautilus','auric'].includes(id)?'Saddle':'Interior'}
  if(!Object.prototype.hasOwnProperty.call(groups,id))return {parts:[],apply(){}}
  const finishes={...groups[id]}
  if(!finishes.interior)finishes.interior=['Upholstery','Side bolsters','Headlining','Cabin seams','Steering grip']
  finishes.wheels=id==='suv'?['Touring / Piano black','Black chrome','Brushed palladium','Inset graphite']:
    ['Black oxide','Black chrome','Steel rings','Bead / bright edge']
  if(id==='red')finishes.wheelLights=['Diode red','Anodized red']

  // On the SUV the same material object can serve both grille and rims.
  // Scope clones to this instance and paint group, retaining sharing across
  // all four wheels. Do not mutate the loader's shared source materials.
  const sets=Object.keys(labels).filter(key=>finishes[key]).map(key=>({
    key,materials:new Map(),wheel:key==='wheels'||key==='wheelLights'
  }))
  function assign(source,wheel){
    if(!source?.color)return source
    // The quad's enamel shoes rotate with its rear wheels. Keep that enamel
    // and the matching hub ornaments linked to the body and accent swatches.
    if(wheel&&['Coachwork','Accent'].includes(source.name))wheel=false
    const set=sets.find(g=>g.wheel===wheel&&finishes[g.key].includes(source.name))
    if(!set)return source
    if(!set.materials.has(source)){
      const material=source.clone()
      // Three does not copy compile hooks when cloning a paint swatch.
      if(source.roughnessMap?.userData?.burnish16)material.onBeforeCompile=source.onBeforeCompile
      const color=source.color.clone(),emissive=source.emissive?.clone()
      const srgb=color.clone().convertLinearToSRGB()
      const tone=(Math.max(srgb.r,srgb.g,srgb.b)+Math.min(srgb.r,srgb.g,srgb.b))*.5
      set.materials.set(source,{material,color,emissive,tone,
        peak:emissive?Math.max(emissive.r,emissive.g,emissive.b):0})
    }
    return set.materials.get(source).material
  }
  root.traverse(o=>{
    if(!o.isMesh)return
    let wheel=false
    for(let node=o;node;node=node.parent){
      if(/^Wheel_(Front|Rear)_[LR](_|$)/.test(node.name)||(id==='citrine'&&/^Spare(_|$)/.test(node.name))){wheel=true;break}
      if(node===root)break
    }
    o.material=Array.isArray(o.material)?o.material.map(m=>assign(m,wheel)):assign(o.material,wheel)
  })
  const parts=[]
  for(const set of sets){
    if(!set.materials.size)continue
    const {key}=set,order=finishes[key]
    const anchor=[...set.materials.values()].sort((a,b)=>order.indexOf(a.material.name)-order.indexOf(b.material.name))[0]
    set.color='#'+(anchor.peak>0?anchor.emissive:anchor.color).getHexString()
    set.target=anchor.color.clone()
    // Relate the other finishes to the reference using display-space tones.
    // Preserve darker undercoats and bright milled edges on saturated paints.
    for(const f of set.materials.values()){
      const d=f.tone-anchor.tone
      f.level=d<0?.75*d/anchor.tone:.75*d/Math.max(.001,1-anchor.tone)
      // Emissive swatches already contain the anchor's factory brightness.
      // Use a ratio so adjusting a dim lamp by one shade won't dim it twice.
      f.emissionScale=f.peak/(anchor.peak||1)
    }
    parts.push({key,label:labels[key],color:set.color})
  }
  function apply(selection){
    for(const set of sets){
      if(!set.materials.size)continue
      const value=selection?.[set.key]
      const custom=typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)&&value.toLowerCase()!==set.color
      if(custom)set.target.setHex(parseInt(value.slice(1),16))
      for(const {material,color,emissive,emissionScale,level} of set.materials.values()){
        if(!custom){
          material.color.copy(color)
          if(emissive)material.emissive.copy(emissive)
          continue
        }
        material.color.copy(set.target)
        if(level){
          material.color.convertLinearToSRGB().multiplyScalar(1-Math.abs(level))
          if(level>0)material.color.addScalar(level)
          material.color.convertSRGBToLinear()
        }
        // Preserve the original relative LED strengths and emissiveIntensity.
        if(emissionScale>0)material.emissive.copy(set.target).multiplyScalar(emissionScale)
      }
    }
  }
  return {parts,apply}
}
