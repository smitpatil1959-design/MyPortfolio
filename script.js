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

  const dialog = $('dialog');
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

  const [back,next] = all('.slide-arrow');
  function selectProject(i) {
    stack.scrollTo({left:panels[i].offsetLeft-panels[0].offsetLeft, behavior:reduced.matches?'instant':'smooth'});
  }
  back.onclick = () => selectProject(0);
  next.onclick = () => selectProject(1);
  function measure() {
    const progress = clamp(stack.scrollLeft / Math.max(1,stack.scrollWidth-stack.clientWidth));
    back.disabled = progress < .01;
    next.disabled = progress > .99;
    $('.track').style.setProperty('--position',progress*100+'%');
    $('.rail output').textContent = progress>.5 ? '02 / 02' : '01 / 02';
    requestUpdate();
  }
  stack.addEventListener('scroll', measure);
  function update() {
    frame = null;
    const vh = innerHeight;
    const extent = document.documentElement.scrollHeight - vh;
    const y = scrollY;
    const stop = reduced.matches;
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
      const depth = stop ? 0 : (box.top + box.height / 2 - vh / 2) / vh;
      art[i].style.setProperty('--lift', 10 * depth + '%');
      art[i].style.setProperty('--float-y', -55 * depth + '%');
    });

    if (stop || (textBox.bottom > 0 && textBox.top < vh)) {
      const read = stop ? 1 : clamp((vh * .9 - textBox.top) / (textBox.height * .67 + vh * .21));
      words.forEach((word, i) => {
        word.style.setProperty('--read', .28 + .72 * clamp(read * (words.length + 3) / 3 - i / 3));
      });
    }
  }
  function requestUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  addEventListener('scroll', requestUpdate, { passive: true });
  addEventListener('resize', measure);
  reduced.addEventListener('change', measure);
  if ('ResizeObserver' in window) {
    const resize = new ResizeObserver(measure);
    resize.observe(document.body);
    resize.observe(stack);
  }
  measure();
})();
