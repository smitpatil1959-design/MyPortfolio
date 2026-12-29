(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = value => Math.max(0, Math.min(1, value));

  // Keep ordinary fragment navigation, scroll restoration and keyboard shortcuts.
  const header = $('.mast');
  const menu = $('.menu-toggle');
  const nav = $('nav');
  function setMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) setMenu(false);
  });
  document.addEventListener('focusin', event => {
    if (!nav.contains(event.target) && event.target !== menu) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menu.focus();
    }
  });
  matchMedia('(max-width: 900px)').addEventListener('change', () => setMenu(false));

  const dialog = $('dialog[aria-labelledby="detail-title"]');
  const composer = $('.composer');
  if (composer.showModal) {
    $('.write').setAttribute('aria-haspopup','dialog');
    $('.write').addEventListener('click',event=>{
      event.preventDefault();
      composer.showModal();
    });
  }
  if (dialog.showModal) {
    all('[data-project]').forEach(button => {
      button.hidden = false;
      button.addEventListener('click', () => {
        const project = document.getElementById(button.dataset.project);
        $('#detail-title').textContent = project.querySelector('h3').textContent;
        $('.detail-body').replaceChildren(
          project.querySelector('template').content.cloneNode(true),
          project.querySelector('.project-links a').cloneNode(true)
        );
        dialog.showModal();
        dialog.scrollTop = 0;
      });
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
  }

  const email = $('.email a');
  const copy = $('.copy');
  if (navigator.clipboard?.writeText) {
    copy.hidden = false;
    let clearStatus;
    copy.addEventListener('click', async () => {
      const status = $('#copy-status');
      try {
        await navigator.clipboard.writeText(email.textContent);
        status.textContent = 'Email copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(email);
        window.getSelection().removeAllRanges();
        window.getSelection().addRange(range);
        status.textContent = 'Address selected. Copy it to use it.';
      }
      clearTimeout(clearStatus);
      clearStatus = setTimeout(() => { status.textContent = ''; }, 3500);
    });
  }

  // The static site has no mail service. Leave the draft intact if a visitor
  // doesn't have a default mail client and needs to copy it instead.
  const form = $('#contact-form');
  form.addEventListener('input', event => event.target.setCustomValidity(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    for (const input of form.querySelectorAll('[required]')) {
      if (!input.value.trim()) {
        input.setCustomValidity('Please fill in this field.');
        input.reportValidity();
        return;
      }
    }
    const data = new FormData(form);
    const name = data.get('name').trim();
    const subject = encodeURIComponent('Portfolio inquiry from ' + name);
    const message = data.get('message').trim() + '\n\n' + name + '\n' + data.get('email').trim();
    form.querySelector('[role="status"]').textContent = 'Send the draft from your email app. If it didn’t open, copy your message and email ' + email.textContent + '.';
    location.href = email.href + '?subject=' + subject + '&body=' + encodeURIComponent(message);
  });

  const localTime = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata'
  });
  function clock() {
    $('#local-time').textContent = localTime.format(new Date()) + ' IST';
  }
  clock();
  setInterval(clock, 30000);

  // Short, opt-in feedback for controls. No audio is started on page load.
  const sound = $('.sound');
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (Audio) {
    let context;
    sound.hidden = false;
    sound.addEventListener('click', () => {
      const enabled = sound.getAttribute('aria-pressed') !== 'true';
      sound.setAttribute('aria-pressed', String(enabled));
      sound.title = enabled ? 'Turn off interface sounds' : 'Turn on interface sounds';
    });
    document.addEventListener('click', event => {
      if (sound.getAttribute('aria-pressed') !== 'true' || !event.target.closest('a, button, summary')) return;
      context ??= new Audio();
      if (context.state === 'suspended') context.resume();
      const now = context.currentTime;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.frequency.setValueAtTime(event.target.closest('.pill') ? 600 : 900, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + .08);
      gain.gain.setValueAtTime(.055, now);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .09);
      osc.connect(gain).connect(context.destination);
      osc.start(now);
      osc.stop(now + .1);
    });
  }

  if ('IntersectionObserver' in window) {
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('visible');
        reveal.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -5% 0px' });
    all('[data-reveal], .project').forEach(el => reveal.observe(el));
    document.documentElement.classList.add('reveal-ready');
  }

  const statement = $('.statement');
  // Keep spaces and emphasis in the accessibility tree as text.
  const walker = document.createTreeWalker(statement, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);
  const words = [];
  textNodes.forEach(node => {
    const parts = node.textContent.split(/(\s+)/).map(part => {
      if (!part.trim()) return part;
      const span = document.createElement('span');
      span.className = 'word';
      span.textContent = part;
      words.push(span);
      return span;
    });
    node.replaceWith(...parts);
  });

  // Follow the actual line breaks, including after fonts load or the screen rotates.
  let readingStops = [];
  function measureReading() {
    const top = statement.getBoundingClientRect().top;
    const lineHeight = parseFloat(getComputedStyle(statement).lineHeight);
    const lines = [];
    for (const word of words) {
      const box = word.getBoundingClientRect();
      const center = box.top + box.height / 2 - top;
      let line = lines[lines.length - 1];
      if (!line || center - line.center > lineHeight / 2) {
        line = {center, items:[]};
        lines.push(line);
      }
      line.items.push(word);
    }
    readingStops = lines;
  }

  function updateReading(box,vh,stop) {
    let delay = 0;
    for (const line of readingStops) {
      const y = box.top + line.center;
      // Let each sweep finish even if scrolling stops mid-line.
      if (!stop && y > vh * .87 && y < vh * .95) continue;
      const reveal = stop || y <= vh * .87;
      if (line.active === reveal) continue;
      line.active = reveal;
      const step = Math.min(85, 540 / line.items.length);
      for (const word of line.items) {
        if (reveal && !stop && y > 0 && !word.classList.contains('lit')) {
          word.style.setProperty('--word-delay', delay + 'ms');
          delay = Math.min(900, delay + step);
        }
        word.classList.toggle('lit', reveal);
      }
    }
  }

  const progress = $('.progress');
  const links = all('nav a').map(link => ({ link, target: $(link.hash) }));
  const desktop = matchMedia('(min-width: 901px)');
  const panels = all('.project');
  const art = all('.project-art');
  const stack = $('.stack');
  let active, frame;

  // The preview and its notification shift in opposite directions for depth.
  for (const preview of art) {
    preview.addEventListener('pointermove', event => {
      if (reduced.matches || event.pointerType !== 'mouse') return;
      const box = preview.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - .5;
      const y = (event.clientY - box.top) / box.height - .5;
      preview.style.setProperty('--pitch', -y * 12 + 'deg');
      preview.style.setProperty('--shift', x * 32 + 'px');
      preview.style.setProperty('--drift', -y * 28 + 'px');
    });
    preview.addEventListener('pointerleave', () => {
      for (const key of ['--pitch', '--shift', '--drift']) preview.style.removeProperty(key);
    });
  }

  // On tall screens the page supplies the scroll distance. On a short screen,
  // a phone, or with reduced motion, keep the native swipeable carousel.
  const [back,next] = all('.slide-arrow');
  const reel = $('#projects'), pin = $('.work-pin'), intro = $('.section-intro');
  const track = $('.track'), counter = $('.rail output');
  const wide = matchMedia('(min-width: 761px) and (min-height: 630px)');
  const timeline = $('.timeline-title');
  let pinned=false, distance=0, travel=0, centers=[], currentProject=-1;

  // Keep each accessible heading intact. Only the decorative SVG gets split.
  // Work shares one sweep across both lines, while Contact has two sweeps.
  const waves = all('svg[data-wave]').flatMap(svg => {
    const lines = Array.from(svg.querySelectorAll('text:not(.script)'));
    const groups = svg.dataset.wave === 'lines' ? lines.map(line => [line]) : [lines];
    return groups.map(group => {
      const letters = [];
      for (const line of group) {
        const parts = Array.from(line.textContent, char => {
          if (char === ' ') return document.createTextNode(char);
          const span = document.createElementNS(svg.namespaceURI, 'tspan');
          span.textContent = char;
          letters.push(span);
          return span;
        });
        line.replaceChildren(...parts);
      }
      const baseline = Number(group[0].getAttribute('y'));
      const lineOffset = (baseline - Number(lines[0].getAttribute('y'))) / svg.viewBox.baseVal.height;
      return {svg, letters, lineOffset, footer:svg.dataset.wave === 'signature', position:null};
    });
  });

  function measureWaves() {
    for (const wave of waves) {
      const box = wave.svg.getBoundingClientRect();
      let top = box.top;
      // Recover the natural position of sticky titles, including on deep links.
      // This lets the weight keep travelling even after the title is pinned.
      if (pinned && pin.contains(wave.svg)) {
        top += reel.getBoundingClientRect().top - pin.getBoundingClientRect().top;
      } else if (desktop.matches && timeline.contains(wave.svg)) {
        const section = timeline.parentElement;
        top += section.getBoundingClientRect().top + parseFloat(getComputedStyle(section).paddingTop)
          - timeline.getBoundingClientRect().top;
      }
      wave.top = scrollY + top + box.height * wave.lineOffset;
      wave.height = box.height;
    }
  }

  function paintWave(wave) {
    const {letters,position,footer} = wave;
    const radius = Math.max(2.25,letters.length*.38);
    const edge = footer ? 0 : radius*.58;
    const peak = position*(letters.length-1+2*edge)-edge;
    letters.forEach((span,i) => {
      const phase = Math.min(1,Math.abs(i-peak)/radius);
      const weight = Math.round(100+400*(1+Math.cos(phase*Math.PI)));
      if (span.style.fontWeight !== String(weight)) span.style.fontWeight = weight;
    });
  }

  let typeFrame, lastTypeTime;
  function easeWaves(now) {
    typeFrame = null;
    const blend = 1-Math.exp(-Math.min(50,now-lastTypeTime)/84);
    lastTypeTime = now;
    for (const wave of waves) {
      if (wave.position === wave.target) continue;
      const gap = wave.target-wave.position;
      wave.position = Math.abs(gap)<.0005 ? wave.target : wave.position+gap*blend;
      paintWave(wave);
      if (wave.position !== wave.target && !typeFrame) typeFrame = requestAnimationFrame(easeWaves);
    }
  }

  function updateWaves(vh,y,stop) {
    for (const wave of waves) {
      const top = wave.top-y;
      const progress = wave.footer
        ? clamp((vh-top)/Math.max(1,wave.height))
        : clamp((.90*vh-top)/(.85*vh));
      wave.target = stop ? .75 : progress;
      if (wave.target === wave.position) continue;
      if (stop || wave.position === null || top>vh || top+wave.height<0) {
        wave.position = wave.target;
        paintWave(wave);
      } else if (!typeFrame) {
        lastTypeTime = performance.now();
        typeFrame = requestAnimationFrame(easeWaves);
      }
    }
  }

  function measure() {
    const allowPin=wide.matches && !reduced.matches;
    if(allowPin!==pinned){
      pinned=allowPin;
      reel.classList.toggle('pinned',pinned);
      (pinned?stack:pin).prepend(intro);
    }
    distance=stack.scrollWidth-stack.clientWidth;
    centers=panels.map(panel=>Math.min(distance,Math.max(0,
      panel.offsetLeft+(panel.offsetWidth-stack.clientWidth)/2)));
    travel=pinned?Math.ceil(distance*1.12):0;
    reel.style.setProperty('--travel',travel+'px');
    measureWaves();
    measureReading();
    requestUpdate();
  }
  function selectProject(i,instant=false) {
    i=Math.max(0,Math.min(panels.length-1,i));
    const behavior=reduced.matches||instant?'instant':'smooth';
    if(pinned){
      const top=scrollY+reel.getBoundingClientRect().top;
      window.scrollTo({top:top+travel*centers[i]/Math.max(1,distance),behavior});
    }else{
      stack.scrollTo({left:centers[i],behavior});
    }
  }
  function syncProjects() {
    const top=reel.getBoundingClientRect().top;
    const fraction=clamp(pinned?-top/travel:stack.scrollLeft/Math.max(1,distance));
    const left=fraction*distance;
    if(pinned && Math.abs(stack.scrollLeft-left)>.5) stack.scrollLeft=left;
    const index=centers.reduce((best,x,i)=>
      Math.abs(left-x)<Math.abs(left-centers[best])?i:best,0);
    if(currentProject!==index){
      back.disabled=index===0;
      next.disabled=index===panels.length-1;
      counter.value=String(index+1).padStart(2,'0')+' / '+String(panels.length).padStart(2,'0');
      currentProject=index;
    }
    track.style.setProperty('--position',fraction*100+'%');
  }
  back.onclick = () => selectProject(currentProject-1);
  next.onclick = () => selectProject(currentProject+1);
  stack.addEventListener('scroll',()=>{if(!pinned) requestUpdate();},{passive:true});
  stack.addEventListener('keydown',event=>{
    if(event.key!=='ArrowRight' && event.key!=='ArrowLeft')return;
    event.preventDefault();
    selectProject(currentProject+(event.key==='ArrowRight'?1:-1));
  });
  stack.addEventListener('focusin',event=>{
    const i=panels.indexOf(event.target.closest('.project'));
    if(i>=0 && event.target.matches(':focus-visible'))selectProject(i,true);
  });
  function readFragment(){
    const i=panels.findIndex(panel=>location.hash==='#'+panel.id);
    if(i>=0)selectProject(i,true);
  }
  window.addEventListener('hashchange',readFragment);
  window.addEventListener('load',()=>{measure();readFragment();});

  // The full artwork shares its destination with the visible project link.
  for(const panel of panels){
    const link=panel.querySelector('.project-links a').cloneNode(false);
    link.className='visit';
    link.tabIndex=-1;
    const label=document.createElement('span');
    label.textContent='Visit';
    link.append(label);
    const image=panel.querySelector('.project-art');
    image.append(link);
    link.addEventListener('pointermove',event=>{
      if(reduced.matches || event.pointerType!=='mouse')return;
      const box=link.getBoundingClientRect();
      label.style.left=(event.clientX-box.left)+'px';
      label.style.top=(event.clientY-box.top)+'px';
    });
  }

  const experiments=all('.experiment');
  const stats=all('.numbers dd').map(element=>({element,total:Number(element.textContent)}));
  const numbers=$('.numbers');
  const signature=$('.signature');
  const labDesk=matchMedia('(min-width:761px) and (min-height:620px)');
  experiments.forEach((card,i)=>{
    card.style.setProperty('--i',i);
    card.addEventListener('focusin',event=>{
      if(labDesk.matches && event.target.matches(':focus-visible')){
        window.scrollTo({top:scrollY+card.parentElement.getBoundingClientRect().top+card.offsetTop-96,behavior:'instant'});
      }
    });
  });
  function updateDetails(vh,stop){
    experiments.forEach((card,i)=>{
      const nextCard=experiments[i+1];
      const cover=stop||!nextCard||!labDesk.matches?0:clamp(1-(nextCard.getBoundingClientRect().top-card.getBoundingClientRect().top)/card.offsetHeight);
      card.style.setProperty('--cover',cover);
    });
    const box=numbers.getBoundingClientRect();
    const count=stop?1:clamp((vh-box.top)/(Math.min(vh*.35,box.height)));
    for(const {element,total} of stats){
      const value=String(Math.round(total*(1-(1-count)**3)));
      if(element.textContent!==value)element.textContent=value;
    }
    const reveal=stop?1:clamp((vh-signature.getBoundingClientRect().top)/signature.offsetHeight);
    signature.style.setProperty('--reveal',reveal);
  }
  const historyRows = all('.journey article');
  const caption = $('.timeline-caption');
  const year = $('.date-roll');
  const digits = Array.from(year.textContent, digit => {
    const mask = document.createElement('span');
    const strip = document.createElement('i');
    strip.textContent = Array.from({length:6}, (_,i)=>(Number(digit)+i+5)%10).join('\n');
    strip.style.whiteSpace = 'pre';
    mask.append(strip);
    return mask;
  });
  year.replaceChildren(...digits);
  let highlighted = -1;
  // Two equal strips meet at the loop boundary, one strip-width apart.
  for (const row of all('.band')) {
    row.append(row.firstElementChild.cloneNode(true));
    row.classList.add('looping');
  }
  const toolkit = $('.toolkit');
  const groups = all('.toolkit details');
  const holder = document.createElement('div');
  groups.forEach(group=>{
    holder.append(group);
    group.querySelectorAll('li').forEach((tag,i)=>tag.style.setProperty('--order',i));
  });
  const preview = document.createElement('div');
  preview.className = 'tool-preview';
  preview.setAttribute('aria-live','polite');
  toolkit.append(holder,preview);
  toolkit.classList.add('enhanced');
  const summaries = groups.map(group=>group.querySelector('summary'));
  let selectedSkill, skillScrollY;
  function displayGroup(group,automatic=false){
    if (selectedSkill === group) return;
    selectedSkill?.classList.remove('current-skill');
    selectedSkill=group;
    group.classList.add('current-skill');
    // On small screens only highlight the label. Opening a panel here would
    // move the rows under the reader's finger and change the scroll target.
    if (!desktop.matches) return;
    preview.setAttribute('aria-live',automatic?'off':'polite');
    groups.forEach(item=>{item.open=item===group;});
    preview.replaceChildren(group.querySelector('.tool-card').cloneNode(true));
  }
  summaries.forEach((summary,i)=>{
    const group=groups[i];
    summary.addEventListener('pointermove',e=>{
      if(desktop.matches && e.pointerType==='mouse' && (e.movementX || e.movementY)) displayGroup(group);
    });
    summary.addEventListener('click',e=>{
      if (desktop.matches) e.preventDefault();
      displayGroup(group);
    });
    summary.addEventListener('focus',()=>displayGroup(group));
  });
  function syncTools(){
    selectedSkill?.classList.remove('current-skill');
    selectedSkill=null;
    skillScrollY=undefined;
    displayGroup(groups.find(g=>g.open)||groups[0]);
    requestUpdate();
  }
  syncTools();
  desktop.addEventListener('change',syncTools);
  reduced.addEventListener('change',syncTools);
  addEventListener('resize',()=>{skillScrollY=undefined;});

  function updateSkills(vh,y,stop){
    if(stop || y===skillScrollY) return;
    skillScrollY=y;
    const box=holder.getBoundingClientRect();
    if(box.top>=vh || box.bottom<=0) return;
    const focusLine=vh*.48;
    const index=groups.findIndex(group=>group.getBoundingClientRect().bottom>focusLine);
    displayGroup(groups[index<0 ? groups.length-1 : index],true);
  }

  function updateChapters(vh,stop){
    const start = $('#work').getBoundingClientRect().top;
    const end = $('#skills').getBoundingClientRect().bottom;
    header.classList.toggle('chapters',start<48 && end>48);
    if(start>vh||end<0)return;
    let index=0;
    historyRows.forEach((row,i)=>{
      if(row.getBoundingClientRect().top<vh*.46)index=i;
    });
    if(index!==highlighted){
      highlighted=index;
      caption.textContent=historyRows[index].dataset.caption;
      if(!stop && caption.animate)caption.animate([{opacity:0,translate:'0 12px'},{opacity:1,translate:'0 0'}],{duration:500});
    }
    historyRows.forEach((row,i)=>row.classList.toggle('dim',desktop.matches && i!==index));
    digits.forEach((mask,i)=>{
      const t=stop?1:clamp((.9-start/vh-i*.06)/.53);
      mask.firstChild.style.transform='translateY('+(-5.5*(1-(1-t)**3))+'em)';
    });
  }
  function update() {
    frame = null;
    const vh = innerHeight;
    const extent = document.documentElement.scrollHeight - vh;
    const y = scrollY;
    const stop = reduced.matches;
    updateWaves(vh,y,stop);
    syncProjects();
    updateDetails(vh,stop);
    updateChapters(vh,stop);
    updateSkills(vh,y,stop);
    const rects = art.map(el => el.getBoundingClientRect());
    const textBox = statement.getBoundingClientRect();
    let current = links[0];
    for (const item of links) {
      if (item.target.getBoundingClientRect().top > vh * .34) break;
      if (desktop.matches && item.target.id === 'education') continue;
      current = item;
    }
    header.classList.toggle('scrolled', y > 38);
    progress.style.transform = 'scaleX(' + clamp(y / Math.max(1, extent)) + ')';
    if (active !== current) {
      active?.link.removeAttribute('aria-current');
      current?.link.setAttribute('aria-current', 'location');
      active = current;
    }


    rects.forEach((box, i) => {
      if (!stop && (box.bottom < 0 || box.top > vh)) return;
      const depth = stop ? 0 : pinned
        ? (box.left + box.width / 2 - innerWidth / 2) / innerWidth
        : (box.top + box.height / 2 - vh / 2) / vh;
      art[i].style.setProperty('--lift', 10 * depth + '%');
      art[i].style.setProperty('--float-y', -55 * depth + '%');
    });

    updateReading(textBox,vh,stop);
  }
  function requestUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  addEventListener('scroll', requestUpdate, { passive: true });
  addEventListener('resize', measure);
  reduced.addEventListener('change', measure);
  document.fonts.ready.then(measure);
  if ('ResizeObserver' in window) {
    const resize = new ResizeObserver(measure);
    resize.observe(document.body);
    resize.observe(stack);
    resize.observe(statement);
  }
  measure();
})();
