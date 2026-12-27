(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const stage = $('.sky'), hero = $('#hero'), mast = $('.mast');
  const page = $('#lettering'), ctx = page.getContext('2d', {alpha:false});
  const drop = $('#drop'), crop = document.createElement('canvas');
  const sample = crop.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clock = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'});
  function tick(){ $('time').textContent = clock.format(new Date()); }
  tick();
  setInterval(tick,10000);

  // Upload only the square under the lens. Sample the sky and type along
  // a refracted ray, then add the curved reflections of two studio lights.
  function glass(){
    const gl = drop.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false});
    if (!gl) return null;
    const program = gl.createProgram();
    function attach(type,source){
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    attach(gl.VERTEX_SHADER,`#version 300 es
    out vec2 pos;
    void main(){
      vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
      gl_Position=vec4(v,0.,1.);
      pos=v*vec2(1.,-1.);
    }`);
    attach(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    uniform sampler2D scene;
    uniform float t,night,impulse;
    in vec2 pos;
    out vec4 pixel;
    float glow(float x,float radius){return exp(-x*x/(radius*radius));}
    void main(){
      vec2 p=pos*1.145;
      float angle=atan(p.y,p.x);
      float wobble=.022*sin(3.*angle+1.6*t)+.016*cos(4.*angle-t)+.01*sin(7.*angle+1.3*t)
        +impulse*.048*sin(5.*angle+t*7.);
      p*=1.+wobble;
      float r=length(p);
      if(r>1.005) discard;
      float z=sqrt(max(0.,1.-r*r));
      vec2 bend=vec2(sin(6.*p.y+t*1.7),cos(p.x*7.-t))*(.022+.024*r);
      vec3 n=normalize(vec3(p+bend,z));
      vec3 ray=refract(vec3(0.,0.,-1.),n,.748);
      vec2 uv=.5+(p+ray.xy*(.74+z*.14)+bend*.52)*.437;
      vec2 fringe=p*(.001+.005*r*r*r);
      vec3 col=vec3(texture(scene,uv+fringe).r,texture(scene,uv).g,texture(scene,uv-fringe).b);
      col=mix(col,vec3(.54,.4,.89),.10+night*.22);
      float fresnel=pow(1.-z,2.);
      col*=1.-.21*r*r;
      col+=vec3(.28,.25,.55)*(fresnel+.17*glow(r-.94,.04));
      vec2 q=reflect(vec3(0,0,-1),n).xy;
      vec2 a=mat2(.96,-.28,.28,.96)*(q-vec2(-.52,-.69));
      float box=length(max(abs(a)-vec2(.16,.105),0.));
      col=mix(col,vec3(1.,.97,1.),(.58*glow(box,.053)+.26*glow(box,.19))*smoothstep(.46,.85,z));
      float strip=glow(p.x+.21*p.y*p.y-.77+.02*sin(t+p.y*5.),.034)*glow(p.y+.25,.38);
      col+=vec3(.72,1.,.99)*strip;
      col+=vec3(.6,.79,1.)*glow(r-.85,.021)*glow(p.x+.66,.17)*smoothstep(.0,.35,p.y);
      col+=vec3(.89,.65,1.)*glow(r-.98,.013)*(.32+.28*sin(angle*7.+t));
      col+=vec3(.75,.9,1.)*glow(p.y-.61+.32*p.x*p.x,.043)*glow(p.x+.22,.25)*.52;
      col+=vec3(.13,.9,.65)*glow(length(q-vec2(.71,.43)),.06)*.58;
      pixel=vec4(col,1.-smoothstep(.991,1.002,r));
    }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    for(const prop of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,prop,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    const uniforms=['t','night','impulse'].map(name=>gl.getUniformLocation(program,name));
    return (...values)=>{
      gl.viewport(0,0,drop.width,drop.height);
      values.forEach((v,i)=>gl.uniform1f(uniforms[i],v));
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,crop);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES,0,3);
    };
  }
  let render;
  try {render=glass();} catch(error){console.warn(error);}
  drop.addEventListener('webglcontextlost',e=>{e.preventDefault();render=null;dirty=true;});
  drop.addEventListener('webglcontextrestored',()=>{render=glass();dirty=true;});
  let width,height,ratio,dirty=true,progress=0,dx=0,dy=0,mx=0,my=0,impulse=0;
  let night=0,finish=0;
  const smooth=(a,b,x)=>{
    const v=Math.max(0,Math.min(1,(x-a)/(b-a)));
    return v*v*(3-2*v);
  };
  const mix=(a,b,k)=>a+(b-a)*k;
  const color=(a,b,k)=>'rgb('+a.map((v,i)=>Math.round(mix(v,b[i],k))).join(',')+')';
  const stars=Array.from({length:580},()=>[Math.random(),Math.random(),Math.random()]);
  function resize(){
    width=stage.clientWidth; height=stage.clientHeight;
    ratio=Math.min(2,devicePixelRatio,2400/width);
    page.width=Math.round(width*ratio); page.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    drop.width=drop.height=crop.width=crop.height=Math.min(900,Math.round(Math.min(width*.89,height*.62)*ratio));
    dirty=true;
  }
  function title(parts,x,y,w,h,angle,opacity,ink){
    if(opacity<=0) return;
    ctx.save();
    ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=opacity;
    ctx.fillStyle=ctx.strokeStyle=ink;
    // Normalise cap heights across the light, heavy and outlined faces.
    const fonts=['200 200px "Segoe UI Light","Helvetica Neue",Arial,sans-serif','400 200px Impact,"Arial Black",Instrument,sans-serif'];
    parts.forEach(([word,bold,share,outline])=>{
      ctx.font=fonts[bold]; const m=ctx.measureText(word);
      ctx.save();ctx.scale(w*share/m.width,h/(m.actualBoundingBoxAscent||145));
      if(outline){ctx.lineWidth=2;ctx.strokeText(word,0,0);}else ctx.fillText(word,0,0);
      ctx.restore();ctx.translate(w*share,0);
    });
    ctx.restore();
  }
  function paint(p){
    night=smooth(.22,.67,p);
    finish=smooth(.69,.94,p);
    const g=ctx.createLinearGradient(0,0,0,height);
    g.addColorStop(0,color([173,145,245],[9,6,22],night));
    g.addColorStop(.54,color([220,196,253],[36,22,82],night));
    g.addColorStop(1,color([255,249,254],[92,58,177],night));
    ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
    const mist=ctx.createRadialGradient(width*.29,height*.24,0,width*.29,height*.24,width*.52);
    mist.addColorStop(0,'rgba(255,250,255,'+(.22*(1-night))+')');mist.addColorStop(1,'#efdcff00');
    ctx.fillStyle=mist;ctx.fillRect(0,0,width,height);
    if(night){
      ctx.fillStyle='#fff';
      for(const [x,y,r] of stars){
        ctx.globalAlpha=r*night*(1-finish*.84);
        ctx.fillRect(x*width,((y+p*.48*r)%1)*height,1.75*r,1.75*r);
      }
      ctx.globalAlpha=1;
    }
    const W=Math.max(width,Math.min(height*1.1,width*1.85));
    const H=Math.min(height*.247,W*.156);
    const ink=night>.44?'#f8efff':'#1a1035';
    const line=(parts,start,span,tilt)=>{
      const u=(p-start)/span;
      const a=start===0?0:smooth(-.85,0,u);
      const b=smooth(0,.94,u);
      const fade=(start===0?1:a)*(1-b);
      title(parts,width*.5-W*(.37+.42*b+.05*a)+Math.max(0,W-width)*(.17-1.05*b),height*(.5+.37*(1-a)*(start===0?0:1)-b*.42)+H*.54,W*.96,H,tilt+.17*b,fade,ink);
    };
    line([['ENGI',0,.32],['NEERING',1,.68]],0,.31,.069);
    line([['INTER',1,.48],['FACES',0,.52]],.262,.296,-.088);
    line([['THAT ',1,.48],['FEEL',1,.52,true]],.517,.29,.12);
    if(finish){
      ctx.save();ctx.globalAlpha=finish;
      ctx.font='italic 400 300px InstrumentSerif, Georgia, serif';
      const m=ctx.measureText('alive');
      const size=Math.min(width*.49,height*.83,width<700?width*.76:Infinity);
      const factor=(width<700?width*.74:size)/m.width;
      ctx.translate(width*.5-m.width*factor*.52,height*(.507+.4*(1-finish))+factor*m.actualBoundingBoxAscent*.49);
      ctx.scale(factor,factor);ctx.fillStyle='#fffaff';ctx.fillText('alive',0,0);
      ctx.fillStyle='#16efbc';ctx.beginPath();ctx.arc(m.width+25,-14,18,0,7);ctx.fill();
      ctx.restore();
    }
    stage.style.color=night>.61?'#fff':'#191030';
    stage.classList.toggle('night',night>.61);
    const showFinale=finish>.56 && !reduced.matches;
    $('.scene-foot').hidden=showFinale;
    $('.finale').hidden=!showFinale;
    stage.classList.add('ready');
  }
  function lens(t){
    const d=mix(Math.min(width*(width<700?.66:.349),height*.547),Math.min(width*(width<700?.204:.15),height*.207),finish);
    const x=width*(.5+.13*Math.sin(progress*10)*(1-finish)+finish*.005)+d*(dx+.024*Math.sin(t));
    const y=height*.49+d*(dy+.033*Math.sin(t*1.43))-finish*Math.min(width*(width<700?.154:.105),height*.155);
    drop.style.width=drop.style.height=d+'px';
    drop.style.transform='translate3d('+(x-d/2)+'px,'+(y-d/2)+'px,0)';
    const n=crop.width;
    sample.clearRect(0,0,n,n);
    sample.drawImage(page,(x-d/2)*ratio,(y-d/2)*ratio,d*ratio,d*ratio,0,0,n,n);
    if(render) render(t,night,impulse);
    else {
      // A magnifying, animated fallback for devices with WebGL disabled.
      ctx.save();ctx.translate(x,y);ctx.rotate(.08*Math.sin(t));
      ctx.beginPath();ctx.ellipse(0,0,d*.43,d*(.43+.012*Math.sin(t*2)),0,0,7);ctx.clip();
      ctx.drawImage(crop,-d*.79,-d*.79,d*1.58,d*1.58);
      const g=ctx.createRadialGradient(-d*.13,-d*.19,0,0,0,d*.44);
      ['#fff','#ffffff18','#8462ff33','#35206880','#eeeaff'].forEach((c,i)=>g.addColorStop([0,.24,.75,.95,1][i],c));
      ctx.fillStyle=g;ctx.fillRect(-d,-d,d*2,d*2);ctx.restore();
    }
  }
  stage.addEventListener('pointermove',e=>{
    if(reduced.matches)return;
    mx=(e.clientX/width-.5)*.42;my=(e.clientY/height-.5)*.34;
  });
  stage.addEventListener('pointerleave',()=>{mx=my=0;});
  stage.addEventListener('pointerdown',()=>{impulse=1;});
  new ResizeObserver(resize).observe(stage);
  document.fonts.ready.then(()=>{dirty=true;});
  reduced.addEventListener('change',resize);

  const globe=$('#orbit'), pen=globe.getContext('2d'), wave=$('#wave');
  let spin=0,hold=null,active=false,orbitDirty=true;
  wave.addEventListener('input',()=>{orbitDirty=true;});
  globe.width=1000;globe.height=780;
  new IntersectionObserver(([e])=>{ active=e.isIntersecting; }).observe(globe);
  globe.addEventListener('pointerdown',e=>{hold=e.clientX;globe.setPointerCapture(e.pointerId);});
  globe.addEventListener('pointermove',e=>{
    if(hold===null)return;
    orbitDirty=true;spin+=(e.clientX-hold)*.013;hold=e.clientX;
  });
  globe.addEventListener('lostpointercapture',()=>{hold=null;});
  function orbit(t){
    pen.clearRect(0,0,1000,780);
    const strength=wave.valueAsNumber*.62;
    for(let j=0;j<44;j++){
      const lat=Math.PI*(j/44-.5);
      for(let k=0;k<72;k++){
        const a=k*.087266+spin+t*.22+lat*.8;
        const radius=242+strength*Math.cos(5*lat+t*2+3*a);
        const x=radius*Math.cos(lat)*Math.cos(a), y=radius*Math.sin(lat), z=Math.sin(a)*Math.cos(lat);
        pen.fillStyle=(j%8?'#ddd2ff':'#68ffdf');
        pen.globalAlpha=.57+z*.41;
        pen.fillRect(500+x*.92-y*.39,390+x*.39+y*.92,3+z,3+z);
      }
    }
  }
  let last=0,prevScroll=-1;
  function frame(now){
    requestAnimationFrame(frame);
    if(now-last<15&&!dirty)return;
    last=now;
    const t=reduced.matches?0:now*.001;
    if(active && (!reduced.matches || orbitDirty)) { orbit(t); orbitDirty=false; }
    if(!dirty && prevScroll===scrollY && (reduced.matches || scrollY>=hero.offsetHeight)) return;
    prevScroll=scrollY;
    const box=hero.getBoundingClientRect();
    const p=reduced.matches?1:Math.min(1,Math.max(0,-box.top/Math.max(1,box.height-height)));
    mast.classList.toggle('day',(p<.47&&box.bottom>0)||['#lab','#about','#work','#skills','#contact'].some(id=>{
      const b=$(id).getBoundingClientRect();return b.top<=40&&b.bottom>40;
    }));
    if(box.bottom<0||(!dirty&&reduced.matches))return;
    dx+=(mx-dx)*.065;dy+=(my-dy)*.065;impulse*=.946;
    if(dirty||p!==progress||!render){progress=p;paint(p);}
    dirty=false;
    lens(t);
  }
  resize();requestAnimationFrame(frame);
})();
