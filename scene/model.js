import * as THREE from "./vendor/three.module.min.js";
import { jacketPins } from "./jacket-pins.js";

const TAU = Math.PI * 2;
const PI = Math.PI;
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const smooth = t => t * t * (3 - 2 * t);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const group = (name, parent) => {
  const object = new THREE.Group();
  object.name = name;
  parent?.add(object);
  return object;
};
const clay = (color, roughness = 0.70, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function mesh(name, geometry, material, parent) {
  const object = new THREE.Mesh(geometry, material);
  object.name = name;
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function oval(parent, name, material, position, scale, rotation) {
  const object = mesh(name, new THREE.SphereGeometry(1, 32, 24), material, parent);
  object.position.set(...position);
  object.scale.set(...scale);
  if (rotation) object.rotation.set(...rotation);
  return object;
}

function grid(uSteps, vSteps, sample) {
  const positions = [], uvs = [], indices = [];
  for (let j = 0; j <= vSteps; j++) {
    for (let i = 0; i <= uSteps; i++) {
      const u = i / uSteps, w = j / vSteps;
      positions.push(...sample(u, w)); uvs.push(u, w);
      if (j === 0 || i === 0) continue;
      const d = j * (uSteps + 1) + i, c = d - 1, b = d - uSteps - 1, a = b - 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

// Sculpt a varying elliptical cross-section along a three-dimensional spline.
function strand(parent, name, material, points, radius, thickness = 1, taper = true, segments = 28) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => v(...p)));
  const tube = new THREE.TubeGeometry(curve, segments, 1, 9, false);
  const positions = tube.attributes.position;
  const point = v(0, 0, 0), normal = v(0, 0, 0), offset = v(0, 0, 0);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, point);
    const r = typeof radius === "function" ? radius(t) : radius * (taper ? 0.12 + 0.88 * Math.sin(PI * t) ** 0.48 : 1);
    for (let j = 0; j <= 9; j++) {
      const k = i * 10 + j;
      normal.fromBufferAttribute(positions, k).sub(point);
      offset.copy(normal).multiplyScalar(r);
      offset.z *= thickness;
      positions.setXYZ(k, point.x + offset.x, point.y + offset.y, point.z + offset.z);
    }
  }
  tube.computeVertexNormals();
  return mesh(name, tube, material, parent);
}

function profile(table, y, column) {
  if (y <= table[0][0]) return table[0][column];
  let k = 1;
  while (k < table.length - 1 && table[k][0] < y) k++;
  const a = table[k - 1], b = table[k];
  const t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  const before = table[Math.max(k - 2, 0)], after = table[Math.min(k + 1, table.length - 1)];
  const m0 = (b[column] - before[column]) * (b[0] - a[0]) / (b[0] - before[0]);
  const m1 = (after[column] - a[column]) * (b[0] - a[0]) / (after[0] - a[0]);
  return (2*t*t*t-3*t*t+1)*a[column] + (t*t*t-2*t*t+t)*m0
    + (-2*t*t*t+3*t*t)*b[column] + (t*t*t-t*t)*m1;
}

// Height, skull breadth, face depth, rear skull depth. The jaw and temples
// have different sections; facial detail is sculpted directly into the front.
const skull = [
  [0, .024, .16, .03], [.045, .18, .28, .09], [.12, .31, .37, .19],
  [.23, .425, .39, .29], [.37, .51, .412, .38], [.51, .558, .425, .45],
  [.66, .595, .425, .49], [.80, .615, .424, .535], [.94, .620, .43, .565],
  [1.10, .615, .442, .569], [1.24, .595, .435, .54], [1.40, .545, .39, .48],
  [1.53, .43, .30, .39], [1.63, .27, .19, .25], [1.682, .014, .01, .018]
];
const bump = (x, y, px, py, sx, sy) =>
  Math.exp(-0.5 * (((x - px) / sx) ** 2 + ((y - py) / sy) ** 2));

function relief(x, y) {
  const ax = Math.abs(x);
  return (
    0.062 * bump(ax,y,.355,.650,.14,.099)        // cheekbones
    - .060 * bump(ax,y,.237,.862,.157,.085)      // orbital hollow
    + .041 * bump(ax,y,.245,1.001,.165,.060)     // brow ridge
    + .035 * bump(ax,y,0,.375,.244,.103)         // muzzle
    + .022 * bump(ax,y,0,.405+.042*(ax/.23)**2,.16,.018) // upper lip
    - .018 * bump(ax,y,0,.364+.048*(ax/.23)**2,.16,.020) // smile opening
    + .023 * bump(ax,y,0,.319+.051*(ax/.23)**2,.15,.018) // lower lip
    + .057 * bump(ax,y,0,.173,.177,.075)         // chin pad
    - .018 * bump(ax,y,0,.255,.126,.028)         // crease below lower lip
    + .082 * bump(ax,y,0,.82,.066,.149)          // nasal bridge
    + .174 * bump(ax,y,0,.674,.086,.103)         // dorsum
    + .082 * bump(ax,y,0,.620,.092,.055)         // rounded tip
    + .104 * bump(ax,y,.103,.58,.049,.044)       // alar wing
    + .050 * bump(ax,y,0,.557,.034,.045)         // columella
    + .017 * bump(ax,y,.037,.486,.018,.051)      // philtrum columns
  );
}
function front(x, y) {
  const breadth = profile(skull, y, 1), side = clamp(x / breadth, -1, 1);
  const cosine = Math.sqrt(Math.max(0, 1 - side * side));
  return profile(skull, y, 2) * cosine ** 0.67 + relief(x, y) * cosine;
}
function headSurface(u, t) {
  const theta = (u - .5) * TAU, y = t * 1.682;
  const sine = Math.sin(theta), cosine = Math.cos(theta);
  const x = profile(skull, y, 1) * sine;
  return [x, y, cosine >= 0 ? front(x, y) : profile(skull, y, 3) * cosine];
}

function eyeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 320; canvas.height = 140;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  function draw(horizontal = 0, vertical = 0) {
    const cx = 160 + horizontal * 24, cy = 67 - vertical * 12, radius = 59;
    const white = ctx.createLinearGradient(0, 0, 0, 140);
    white.addColorStop(0, "#c7a999"); white.addColorStop(.38, "#f5e9dd"); white.addColorStop(1, "#eee0d2");
    ctx.fillStyle = white; ctx.fillRect(0,0,320,140);
    const iris = ctx.createRadialGradient(cx+4,cy+9,8,cx,cy,radius);
    iris.addColorStop(0,"#34211d"); iris.addColorStop(.32,"#70432b");
    iris.addColorStop(.62,"#805236"); iris.addColorStop(.87,"#53382f"); iris.addColorStop(1,"#2b2121");
    ctx.fillStyle = iris; ctx.beginPath(); ctx.arc(cx,cy,radius,0,TAU); ctx.fill();
    for (let i=0;i<70;i++) {
      const angle = i * 2.39996;
      const r = radius * (.48 + .10 * Math.sin(i * .75));
      ctx.strokeStyle = i % 2 ? "rgba(226,167,94,.17)" : "rgba(19,12,13,.18)";
      ctx.lineWidth = 1.7; ctx.beginPath();
      ctx.moveTo(cx+Math.cos(angle)*r,cy+Math.sin(angle)*r);
      ctx.lineTo(cx+Math.cos(angle+.03)*radius*.90,cy+Math.sin(angle+.03)*radius*.90); ctx.stroke();
    }
    ctx.fillStyle="#21191b"; ctx.beginPath(); ctx.arc(cx,cy,27,0,TAU); ctx.fill();
    ctx.fillStyle="#fff8ec";ctx.beginPath();ctx.ellipse(cx-17,cy-22,10,12,-.3,0,TAU);ctx.fill();
    ctx.fillStyle="rgba(255,249,240,.78)";ctx.beginPath();ctx.arc(cx+15,cy+18,3.4,0,TAU);ctx.fill();
    texture.needsUpdate = true;
  }
  draw();
  return { texture, draw };
}

function sculptEyes(head, materials) {
  const eyes = [];
  for (const side of [-1, 1]) {
    const cx = side*.245, cy=.865, half=.158;
    const xAt = u => cx + (2*u-1)*half;
    function edges(u) {
      const t=2*u-1, shape=Math.max(0,1-t*t)**.72;
      const axis = cy + side*t*.014;
      return [axis - .044*shape, axis + .064*shape];
    }
    const eye = eyeTexture();
    const eyeMaterial = clay("#ffffff",.50,{map:eye.texture});
    const eyeGeometry = grid(36, 16, (u,w) => {
      const x=xAt(u), [bottom,top]=edges(u), y=mix(bottom,top,w);
      const lens=Math.sin(PI*u)**.68 * Math.sin(PI*w)**.73;
      return [x,y,front(x,y)+.010+.037*lens];
    });
    // Uniform texture projection keeps each iris round in the almond-shaped opening.
    const uv = eyeGeometry.attributes.uv;
    for (let i=0;i<uv.count;i++) {
      const y=eyeGeometry.attributes.position.getY(i);
      uv.setY(i,(y-(cy-.061))/.133);
    }
    mesh(side<0?"Right eye":"Left eye",eyeGeometry,eyeMaterial,head);
    eyes.push(eye.draw);
    for(const upper of [true,false]) {
      const lid = grid(36,5,(u,w) => {
        const x=xAt(u), bounds=edges(u), extent=Math.sin(PI*u)**.62;
        const edge=upper?bounds[1]:bounds[0];
        const delta=(upper?.040:-.020)*extent;
        const y=upper?edge+w*delta:edge+(1-w)*delta;
        const round = Math.sin(PI*w)*extent*.019;
        return [x,y,front(x,y)+.013+round];
      });
      mesh(upper?"Upper eyelid":"Lower eyelid",lid,materials.skin,head);
      const edgePoints = Array.from({length:11},(_,i)=>{
        const u=i/10,x=xAt(u),y=edges(u)[upper?1:0];
        return [x,y,front(x,y)+.017];
      });
      strand(head,upper?"Lash line":"Lower waterline",upper?materials.lash:materials.waterline,
        edgePoints,upper?.010:.0045,.65,true,25);
    }
    const browShape = grid(38,7,(u,w)=>{
      const away = side<0 ? 1-u : u;
      const x=side*(.067+away*.357);
      const axis=1.026+.033*Math.sin(PI*away)-.020*away;
      const weight=Math.sin(PI*(away*.88+.09))**.8 * (1-.57*away);
      const y=axis + (w-.48)*.066*weight;
      return [x,y,front(x,y)+.021+.026*weight*Math.sin(PI*w)];
    });
    mesh("Sculpted eyebrow",browShape,materials.hair,head);
  }
  return (x,y)=> eyes.forEach(draw=>draw(x,y));
}

