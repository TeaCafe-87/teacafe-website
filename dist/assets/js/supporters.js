/* Thank-you page (supporters.css): the newest names on plaques beside the tree, the others by year below.
 * Leaves fall by day and sky lanterns rise by night. */
(() => {
  'use strict';
  const view = document.querySelector('[data-thanks-view]');
  if (!view) return;
  const newest = document.querySelector('[data-thanks-newest]'), all = document.querySelector('[data-thanks-all]');
  const years = document.querySelector('[data-thanks-years]'), search = document.querySelector('[data-thanks-search]');
  const PLAQUES = 12, SEARCH_FROM = 50;

  /* ---- the names ---- */
  const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  };
  const dateOf = (person) => {
    const time = el('time', '', person.supported_at.replaceAll('-', '.'));
    time.dateTime = person.supported_at;
    return time;
  };
  const say = (text, ...more) => {
    const message = el('p', 'thanks-message', text);
    message.setAttribute('role', 'status');
    newest.replaceChildren(message, ...more);
  };
  function drawPlaques(people) {
    const list = el('ul', 'thanks-plaques'), notes = el('div', 'thanks-notes');
    notes.setAttribute('aria-live', 'polite');
    const choose = (chosen) => {
      for (const [i, item] of [...list.children].entries()) item.querySelector('button').setAttribute('aria-pressed', String(i === chosen));
      for (const [i, note] of [...notes.children].entries()) note.classList.toggle('is-shown', i === chosen);
    };
    people.forEach((person, i) => {
      const button = el('button', '', person.player_name);
      button.type = 'button';
      button.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') choose(i); });
      button.addEventListener('focus', () => choose(i));
      button.addEventListener('click', () => choose(i));
      const item = el('li', 'rise', button);
      item.insertAdjacentHTML('afterbegin', '<svg class="thanks-rope" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M0 3Q50 13 100 3M26 7V26M74 7V26"/></svg>');
      list.append(item);
      notes.append(el('div', '', dateOf(person), ...(person.note ? [el('p', '', person.note)] : [])));
    });
    newest.replaceChildren(list, notes);
    choose(0);
  }
  function drawYears(people) {
    const groups = new Map();
    for (const p of people) {
      const year = p.supported_at.slice(0, 4);
      groups.set(year, [...(groups.get(year) || []), p]);
    }
    years.replaceChildren(...[...groups].flatMap(([year, group]) => [el('h2', '', `${year} 年`),
      el('ul', '', ...group.map((p) => el('li', 'thanks-row rise', el('b', '', p.player_name), ...(p.note ? [el('span', '', p.note)] : []), dateOf(p))))]));
  }
  async function load() {
    newest.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch('/api/supporters', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('supporters');
      const { configured, supporters: people } = await response.json();
      if (!configured) say('這裡還沒有開放');
      else if (!people.length) say('目前還沒有公開的名單');
      else {
        const rest = people.slice(PLAQUES);
        drawPlaques(people.slice(0, PLAQUES));
        drawYears(rest);
        all.hidden = !rest.length;
        search.hidden = people.length <= SEARCH_FROM;
        search.querySelector('input').addEventListener('input', (event) => {
          const word = event.target.value.trim().toLowerCase();
          const found = people.filter((p) => p.player_name.toLowerCase().includes(word));   // the plaques are searched too
          if (!word) drawYears(rest);
          else if (found.length) drawYears(found);
          else years.replaceChildren(el('p', 'thanks-message', '找不到這個名字'));
        });
      }
    } catch {
      const retry = el('button', 'mc-button secondary', '重試');
      retry.type = 'button';
      retry.addEventListener('click', () => { retry.disabled = true; load(); });
      say('讀取失敗', retry);
    } finally {
      newest.setAttribute('aria-busy', 'false');
      document.querySelector('[data-thanks-plans]').hidden = false;   // after the names, so they never push it down
    }
  }
  load();

  /* ---- the painting: this theme first, the other one once the page is quiet ---- */
  const [day, dark] = view.querySelectorAll('img'), root = document.documentElement;
  const night = () => document.body.classList.contains('theme-night');
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.motion === 'reduced';
  const show = (img) => { img.src ||= img.dataset.day || img.dataset.night; return img.decode().catch(() => {}); };
  const showTheme = () => show(night() ? dark : day);
  // Reading the list, the tree stays behind it as a faint wash.
  const fade = () => { view.style.opacity = 1 - .86 * Math.min(1, scrollY / (innerHeight * .8)); };

  /* ---- leaves by day, sky lanterns by night; places are shares of the painting's window ---- */
  const air = view.querySelector('[data-thanks-air]');
  const rand = (a, b) => a + Math.random() * (b - a);
  const leaf = (p = {}) => Object.assign(p, { x: rand(.52, 1), y: rand(.12, .45), z: rand(.6, 1), a: rand(0, 7), age: 0, tint: ['#a9793a', '#8f8a4a', '#6f8560'][Math.floor(rand(0, 3))] });
  const lantern = (p = {}) => Object.assign(p, { x: rand(.42, .98), y: rand(.62, .7), z: rand(.35, 1), a: rand(0, 7), age: 0 });
  const leaves = Array.from({ length: 12 }, () => Object.assign(leaf(), { y: rand(.12, .9), x: rand(.1, 1) }));
  const lanterns = Array.from({ length: 11 }, () => Object.assign(lantern(), { y: rand(.05, .68) }));
  let light = night() ? 0 : 1, before = 0, drifting = false;
  function drawLeaf(g, p, w, h) {
    const r = Math.max(6, Math.min(12, w * .009)) * p.z;
    g.save(); g.translate(p.x * w, p.y * h); g.rotate(p.a); g.scale(1, .45 + .4 * Math.sin(p.a * 1.7));
    g.fillStyle = p.tint; g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(-r * .1, -r * .75, r, 0); g.quadraticCurveTo(-r * .1, r * .75, -r, 0); g.fill(); g.restore();
  }
  function drawLantern(g, p, w, h) {
    const r = Math.max(7, Math.min(17, w * .012)) * p.z, x = p.x * w, y = p.y * h, alpha = g.globalAlpha;
    const glow = g.createRadialGradient(x, y, 0, x, y, r * 4);
    glow.addColorStop(0, 'rgb(255 186 92 / 42%)'); glow.addColorStop(1, 'rgb(255 170 70 / 0%)');
    g.fillStyle = glow; g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
    const paper = g.createLinearGradient(0, y - r * 1.3, 0, y + r * 1.2);
    paper.addColorStop(0, '#d9863f'); paper.addColorStop(.65, '#f6b866'); paper.addColorStop(1, '#ffe9b4');
    g.globalAlpha = alpha * (.86 + .1 * Math.sin(p.a * 5)); g.fillStyle = paper;
    g.beginPath(); g.moveTo(x - r * .62, y + r * 1.15); g.quadraticCurveTo(x - r * 1.25, y - r * .5, x - r * .7, y - r * 1.15);
    g.quadraticCurveTo(x, y - r * 1.55, x + r * .7, y - r * 1.15); g.quadraticCurveTo(x + r * 1.25, y - r * .5, x + r * .62, y + r * 1.15); g.closePath(); g.fill();
  }
  function float(now) {
    const g = air.getContext('2d'), w = view.clientWidth, h = view.clientHeight, d = Math.min(2, devicePixelRatio || 1), dt = Math.min(.05, Math.max(0, (now - before) / 1000)); before = now;
    if (air.width !== Math.round(w * d) || air.height !== Math.round(h * d)) { air.width = Math.round(w * d); air.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    drifting = !document.hidden && !reduced() && scrollY < innerHeight * 1.2;
    if (!drifting) return;
    light += ((night() ? 0 : 1) - light) * Math.min(1, dt * 3);
    if (light > .02) for (const p of leaves) {
      p.age += dt; p.a += dt * .8; p.y += dt * (.022 + .016 * p.z); p.x -= dt * (.014 + .02 * Math.sin(p.a * .9));
      if (p.y > 1.02 || p.x < -.02) leaf(p);
      g.globalAlpha = light * .8 * Math.min(1, p.age, (1.02 - p.y) * 6); drawLeaf(g, p, w, h);
    }
    if (light < .98) for (const p of lanterns) {
      p.age += dt; p.a += dt * .5; p.y -= dt * (.008 + .012 * p.z); p.x += dt * .006 * Math.sin(p.a);
      if (p.y < -.08) lantern(p);
      g.globalAlpha = (1 - light) * Math.min(1, p.age / 3) * (.55 + .45 * p.z); drawLantern(g, p, w, h);
    }
    requestAnimationFrame(float);
  }
  const drift = () => { if (!drifting && !reduced() && !document.hidden && scrollY < innerHeight * 1.2) { drifting = true; before = performance.now(); requestAnimationFrame(float); } };

  /* ---- cursor smoke (ink-fluid.js) reads the painting as it is cropped on screen ---- */
  const picture = document.createElement('canvas');
  let painted = '';
  function paint() {
    const w = view.clientWidth, h = view.clientHeight, style = getComputedStyle(dark), d = Math.min(1.5, devicePixelRatio || 1);
    const key = [w, h, d, style.opacity, style.objectPosition, day.naturalWidth, dark.naturalWidth].join();
    if (key === painted) return;
    painted = key; picture.width = Math.round(w * d); picture.height = Math.round(h * d);
    const g = picture.getContext('2d'), [px, py] = style.objectPosition.split(' ').map((v) => parseFloat(v) / 100); g.scale(d, d);
    for (const [img, alpha] of [[day, 1], [dark, Number(style.opacity)]]) if (img.naturalWidth) {
      const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
      g.globalAlpha = alpha; g.drawImage(img, (w - iw) * px, (h - ih) * py, iw, ih);
    }
  }
  const smoke = window.TeaInkFluid?.attach(view.querySelector('[data-thanks-smoke]'), { video: picture, paint, active: () => Boolean((night() ? dark : day).naturalWidth) });

  addEventListener('scroll', () => { fade(); drift(); smoke?.reset(); }, { passive: true });
  addEventListener('teacafe-theme', () => { showTheme(); drift(); });
  document.addEventListener('visibilitychange', drift);
  new MutationObserver(drift).observe(root, { attributes: true, attributeFilter: ['data-motion'] });
  fade(); drift();
  showTheme().then(() => (window.requestIdleCallback || setTimeout)(() => { show(day); show(dark); }));
})();
