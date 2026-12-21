// The offline mesh pass and the interactive layer share the same world frame.
export const views={
  Overview:{bounds:[-1560,-1140,1560,2100],lift:1.55,file:'overview'},
  Mirrorwater:{bounds:[-510,-510,510,480],lift:1.35,file:'mirrorwater'},
  Sumir:{bounds:[-500,680,1420,2090],lift:1.12,file:'sumir'},
  'Winter Court':{bounds:[-1120,1120,-550,1680],lift:1.1,file:'winter'}
}

export function projection({bounds:[left,top,right,bottom],lift}){
  return {center:(left+right)/2,top,width:right-left,depth:bottom-top,lift,
    inset:.14,span:.81,farScale:.83,spread:.32}
}

export function projectPoint(frame,x,z,y=0){
  const t=(z-frame.top)/frame.depth
  return [.5+(x-frame.center)/frame.width*(frame.farScale+frame.spread*t),
    frame.inset+frame.span*(t-y*frame.lift/frame.depth)]
}