function sculptMouth(head, materials) {
  const half=.233, mid=t=>.377+.052*t*t+.008*t, swell=t=>Math.max(0,1-t*t);
  const gap=t=>.066*swell(t)**.75;
  const opening=grid(48,5,(u,w)=>{
    const t=2*u-1,x=t*half,y=mid(t)-(1-w)*gap(t);
    return [x,y,front(x,y)+.012*swell(t)+.004];
  });
  mesh("Open smile",opening,materials.lash,head);
  const teeth=grid(55,8,(u,w)=>{
    const t=(2*u-1)*.93,x=t*half;
    const y=mid(t)-(.009+.035*(1-w))*swell(t) + .002*Math.cos(11*PI*t)*(1-w);
    return [x,y,front(x,y)+.015*swell(t)+.004];
  });
  mesh("Smile",teeth,materials.teeth,head);
  for (const upper of [true,false]) {
    const lip = grid(48,9,(u,w)=>{
      const t=u*2-1, x=t*half, envelope=swell(t);
      const outline=upper ? (.027 + .012*Math.exp(-(((Math.abs(t)-.35)/.19)**2))) * envelope : -.032*envelope;
      const across=upper?w:1-w, y=mid(t)-(upper?0:gap(t))+across*outline;
      const volume=envelope*(.013+(upper?.012:.018)*Math.sin(PI*across)**.80);
      return [x,y,front(x,y)+volume+.002];
    });
    mesh(upper?"Upper lip":"Lower lip",lip,upper?materials.lip:materials.lowerLip,head);
  }
  for(const side of [-1,1]){
    const x=side*.092,y=.563;
    oval(head,"Nostril",materials.nostril,[x,y,front(x,y)+.002],[.031,.010,.004],[.45,-side*.22,side*.14]);
  }
}

function sculptEars(head, materials) {
  for(const side of [-1,1]) {
    const ear=group("Ear",head);
    ear.position.set(side*.592,.742,-.025); ear.rotation.y=side*.48; ear.rotation.z=-side*.15;
    oval(ear,"Ear pinna",materials.skin,[0,0,0],[.132,.207,.083]);
    oval(ear,"Ear concha",materials.ear,[side*.019,.007,.061],[.077,.132,.020]);
    const curve = [[-.060,-.108],[-.072,.020],[-.050,.122],[.009,.164],[.066,.116],[.085,.025],[.066,-.070],[.030,-.127]];
    strand(ear,"Helix",materials.skin,curve.map(([x,y])=>[x*side,y,.079]),.018,.85,true);
    strand(ear,"Antihelix",materials.skin,[[side*.018,-.067,.086],[side*.044,.003,.089],[side*.018,.062,.082],[-side*.015,.100,.080]],.015,.75);
    oval(ear,"Tragus",materials.skin,[-side*.045,-.015,.091],[.030,.039,.022]);
  }
}

