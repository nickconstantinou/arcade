import * as THREE from "../vendor/three.module.js";
import { SIZE, OBJECTIVE, DEFENCES, ENEMIES } from "./levels.mjs";

// Original procedural miniature scenery. Reused geometry, instanced crowds and
// contact shadows keep the scene cheap enough to scale without changing rules.
export function createArt(canvas) {
 const scene=new THREE.Scene();
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
 const camera=new THREE.OrthographicCamera(-10,10,10,-10,.1,100);
 camera.position.set(15,19,21);camera.lookAt(6,0,6);
 const hemi=new THREE.HemisphereLight(0xc5e5ff,0x8b6245,2.0),sun=new THREE.DirectionalLight(0xffd3a4,2.7);
 sun.position.set(-9,16,9);scene.add(hemi,sun);
 const fill=new THREE.DirectionalLight(0x8ebdff,.55);fill.position.set(10,8,-12);scene.add(fill);
 const board=new THREE.Group(),structures=new THREE.Group();scene.add(board,structures);
 const dummy=new THREE.Object3D(),c=new THREE.Color(),ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
 const plane=new THREE.Plane(new THREE.Vector3(0,1,0),0),intersection=new THREE.Vector3();
 const materials=new Map(),geometries={
  box:new THREE.BoxGeometry(1,1,1),sphere:new THREE.SphereGeometry(.5,10,8),cone:new THREE.ConeGeometry(.5,1,7),
  cylinder:new THREE.CylinderGeometry(.5,.5,1,10),torus:new THREE.TorusGeometry(.36,.085,6,12),
  rock:new THREE.DodecahedronGeometry(.5,0),disc:new THREE.CircleGeometry(.5,16)
 };
 const shadowMaterial=new THREE.MeshBasicMaterial({color:0x142520,transparent:true,opacity:.22,depthWrite:false});
 const mat=(color,emissive=0)=>{const key=color+":"+emissive;if(!materials.has(key))materials.set(key,new THREE.MeshStandardMaterial({color,roughness:.88,metalness:.05,emissive,emissiveIntensity:emissive?.7:0}));return materials.get(key);};
 function mesh(parent,shape,color,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0,emissive=0){
  const m=new THREE.Mesh(geometries[shape],mat(color,emissive));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.set(rx,ry,rz);parent.add(m);return m;
 }
 const box=(p,col,x,y,z,sx,sy,sz,ry=0,em=0)=>mesh(p,"box",col,x,y,z,sx,sy,sz,0,ry,0,em);
 function shadow(p,x,z,sx,sz){const m=new THREE.Mesh(geometries.disc,shadowMaterial);m.position.set(x,.015,z);m.rotation.x=-Math.PI/2;m.scale.set(sx,sz,1);p.add(m);}
 function group(p,x=0,y=0,z=0){const g=new THREE.Group();g.position.set(x,y,z);p.add(g);return g;}
 function roof(p,x,y,z,width,length,height,col){
  const shape=new THREE.Shape();shape.moveTo(-width/2,0);shape.lineTo(width/2,0);shape.lineTo(0,height);shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:length,bevelEnabled:false});geo.translate(0,0,-length/2);
  const m=new THREE.Mesh(geo,mat(col));m.position.set(x,y,z);m.userData.owned=true;p.add(m);
  // ridge and individual raised seam lines
  box(p,0x55473b,x,y+height+.025,z,.10,.07,length+.08);
  for(let j=0;j<length;j+=.22){
   const z1=z-length/2+j;const sl=Math.hypot(width/2,height);
   const a=box(p,col,x-width/4,y+height/2+.025,z1,sl,.045,.035);a.rotation.z=Math.atan2(height,width/2);
   const b=box(p,col,x+width/4,y+height/2+.025,z1,sl,.045,.035);b.rotation.z=-Math.atan2(height,width/2);
  }
 }
 function window(p,x,y,z,rotation=0,w=.33,h=.4){
  const g=group(p,x,y,z);g.rotation.y=rotation;
  box(g,0x423c35,0,0,.01,w+.08,h+.08,.07);
  box(g,0xffd18b,0,0,.056,w,h,.04,0,0xfeb25b);
  box(g,0x755c48,0,0,.084,.035,h,.025);box(g,0x755c48,0,0,.084,w,.035,.025);
  box(g,0xc7b697,0,-h/2-.05,.09,w+.12,.06,.14);
 }
 function tree(p,x,z,height=1.5,seed=0){
  const g=group(p,x,0,z);shadow(g,.03,0,.8,.7);
  mesh(g,"cylinder",0x71503a,0,height*.28,0,.14,height*.57,.14);
  if(seed%2){for(let i=0;i<3;i++)mesh(g,"cone",[0x3b6450,0x4d7557,0x60865d][i],0,height*(.48+i*.21),0,(.94-i*.22)*height/1.5,height*.53,(.94-i*.22)*height/1.5);}
  else {for(let i=0;i<4;i++){const a=i*Math.PI/2;mesh(g,"rock",[0x496b45,0x628050,0x55764c,0x78915a][i],Math.cos(a)*.19,height*.74+(i===3?.22:0),Math.sin(a)*.19,.85,.95,.85,0,i,0);}}
 }
 function fence(p,x,z,rotation=0){const g=group(p,x,0,z);g.rotation.y=rotation;for(const xx of [-.42,.42])box(g,0x846344,xx,.31,0,.08,.64,.10);for(const y of [.18,.43])box(g,0xb79868,0,y,0,.92,.085,.055);}
 function car(p,x,z,col,rotation=0){
  const g=group(p,x,0,z);g.rotation.y=rotation;shadow(g,0,0,1.05,.66);
  box(g,0x3b4544,0,.12,0,.96,.15,.49);box(g,col,0,.24,0,1.02,.23,.54);box(g,col,-.09,.42,0,.52,.21,.46);
  box(g,0x263d45,.19,.43,0,.035,.16,.39);box(g,0x263d45,-.37,.43,0,.035,.16,.39);
  for(const xx of [-.3,.3])for(const zz of [-.25,.25])mesh(g,"cylinder",0x242b29,xx,.13,zz,.24,.09,.24,Math.PI/2);
  for(const zz of [-.18,.18])box(g,0xf6d498,.52,.25,zz,.04,.10,.13,0,0x915d24);
  box(g,0xaaa89a,.53,.13,0,.06,.08,.52);
 }
 function building(theme,objective=OBJECTIVE,maze=false){
  const g=group(board,objective%SIZE,0,Math.floor(objective/SIZE)),type=theme.prop;g.scale.setScalar(maze?.58:.86);shadow(g,.1,.15,2.3,1.9);
  const w=1.55,l=1.26,h=type==="crate"?1.22:1.08;
  box(g,0x7b7162,0,.10,0,w+.12,.19,l+.12);
  box(g,theme.wall,0,h/2+.16,0,w,h,l);
  for(let j=0;j<5;j++)box(g,theme.wall,0,.22+j*.19,l/2+.013,w+.015,.035,.045);
  for(const x of [-w/2,w/2])for(const z of [-l/2,l/2])box(g,0x886b50,x,h/2+.16,z,.07,h,.07);
  if(type==="crate"||type==="rock"){
   box(g,theme.roof,0,h+.24,0,w+.16,.17,l+.18);
   for(const x of [-.55,0,.55])box(g,0x7f9090,x,h+.36,0,.10,.08,l);
   for(const x of [-.45,.45])mesh(g,"cylinder",0x687778,x,h+.52,-.31,.20,.30,.20);
   if(type==="rock"){mesh(g,"cylinder",0x9daba6,.45,1.8,-.3,.055,.95,.055);box(g,0xb0c8bd,.45,2.1,-.3,.49,.05,.05);}
  }else{
   roof(g,0,h+.14,0,w+.23,l+.21,.55,theme.roof);
   box(g,0x83634b,.46,1.64,-.31,.22,.63,.22);box(g,0x594c42,.46,1.98,-.31,.30,.09,.30);
  }
  box(g,0x634c38,0,.46,l/2+.035,.35,.67,.065);box(g,0xb99558,0,.43,l/2+.081,.28,.57,.04);
  mesh(g,"sphere",0xf0d49b,.10,.45,l/2+.11,.045,.045,.045);
  for(const x of [-.49,.49])window(g,x,.72,l/2+.04,0,.29,.37);
  for(const z of [-.32,.32])window(g,w/2+.035,.73,z,Math.PI/2,.29,.36);
  box(g,0x8d7155,0,.12,l/2+.18,.58,.17,.40);
  box(g,0xbba27a,0,.96,l/2+.28,.81,.09,.63);for(const x of [-.35,.35])box(g,0x9b7c57,x,.50,l/2+.51,.07,.9,.07);
  for(const x of [-.72,.72]){const z=l/2+.19;mesh(g,"cylinder",0x424d48,x,.65,z,.06,1.3,.06);box(g,0xffe1a3,x,1.31,z,.19,.10,.16,0,0xfcb750);}
  const lamp=new THREE.PointLight(0xffc27a,4,4.5,2);lamp.position.set(.1,1.5,.9);g.add(lamp);
  return lamp;
 }
 let current=null,night=0,lamp,grid,selection,rangeRing,quality=1,viewWidth=0,viewHeight=0;
 const models=new Map(),effects=[],maxEffects=200;
 function clearGroup(g){for(const child of [...g.children]){child.traverse(o=>{if(o.userData.owned)o.geometry?.dispose();if(o.userData.ownedMaterial)o.material?.dispose();if(o.isInstancedMesh)o.dispose();});g.remove(child);}}
 // Bake the unmoving diorama into shared geometry/material batches. Animated
 // turrets, the selection, and the one settlement lamp remain independent.
 function batchScenery(){
  board.updateMatrixWorld(true);
  const batches=new Map();
  board.traverse(o=>{
   if(!o.isMesh||o.isInstancedMesh||o.userData.owned||Array.isArray(o.material))return;
   const key=o.geometry.uuid+":"+o.material.uuid;
   if(!batches.has(key))batches.set(key,[]);
   batches.get(key).push(o);
  });
  for(const meshes of batches.values()){
   if(meshes.length<2)continue;
   const batch=new THREE.InstancedMesh(meshes[0].geometry,meshes[0].material,meshes.length);
   meshes.forEach((m,i)=>{batch.setMatrixAt(i,m.matrixWorld);m.parent.remove(m);});
   batch.computeBoundingSphere();board.add(batch);
  }
 }
 function mazeScenery(level,t){
  const x=t%SIZE,z=Math.floor(t/SIZE),theme=level.theme,id=level.id;
  const g=group(board,x,0,z);shadow(g,0,0,.94,.94);
  if(id===0){
   if(t%4===0){box(g,theme.wall,0,.31,0,.79,.62,.78);roof(g,0,.62,0,.87,.86,.32,theme.roof);window(g,0,.35,.40,0,.19,.20);}
   else {box(g,0x526a45,0,.24,0,.91,.48,.91);for(const a of [-.25,.25])mesh(g,"rock",0x708448,a,.43,0,.48,.38,.85);}
  }else if(id===1){
   box(g,t%3===0?0x936344:t%3===1?0x456a79:0x9a8262,0,.37,0,.91,.74,.92);
   for(const a of [-.33,0,.33])box(g,0x9da29a,a,.38,.47,.035,.65,.035);
  }else if(id===2){
   box(g,t%2?0xad8066:0xc4a88d,0,.48,0,.92,.96,.92);box(g,theme.roof,0,.99,0,.96,.10,.96);
   if(t%3===0){window(g,0,.66,.47,0,.24,.23);box(g,0xa75140,0,.34,.48,.79,.09,.13);}
  }else if(id===3){
   if(t%3===0){box(g,0xd8c6a4,0,.32,0,.87,.52,.67);box(g,theme.roof,0,.62,0,.91,.09,.71);window(g,0,.36,.35,0,.33,.19);}
   else {box(g,0xa88b60,0,.14,0,.92,.28,.92);fence(g,0,0,t%2?Math.PI/2:0);}
  }else if(id===4){
   box(g,0x7c857e,0,.30,0,.97,.60,.97);box(g,0xa7aea3,0,.63,0,.99,.09,.99);
   for(const a of [-.25,.25])box(g,0x59675c,a,.14,.49,.31,.17,.05);
  }else if(id===5){
   box(g,0xd1d3c9,0,.43,0,.92,.86,.92);box(g,0x728a94,0,.89,0,.96,.10,.96);
   for(const a of [-.24,.24])box(g,0x587d8a,a,.51,.47,.26,.29,.04);
  }else if(id===6){
   box(g,0x8b858f,0,.22,0,.94,.44,.94);box(g,t%2?0x936487:0x63818d,0,.46,0,.93,.09,.93);
   box(g,0xd4ab73,0,.29,.48,.60,.07,.025,0,0x6d4a2d);
  }else{
   if(t%3===0){car(g,0,0,t%2?0x976b48:0x64716d,Math.PI/2);}
   else for(const a of [-.23,.23]){mesh(g,"cylinder",0x444440,a,.17,0,.40,.28,.40);mesh(g,"cylinder",0x7a6c5a,a,.34,0,.37,.08,.37);}
  }
 }
 function build(level){
  current=level;clearGroup(board);clearGroup(structures);models.clear();effects.length=0;
  const theme=level.theme,maze=level.objective!==undefined;scene.background=new THREE.Color(0x263c3d);scene.fog=null;
  box(board,theme.edge,6,-.38,6,13.32,.65,13.32);box(board,0x363f35,6,-.76,6,13.48,.16,13.48);
  const tiles=new THREE.InstancedMesh(geometries.box,mat(0xffffff),SIZE*SIZE);
  const roadColor=new THREE.Color(theme.road),groundColor=new THREE.Color(theme.ground);
  for(let t=0;t<SIZE*SIZE;t++){const x=t%SIZE,z=Math.floor(t/SIZE),road=maze?!level.scenery.includes(t):x===6||z===6;
   dummy.position.set(x,-.055,z);dummy.rotation.set(0,0,0);dummy.scale.set(.99,.13,.99);dummy.updateMatrix();tiles.setMatrixAt(t,dummy.matrix);
   c.copy(road?roadColor:groundColor).multiplyScalar(.91+((t*79+19)%19)/110);tiles.setColorAt(t,c);
  }board.add(tiles);
  // Road markings, boundary rocks, fields and grass are decorative, never collision geometry.
  if(!maze&&theme.prop!=="tree"&&theme.prop!=="ruin")for(let i=0;i<SIZE;i++)if(i!==6){box(board,0xd8cead,6,.018,i,.04,.012,.47);box(board,0xd8cead,i,.018,6,.47,.012,.04);}
  for(let i=0;i<SIZE;i++){
   for(const [x,z,rot] of [[i,-.68,0],[i,12.68,0],[-.68,i,Math.PI/2],[12.68,i,Math.PI/2]]){
    if(level.gates.some(t=>Math.abs(t%SIZE-x)<.9&&Math.abs(Math.floor(t/SIZE)-z)<.9))continue;
    if(i%3===0)fence(board,x,z,rot);
    else if(i%4===0)mesh(board,"rock",0x747b66,x,.11,z,.28,.27,.22,0,i);
   }
  }
  for(const t of level.scenery){
   const x=t%SIZE,z=Math.floor(t/SIZE);
   if(maze)mazeScenery(level,t);
   else if(theme.prop==="tree")tree(board,x,z,1.25+(t%3)*.23,t);
   else if(theme.prop==="car")car(board,x,z,t%2?0x925646:0x506f74,(t%4)*Math.PI/2);
   else if(theme.prop==="crate"){
    shadow(board,x,z,.95,.9);for(let k=0;k<2;k++){box(board,t%2?0x9c7048:0x6d8182,x,.23+k*.43,z,.83,.43,.83);for(const zz of [-.43,.43])box(board,0xb9a27a,x,.23+k*.43,z+zz,.75,.055,.04);}
   }else if(theme.prop==="ruin"){
    shadow(board,x,z,.95,.88);box(board,0x9c795d,x-.25,.40,z,.32,.8,.84);box(board,0xc2a27b,x+.06,.23,z+.27,.62,.46,.28);for(let k=0;k<3;k++)mesh(board,"rock",0x826853,x+.25,.10,z-.25+k*.17,.22,.2,.17,0,k);
   }else {shadow(board,x,z,.85,.75);mesh(board,"rock",0x8c9890,x,.42,z,.95,.83,.83,.15,t,.3);mesh(board,"rock",0x62746e,x+.25,.18,z-.21,.42,.36,.45,0,t);}
  }
  if(!maze){const grass=new THREE.InstancedMesh(geometries.cone,mat(0x667f50),110);
  for(let i=0;i<110;i++){const x=(i*67%1261)/100-.3,z=(i*127%1261)/100-.3;dummy.position.set(x,.06,z);dummy.rotation.set(.12,i,0);dummy.scale.set(.045,.17+(i%4)*.025,.045);dummy.updateMatrix();grass.setMatrixAt(i,dummy.matrix);}board.add(grass);}
  lamp=building(theme,level.objective??OBJECTIVE,maze);
  // Clear, high-contrast spawn chevrons, including at night.
  for(const t of level.gates){const x=t%SIZE,z=Math.floor(t/SIZE),g=group(board,x,.035,z);g.rotation.y=Math.atan2((level.objective??OBJECTIVE)%SIZE-x,Math.floor((level.objective??OBJECTIVE)/SIZE)-z);const a=box(g,0xe4b278,-.15,0,.02,.45,.028,.08,Math.PI/4,0xa35223),b=box(g,0xe4b278,.15,0,.02,.45,.028,.08,-Math.PI/4,0xa35223);}
  batchScenery();
  const lines=[];for(let i=0;i<=SIZE;i++){lines.push(i-.5,.026,-.5,i-.5,.026,12.5,-.5,.026,i-.5,12.5,.026,i-.5);}
  const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(lines,3));grid=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xe7e2bb,transparent:true,opacity:.30}));grid.userData.owned=true;grid.userData.ownedMaterial=true;board.add(grid);
  selection=mesh(board,"box",0xeff4aa,0,.02,0,.96,.035,.96,0,0,0,0x727c36);selection.material=new THREE.MeshBasicMaterial({color:0xe3eaa5,transparent:true,opacity:.34,depthWrite:false});selection.userData.ownedMaterial=true;selection.visible=false;
  const ringGeo=new THREE.RingGeometry(.98,1,72);rangeRing=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color:0xf4d5a1,transparent:true,opacity:.62,side:THREE.DoubleSide,depthWrite:false}));rangeRing.rotation.x=-Math.PI/2;rangeRing.position.y=.045;rangeRing.userData.owned=true;rangeRing.userData.ownedMaterial=true;board.add(rangeRing);rangeRing.visible=false;
 }
 function defence(s){
  const x=s.tile%SIZE,z=Math.floor(s.tile/SIZE),g=group(structures,x,0,z),d=DEFENCES[s.kind];
  shadow(g,0,0,.88,.85);const body=group(g);let turret=null;
  const steel=0x627776,dark=0x354b4d,brass=0xc8a46e;
  if(s.hazard){
   for(const xx of [-.22,.22]){mesh(body,"cylinder",0xc05b31,xx,.35,0,.37,.68,.37);for(const y of [.16,.55])mesh(body,"cylinder",0xf1bc67,xx,y,0,.39,.075,.39);}
  }else if(s.kind==="barricade"){
   for(const x of [-.37,.37]){box(body,0x604633,x,.39,0,.14,.78,.17);box(body,0xb88c5a,x,.82,0,.19,.09,.20);}
   for(let j=0;j<3;j++){const p=box(body,0xa97a49,0,.18+j*.22,0,.91,.17,.24);if(j===1)p.rotation.z=.05;}
   const brace=box(body,0xd0a36b,0,.43,.15,.82,.12,.08);brace.rotation.z=.58;
   if(s.tier>1)for(const zz of [-.22,.22])box(body,steel,0,.26,zz,.93,.18,.12);
  }else if(s.kind==="spike"){
   box(body,0x504d42,0,.07,0,.88,.14,.88);
   for(const xx of [-.25,0,.25])for(const zz of [-.25,0,.25])mesh(body,"cone",0xc6d2ce,xx,.24,zz,.15,.36,.15);
  }else{
   box(body,dark,0,.12,0,.88,.24,.88);box(body,steel,0,.27,0,.73,.13,.73);
   for(const xx of [-.31,.31])for(const zz of [-.31,.31])mesh(body,"cylinder",brass,xx,.35,zz,.075,.05,.075);
   mesh(body,"cylinder",dark,0,.42,0,.50,.20,.50);
   turret=group(body,0,.55,0);
   if(s.kind==="gun"){
    box(turret,0x87938a,0,.06,0,.40,.32,.48);box(turret,dark,0,.06,.29,.23,.22,.19);
    for(const xx of [-.08,.08])mesh(turret,"cylinder",brass,xx,.09,.42,.07,.62,.07,Math.PI/2);
    box(turret,0xc5a369,0,.20,-.02,.27,.075,.30);
   }else if(s.kind==="flame"){
    for(const xx of [-.19,.19])mesh(turret,"cylinder",0xe39a54,xx,.09,-.13,.19,.43,.19,Math.PI/2);
    box(turret,dark,0,.09,0,.29,.30,.42);mesh(turret,"cylinder",0xc37b47,0,.10,.36,.17,.61,.17,Math.PI/2);
   }else if(s.kind==="mortar"){
    box(turret,steel,0,.05,0,.45,.25,.45);const barrel=group(turret,0,.13,.01);barrel.rotation.x=.46;
    mesh(barrel,"cylinder",0xa6aaa0,0,.25,.04,.25,.68,.25);mesh(barrel,"cylinder",0x323f3c,0,.61,.04,.29,.10,.29);
   }else{
    mesh(turret,"cylinder",dark,0,.27,0,.17,.62,.17);
    for(let j=0;j<3;j++)mesh(turret,"torus",0x8edbe9,0,.15+j*.19,0,.67,.67,.67,Math.PI/2,0,0,0x37758a);
    mesh(turret,"sphere",0xd0f9ff,0,.68,0,.27,.27,.27,0,0,0,0x59c9ff);
   }
  }
  for(let i=1;i<s.tier;i++)box(g,0xe3bd72,-.31+i*.2,.08,.46,.14,.10,.10,0,0x533b15);
  const health=group(g,0,s.kind==="barricade"?1.01:1.3,0);health.quaternion.copy(camera.quaternion);
  box(health,0x2f3633,0,0,0,.74,.065,.02);const bar=box(health,0xe4bf77,0,0,.015,.70,.04,.02);
  return{g,body,turret,health,bar,kind:s.kind,tier:s.tier,hazard:s.hazard,recoil:0};
 }
 function inst(shape,capacity,material=mat(0xffffff)){
  const m=new THREE.InstancedMesh(geometries[shape],material,capacity);m.count=0;m.frustumCulled=false;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(m);return m;
 }
 const parts={shadow:inst("disc",300,shadowMaterial),torso:inst("box",300),belly:inst("sphere",300),head:inst("sphere",300),arms:inst("box",600),legs:inst("box",600),eyes:inst("box",600, new THREE.MeshBasicMaterial({color:0xffffff})),helmet:inst("rock",300),shoulder:inst("box",600)};
 const beams=inst("box",maxEffects,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.85})),sparks=inst("sphere",maxEffects,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.82})),smoke=inst("rock",maxEffects,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.32,depthWrite:false}));
 const fallenBody=inst("box",maxEffects),fallenHead=inst("sphere",maxEffects),debris=inst("box",maxEffects);
 const counts={};
 function stamp(m,key,x,y,z,sx,sy,sz,rx,ry,rz,color){
  const i=counts[key]||0;if(i>=m.instanceMatrix.count)return;
  dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(rx,ry,rz);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);if(m!==parts.shadow)m.setColorAt(i,c.set(color));counts[key]=i+1;
 }
 function crowd(run){
  for(const key of Object.keys(parts))counts[key]=0;
  for(const e of run.enemies){
   const d=ENEMIES[e.kind],s=d.scale,a=e.angle,sw=Math.sin(run.tick*.58+e.id*2.4),walk=e.cd>0?0:sw;
   // Offset shared path positions for legibility, without changing simulation.
   const off=((e.id%7)-3)*.035,x=e.x+Math.cos(a)*off,z=e.y-Math.sin(a)*off,base=.035+Math.abs(walk)*.025;
   const heavy=e.kind==="brute"||e.kind==="titan",armored=e.kind==="armored",bloater=e.kind==="bloater",runner=e.kind==="runner";
   const width=(heavy?.30:runner?.17:.23)*s,height=.30*s,skin=d.color,shirt=heavy?0x66584f:armored?0x556a75:bloater?0x8e7950:0x63736c;
   const local=(dx,dz)=>[x+dx*Math.cos(a)+dz*Math.sin(a),z-dx*Math.sin(a)+dz*Math.cos(a)];
   stamp(parts.shadow,"shadow",x,.027,z,.43*s,.37*s,1,-Math.PI/2,0,0,0);
   stamp(parts.torso,"torso",x,base+.36*s,z,width,height,.18*s,runner?.23:.10,a,0,shirt);
   if(bloater){const [bx,bz]=local(0,.03*s);stamp(parts.belly,"belly",bx,base+.34*s,bz,.39*s,.35*s,.32*s,0,a,0,0xa49851);}
   const [hx,hz]=local(0,.055*s);stamp(parts.head,"head",hx,base+.62*s,hz,.23*s,.24*s,.23*s,0,a,0,skin);
   if(armored||heavy)stamp(parts.helmet,"helmet",hx,base+.70*s,hz,.27*s,.12*s,.26*s,0,a,0,armored?0x556a75:0x71595e);
   for(const sign of [-1,1]){
    const [lx,lz]=local(sign*.067*s,walk*sign*.055*s);stamp(parts.legs,"legs",lx,base+.135*s,lz,.078*s,.25*s,.085*s,walk*sign*.55,a,0,0x39464a);
    const [ax,az]=local(sign*(width/2+.035*s),.095*s);stamp(parts.arms,"arms",ax,base+.43*s,az,.075*s,.10*s,.25*s,(e.cd>0?.35:walk*.12),a,sign*.12,skin);
    if(heavy||armored)stamp(parts.shoulder,"shoulder",ax,base+.48*s,az,.13*s,.12*s,.18*s,0,a,0,shirt);
    const [ex,ez]=local(sign*.048*s,.155*s);stamp(parts.eyes,"eyes",ex,base+.64*s,ez,.032*s,.025*s,.019*s,0,a,0,0xffd17e);
   }
  }
  for(const [key,m] of Object.entries(parts)){m.count=counts[key]||0;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
 }
 function pushEffect(effect){if(effects.length<maxEffects*(quality===0?.45:1))effects.push(effect);}
 function addEvents(events){
  for(const e of events){
   if(e.kind==="fire"){
    const x=e.tile%SIZE,z=Math.floor(e.tile/SIZE),color=e.weapon==="tesla"?0x9beaff:e.weapon==="flame"?0xff8640:0xffdd8d;
    const model=models.get(e.tile);if(model)model.recoil=1;
    pushEffect({type:"beam",x,z,tx:e.x,tz:e.y,color,life:.12,max:.12});
    if(e.weapon!=="spike"){pushEffect({type:"spark",x,z,y:.85,color,life:.17,max:.17,size:.24});}
    if(["mortar","flame","tesla"].includes(e.weapon))for(let i=0;i<(quality?5:2);i++)pushEffect({type:"spark",x:e.x+(Math.random()-.5)*.7,z:e.y+(Math.random()-.5)*.7,y:.16+Math.random()*.32,color,life:.32,max:.32,size:.20+Math.random()*.22});
   }else if(e.kind==="defeat"||e.kind==="break"||e.kind==="baseHit"||e.kind==="airstrike"||e.kind==="blast"){
    const x=e.x??(e.tile!==undefined?e.tile%SIZE:6),z=e.y??(e.tile!==undefined?Math.floor(e.tile/SIZE):6);
    const color=e.kind==="defeat"?0xbed28e:0xf3b065;
    for(let i=0;i<(e.kind==="blast"?(quality?18:8):(quality?4:1));i++)pushEffect({type:"spark",x:x+(Math.random()-.5)*.5,z:z+(Math.random()-.5)*.5,y:.22+Math.random()*.32,color,life:.38,max:.38,size:.15+Math.random()*.16});
    if(e.kind==="defeat"){
     const def=ENEMIES[e.enemy];if(def)pushEffect({type:"fall",x,z,color:def.color,size:def.scale,angle:Math.random()*6.28,life:.56,max:.56});
    }else{
     pushEffect({type:"smoke",x,z,y:.25,color:0x9f9b84,life:1,max:1,size:.46});
     if(e.kind==="break")for(let i=0;i<(quality?4:2);i++)pushEffect({type:"debris",x:x+(Math.random()-.5)*.7,z:z+(Math.random()-.5)*.7,color:0xa77d55,angle:Math.random()*6.28,life:.60,max:.60,size:.32+Math.random()*.22});
    }
   }
  }
 }
 function fx(dt){
  counts.beam=counts.spark=counts.smoke=counts.fallenBody=counts.fallenHead=counts.debris=0;
  for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;if(e.life<=0){effects[i]=effects[effects.length-1];effects.pop();continue;}
   const life=e.life/e.max;
   if(e.type==="beam"){const dx=e.tx-e.x,dz=e.tz-e.z,len=Math.hypot(dx,dz);stamp(beams,"beam",(e.x+e.tx)/2,.50,(e.z+e.tz)/2,.035,.035,Math.max(.03,len),0,Math.atan2(dx,dz),0,e.color);}
   else if(e.type==="spark"){stamp(sparks,"spark",e.x,e.y+(1-life)*.34,e.z,e.size*life,e.size*life,e.size*life,0,0,0,e.color);}
   else if(e.type==="smoke")stamp(smoke,"smoke",e.x,e.y+(1-life)*.7,e.z,e.size*(2-life),e.size*(2-life),e.size*(2-life),0,1-life,0,e.color);
   else if(e.type==="fall"){
    const s=e.size*Math.min(1,life*4),tilt=(1-life)*Math.PI/2,fall=(1-life)*.32*e.size;
    stamp(fallenBody,"fallenBody",e.x+Math.sin(e.angle)*fall,.10+.27*s*life,e.z+Math.cos(e.angle)*fall,.23*s,.36*s,.18*s,tilt,e.angle,0,0x63736c);
    stamp(fallenHead,"fallenHead",e.x+Math.sin(e.angle)*fall*1.7,.10+.51*s*life,e.z+Math.cos(e.angle)*fall*1.7,.22*s,.23*s,.22*s,tilt,e.angle,0,e.color);
   }else if(e.type==="debris"){
    const drift=(1-life)*.65,y=.08+Math.sin(Math.PI*life)*.40;
    stamp(debris,"debris",e.x+Math.cos(e.angle)*drift,y,e.z+Math.sin(e.angle)*drift,e.size*life,.09*life,.11*life,(1-life)*5,e.angle,(1-life)*3,e.color);
   }
  }
  for(const [key,m] of [["beam",beams],["spark",sparks],["smoke",smoke],["fallenBody",fallenBody],["fallenHead",fallenHead],["debris",debris]]){m.count=counts[key]||0;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
 }
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  viewWidth=w;viewHeight=h;renderer.setPixelRatio(Math.min(devicePixelRatio||1,quality?1.65:1));renderer.setSize(w,h,false);
  const aspect=w/h,half=Math.max(9.1,9.35/aspect);camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
 }
 function setQuality(value){quality=value?1:0;resize();}
 function draw(run,tile=-1,kind=null,dt=.016){
  if(!run)return;
  if(current!==run.level)build(run.level);
  if(canvas.clientWidth!==viewWidth||canvas.clientHeight!==viewHeight)resize();
  const dark=run.survival?.23+.32*Math.min(1,run.tick/4800):run.phase==="night"?1:0;night+=(dark-night)*Math.min(1,dt*3);
  hemi.intensity=2.0-night*.88;sun.intensity=2.7-night*1.8;sun.color.set(0xffd3a4).lerp(c.set(0x8db9ff),night);scene.background.set(0x52675c).lerp(c.set(0x182c3e),night);lamp.intensity=2+night*5;
  grid.visible=run.phase==="day"||run.survival&&tile>=0;
  const active=new Set();
  for(const s of run.structures){active.add(s.tile);let m=models.get(s.tile);if(!m||m.kind!==s.kind||m.tier!==s.tier||m.hazard!==s.hazard){if(m)structures.remove(m.g);m=defence(s);models.set(s.tile,m);}
   m.recoil=Math.max(0,m.recoil-dt*6);if(m.turret){m.turret.rotation.y=s.angle;m.turret.position.y=.55-m.recoil*.035;}
   const ratio=s.hp/run.maxHP(s.kind,s.tier);m.health.visible=ratio<.98;m.bar.scale.x=.70*ratio;m.bar.position.x=-(.70-.70*ratio)/2;
   if(s.kind==="barricade")m.body.rotation.z=(1-ratio)*.15;
  }
  for(const [t,m] of models)if(!active.has(t)){structures.remove(m.g);models.delete(t);}
  selection.visible=(run.phase==="day"||run.survival&&run.phase==="night")&&tile>=0;rangeRing.visible=false;
  if(selection.visible){const x=tile%SIZE,z=Math.floor(tile/SIZE);selection.position.set(x,.035,z);selection.material.color.set(run.validTile(tile)?0xe1ed9a:0xff7968);const s=run.get(tile),d=DEFENCES[s?.kind||kind];if(d?.range){rangeRing.visible=true;rangeRing.position.set(x,.045,z);const radius=d.range*(1+.12*run.count("reach")+.1*((s?.tier||1)-1));rangeRing.scale.set(radius,radius,1);}}
  crowd(run);fx(dt);renderer.render(scene,camera);
 }
 function pick(clientX,clientY){
  const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return -1;
  pointer.set((clientX-rect.left)/rect.width*2-1,-(clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);
  if(!ray.ray.intersectPlane(plane,intersection))return -1;const x=Math.round(intersection.x),z=Math.round(intersection.z);return x>=0&&x<SIZE&&z>=0&&z<SIZE?z*SIZE+x:-1;
 }
 resize();
 return {draw,pick,setQuality,addEvents,resize};
}
