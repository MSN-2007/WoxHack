import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import snapshot from '../data/results.json'
import clouds from '../data/orbitals.json'
const $=id=>document.getElementById(id),html=(id,s)=>$(id).innerHTML=s,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dot=c=>'<i style="--c:'+c+'"></i>',blue='#235ff2',green='#08b898',gold='#ff9e31',pending='Computing on RTX 5090 · Pending verified upload'
const names={N2:['N₂','Nitrogen','Triple bond dissociation'],C2H4:['C₂H₄','Ethylene','Double bond twist'],FORMAMIDE:['HCONH₂','Formamide','Peptide bond torsion'],H2O:['H₂O','Water','Symmetric O–H stretch'],N2_16:['N₂','Nitrogen','Triple bond · 16 orbitals']}
const methods={more_shots:['Plain SQD',blue,'Keep configurations from additional quantum samples.'],pt2:['PT2','#00a892','Screen outside strings by second-order energy estimates.'],sci:['Classical SCI','#506183','Build the space from a classical reference.'],ritzrl:['RitzRL GRU','#ef8833','Test 1 · Frozen recurrent generator.'],heuristic:['Heuristic','#8fabc9','Choose strings from orbital occupations.'],random:['Random','#bac5d1','Add random valid strings.'],selector:['Selector','#dc783a','Test 2 · PT2-initialized policy.'],hb:['Heat-bath CI','#197295','Screen large Hamiltonian couplings.'],rl3:['RitzRL 3','#e65638','PT2-free proposer.']}
let data=snapshot.systems,meshes={N2:clouds},mol='N2',idx=5,p=.05,budget=80,view='',show=true
const sys=()=>data[mol]?.budgets?.[budget]||data[mol],torsion=()=>['C2H4','FORMAMIDE'].includes(mol),rs=()=>sys()?.rs||Array.from({length:19},(_,i)=>i*5),R=()=>rs()[idx],fmt=r=>torsion()?r+'°':r.toFixed(2)+' Å',err=()=>sys()?.err?.[p]||sys()?.err?.[p.toFixed(1)]||{},value=(a,i)=>a?.[i]?.mean??a?.[i],hide=()=>$('tip').hidden=true
function tip(e,t){let el=$('tip');el.textContent=t;el.hidden=false;el.style.left=clamp(e.clientX+16,6,innerWidth-el.offsetWidth-7)+'px';el.style.top=(e.clientY+el.offsetHeight+22>innerHeight?e.clientY-el.offsetHeight-12:e.clientY+14)+'px'}
function noise(id){html(id,'Readout noise <div class="seg">'+[0,.02,.05].map(q=>'<button aria-pressed="'+(p===q)+'" class="'+(p===q?'active':'')+'">'+q*100+'%</button>').join('')+'</div>');$(id).querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{p=[0,.02,.05][i];refresh()})}
const scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,2,-2,.01,100),group=new T.Group(),ray=new T.Raycaster(),el=$('scene')
scene.add(group)
const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2',{alpha:true,antialias:true}),renderer=gl?new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true}):null
el.append(canvas)
let W,H,scale,atoms=[],bonds=[],surfaces=[],geo,dirty=true
const controls=new OrbitControls(camera,canvas)
controls.enablePan=false;controls.enableDamping=true;controls.dampingFactor=.09;controls.minZoom=.6;controls.maxZoom=2.5;controls.enableZoom=false
controls.addEventListener('change',()=>dirty=true)
function reset(){camera.position.set(2,0,10);camera.up.set(0,1,0);camera.zoom=1;controls.update();camera.updateProjectionMatrix();dirty=true}
reset()
const ball=new T.SphereGeometry(1,72,48),rod=new T.CylinderGeometry(1,1,1,32),vert=`varying vec3 n;varying vec3 pos;void main(){n=normalMatrix*normal;pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
function material(color,cloud=false){return new T.ShaderMaterial({vertexShader:vert,uniforms:{c:{value:new T.Color(color).convertLinearToSRGB()}},transparent:cloud,depthWrite:!cloud,side:cloud?T.DoubleSide:T.FrontSide,fragmentShader:`varying vec3 n;varying vec3 pos;uniform vec3 c;
void main(){
vec3 N=normalize(n);float edge=1.-abs(N.z);float light=max(0.,dot(N,normalize(vec3(-.48,.72,.6))));
float spec=pow(max(0.,dot(N,normalize(vec3(-.36,.54,.84)))),32.);
float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
${cloud?`
float f=pow(edge,1.65);
vec3 col=mix(c,vec3(1.),.14*light+.44*spec+.14*grain);
float alpha=.115+.62*f+.14*spec+.08*grain;
gl_FragColor=vec4(col,alpha);`:`
vec3 col=c*(.42+.68*light)+vec3(.13,.17,.22)*light+vec3(.45,.51,.56)*spec;
col+=pow(edge,3.)*vec3(.33,.43,.53)+.05*max(0.,-N.y)+.015*(grain-.5);
gl_FragColor=vec4(col,1.);`}
}`})}
const mats={N:material('#1956df'),O:material('#ee4839'),C:material('#4a566a'),H:material('#ecf1ff'),bond:material('#98abc8'),plus:material('#00bc9b',true),minus:material('#ff9515',true)}
function add(g,m,x,y,z,t){let obj=new T.Mesh(g,mats[m]);obj.position.set(x,y,z);obj.userData.text=t;group.add(obj);return obj}
function atom(s,x,y=0,z=0){let a=add(ball,s,x,y,z,({N:'Nitrogen · 7 protons',H:'Hydrogen · 1 proton',O:'Oxygen · 8 protons',C:'Carbon · 6 protons'})[s]);a.scale.setScalar(s==='H'?.197:.345);atoms.push(a)}
function link(i,j,n=1){let a=atoms[i].position,b=atoms[j].position,d=b.clone().sub(a)
for(let k=0;k<n;k++){let m=add(rod,'bond',0,0,0,d.length().toFixed(3)+' Å · '+(n===3?'N≡N reference connectivity\nStretching reduces orbital overlap.':'Internuclear distance'));m.position.lerpVectors(a,b,.5);m.position.y+=(k-(n-1)/2)*.146;m.scale.set(.049,d.length(),.049);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize());bonds.push(m)}}
function build(){
for(let s of surfaces)if(s.geometry!==ball)s.geometry.dispose()
group.clear();atoms=[];bonds=[];surfaces=[]
let r=R(),t=r*Math.PI/180,c=Math.cos(t),s=Math.sin(t),water=mol==='H2O',amide=mol==='FORMAMIDE'
if(torsion()){let a=amide?.681:.6695;atom('C',-a);atom(amide?'N':'C',a);link(0,1,amide?1:2)
for(let q of [-1,1]){atom(amide&&q===1?'O':'H',-a-(amide?(q===1?.69:.426):.5625),q*(amide?1.0:.929));link(0,atoms.length-1,amide&&q===1?2:1);let h=amide?.868:.929;atom('H',a+(amide?.5:.5625),h*q*c,h*q*s);link(1,atoms.length-1)}}
else if(water){atom('O',0,r*.25);for(let q of [-1,1]){atom('H',q*r*.79069,-r*.36222);link(0,atoms.length-1)}}
else{atom('N',-r/2);atom('N',r/2);link(0,1,3)}
geo=meshes[mol]?.geometries?.find(g=>g.r===r)
for(let k of ['plus','minus']){
let text=(k==='plus'?'Density gain':'Density loss')+(geo?' · '+(k==='plus'?'+':'−')+geo.iso+' e/bohr³\nFCI relative to Hartree–Fock.':' · qualitative orbital model')
if(geo){let a=geo[k];if(!a)continue
let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a.v,3));g.setIndex(a.f);g.computeVertexNormals()
let m=add(g,k,0,0,0,text);m.rotation.y=Math.PI/2;m.position.x=-r/2;surfaces.push(m)}
else for(let q of [-1,1]){let m=add(ball,k,0,0,0,text)
if(water){m.position.set(q*r*(k==='plus'?.78:.38),r*(k==='plus'?-.35:-.04),0);m.scale.set(.43,.36,.35);m.rotation.z=-q*.66}
else if(torsion()){let a=k==='plus'?t:0;m.position.set(k==='plus'?.68:-.48,q*.54*Math.cos(a),q*.54*Math.sin(a));m.scale.set(.52+.22*c,.49,.35);m.rotation.x=a}
else{m.position.x=q*r*(k==='plus'?.52:.19);m.scale.set(.42,.55,.55)}surfaces.push(m)}
}
for(let m of surfaces)m.visible=show
html('legend',show?'<span>'+dot(green)+'Density gain</span><span>'+dot(gold)+'Density loss</span>'+(geo?'':'<span>Illustrative</span>'):'Density hidden')
$('legend').onpointermove=e=>tip(e,geo?'Δρ = ρFCI − ρHF · ±'+geo.iso+' e/bohr³\n'+geo.moved_electrons.toFixed(4)+' electrons redistributed.':'Qualitative model · no measured density loaded')
$('legend').onpointerleave=hide
resize()
}
function resize(){W=el.clientWidth;H=el.clientHeight;if(!W)return
scale=Math.min(H/(torsion()?3.7:mol==='H2O'?3.15:2.95),W/(torsion()?4.5:4.05))*(W<=740?.94:1)
camera.left=-W/2/scale;camera.right=-camera.left;camera.top=H/2/scale;camera.bottom=-camera.top;camera.updateProjectionMatrix()
renderer?.setPixelRatio(Math.min(devicePixelRatio,2));renderer?.setSize(W,H)
if(!renderer){canvas.width=W*2;canvas.height=H*2;canvas.style.width=W+'px';canvas.style.height=H+'px'}
dirty=true}
function project(m){let v=m.getWorldPosition(new T.Vector3()).project(camera);return [(1+v.x)*W/2,(1-v.y)*H/2]}
function draw(){
group.updateMatrixWorld();camera.updateMatrixWorld()
if(renderer)renderer.render(scene,camera)
else {let ctx=canvas.getContext('2d');ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,W,H)
for(let m of [...bonds,...atoms,...surfaces]){if(!m.visible)continue
let [x,y]=project(m),a=m.scale.x*scale,b=m.scale.y*scale,col='#'+m.material.uniforms.c.value.getHexString(T.LinearSRGBColorSpace)
if(m.geometry===rod){let u=m.localToWorld(new T.Vector3(0,.5,0)).project(camera);ctx.strokeStyle='#96aecd';ctx.lineWidth=a*2;ctx.beginPath();ctx.moveTo((1+u.x)*W/2,(1-u.y)*H/2);ctx.lineTo(2*x-(1+u.x)*W/2,2*y-(1-u.y)*H/2);ctx.stroke();continue}
if(m.geometry!==ball){ctx.fillStyle=col+'35';let pts=m.geometry.attributes.position,faces=m.geometry.index;ctx.beginPath();for(let j=0;j<faces.count;j++){let v=m.localToWorld(new T.Vector3().fromBufferAttribute(pts,faces.getX(j))).project(camera);ctx[j%3?'lineTo':'moveTo']((1+v.x)*W/2,(1-v.y)*H/2);if(j%3===2)ctx.closePath()}ctx.strokeStyle=col+'33';ctx.lineWidth=.55;ctx.stroke();continue}
let g=ctx.createRadialGradient(x-a*.3,y-a*.45,0,x,y,a);g.addColorStop(0,'#daeaff');g.addColorStop(.4,col);g.addColorStop(1,'#102851');ctx.globalAlpha=m.transparent||m.material.transparent?.24:1;ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(x,y,a,b,0,0,7);ctx.fill();ctx.globalAlpha=1}}
let [x,y]=project(atoms[0]),[u,v]=project(atoms[1]),a=Math.atan2(v-y,u-x)*180/Math.PI,d=Math.hypot(u-x,v-y)/2,h=Math.min(scale*.79,H*.31)
html('measure',mol.startsWith('N2')&&d>40?`<g transform="translate(${(x+u)/2} ${(y+v)/2}) rotate(${a+(Math.abs(a)>90?180:0)})"><path d="M${-d} ${h-26}v34M${d} ${h-26}v34M${-d} ${h}H${d}" stroke="#66809d" stroke-dasharray="3 3"/><circle cx="${-d}" cy="${h}" r="2.4" fill="#526985"/><circle cx="${d}" cy="${h}" r="2.4" fill="#526985"/><rect x="-38" y="${h-14}" width="76" height="28" rx="14" fill="white" stroke="#d6e0eb"/><text text-anchor="middle" y="${h+5}" fill="#243756" font-size="14" font-weight="560">${fmt(R())}</text></g>`:'')
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let moving=false,last=0
function frame(time){requestAnimationFrame(frame);if(view!=='explorer'||!W||document.hidden)return
controls.update()
if(dirty||(!moving&&!reduced.matches&&time-last>16)){group.rotation.z=mol==='H2O'?0:.265+(!reduced.matches?.025*Math.sin(time*.00055):0);group.rotation.x=torsion()?.48:.15;group.position.y=W<=740?-.35:-.01;draw();last=time;dirty=false}}
controls.addEventListener('start',()=>{moving=true;hide()});controls.addEventListener('end',()=>moving=false)
canvas.onpointermove=e=>{if(moving||e.pointerType==='touch')return;let b=canvas.getBoundingClientRect();ray.setFromCamera({x:2*(e.clientX-b.left)/W-1,y:1-2*(e.clientY-b.top)/H},camera);let hit=ray.intersectObjects([...atoms,...bonds])[0]||(show&&ray.intersectObjects(surfaces)[0]);hit?tip(e,hit.object.userData.text):hide()}
canvas.onpointerleave=hide
$('layers').onclick=()=>{show=!show;$('layers').setAttribute('aria-pressed',show);build()}
$('reset').onclick=reset;$('expand').onclick=()=>$('explorer').classList.toggle('full')
$('choose').onclick=()=>{$('menu').hidden=!$('menu').hidden;$('choose').setAttribute('aria-expanded',!$('menu').hidden)}
document.addEventListener('click',e=>{if(!e.target.closest('.choose')){$('menu').hidden=true;$('choose').setAttribute('aria-expanded',false)}})
document.onkeydown=e=>{if(e.key==='Escape'){$('menu').hidden=true;$('explorer').classList.remove('full')}}
function select(m){mol=m;budget=+(Object.keys(data[m]?.budgets||{})[0]||data[m]?.budget||80);idx=Math.min(rs().length-1,torsion()?18:m==='H2O'?1:5);reset();$('menu').hidden=true;$('choose').setAttribute('aria-expanded',false);refresh()}
const held=r=>[1.15,1.45,1.75,2.05,2.4].includes(r),svg=(w,h,s)=>`<svg width="100%" height="100%" viewBox="0 0 ${w} ${h}" fill="none" font-size="11.5" font-family="Inter,Arial">${s}</svg>`,label=(x,y,t,anchor='middle',c='#62748b')=>`<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${c}">${t}</text>`
function line(points){return points.map(([x,y],i)=>{if(!i)return 'M'+x+' '+y;let [a,b]=points[i-1],slope=j=>{let l=points[j-1],r=points[j+1],v=points[j];if(!l||!r)return (y-b)/(x-a);let m=(v[1]-l[1])/(v[0]-l[0]),n=(r[1]-v[1])/(r[0]-v[0]);return m*n<=0?0:2*m*n/(m+n)},t=(x-a)/3;return `C${a+t} ${b+t*slope(i-1)} ${x-t} ${y-t*slope(i)} ${x} ${y}`}).join(' ')}
let hidden=new Set(),bi=5
function chart(log=false){
let box=$(log?'logplot':'curve'),w=box.clientWidth,h=box.clientHeight;if(!w)return
let D=log?data.N2:sys(),xs=log?D.rs.filter(r=>held(r)||[1,1.3,1.6,1.9,2.2].includes(r)):rs(),ys=D?.exact?.fci,series=D?.err?.[p]||D?.err?.['0.0'],left=log?38:ys?65:14,right=w-21,b=h-31,top=19,i=log?bi:idx
let x=j=>left+(right-left)*(xs[j]-xs[0])/(xs.at(-1)-xs[0]||1),lo=ys?Math.floor(Math.min(...ys)*20)/20:0,hi=ys?Math.ceil(Math.max(...ys)*20)/20:1,y=v=>b-(b-top)*(log?(Math.log10(v)+.3)/2.3:(v-lo)/(hi-lo||1))
let s='',ticks=log?[1,2,5,10,20,50,100]:ys?Array.from({length:5},(_,j)=>lo+(hi-lo)*j/4):[]
if(log)s+=`<rect x="${left}" y="${y(1.6)}" width="${right-left}" height="${b-y(1.6)}" fill="#e2f8f0"/>`+label(right-4,y(1.6)+17,'Chemical accuracy ≤ 1.6 mHa','end','#08795b')
for(let t of ticks)s+=`<path d="M${left} ${y(t)}H${right}" stroke="#dce3ed" stroke-dasharray="3 4"/>`+label(left-10,y(t)+4,log?t:t.toFixed(3),'end')
xs.forEach((r,j)=>{if(j===xs.length-1||j%Math.ceil(xs.length*45/(right-left))===0&&right-x(j)>35)s+=label(x(j),b+23,torsion()&&!log?r+'°':r.toFixed(2))})
if(!ys&&!log)s+=label(w/2,60,'Drag to twist the molecule')+`<path d="M${left} ${b}H${right}" stroke="#b3bfce" stroke-width="3"/>`
let sets=log?Object.entries(series).filter(([m])=>methods[m]&&!hidden.has(m)):ys?[['fci',ys]]:[]
for(let [m,arr] of sets){let c=log?methods[m][1]:blue,pts=xs.map((r,j)=>[x(j),y(value(arr,D.rs.indexOf(r)))]);if(pts.some(v=>!Number.isFinite(v[1])))continue
let path=line(pts)
if(!log)s+=`<defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="#367bff" stop-opacity=".2"/><stop offset="1" stop-color="#367bff" stop-opacity=".015"/></linearGradient></defs><path d="${path} L${right} ${b}H${left}Z" fill="url(#area)"/>`
s+=`<path d="${path}" stroke="${c}" stroke-width="${log?2:2.6}"/>`
pts.forEach(([a,f],j)=>s+=`<circle cx="${a}" cy="${f}" r="${j===i?5:3.5}" stroke="${c}" stroke-width="2" fill="${log&&!held(xs[j])?c:'white'}"/>`)
}
if(!log){let a=x(i),f=ys?y(ys[i]):b;s+=`<path d="M${a} 5V${b}" stroke="${blue}" stroke-dasharray="4 4"/><circle cx="${a}" cy="${f}" r="12" fill="#286aff25"/><circle cx="${a}" cy="${f}" r="6.5" stroke="white" stroke-width="2" fill="${blue}"/>`}
box.innerHTML=svg(w,h,s)
function move(e){let j=xs.reduce((a,_,j)=>Math.abs(x(j)-e.clientX+box.getBoundingClientRect().left)<Math.abs(x(a)-e.clientX+box.getBoundingClientRect().left)?j:a,0)
if(log){bi=j;starChart();tip(e,xs[j].toFixed(2)+' Å · '+(held(xs[j])?'Held out':'Training')+'\n'+sets.map(([m,a])=>methods[m][0]+'   '+value(a,D.rs.indexOf(xs[j]))?.toFixed(2)+' mHa').join('\n'));chart(true)}
else {if(box.hasPointerCapture(e.pointerId)&&idx!==j){idx=j;refresh()}tip(e,fmt(xs[j])+(ys?' · FCI '+ys[j].toFixed(7)+' Ha':'')+'\nDrag to change geometry')}}
box.onpointerdown=e=>{box.setPointerCapture(e.pointerId);move(e)};box.onpointermove=move;box.onpointerleave=hide;box.onpointerup=hide
}
$('curve').onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();idx=clamp(idx+(e.key==='ArrowRight'?1:-1),0,rs().length-1);refresh()}}
function explorer(){
let [f,n,d]=names[mol];html('choose','<b>'+f+'</b>'+n);html('desc',d)
html('menu',Object.keys(names).filter(k=>k!=='N2_16'||data[k]).map(k=>'<button data-k="'+k+'">'+names[k][0]+' &nbsp; '+names[k][1]+(k==='N2_16'?' · 16 orbitals':'')+'</button>').join(''))
for(let b of $('menu').children)b.onclick=()=>select(b.dataset.k)
noise('noise');build()
let energy=sys()?.exact?.fci?.[idx],a=Object.entries(err()).filter(([k])=>methods[k]),max=Math.max(1,...a.map(([k,v])=>value(v,idx)||0))
html('readout',energy!=null?energy.toFixed(5)+' Ha':fmt(R()));html('plotname',energy!=null?'Potential energy':'Torsion angle')
html('caption','<span>'+dot(blue)+(energy!=null?'Exact FCI':'Geometry preview')+'</span><span>'+(torsion()?'Twist angle (°)':'Bond length (Å)')+' · Drag to scrub</span>')
html('bars',a.length?a.map(([k,v])=>{let [name,c]=methods[k],num=value(v,idx);return `<div class="bar" data-m="${k}"><span>${dot(c)}${name}</span><div class="rail"><div style="--c:${c};width:${100*(num||0)/max}%"></div></div><strong>${num?.toFixed(2)??'—'}</strong></div>`}).join(''):'<div class="pending">'+pending+'</div>')
for(let b of $('bars').children)if(b.dataset.m){b.onpointermove=e=>tip(e,methods[b.dataset.m][2]+'\n'+(b.lastChild.textContent==='—'?pending:b.lastChild.textContent+' mHa above FCI · lower is better'));b.onpointerleave=hide}
let opts=Object.keys(data[mol]?.budgets||{})
html('budget','<span>'+(opts.length?'<select aria-label="Budget">'+opts.map(q=>'<option '+(+q===budget?'selected':'')+'>'+q+'</option>').join('')+'</select>':budget)+' strings / spin'+(mol==='N2'?' · '+(held(R())?'Held out':'Training'):'')+'</span><a href="#benchmarks">Benchmarks →</a>')
if(opts.length)$('budget').querySelector('select').onchange=e=>{budget=+e.target.value;idx=Math.min(idx,rs().length-1);refresh()}
for(let [k,v] of Object.entries({min:rs()[0],max:rs().at(-1),now:R(),text:fmt(R())}))$('curve').setAttribute('aria-value'+k,v)
chart()
}
function refresh(){if(view==='explorer')explorer();else if(view==='benchmarks')bench();else if(view==='impact')impact();else paper()}
function route(){hide();view=location.hash.slice(1);if(!['benchmarks','impact','paper'].includes(view))view='explorer'
for(let m of document.querySelectorAll('main'))m.hidden=m.id!==view
for(let a of document.querySelectorAll('nav a'))a.classList.toggle('active',a.hash==='#'+view)
refresh();scrollTo(0,0)}
window.onhashchange=route
new ResizeObserver(()=>{if(view==='explorer'){resize();chart()}else if(view==='benchmarks'){chart(true);starChart()}}).observe(document.body)
new ResizeObserver(resize).observe(el)
route();requestAnimationFrame(frame)
function bench(){
html('benchmarks',`<h1>Nitrogen benchmarks</h1><div class="row"><h2>Error vs. exact FCI</h2><div class="noise wrap" id="bn"></div></div><p>Lower is better. Each method keeps 80 strings per spin, covering 6,400 of 627,264 determinants. Trace a bond length to inspect its configurations below.</p><div id="tog" class="wrap"></div><div id="logplot"></div><div class="row small"><span>● Training　 ○ Held out</span> <span>Bond length (Å) · Error in mHa, log scale</span></div>
<section><div class="row"><h2>792 spin strings</h2><select aria-label="Configuration geometry" id="sr"></select></div><p>Every dot holds five electrons in twelve orbitals. Brighter blue marks larger FCI weight. Moving right replaces more occupied reference orbitals. Sampling by frequency can miss rare strings that still lower the energy.</p><canvas id="stars"></canvas><div id="occupation"></div></section>
<section><h2>The cost of screening</h2><p>At 2.05 Å, heat-bath CI recovered seven of PT2’s ten highest-ranked strings for 2.5% of its screening work. The remaining gap was 2.0 mHa. The target is to move down at the same cost.</p>
<svg viewBox="0 0 600 185" style="width:100%;max-width:760px" font-size="12"><path d="M50 20V150H570" fill="none" stroke="#98aac3"/><path d="M63 45L560 150" stroke="#94a9c8" stroke-dasharray="4 5"/><circle cx="63" cy="45" r="6" fill="#ed8e21"/><circle cx="560" cy="150" r="6" fill="#08aa91"/><text x="77" y="41">HCI · +2.0 mHa</text><text x="472" y="132">PT2 · 0 mHa</text><path d="M63 56V136l-5 -6m5 6 5 -6" stroke="#245ef4" fill="none"/><text x="78" y="120" fill="#245ef4">rl3 target</text><text x="50" y="170">2.5%</text><text x="245" y="170">Screening work</text><text x="535" y="170">100%</text></svg>
<p>Plain SQD skips PT2 screening. Its three-seed error at 5% noise is 28.62 mHa above FCI at this bond. The local cost check measures a different quantity, the gap to PT2.</p>
<label>Spatial orbitals <select id="orbit">${[12,16,20,24,30].map(n=>'<option>'+n+'</option>').join('')}</select></label> <strong id="space"></strong><p>With five electrons per spin, exhaustive screening considers up to C(M, 5) strings each round. At fixed filling the count grows exponentially.</p><div id="extra"></div></section>
<section><h2>Experiment ledger</h2><p>Pre-registered condition · 5% readout noise, five unseen bonds.</p>
<details open><summary>Test 1　 Frozen GRU · Failed</summary><p>The symmetry-masked generator trained with GRPO beat plain SQD at 1.15 and 2.05 Å. Two wins fell short of the four required.</p></details>
<details open><summary>Test 2　 Frozen selector · Failed</summary><p>Across 1,358 nitrogen runs and 402 water runs, the PT2-initialized Plackett–Luce selector largely repeated PT2’s choices. On nitrogen it won 0/5 against PT2 and 2/5 against classical SCI. Paired gaps to PT2 were 0.00–0.28 mHa. At 1.90 Å a separate FCI-weight oracle came within 0.3 mHa of PT2.</p></details>
<details open><summary>Amendment 3　 PT2-free proposals</summary><p>The deposited 80-string nitrogen run cleared the 0.1 mHa margin over HCI on 2/5 bonds and stayed within 0.5 mHa of PT2 on 1/5. Both required 4/5. Both arms screened 63,840 determinants per run against 2,509,056 for PT2 (2.5%), so the comparison is at equal cost. <a href="https://github.com/AdarshJ173/ritzrl-sqd/blob/main/results/a3_n2_80.json">Inspect run ↗</a></p><p>At 240 strings rl3 averages 2.56 mHa against 2.70 for heat-bath CI and 1.81 for PT2. In 16 orbitals it is 58 mHa worse than heat-bath at 2.4 Å. On ethylene and formamide torsions heat-bath CI stays within 0.3 mHa of PT2, leaving no gap to close.</p></details><p><a href="https://github.com/AdarshJ173/ritzrl-sqd/blob/main/PREREGISTRATION.md">Read the test criteria ↗</a></p></section>`)
noise('bn')
for(let m of Object.keys(data.N2.err[p]||data.N2.err['0.0']).filter(m=>methods[m])){let b=document.createElement('button');b.className='pill'+(hidden.has(m)?' off':'');b.innerHTML=dot(methods[m][1])+methods[m][0];b.onclick=()=>{if(hidden.has(m))hidden.delete(m);else hidden.add(m);b.classList.toggle('off');chart(true)};$('tog').append(b)}
$('orbit').onchange=()=>{let n=+$('orbit').value;html('space',' → '+(n*(n-1)*(n-2)*(n-3)*(n-4)/120).toLocaleString('en-US')+' strings per spin')};$('orbit').onchange()
html('sr',snapshot.systems.N2.rs.map(r=>'<option>'+r.toFixed(2)+' Å</option>').join(''));$('sr').onchange=()=>{bi=$('sr').selectedIndex;starChart();chart(true)}
chart(true);starChart()
for(let row of data.N2.pareto||[]){if(methods[row.method]&&Number.isFinite(row.cost)&&Number.isFinite(row.error))$('extra').append(Object.assign(document.createElement('p'),{textContent:methods[row.method][0]+' · '+row.cost+'% work · '+row.error+' mHa above FCI'}))}
}
function starChart(){
let el=$('stars');if(!el)return
$('sr').selectedIndex=bi
let w=el.clientWidth,h=el.clientHeight,ctx=el.getContext('2d'),nodes=[],groups=[[],[],[],[],[],[]],r=snapshot.systems.N2.rs[bi],weights=snapshot.systems.N2.weights[r.toFixed(2).replace(/0$/,'')],n=0
el.width=2*w;el.height=2*h;ctx.scale(2,2)
for(let s=0;s<4096;s++){let bits=s.toString(2).padStart(12,'0').split('').reverse().join('');if(bits.split('1').length!==6)continue;let rank=bits.slice(5).split('1').length-1;groups[rank].push({bits,rank,v:weights?.[n++]})}
groups.forEach((g,j)=>{let cols=w<650?3:6,cw=w/cols,ch=h/(6/cols),cx=cw*(j%cols+.5),cy=ch*(Math.floor(j/cols)+.46),k=Math.max(1,Math.floor(cw/8)),rows=Math.ceil(g.length/k),dy=Math.min(9,(ch-51)/rows)
ctx.textAlign='center';ctx.fillStyle='#384b65';ctx.font='12px Inter';ctx.fillText(['HF','Singles','Doubles','Triples','Quadruples','Pentuples'][j],cx,cy-ch*.39);ctx.fillText(g.length,cx,cy+ch*.46)
g.forEach((a,i)=>{a.x=cx+(i%k-(Math.min(k,g.length)-1)/2)*8;a.y=cy+(Math.floor(i/k)-(rows-1)/2)*dy;nodes.push(a);ctx.fillStyle='rgba(20,84,229,'+clamp(1+Math.log10(a.v||1e-20)/12,.14,1)+')';ctx.beginPath();ctx.arc(a.x,a.y,Math.min(3,dy*.41),0,7);ctx.fill()})})
function inspect(a){html('occupation','Rank '+a.rank+'　 '+a.bits.split('').map(b=>'<b>'+(b==='1'?'↑':'·')+'</b>').join('')+'　 FCI marginal weight '+(a.v!=null?a.v.toExponential(4):'unavailable'))}
inspect(nodes[0]);el.onpointermove=el.onpointerdown=e=>{let dist=a=>Math.hypot(a.x-e.offsetX,a.y-e.offsetY),a=nodes.reduce((a,b)=>dist(a)<dist(b)?a:b);inspect(a);tip(e,a.bits+' · Rank '+a.rank+'\nSummed over all β strings: '+a.v?.toExponential(4))};el.onpointerleave=hide
}
function copy(id,t){$(id).onclick=async()=>{let b=$(id),old=b.textContent;try{await navigator.clipboard.writeText(t)}catch{let a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();if(!document.execCommand('copy')){prompt('Copy text',t)}a.remove()}b.textContent='Copied';setTimeout(()=>b.textContent=old,1500)}}
function impact(){
let cmd=`git clone https://github.com/AdarshJ173/ritzrl-sqd.git
cd ritzrl-sqd
python -m pip install -r requirements.txt
mkdir -p data results
python scripts/run_matrix.py --mol N2 --rs 1.15,1.45,1.75,2.05,2.4 --noise 0.05 --seeds 0,1,2,3,4 --methods hb,pt2,sci,more_shots --out results/my_run.json
python scripts/a3_verdict.py results/my_run.json`
html('impact',`<div class="article"><h1>What changes when a bond breaks?</h1><p>Stretching or twisting a molecule can give several electron arrangements nearly equal importance. That makes a single reference configuration a poor starting point.</p><div class="wrap" id="stories"></div><section id="story"></section><section><div class="row"><h2>Reproduce the benchmark</h2><button class="pill" id="copyrun">Copy commands</button></div><pre>${cmd}</pre><p>This runs the baselines. For another molecule, define its geometry, basis and active space in ritzrl/chem.py, then change --mol and --rs.</p><a href="https://github.com/AdarshJ173/ritzrl-sqd">GitHub ↗</a><a href="https://huggingface.co/AAJ007/ritzrl-sqd-selector">Hugging Face model ↗</a><a href="https://huggingface.co/datasets/AAJ007/ritzrl-sqd-benchmarks">Benchmark dataset ↗</a><a href="https://huggingface.co/spaces/AAJ007/ritzrl-sqd">Docker Space ↗</a></section></div>`)
for(let [m,title,body,url] of [['N2','Fertilizer','The Haber–Bosch process that makes ammonia uses up to 2% of the world’s annual energy production. A catalyst helps break nitrogen’s triple bond. Pull the two atoms apart to see why the electronic structure of that step is difficult to model.','https://arxiv.org/abs/1605.03590'],['FORMAMIDE','Medicines','Formamide models the C–N linkage in a protein backbone. Twisting it weakens electron sharing. Predicting energy changes in larger binding sites also requires accounting for the surrounding protein.','https://arxiv.org/abs/2202.01244'],['C2H4','Photochemistry','At a right angle, the two carbon p orbitals lose their direct overlap. Two unpaired electrons become important. The same challenge appears in models of molecules that respond to light.','https://arxiv.org/abs/2405.05068'],['H2O','Clean energy','Stretching both O–H bonds tests the methods on a small molecule. A complete water-splitting model would also need a catalyst, charge transfer and a pathway to oxygen.','https://www.energy.gov/cmei/fuels/hydrogen-production-electrolysis']]){
let b=document.createElement('button');b.className='pill';b.textContent=title;$('stories').append(b);b.onclick=()=>{for(let a of $('stories').children)a.classList.toggle('active',a===b);html('story','<h2>'+names[m][0]+' · '+names[m][2]+'</h2><p>'+body+'</p><button class="pill" id="open">Explore '+names[m][1].toLowerCase()+' →</button><a href="'+url+'">Related reading ↗</a>');$('open').onclick=()=>{mol=m;location.hash='explorer';idx=m==='N2'?5:m==='H2O'?1:rs().length-1;budget=80;reset()}}}
$('stories').firstChild.click();copy('copyrun',cmd)
}
function paper(){
$('paper').className='article'
html('paper',`<h1>Heat-bath screening already captures the saving</h1><p>A pre-registered test of learned configuration selection in sample-based quantum diagonalization · Research manuscript, December 2026</p><div class="wrap"><a class="pill" download href="./paper/ritzrl-sqd-ieee.pdf">Download IEEE Paper PDF ↓</a><button class="pill" id="bib">Copy BibTeX</button></div>
<section><h2>Which configurations should we keep?</h2><p>In nitrogen, choosing five of twelve orbitals for each spin gives 792² = 627,264 determinants. At 80 strings per spin we retain just 1.02% of that space. Two frozen policies missed their pre-registered targets. The next question is how much classical screening a learned policy can save.</p><h2>From samples to energy</h2><p>We initialize an LUCJ circuit from CCSD amplitudes, simulate 20,000 shots with independent bit flips and repair electron counts. Starting with 40 strings, four rounds add ten each. We diagonalize the molecular Hamiltonian in the resulting product space.</p>
<math display="block"><mrow><mi>E</mi><mo>(</mo><mi>S</mi><mo>)</mo><mo>=</mo><munder><mo>min</mo><mtext>ψ ∈ span(S × S), ψ ≠ 0</mtext></munder><mfrac><mrow><mo>⟨</mo><mi>ψ</mi><mo>|</mo><mover><mi>H</mi><mo>^</mo></mover><mo>|</mo><mi>ψ</mi><mo>⟩</mo></mrow><mrow><mo>⟨</mo><mi>ψ</mi><mo>|</mo><mi>ψ</mi><mo>⟩</mo></mrow></mfrac><mo>≥</mo><msub><mi>E</mi><mtext>FCI</mtext></msub></mrow></math>
<p>Rayleigh–Ritz bounds the energy for the same active-space Hamiltonian. Chemical accuracy here means an error of at most 1.6 mHa, approximately 1 kcal/mol.</p>
<details open><summary>What does the cloud show?</summary><p>Nitrogen surfaces show the active-space FCI one-particle density minus the restricted Hartree–Fock density. Green marks accumulation and amber marks depletion. Changing simulated readout noise affects the sampled subspace, leaving this exact reference unchanged. Other molecules use illustrative lobes until meshes arrive.</p></details>
<details><summary>Did the selector beat PT2?</summary><p>Zero wins in five held-out nitrogen tests at 5% noise. The explorer uses the three-seed nitrogen snapshot. The manuscript reports a separate five-seed sweep, including the selector.</p></details></section><section><h2>References</h2>${['2302.11320 QSCI','2405.05068 IBM–RIKEN sample-based diagonalization','1606.07453 Heat-bath configuration interaction','2608.05314 Machine learning and classical simulability','2611.16080 TGen-SQD','2612.18880 AI-enhanced SQD sampling','2603.13536 Active sampling','2609.07972 Q-WAVE','2511.22158 Density matrix embedding'].map(x=>'<a href="https://arxiv.org/abs/'+x.slice(0,10)+'">'+x.slice(11)+' · arXiv '+x.slice(0,10)+' ↗</a>').join('')}</section>`)
if(location.protocol==="file:"){let link=$("paper").querySelector("[download]");link.download="ritzrl-sqd-ieee.pdf";link.href="data:application/pdf;base64,EMBED_PDF"}
copy('bib','@misc{ritzrl2026,\n  title={When Do Quantum Samples Help Selected Configuration Interaction? A Pre-Registered Benchmark of Learned, Perturbative and Natural-Orbital SQD},\n  author={AdarshJ173},\n  year={2026},\n  url={https://github.com/AdarshJ173/ritzrl-sqd}\n}')
}
if(location.protocol!=='file:')for(let file of ['results','orbitals'])fetch('./data/'+file+'.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(obj=>{
if(!obj)return
for(let [key,item] of Object.entries(obj.systems||{[obj.molecule]:obj})){
if(!Object.hasOwn(names,key))continue
if(file==='orbitals'&&Array.isArray(item.geometries))meshes[key]=item
if(file==='results'&&((item.rs?.length&&item.err)||item.budgets))data[key]={...data[key],...item}
}
idx=Math.min(idx,rs().length-1);refresh()
}).catch(()=>{})