function sculptHair(head, materials) {
  // The scalp mesh has a low nape, tapered sides, an asymmetric part and a
  // swept front hairline. The overlaid locks follow the brushed direction.
  function scalp(u, t) {
    const a = (u-.5)*TAU, c=Math.cos(a), s=Math.sin(a);
    const frontness = smooth(clamp((c+.12)/1.12,0,1));
    const hairline = .46 + .82*frontness + .045*Math.sin(a*3+.4)*frontness
      + .055*Math.sin(a*1.7-.3)*frontness;
    const phi = t*PI/2;
    const y = hairline + (1.76-hairline)*Math.sin(phi);
    const skullY = mix(hairline,1.676,Math.sin(phi));
    const ripple = .022*Math.sin(14*a+5*t+.65*Math.sin(a*5))+.009*Math.cos(21*a-4*t);
    const puff = (.036 + .050*frontness+ripple) * Math.sin(PI*t)**.6;
    const breadth=profile(skull,skullY,1)+.023+puff;
    const depth=profile(skull,skullY,c>=0?2:3)+.028+puff;
    return [s * breadth + .040*Math.sin(phi),y+.035*frontness*Math.sin(PI*t),c*depth];
  }
  mesh("Swept hair cap",grid(112,36,scalp),materials.hair,head);
  const locks = [
    [[.39,1.20,.360],[.32,1.35,.430],[.10,1.47,.416],[-.14,1.48,.408],[-.34,1.38,.369],[-.46,1.23,.290]],
    [[.41,1.28,.346],[.30,1.45,.401],[.07,1.55,.414],[-.17,1.53,.399],[-.39,1.40,.317],[-.48,1.26,.260]],
    [[.42,1.35,.314],[.27,1.54,.367],[.05,1.62,.361],[-.21,1.57,.344],[-.42,1.42,.290],[-.54,1.26,.218]],
    [[.39,1.47,.267],[.20,1.64,.312],[-.04,1.68,.315],[-.26,1.60,.296],[-.49,1.38,.221],[-.568,1.17,.170]],
    [[.33,1.56,.191],[.15,1.70,.237],[-.09,1.72,.240],[-.32,1.62,.237],[-.53,1.34,.157],[-.587,1.09,.104]],
    [[.24,1.64,.105],[.04,1.74,.155],[-.19,1.71,.175],[-.42,1.56,.150],[-.564,1.27,.108],[-.603,1.02,.052]]
  ];
  locks.forEach((points,i)=>{
    strand(head,"Brushed forelock",i%3===0?materials.hairLight:materials.hair,points,.066-.003*i,.85,true,38);
    const detail=points.map(([x,y,z])=>[x,y+.013,z+.041]);
    strand(head,"Hair relief",materials.hairGlint,detail,.0075,.70,true);
  });
  for(const side of [-1,1]) {
    for(let i=0;i<12;i++) {
      const a = .68 + .117*i, toward = side<0?.20:.05;
      const path=[];
      for(let j=0;j<=6;j++) {
        const t=j/6;
        const u=.5+side*(a+.33*t+toward)/TAU;
        const p=scalp(u,.54*(1-t)+.025);
        path.push([p[0]+side*.012,p[1],p[2]+.007]);
      }
      strand(head,"Temple lock",i%4===1?materials.hairLight:materials.hair,path,side>0?.031:.024,.86,true);
    }
    for(let i=0;i<18;i++) {
      const back=i/17, z=.205-back*.66;
      const phase=i*1.77, base=.50+.072*Math.sin(back*PI);
      const yTop=1.28+.17*Math.sin(PI*back);
      const yBottom=.39+.135*Math.sin(phase*.7);
      const path=[];
      for(let j=0;j<=12;j++) {
        const t=j/12, wave=2.05*PI*t+phase;
        const x=base+.096*Math.sin(PI*t)+.078*Math.cos(wave)*(.5+.5*t);
        path.push([side*x,mix(yTop,yBottom,t)+.054*Math.sin(wave),z+.109*Math.sin(wave)*Math.sin(PI*t)]);
      }
      strand(head,"Windblown curl",i%4===0?materials.hairLight:materials.hair,path,.063,.95,true,35);
    }
    for(let i=0;i<3;i++){
      const h=1.10+.14*i+.054*side, x=.48-.085*i, z=.31-.125*i;
      strand(head,"Loose crown wave",i%3===0?materials.hairLight:materials.hair,[
        [side*(x-.07),h,z+.015],[side*x,h+.17,z+.062],[side*(x+.092),h+.24,z+.005],
        [side*(x+.183),h+.143,z-.043],[side*(x+.165),h+.038,z-.099],
        [side*(x+.224),h-.057,z-.14],[side*(x+.28),h-.006,z-.162]
      ],.050,.9,true,37);
    }
  }
}

function spectacles(head) {
  const gold=clay("#e9c48e",.27,{metalness:.43}),tip=clay("#473e44",.46);
  const specs=group("Wire spectacles",head);
  for(const side of [-1,1]) {
    const points=[];
    for(let j=0;j<=64;j++){
      const a=j/64*TAU;
      const x=side*.252+.208*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.78;
      const y=.858+.145*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.78+.009*side*(x-side*.252)/.208;
      const z=.566-.09*(Math.abs(x)/.51)**2-.016*(y-.858);
      points.push([x,y,z]);
    }
    strand(specs,"Gold eyewire",gold,points,.010,1,false,68);
    strand(specs,"Spectacle temple",gold,[[side*.46,.886,.494],[side*.546,.903,.390],[side*.614,.889,.155],[side*.642,.847,-.022]],.009,1,false,26);
    strand(specs,"Temple tip",tip,[[side*.64,.848,-.020],[side*.638,.824,-.09],[side*.628,.755,-.147]],.013,1,false,14);
    oval(specs,"Frame hinge",gold,[side*.462,.894,.494],[.023,.015,.014]);
  }
  strand(specs,"Saddle bridge",gold,[[-.051,.881,.568],[-.034,.900,.587],[0,.909,.594],[.034,.900,.587],[.051,.881,.568]],.010,1,false,21);
}

function sculptFacialHair(head,m) {
  for(const side of [-1,1]) {
    const mustache=grid(37,6,(u,w)=>{
      const t=side<0?1-u:u, x=side*(.008+t*.201);
      const y=.467-.027*t-.012*t*t + (w-.50)*.037*(Math.sin(PI*t)**.6);
      return [x,y,front(x,y)+.004+.006*Math.sin(PI*w)];
    });
    mesh("Short moustache",mustache,m.beard,head);
  }
  const tuft=grid(24,6,(u,w)=>{
    const t=2*u-1,x=t*.062,y=.276-.015*t*t+(w-.5)*.025*(1-t*t);
    return [x,y,front(x,y)+.002];
  });
  mesh("Chin tuft",tuft,m.beard,head);
}

