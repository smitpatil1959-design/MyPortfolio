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
      float wobble=(.022+night*.038)*sin(3.*angle+1.6*t)+.022*cos(4.*angle-t)+.013*sin(7.*angle+1.3*t)
        +impulse*.048*sin(5.*angle+t*7.);
      p*=1.+wobble;
      float r=length(p);
      if(r>1.005) discard;
      float z=sqrt(max(0.,1.-r*r));
      vec2 bend=vec2(sin(6.*p.y+t*1.7),cos(p.x*7.-t))*(.042+.038*r+night*.025);
      vec3 n=normalize(vec3(p+bend,z));
      vec3 ray=refract(vec3(0.,0.,-1.),n,.748);
      vec2 uv=.5+(p+ray.xy*(.88+z*.19)+bend*.52)*.437;
      vec2 fringe=p*(.001+.005*r*r*r);
      vec3 col=vec3(texture(scene,uv+fringe).r,texture(scene,uv).g,texture(scene,uv-fringe).b);
      col=mix(col,vec3(.1,.76,.68),.10+night*.29);
      float fresnel=pow(1.-z,2.);
      col*=1.-.21*r*r;
      col+=vec3(.13,.44,.38)*(fresnel+.17*glow(r-.94,.04));
      vec2 q=reflect(vec3(0,0,-1),n).xy;
      vec2 a=mat2(.96,-.28,.28,.96)*(q-vec2(-.52,-.69));
      float box=length(max(abs(a)-vec2(.16,.105),0.));
      col=mix(col,vec3(.95,.99,1.),(.58*glow(box,.053)+.26*glow(box,.19))*smoothstep(.46,.85,z));
      float strip=glow(p.x+.21*p.y*p.y-.77+.02*sin(t+p.y*5.),.034)*glow(p.y+.25,.38);
      col+=vec3(.72,1.,.99)*strip;
      col+=vec3(.6,1.,.97)*glow(r-.85,.021)*glow(p.x+.66,.17)*smoothstep(.0,.35,p.y);
      col+=vec3(.68,1.,.93)*glow(r-.98,.013)*(.32+.28*sin(angle*7.+t));
      col+=vec3(.76,1.,.92)*glow(p.y-.61+.32*p.x*p.x,.043)*glow(p.x+.22,.25)*.52;
      col+=vec3(.36,1.,.85)*glow(length(q-vec2(.71,.43)),.06)*.58;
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
  let night=0,finish=0,dotX=0,dotY=0,dotSize=0;
  const smooth=(a,b,x)=>{
    const v=Math.max(0,Math.min(1,(x-a)/(b-a)));
    return v*v*(3-2*v);
  };
  const mix=(a,b,k)=>a+(b-a)*k;
  const color=(a,b,k,alpha=1)=>'rgba('+a.map((v,i)=>Math.round(mix(v,b[i],k))).join(',')+','+alpha+')';
  const stars=Array.from({length:125},()=>[Math.random(),Math.random(),Math.random()]);
  // Cache the halftone at display resolution. Painting it before the letters
  // keeps the type crisp and lets the moving glass refract the texture.
  const grain=document.createElement('canvas');
  function makeHalftone(){
    grain.width=page.width;
    grain.height=page.height;
    const pen=grain.getContext('2d');
    const pitch=Math.max(3,Math.round((width<700?3:4)*ratio));
    const tile=document.createElement('canvas');
    tile.width=tile.height=pitch*2;
    const dots=tile.getContext('2d');
    for(const [x,y] of [[.5,.5],[1.5,1.5],[.5,1.5],[1.5,.5]]){
      dots.fillStyle=x===y?'#064c50':'#f7fffa';
      dots.beginPath();
      dots.arc(x*pitch,y*pitch,pitch*.27,0,Math.PI*2);
      dots.fill();
    }
    pen.fillStyle=pen.createPattern(tile,'repeat');
    pen.fillRect(0,0,grain.width,grain.height);
    pen.globalCompositeOperation='destination-in';
    const fade=pen.createLinearGradient(0,0,0,grain.height);
    fade.addColorStop(0,'rgba(0,0,0,.27)');
    fade.addColorStop(.52,'rgba(0,0,0,.14)');
    fade.addColorStop(1,'rgba(0,0,0,.035)');
    pen.fillStyle=fade;
    pen.fillRect(0,0,grain.width,grain.height);
  }
  function resize(){
    width=stage.clientWidth; height=stage.clientHeight;
    ratio=Math.min(2,devicePixelRatio,2400/width);
    page.width=Math.round(width*ratio); page.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    makeHalftone();
    drop.width=drop.height=crop.width=crop.height=Math.min(900,Math.round(Math.min(width*.89,height*.62)*ratio));
    dirty=true;
  }
  // Condensed letterforms on a 44 x 100 grid. Keep the cap height constant
  // across the two weights as each line turns through the camera.
  const paths = {
    C:'M44 26V21Q44 0 22 0Q0 0 0 21V79Q0 100 22 100Q44 100 44 79V74',
    D:'M0 0H20Q44 0 44 24V76Q44 100 20 100H0Z',
    E:'M44 0H0V100H44M0 49H36',
    G:'M44 25V21Q44 0 22 0Q0 0 0 21V79Q0 100 22 100Q44 100 44 79V55H23M44 55V100',
    I:'M0 0V100',
    N:'M0 100V0H1L43 100H44V0',
    O:'M22 0Q44 0 44 22V78Q44 100 22 100Q0 100 0 78V22Q0 0 22 0Z',
    R:'M0 100V0H22Q44 0 44 20V32Q44 52 22 52H0M24 52L46 100',
    T:'M0 0H44M22 0V100',
    U:'M0 0V78Q0 100 22 100Q44 100 44 78V0'
  };
  for(const key in paths) paths[key]=new Path2D(paths[key]);
  const lines=[
    {text:'TURNING', split:3, span:.82},
    {text:'CODE', split:2, span:.56},
    {text:'INTO', split:2, span:.49}
  ];
  function drawLine(index,offset,ink){
    if(Math.abs(offset)>=1.02) return;
    const {text,split,span:widthFraction}=lines[index];
    const portrait=height>width;
    const cap=Math.min(width*(index===0 ? .19 : .25),height*.29);
    const chars=Array.from(text,(letter,i)=>{
      const heavy=index===1?i<split:i>=split;
      const stroke=heavy?16:2.5;
      const advance=letter==='I'?stroke+7:heavy?56:53;
      return {letter,stroke,advance};
    });
    const length=chars.reduce((sum,c)=>sum+c.advance,0);
    const turn=Math.min(1,Math.abs(offset));
    const k=cap/100*(1-.23*turn);
    const span=Math.min(width*widthFraction*(portrait && index>0 ? 1.32 : 1),cap*length/65);
    const base=width*.5;
    ctx.save();
    ctx.globalAlpha=1-smooth(.17,1.02,Math.abs(offset));
    ctx.translate(base+offset*width*.58, height*.573+offset*cap*1.36);
    ctx.rotate(.067+.165*turn);
    ctx.scale(span/length*(1-.23*turn),k);
    ctx.translate(-length/2,-50);
    ctx.strokeStyle=ink;
    ctx.lineJoin='bevel';
    ctx.lineCap='square';
    for(const {letter,advance,stroke} of chars){
      ctx.save();
      const glyphWidth=letter==='I'?0:advance-stroke-(stroke>3?6:8);
      ctx.translate((advance-glyphWidth)/2,stroke/2);
      ctx.scale(glyphWidth?glyphWidth/44:1,1-stroke/100);
      ctx.lineWidth=stroke/(1-stroke/100);
      ctx.stroke(paths[letter]);
      ctx.restore();
      ctx.translate(advance,0);
    }
    ctx.restore();
  }

  function drawFinal(offset,ink){
    if(offset>1.4) return;
    ctx.save();
    ctx.font='italic 400 300px InstrumentSerif, Georgia, serif';
    // A dotless i leaves room for the glass to settle into the lettering.
    const word='mot\u0131on', bounds=ctx.measureText(word);
    const k=Math.min(width*(width<700?.78:.65)/bounds.width,height*.36/bounds.actualBoundingBoxAscent);
    const w=bounds.width*k, h=bounds.actualBoundingBoxAscent*k;
    const x=width*.49-w/2, base=height*.51+h*.47;
    dotX=x+(ctx.measureText('mot\u0131').width-ctx.measureText('\u0131').width*.27)*k;
    dotY=base-ctx.measureText('i').actualBoundingBoxAscent*.925*k;
    dotSize=h*.224;
    ctx.globalAlpha=1-smooth(.1,1.02,offset);
    ctx.translate(width*.49+offset*width*.56,height*.51+offset*height*.34);
    ctx.rotate(offset*.27);
    ctx.scale(k,k);
    ctx.fillStyle=ink;
    ctx.fillText(word,-bounds.width/2,bounds.actualBoundingBoxAscent*.47);
    ctx.fillStyle='#22e6be';
    ctx.beginPath();
    ctx.arc(bounds.width*.5+12,bounds.actualBoundingBoxAscent*.45,14,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
  }
  function paint(p){
    night=smooth(.315,.615,p);
    finish=smooth(.71,.95,p);
    const g=ctx.createLinearGradient(0,0,0,height);
    g.addColorStop(0,color([94,202,191],[6,30,39],night));
    g.addColorStop(.54,color([179,239,220],[10,51,61],night));
    g.addColorStop(1,color([252,255,251],[12,125,118],night));
    ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
    // The glass samples the same moving pools of light as the lettering.
    function halo(x,y,r,light,deep){
      const cx=x*width,cy=y*height;
      const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,r*Math.max(width,height*.78));
      glow.addColorStop(0,color(light,deep,night));
      glow.addColorStop(1,color(light,deep,night,0));
      ctx.fillStyle=glow;
      ctx.fillRect(0,0,width,height);
    }
    halo(.23,.39,.35,[211,251,225],[13,52,58]);
    halo(.88-p*.45,.19,.38,[68,188,188],[9,62,69]);
    halo(.68,.67,.34,[227,255,237],[11,72,75]);
    ctx.globalAlpha=1-night*.59;
    ctx.drawImage(grain,0,0,width,height);
    ctx.globalAlpha=1;
    if(night){
      ctx.fillStyle='#fff';
      for(const [x,y,r] of stars){
        ctx.globalAlpha=r*night*.85;
        ctx.fillRect(x*width,((y+p*.48*r)%1)*height,1+3*r,1+3*r);
      }
      ctx.globalAlpha=1;
    }
    const ink=night>.49?'#f6fffb':'#072e34';
    const travel=Math.min(3,p*4.65);
    for(let i=0;i<3;i++)drawLine(i,i-travel,ink);
    drawFinal(3-travel,ink);
    // Raise contrast for the small labels while the sky passes through mid-blue.
    const darkSky=night>.55;
    const veil=ctx.createLinearGradient(0,height*.73,0,height);
    veil.addColorStop(0,darkSky?'rgba(5,38,42,0)':'rgba(250,255,251,0)');
    veil.addColorStop(1,darkSky?'rgba(5,38,42,'+(.28+.58*(1-night))+')':'rgba(250,255,251,'+(.18+.68*night)+')');
    ctx.fillStyle=veil;
    ctx.fillRect(0,height*.73,width,height*.27);
    stage.style.color=darkSky?'#fff':'#072e34';
    stage.classList.toggle('twilight',night>.25 && !darkSky);
    stage.classList.toggle('night',darkSky);
    const showFinale=finish>.6 && !reduced.matches;
    $('.scene-foot').hidden=showFinale;
    $('.finale').hidden=!showFinale;
    stage.classList.add('ready');
  }
  function lens(t){
    // Keep both ends of the shorter words visible around the lens on phones.
    const shortWords=smooth(.02,.2,progress)*(1-smooth(.45,.65,progress));
    const diameter=Math.min(width*mix(.59,.41,shortWords),height*.545);
    const d=mix(diameter,dotSize,finish);
    const x=mix(width*.5+diameter*(dx+.04*Math.sin(t)),dotX,finish);
    const y=mix(height*.51+diameter*(dy+.032*Math.sin(t*1.43)),dotY,finish);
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
      ['#fff','#ffffff18','#20c9ab33','#044a4d80','#effff9'].forEach((c,i)=>g.addColorStop([0,.24,.75,.95,1][i],c));
      ctx.fillStyle=g;ctx.fillRect(-d,-d,d*2,d*2);ctx.restore();
    }
  }
  stage.addEventListener('pointermove',e=>{
    if(reduced.matches)return;
    mx=(e.clientX/width-.5)*.23;my=(e.clientY/height-.5)*.19;
  });
  stage.addEventListener('pointerleave',()=>{mx=my=0;});
  stage.addEventListener('pointerdown',()=>{impulse=1;});
  new ResizeObserver(resize).observe(stage);
  document.fonts.load('italic 400 300px InstrumentSerif').then(()=>{dirty=true;});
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
    const scale=globe.clientHeight/Math.max(1,globe.clientWidth);
    pen.setTransform(1,0,0,1,0,0);
    pen.clearRect(0,0,1000,780);
    const k=Math.min(1,scale/.78);
    pen.translate(500,390);
    pen.scale(k,k*.78/scale);
    pen.translate(-500,-390);
    const strength=wave.valueAsNumber*.62;
    for(let j=0;j<44;j++){
      const lat=Math.PI*(j/44-.5);
      for(let k=0;k<72;k++){
        const a=k*.087266+spin+t*.22+lat*.8;
        const radius=242+strength*Math.cos(5*lat+t*2+3*a);
        const x=radius*Math.cos(lat)*Math.cos(a), y=radius*Math.sin(lat), z=Math.sin(a)*Math.cos(lat);
        pen.fillStyle=(j%8?'#cbfff3':'#54f8cc');
        pen.globalAlpha=.57+z*.41;
        pen.fillRect(500+x*.92-y*.39,390+x*.39+y*.92,3+z,3+z);
      }
    }
  }
  // Each canvas has a single normalized pointer and a keyboard-operable
  // control. Render only visible studies on the same clock as the glass.
  const studies=['tide','signal','echo'].map(id=>{
    const canvas=$('#'+id), input=canvas.closest('article').querySelector('input');
    const study={canvas,input,id,pen:canvas.getContext('2d'),x:500,y:390,tx:500,ty:390,dirty:true};
    new IntersectionObserver(([e])=>{study.visible=e.isIntersecting;}).observe(canvas);
    function point(e){
      const rect=canvas.getBoundingClientRect();
      study.tx=(e.clientX-rect.left)*canvas.width/rect.width;
      study.ty=(e.clientY-rect.top)*canvas.height/rect.height;
      study.dirty=true;
    }
    canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);point(e);});
    canvas.addEventListener('pointermove',e=>{if(id!=='echo'||e.buttons)point(e);});
    canvas.addEventListener('pointerleave',()=>{
      if(id!=='echo'){study.tx=500;study.ty=390;study.dirty=true;}
    });
    input.addEventListener('input',()=>{study.dirty=true;});
    return study;
  });
  const points=[];
  const stencil=document.createElement('canvas');
  stencil.width=1000;stencil.height=780;
  const ink=stencil.getContext('2d');
  ink.font='italic 900 470px Arial,sans-serif';
  ink.textAlign='center';
  ink.fillText('SP',480,550);
  const bitmap=ink.getImageData(0,0,1000,780).data;
  for(let y=0;y<780;y+=12)for(let x=0;x<1000;x+=12){
    if(bitmap[4*(1000*y+x)+3]>128)points.push([x,y]);
  }
  function drawStudy(study,t){
    const {pen:c,id,input,tx,ty}=study;
    const f=reduced.matches?1:.1;
    study.x+=(tx-study.x)*f;study.y+=(ty-study.y)*f;
    const {x,y}=study,amount=input.valueAsNumber;
    c.clearRect(0,0,1000,780);
    c.save();
    if(id==='tide'){
      c.lineWidth=1.8;
      for(let i=0;i<78;i++){
        const phase=i/78;
        c.beginPath();
        for(let u=-10;u<=1010;u+=5){
          const distance=Math.hypot(x-u,y-180-i*5.5);
          const height=108*Math.cos(u*(.003+amount*.00009)+phase*5-t)
            +64*Math.sin(phase*3+u*.009+t*.8)
            +92*Math.cos(distance*.026-t*3)*Math.exp(-distance/238);
          c.lineTo(u,180+i*5.5+height);
        }
        c.strokeStyle=i%8?'#bffffa':'#47ffd7';
        c.globalAlpha=.47+.42*Math.sin(Math.PI*phase);
        c.stroke();
      }
    }else if(id==='signal'){
      for(const [u,v] of points){
        const radius=Math.hypot(x-u,y-v);
        const force=Math.max(0,1-radius/(70+amount*3.6));
        const angle=Math.atan2(v-y,u-x)+force*.9;
        const amplitude=130*force*force;
        c.fillStyle=force>.04?'#42ffd1':'#e0fff7';
        c.beginPath();
        c.arc(u+Math.cos(angle)*amplitude,v+Math.sin(angle)*amplitude+8*Math.sin(u*.012+t*2),4.6-2*force,0,Math.PI*2);
        c.fill();
      }
    }else{
      c.translate(250+x*.5,195+y*.5);
      c.globalCompositeOperation='lighter';
      for(let i=0;i<38;i++){
        const phase=i/38;
        c.strokeStyle=i%5?'#3ac3ba43':'#b2fbe278';
        c.lineWidth=1.65;
        c.beginPath();
        for(let j=0;j<=480;j++){
          const a=j*Math.PI/240;
          const r=177+86*Math.sin(a*amount+t+phase*3)+48*Math.cos(a*2-t*.8+phase*4);
          c.lineTo(r*Math.cos(a+phase*.32),r*Math.sin(a+phase*.32));
        }
        c.stroke();
      }
    }
    c.restore();
    study.dirty=false;
  }
  reduced.addEventListener('change',()=>{
    orbitDirty=true;
    studies.forEach(study=>{study.dirty=true;});
  });

  let last=0,prevScroll=-1;
  function frame(now){
    requestAnimationFrame(frame);
    if(now-last<15&&!dirty)return;
    last=now;
    const t=reduced.matches?0:now*.001;
    for(const study of studies){
      if(study.visible && (study.dirty || !reduced.matches))drawStudy(study,t);
    }
    if(active && (!reduced.matches || orbitDirty)) { orbit(t); orbitDirty=false; }
    if(!dirty && prevScroll===scrollY && (reduced.matches || scrollY>=hero.offsetHeight)) return;
    prevScroll=scrollY;
    const box=hero.getBoundingClientRect();
    const p=reduced.matches?0:Math.min(1,Math.max(0,-box.top/Math.max(1,box.height-height)));
    mast.classList.toggle('day',(p<.47&&box.bottom>40)||['#lab','#skills','#contact'].some(id=>{
      const b=$(id).getBoundingClientRect();return b.top<=40&&b.bottom>40;
    }));
    if(box.bottom<0||(!dirty&&reduced.matches))return;
    dx+=(mx-dx)*.065;dy+=(my-dy)*.065;impulse*=.946;
    const distance=p-progress;
    if(dirty||distance||!render){
      progress=dirty || Math.abs(distance)<.00015?p:progress+distance*.164;
      impulse=Math.max(impulse,Math.min(.94,Math.abs(distance)*4));
      paint(progress);
    }
    dirty=false;
    lens(t);
  }
  resize();requestAnimationFrame(frame);
})();