const shirtProfile = [
  [-.59,.93,.425],[-.33,.976,.433],[.04,.994,.43],[.44,1.02,.444],
  [.90,1.035,.453],[1.15,1.01,.428],[1.30,.94,.401],
  [1.40,.79,.353],[1.48,.57,.307],[1.54,.318,.260]
];
function fabricPoint(theta,y,layer=0) {
  const s=Math.sin(theta), c=Math.cos(theta);
  const fold=layer*(.011*Math.cos(10*theta+1.4*y)+.007*Math.sin(17*theta-2*y));
  const x=s*(profile(shirtProfile,y,1)+layer*.030+fold);
  const z=c*(profile(shirtProfile,y,2)*(c>0?1:.84)+layer*.032+fold);
  return [x,y,z];
}
function fabricFront(x,y,layer=1) {
  const w=profile(shirtProfile,y,1)+layer*.03;
  return fabricPoint(Math.asin(clamp(x/w,-1,1)),y,layer)[2];
}
function buildClothes(body, m) {
  const neck=mesh("Neck",grid(80,30,(u,t)=>{
    const a=(u-.5)*TAU,y=1.35+.68*t,r=.275+.030*Math.sin(t*PI)+.070*t**3;
    return [Math.sin(a)*r, y, -.012+Math.cos(a)*(.249+.037*t)];
  }),m.skin,body);
  neck.rotation.x=-.04;
  mesh("Cream hoodie",grid(100,40,(u,t)=>{
    const a=(u-.5)*TAU,y=mix(-.58,1.54,t),p=fabricPoint(a,y);
    p[2]+=.014*Math.sin(5*a+4*y)*Math.cos(2*y);return p;
  }),m.tee,body);
  const hood = [];
  for(let j=0;j<=55;j++) {
    const a=(j/55-.5)*TAU;
    hood.push([.397*Math.sin(a),1.626-.299*Math.max(0,Math.cos(a))+.045*Math.sin(a),-.015+.36*Math.cos(a)]);
  }
  strand(body,"Folded hood",m.tee,hood,.117,.88,false,90);
  strand(body,"Hood facing",m.teeTrim,hood.map(([x,y,z])=>[x*.94,y+.043,z+.046]),.028,.7,false,64);
  for(const s of [-1,1]){
    const pts=[[s*.19,1.39,.428],[s*.167,1.14,.461],[s*.146,.87,.464],[s*.193,.58,.466],[s*.204,.36,.442]];
    strand(body,"Hood cord",m.teeTrim,pts,.014,.88,false,35);
    oval(body,"Drawcord knot",m.tee,[s*.204,.37,.445],[.024,.030,.023]);
    strand(body,"Cord tip",m.teal,[[s*.204,.345,.442],[s*.207,.290,.436]],.008,1,false,5);
  }
  function opening(y){return .30+.092*Math.cos((y+.58)*1.50)+.070*smooth(clamp((y-.95)/.53,0,1));}
  function openAngle(y){return Math.asin(clamp(opening(y)/(profile(shirtProfile,y,1)+.032),0,.98));}
  function quiltPoint(theta,y) {
    const p=fabricPoint(theta,y,1);
    const band=(y+.59)/.263+.13*Math.cos(theta*2.2)-.07*Math.sin(theta);
    const loft=.052*(.5-.5*Math.cos(band*TAU))**.59;
    p[0]+=Math.sin(theta)*loft; p[2]+=Math.cos(theta)*loft;
    return p;
  }
  mesh("Quilted puffer jacket",grid(130,135,(u,t)=>{
    const y=mix(-.59,1.54,t), a=openAngle(y);
    return quiltPoint(a+u*(TAU-2*a),y);
  }),m.coat,body);
  const sleeveProfile=[[-.58,.167,1.108],[-.30,.183,1.115],[.12,.192,1.123],[.54,.205,1.086],[.98,.238,.985],[1.18,.242,.906],[1.30,.193,.834],[1.41,.054,.74]];
  for(const side of [-1,1]) {
    const sleeve=grid(62,102,(u,t)=>{
      const a=(u-.5)*TAU,y=mix(-.57,1.41,t);
      const loft=.029*(.5-.5*Math.cos(TAU*((y+.59)/.263+.1*Math.sin(a))))**.6;
      const r=profile(sleeveProfile,y,1)+loft, cx=profile(sleeveProfile,y,2);
      return [side*cx+Math.sin(a)*r,y,.018+Math.cos(a)*r*1.37];
    });
    mesh("Quilted sleeve",sleeve,m.coat,body);
    const edge=[];
    for(let j=0;j<=35;j++) {
      const y=mix(-.57,1.51,j/35),a=side*openAngle(y);
      const p=quiltPoint(a,y);p[2]+=.010;edge.push(p);
    }
    strand(body,"Zipper facing",m.teal,edge,.025,.80,false,52);
    strand(body,"Zipper teeth",m.zipper,edge.map(([x,y,z])=>[x-side*.006,y,z+.019]),.006,.78,false,52);
    for(let j=1;j<9;j++) {
      const seam=[];
      for(let k=0;k<=29;k++) {
        const a=side*mix(.39,PI,k/29);
        const y=-.59+.263*(j-.13*Math.cos(a*2.2)+.07*Math.sin(a));
        if(y>1.46 || Math.abs(a)<openAngle(y)) continue;
        const p=quiltPoint(a,y);p[0]+=.001*Math.sin(a);p[2]+=.003*Math.cos(a);seam.push(p);
      }
      if(seam.length>2)strand(body,"Quilt seam",m.coatEdge,seam,.004,.64,false,35);
    }
    const collar=[];
    for(let j=0;j<=24;j++) {
      const t=j/24,a=side*(.52+2.55*t);
      collar.push([.432*Math.sin(a),1.46+.215*Math.sin(PI*t)+.085*t,.329*Math.cos(a)-.021]);
    }
    strand(body,"Padded storm collar",m.coat,collar,.106,.92,true,49);
  }
}

function roundedRect(width,height,r) {
  const x=-width/2,y=-height/2,w=width,h=height,s=new THREE.Shape();
  s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);
  s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);
  s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s;
}
function enamel(parent,name,outline,material,z,depth=.012,bevel=.004) {
  const g=new THREE.ExtrudeGeometry(outline,{depth,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,curveSegments:10});
  const part=mesh(name,g,material,parent);part.position.z=z;return part;
}
function flower(radius,lobes,amount) {
  const points=[];
  for(let i=0;i<180;i++) {
    const a=i/180*TAU,r=radius*(1+amount*Math.cos(a*lobes));
    points.push(new THREE.Vector2(r*Math.cos(a),r*Math.sin(a)));
  }
  return new THREE.Shape(points);
}
function badges(head,body) {
  const enamelWhite=clay("#fff8e6",.44), black=clay("#201c39",.42);
  const green=clay("#60e448",.41), jade=clay("#176859",.44), copper=clay("#ffd188",.47);
  const purple=clay("#6751bc",.47), orange=clay("#fb7338",.38);
  const circuit=group("Decoder circuit pin",body);
  circuit.position.set(-.683,.98,fabricFront(-.683,.98)+.077);circuit.rotation.set(-.06,-.23,.24);
  circuit.scale.setScalar(1.30);
  enamel(circuit,"Circuit sticker die cut",roundedRect(.255,.233,.048),enamelWhite,0,.010,.006);
  enamel(circuit,"Mint circuit board",roundedRect(.231,.209,.035),green,.015,.005);
  for(let i=0;i<4;i++){
    for(const sign of [-1,1]){
      const offset=(i-1.5)*.019;
      strand(circuit,"Copper trace",copper,[[offset,sign*.038,.029],[offset,sign*.056,.029],[offset*1.65,sign*.075,.029],[offset*1.65,sign*.085,.029]],.0035,1,false,9);
      strand(circuit,"Copper trace",copper,[[sign*.041,offset,.029],[sign*.063,offset,.029],[sign*.081,offset*1.5,.029],[sign*.095,offset*1.5,.029]],.0035,1,false,9);
    }
  }
  enamel(circuit,"Decoder die",roundedRect(.105,.099,.012),jade,.023,.010);
  enamel(circuit,"Ceramic package",roundedRect(.076,.073,.007),purple,.037,.005);
  for(const sx of [-1,1])for(const sy of [-1,1])oval(circuit,"Plated via",jade,[sx*.091,sy*.077,.026],[.008,.008,.0025]);

  const award=group("VicGov rosette",body);
  award.position.set(.638,1.07,fabricFront(.638,1.07)+.067);
  award.rotation.set(-.02,.21,-.12);
  for(const s of [-1,1]) {
    const ribbon=new THREE.Shape([[-.064,.005],[.056,.005],[.095,-.214],[.025,-.18],[-.018,-.23]].map(([x,y])=>new THREE.Vector2(s*x+s*.039,y)));
    enamel(award,"Folded ribbon",ribbon,enamelWhite,-.011,.004,.008);
    const rib=enamel(award,"Ribbon enamel",ribbon,s<0?purple:jade,-.004,.006,.002);
    rib.scale.set(.93,.95,1);
  }
  enamel(award,"Award sticker die cut",flower(.162,12,.075),enamelWhite,.007,.008,.0035);
  enamel(award,"Scalloped rosette",flower(.147,12,.075),orange,.022,.018,.005);
  enamel(award,"Rosette inner rim",flower(.103,1,0),copper,.044,.005,.004);
  enamel(award,"Rosette centre",flower(.087,1,0),orange,.052,.006,.003);
  const star=[];
  for(let i=0;i<10;i++){const a=PI/2+i*PI/5,r=i%2?.030:.065;star.push(new THREE.Vector2(Math.cos(a)*r,Math.sin(a)*r));}
  enamel(award,"Embossed star",new THREE.Shape(star),enamelWhite,.062,.009);

  const instrument=group("Moku oscilloscope pin",body);
  instrument.position.set(.613,.643,fabricFront(.613,.643)+.062);instrument.rotation.set(-.04,.22,-.105);
  enamel(instrument,"Scope sticker die cut",roundedRect(.433,.275,.045),enamelWhite,0,.012);
  enamel(instrument,"Instrument case",roundedRect(.404,.246,.032),jade,.018,.028,.006);
  const display=enamel(instrument,"Screen bezel",roundedRect(.243,.167,.019),black,.052,.009);display.position.x=-.047;
  for(let i=-2;i<=2;i++) {
    strand(instrument,"Scope graticule",jade,[[-.05+i*.041,-.065,.065],[-.05+i*.041,.065,.065]],.0018,1,false,3);
    strand(instrument,"Scope graticule",jade,[[-.151,i*.028,.065],[.051,i*.028,.065]],.0018,1,false,3);
  }
  const wave=[];
  for(let i=0;i<=48;i++) {const t=i/48;wave.push([-.154+.210*t,.046*Math.sin(t*PI*4-.3),.069]);}
  strand(instrument,"Measured waveform",green,wave,.0047,1,false,42);
  for(const y of [.048,-.044]) {
    oval(instrument,"Instrument knob",copper,[.124,y,.059],[.023,.023,.009]);
    strand(instrument,"Knob index",black,[[.124,y,.069],[.129,y+.011,.069]],.0026,1,false,3);
  }
  const extraPins = jacketPins.map((design, i) => {
    const pin = design.create();
    const [x, y, scale] = i === 0 ? [-.61,.57,.0035] : [.63,.20,.00355];
    pin.position.set(x, y, fabricFront(x,y)+.090);
    pin.scale.setScalar(scale);
    pin.rotation.set(-.06, x < 0 ? -.24 : .26, design.tilt[2]);
    body.add(pin);
    return pin;
  });
  const atom=group("Atom sticker",head);
  atom.position.set(.424,.591,front(.424,.591)+.009);atom.rotation.set(-.06,.55,.08);
  enamel(atom,"Atom die cut",flower(.094,6,.12),enamelWhite,0,.003,.003);
  for(const a of [0,PI/3,2*PI/3]){
    const orbit=[];
    for(let j=0;j<=30;j++) {
      const t=j/30*TAU,x=.073*Math.cos(t),y=.029*Math.sin(t);
      orbit.push([x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a),.009]);
    }
    strand(atom,"Electron orbit",black,orbit,.004,1,false,30);
  }
  oval(atom,"Nucleus",orange,[0,0,.013],[.017,.017,.005]);
  return [circuit,award,instrument,...extraPins];
}

// Reproject the studio illustration onto the shaped face. Sampling in skull
// coordinates keeps the painted expression, brow asymmetry and beard while
// the cheeks, jaw and nose retain their volume at oblique viewing angles.
function paintedFace(image) {
  const source=document.createElement("canvas");source.width=image.width;source.height=image.height;
  const original=source.getContext("2d",{willReadFrequently:true});
  original.drawImage(image,0,0);
  const picture=original.getImageData(0,0,source.width,source.height).data;
  const atlas=document.createElement("canvas");atlas.width=1024;atlas.height=640;
  const context=atlas.getContext("2d"), raster=context.createImageData(atlas.width,atlas.height);
  const rgba=raster.data, sines=[], cosines=[];
  for(let i=0;i<atlas.width;i++){
    const a=(i/(atlas.width-1)-.5)*TAU;sines.push(Math.sin(a));cosines.push(Math.cos(a));
  }
  const base=[166,108,77];
  for(let j=0;j<atlas.height;j++){
    const y=(1-j/(atlas.height-1))*1.682;
    const breadth=profile(skull,y,1);
    const vertical=(.865-y)*(y>.86?233:229);
    for(let i=0;i<atlas.width;i++){
      const x=sines[i]*breadth,horizontal=x*260;
      let px=539+horizontal*.984+vertical*.180,py=251-horizontal*.180+vertical*.984;
      // The cheek sticker is a separate raised object on the sculpt.
      const cheek=Math.hypot((px-655)/30,(py-303)/33);
      const sourceIndex=4*(clamp(Math.round(py),0,source.height-1)*source.width+clamp(Math.round(px),0,source.width-1));
      const cheekIndex=4*(clamp(Math.round(341+(py-303)*.64),0,source.height-1)*source.width
        +clamp(Math.round(448+(px-655)*.60),0,source.width-1));
      const out=4*(j*atlas.width+i);
      const frontMix=smooth(clamp((cosines[i]-.25)/.41,0,1))
        *smooth(clamp((1.40-y)/.12,0,1))*smooth(clamp(y/.115,0,1));
      const inlay=smooth(clamp((1.06-cheek)/.14,0,1));
      for(let c=0;c<3;c++)rgba[out+c]=mix(base[c],mix(picture[sourceIndex+c],picture[cheekIndex+c],inlay),frontMix);
      rgba[out+3]=255;
    }
  }
  context.putImageData(raster,0,0);
  const texture=new THREE.CanvasTexture(atlas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  const gaze=new THREE.Vector2();
  const material=new THREE.MeshBasicMaterial({map:texture,toneMapped:false});
  material.onBeforeCompile=shader=>{
    shader.uniforms.sculptGaze={value:gaze};
    shader.fragmentShader="uniform vec2 sculptGaze;\n"+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",[
      "#ifdef USE_MAP","vec2 eyeUv=vMapUv;",
      "vec2 r=vec2(.013,.020);",
      "float d=min(length((eyeUv-vec2(.435,.514))/r),length((eyeUv-vec2(.565,.514))/r));",
      "eyeUv-=sculptGaze*vec2(.0019,.0021)*(1.0-smoothstep(.20,1.0,d));",
      "diffuseColor*=texture2D(map,eyeUv);","#endif"
    ].join("\n"));
  };
  function shadeHair(head, materials) {
    const colored=clay("#ffffff",.83,{vertexColors:true,side:THREE.DoubleSide});
    const sourceMaterials=[materials.hair,materials.hairLight,materials.hairGlint];
    const color=new THREE.Color(), linear=THREE.SRGBColorSpace;
    head.traverse(mesh=>{
      if(!mesh.isMesh||!sourceMaterials.includes(mesh.material))return;
      const vertices=mesh.geometry.attributes.position,colors=[];
      for(let k=0;k<vertices.count;k++){
        const x=vertices.getX(k),y=vertices.getY(k),z=vertices.getZ(k);
        const dx=x*292,dy=(.865-y)*246;
        const px=clamp(Math.round(539+dx*.984+dy*.180),0,image.width-1);
        const py=clamp(Math.round(251-dx*.180+dy*.984),0,image.height-1);
        const n=4*(py*image.width+px),r=picture[n],g=picture[n+1],b=picture[n+2];
        const weight=clamp((z+.12)*3.0,0,.95)*(picture[n+3]/255)
          *smooth(clamp((150-r)/44,0,1))*smooth(clamp((1.82-r/(b+1))/.43,0,1));
        const grain=2.9*Math.cos(y*29+x*7+z*9);
        color.setRGB(mix(37+grain,r,weight)/255,mix(30+grain,g,weight)/255,mix(33+grain,b,weight)/255,linear);
        colors.push(color.r,color.g,color.b);
      }
      mesh.geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
      mesh.material=colored;
    });
  }
  return {material,move:(x,y)=>gaze.set(x,y),shadeHair};
}

export function buildPortrait(referenceImage) {
  const root=group("Mohit Garg · studio portrait");
  const m={
    skin:clay("#ad7150",.80), ear:clay("#a66450"), waterline:clay("#a87360"),
    lip:clay("#9b6354"),lowerLip:clay("#b37a64"),nostril:clay("#71483d"),lash:clay("#422c2b"),
    teeth:clay("#eee0cf",.62),beard:clay("#4e3a35",.83),
    hair:clay("#231f24",.78,{side:THREE.DoubleSide}),hairLight:clay("#30282c",.73),hairGlint:clay("#342d31",.77),
    coat:clay("#91273c",.85,{side:THREE.DoubleSide}),coatEdge:clay("#7e293d",.89),
    tee:clay("#e6d9bb",.88),teeTrim:clay("#d5c9ac",.88),teal:clay("#284753",.77),zipper:clay("#77838b",.51)
  };
  const body=group("Shoulders",root);body.rotation.y=-.095;
  buildClothes(body,m);
  const head=group("Head",body);head.position.set(-.015,1.68,0);head.rotation.set(.018,-.108,.055);
  const faceGeometry=grid(168,116,headSurface);
  const colors=[], base=new THREE.Color("#ad7150"), warm=new THREE.Color("#b16c51"), stubble=new THREE.Color("#63534b");
  const position=faceGeometry.attributes.position;
  for(let j=0;j<position.count;j++){
    const x=position.getX(j),y=position.getY(j),z=position.getZ(j),ax=Math.abs(x);
    const color=base.clone().lerp(warm,bump(ax,y,.355,.621,.17,.13)*.62);
    const jaw=smooth(clamp((.30-y+.085*ax)/.20,0,1))*(.54+.46*Math.min(1,ax*3));
    const cheeks=bump(ax,y,.44,.36,.10,.16)*.27;
    const grain=.88+.12*Math.sin(j*35.17)*Math.cos(j*2.19);
    color.lerp(stubble,clamp((jaw*.64+cheeks)*grain,0,.8)*clamp(z*5,0,1));
    colors.push(color.r,color.g,color.b);
  }
  faceGeometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  const paint=referenceImage?paintedFace(referenceImage):null;
  mesh("Facial sculpture",faceGeometry,paint?.material||clay("#ffffff",.80,{vertexColors:true}),head);
  const gaze=paint?.move||sculptEyes(head,m);
  if(!paint){sculptMouth(head,m);sculptFacialHair(head,m);}
  sculptEars(head,m);sculptHair(head,m);
  paint?.shadeHair(head,m);
  if(!paint)spectacles(head);
  else {
    // The illustrated front wire and nose bridge are painted on the face;
    // the side pieces continue as geometry around the temples to the ears.
    for(const side of [-1,1]) {
      const gold=clay("#d9b98f",.34,{metalness:.38});
      strand(head,"Gold spectacle temple",gold,[[side*.456,.924,.357],[side*.545,.912,.285],[side*.612,.87,.108],[side*.624,.823,-.024]],.010,1,false,28);
    }
  }
  head.traverse(part=>{if(part.isMesh && part.name!=="Facial sculpture")part.castShadow=false;});
  const pins=badges(head,body);
  const eyeFocus=group("Gaze centre",head);eyeFocus.position.set(0,.865,.44);
  const portraitFocus=group("Portrait camera focus",body);portraitFocus.position.set(0,1.98,0);
  return { root,head,body,gaze,eyeFocus,anchors:[portraitFocus,...pins] };
}
