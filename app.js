(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const DATA = window.SS_DATA;
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  // "Renna", " renna ", "RENNÀ" -> RENNA
  const normCode = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  /* ───────────── Apertura del bigliettino cifrato ───────────── */
  async function decrypt(code, p) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt: b64(p.salt), iterations: DATA.kdf.iter },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(p.iv) }, key, b64(p.ct));
    return JSON.parse(new TextDecoder().decode(pt)).to;
  }

  /* ───────────── Form ───────────── */
  const sel = $('#who'), inp = $('#code'), go = $('#go'), msg = $('#msg'), form = $('#form');
  DATA.people.slice().sort((a, b) => a.name.localeCompare(b.name, 'it'))
    .forEach((p) => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; sel.appendChild(o); });

  let token = 0, errTimer = 0, verified = null, busy = false;
  const setMsg = (text, kind) => { msg.textContent = text || ''; msg.className = 'msg' + (kind ? ' ' + kind : ''); };

  function check() {
    clearTimeout(errTimer); verified = null; go.disabled = true; setMsg('');
    const my = ++token, p = DATA.people.find((x) => x.id === sel.value), code = normCode(inp.value);
    if (!p || code.length < 3) return;
    if (!(window.crypto && crypto.subtle)) { setMsg('Apri il sito da un indirizzo https (non da un file locale).', 'err'); return; }
    setTimeout(async () => {
      if (my !== token) return;                       // l'utente sta ancora scrivendo
      let to = null;
      try { to = await decrypt(code, p); } catch (e) { to = null; }
      if (my !== token) return;
      if (to) { verified = { p, to }; go.disabled = false; setMsg('✓ Codice giusto, ' + p.name + '!', 'ok'); }
      else if (code.length >= 4) { errTimer = setTimeout(() => { if (my === token) setMsg('Codice non corretto per ' + p.name + '.', 'err'); }, 700); }
    }, 300);
  }
  sel.addEventListener('change', check);
  inp.addEventListener('input', check);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!verified || busy) return;
    busy = true; inp.blur(); sel.blur();
    reveal(verified.p.name, verified.to).finally(() => { busy = false; });
  });

  function resetForm() {
    token++; clearTimeout(errTimer); verified = null;
    sel.value = ''; inp.value = ''; go.disabled = true; setMsg('');
    scrollTo(0, 0);
  }

  /* ───────────── Busta (SVG) ───────────── */
  // blob irregolare per la ceralacca (deterministico)
  function blobPath(r, n = 26) {
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const pts = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2, rr = r * (1 + (rnd() - .5) * .09 + (i % 2 ? .035 : -.02));
      return [Math.cos(a) * rr, Math.sin(a) * rr];
    });
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let d = `M${mid(pts[n - 1], pts[0]).map((v) => v.toFixed(2))}`;
    pts.forEach((p, i) => { const m = mid(p, pts[(i + 1) % n]); d += `Q${p[0].toFixed(2)},${p[1].toFixed(2)} ${m[0].toFixed(2)},${m[1].toFixed(2)}`; });
    return d + 'Z';
  }
  const seal = (cx, cy, r = 25) => `
    <g transform="translate(${cx} ${cy})">
      <ellipse cx="2" cy="${r * .28}" rx="${r * 1.05}" ry="${r * 1.02}" fill="#000" opacity=".35" filter="url(#blur3)"/>
      <path d="${blobPath(r)}" fill="url(#gSeal)"/>
      <path d="${blobPath(r)}" fill="none" stroke="#ff8a8f" stroke-opacity=".28" stroke-width="1" transform="translate(-.8 -.8)"/>
      <circle r="${r * .68}" fill="none" stroke="#4a050c" stroke-opacity=".55" stroke-width="1.6"/>
      <circle r="${r * .68}" fill="none" stroke="#ff9aa0" stroke-opacity=".25" stroke-width=".8" transform="translate(.7 .7)"/>
      <g font-family="Roboto Slab, Georgia, serif" font-weight="700" font-size="${r * .74}" text-anchor="middle" letter-spacing="1">
        <text y="${r * .27}" x="1" fill="#ff8f95" opacity=".35">SS</text>
        <text y="${r * .27}" x="-.6" fill="#4a050c" opacity=".85">SS</text>
      </g>
    </g>`;
  const defs = `
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
      <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="4" result="n"/>
        <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .9 -.35" result="a"/><feComposite in="a" in2="SourceAlpha" operator="in"/></filter>
      <filter id="blur3" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
      <filter id="flapShadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#000" flood-opacity=".5"/></filter>
      <linearGradient id="gBack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a070b"/><stop offset="1" stop-color="#3a0c11"/></linearGradient>
      <linearGradient id="gFront" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a1f27"/><stop offset=".55" stop-color="#611820"/><stop offset="1" stop-color="#4a1016"/></linearGradient>
      <linearGradient id="gFlap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d2029"/><stop offset="1" stop-color="#651a22"/></linearGradient>
      <linearGradient id="gFlapIn" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#6a1820"/><stop offset="1" stop-color="#85242d"/></linearGradient>
      <radialGradient id="gSeal" cx=".34" cy=".3" r=".85"><stop offset="0" stop-color="#e0434d"/><stop offset=".45" stop-color="#b3202b"/><stop offset="1" stop-color="#6e0c15"/></radialGradient>
    </defs></svg>`;

  const starSVG = '<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l2.4 7.2 7.6.2-6.1 4.5 2.3 7.3L12 16.3 5.8 20.7l2.3-7.3L2 8.9l7.6-.2z" fill="currentColor"/></svg>';
  const cardHTML = (to, giver) => {
    const words = String(to).trim().split(/\s+/), longest = Math.max(...words.map((w) => w.length));
    const ns = longest <= 5 ? 17 : longest <= 7 ? 14 : longest <= 8 ? 12.5 : 11;
    const nm = words.length > 1 ? esc(words[0]) + '<br>' + esc(words.slice(1).join(' ')) : esc(to);
    return `<div class="card"><div class="card-in">${starSVG}
      <div class="to" style="--ns:${ns}cqw">${nm}</div><div class="rule"></div>
      <p class="who"><b>${esc(giver)}</b>, sei tu il suo Secret Santa!</p>
      <p class="fine">L'importante è mantenere il segreto.<br>La data dello scambio arriverà il 25&nbsp;dicembre.</p>
      <p class="bye">A presto</p></div></div>`;
  };

  function sceneHTML(to, giver) {
    return `<div class="scene" id="scene" role="dialog" aria-modal="true" aria-label="Il tuo Secret Santa">${defs}
      <div class="stage"><div class="zoom" id="zoom"><div class="env" id="env">
        <div class="back"><svg viewBox="0 0 300 390" preserveAspectRatio="none"><rect width="300" height="390" fill="url(#gBack)"/></svg></div>
        <div class="cardlayer"><div class="slot" id="slot">${cardHTML(to, giver)}</div></div>
        <div class="front"><svg viewBox="0 0 300 390" preserveAspectRatio="none">
          <path d="M0 -3 L150 126 L300 -3" fill="none" stroke="#000" stroke-width="7" opacity=".5" filter="url(#blur3)"/>
          <path d="M0 0 L150 129 L300 0 V390 H0 Z" fill="url(#gFront)"/>
          <path d="M0 0 L150 129 L300 0 V390 H0 Z" fill="#fff" opacity=".07" filter="url(#grain)"/>
          <path d="M0 390 L150 236 L300 390" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="1.2"/>
          <path d="M0 390 L150 236 L300 390" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="1.2" transform="translate(0 1.5)"/>
          <path d="M0 0 L150 129 L300 0" fill="none" stroke="#ffb3b8" stroke-opacity=".2" stroke-width="1.2"/>
        </svg></div>
        <div class="flap" id="flap">
          <div class="face out"><svg viewBox="0 0 300 215" preserveAspectRatio="none">
            <path d="M0 0 H300 L150 215 Z" fill="url(#gFlap)" filter="url(#flapShadow)"/>
            <path d="M0 0 H300 L150 215 Z" fill="#fff" opacity=".07" filter="url(#grain)"/>
            <path d="M0 0 L150 215 L300 0" fill="none" stroke="#ffb3b8" stroke-opacity=".22" stroke-width="1.2"/>
            ${seal(150, 192)}
          </svg></div>
          <div class="face in"><svg viewBox="0 0 300 215" preserveAspectRatio="none">
            <path d="M0 215 H300 L150 0 Z" fill="url(#gFlapIn)"/>
            <path d="M0 215 H300 L150 0 Z" fill="#fff" opacity=".07" filter="url(#grain)"/>
            <path d="M0 215 L150 0 L300 215" fill="none" stroke="#ffb3b8" stroke-opacity=".28" stroke-width="1.4"/>
            ${seal(150, 24, 22)}
          </svg></div>
        </div>
      </div></div></div>
      <div class="final"><div class="fcard" id="fcard">${cardHTML(to, giver)}</div>
        <button type="button" class="cta close" id="close">Chiudi</button></div>
    </div>`;
  }

  /* ───────────── Coriandoli ───────────── */
  function confetti(x, y) {
    document.getElementById('burst')?.remove();
    const c = document.createElement('canvas'); c.id = 'burst'; document.body.appendChild(c);
    const ctx = c.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    c.width = W * dpr; c.height = H * dpr; ctx.scale(dpr, dpr);
    const cols = ['#e8c777', '#c9a24f', '#d13a45', '#fbf5e8', '#2f6a3c', '#f1dca0'];
    const ps = Array.from({ length: 150 }, () => {
      const a = -Math.PI / 2 + (Math.random() - .5) * Math.PI * 1.5, v = 7 + Math.random() * 11;
      return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[(Math.random() * cols.length) | 0] };
    });
    const t0 = performance.now();
    (function tick(now) {
      const t = (now - t0) / 1000; ctx.clearRect(0, 0, W, H);
      ps.forEach((p) => { p.vy += .32; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, 2.6 - t)); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); });
      if (t < 2.6) requestAnimationFrame(tick); else c.remove();
    })(t0);
  }

  /* ───────────── Rivelazione ───────────── */
  async function reveal(giver, to) {
    document.getElementById('scene')?.remove();
    document.body.insertAdjacentHTML('beforeend', sceneHTML(to, giver));
    document.body.style.overflow = 'hidden';
    const scene = $('#scene'), zoom = $('#zoom'), env = $('#env'), flap = $('#flap'), slot = $('#slot'), fcard = $('#fcard'), close = $('#close');
    let closed = false;
    const finish = () => {
      if (closed) return; closed = true;
      scene.classList.remove('on'); document.getElementById('burst')?.remove();
      setTimeout(() => { scene.remove(); document.body.style.overflow = ''; resetForm(); }, 420);
    };
    close.addEventListener('click', finish);
    addEventListener('keydown', function esc_(e) { if (e.key === 'Escape' && close.classList.contains('show')) { removeEventListener('keydown', esc_); finish(); } });

    try { await Promise.race([Promise.all([document.fonts.load('800 1em "Roboto Slab"'), document.fonts.load('700 1em "Manrope"')]), wait(1500)]); } catch (e) {}

    if (reduceMotion()) {
      env.style.display = 'none'; fcard.style.opacity = 1; scene.classList.add('on'); close.classList.add('show'); close.focus(); return;
    }

    const eh = env.offsetHeight, startT = `translateY(${-eh * .05}px) scale(3.2)`, endT = `translateY(${eh * .22}px) scale(1)`;
    zoom.style.transform = startT;               // inquadratura ravvicinata sul sigillo
    requestAnimationFrame(() => scene.classList.add('on'));
    await wait(1000);

    // 1) zoom indietro
    zoom.animate([{ transform: startT }, { transform: endT }], { duration: 1400, easing: 'cubic-bezier(.45,.05,.2,1)', fill: 'forwards' });
    await wait(1250);

    // 2) si apre la patta
    flap.animate([{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(180deg)' }], { duration: 1000, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
    setTimeout(() => flap.classList.add('behind'), 470);   // a 90° la patta passa dietro al biglietto
    await wait(1000);

    // 3) il biglietto esce
    slot.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-eh * .7}px)` }], { duration: 1500, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
    await wait(1700);

    // 4) il biglietto si ingrandisce al centro
    const card = $('.card', slot), src = card.getBoundingClientRect(), dst = fcard.getBoundingClientRect();
    const from = `translate(${src.left - dst.left}px, ${src.top - dst.top}px) scale(${src.width / dst.width})`;
    env.classList.add('away');
    const a = fcard.animate([
      { transformOrigin: '0 0', transform: from, opacity: 0 },
      { transformOrigin: '0 0', opacity: 1, offset: .1 },
      { transformOrigin: '0 0', transform: 'none', opacity: 1 },
    ], { duration: 1150, easing: 'cubic-bezier(.5,0,.15,1)', fill: 'forwards' });
    card.style.opacity = 0;
    setTimeout(() => { const r = fcard.getBoundingClientRect(); confetti(r.left + r.width / 2, r.top + r.height * .3); }, 750);
    await a.finished.catch(() => {});
    close.classList.add('show'); close.focus({ preventScroll: true });
  }

  /* ───────────── Neve ───────────── */
  (function snow() {
    const c = $('#snow'); if (!c || reduceMotion()) return;
    const ctx = c.getContext('2d'); let W, H, dpr, flakes;
    const size = () => { dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); addEventListener('resize', size);
    flakes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: .8 + Math.random() * 2.4, s: .25 + Math.random() * .7, p: Math.random() * 6.28 }));
    // velocità in "altezze di schermo al secondo": ~16-28 s per attraversare lo schermo, uguale su ogni dispositivo
    flakes.forEach((f) => { f.v = .035 + f.r * .01; });
    let last = 0;
    (function tick(t) {
      const dt = Math.min((t - last) / 1000 || 0, .05); last = t;
      ctx.clearRect(0, 0, W, H); ctx.fillStyle = 'rgba(255,248,235,.75)';
      for (const f of flakes) {
        f.y += f.v * dt; if (f.y > 1.02) { f.y = -.02; f.x = Math.random(); }
        const x = f.x * W + Math.sin(t / 3200 + f.p) * 14; ctx.globalAlpha = .25 + f.r / 5;
        ctx.beginPath(); ctx.arc(x, f.y * H, f.r, 0, 6.283); ctx.fill();
      }
      requestAnimationFrame(tick);
    })(0);
  })();
})();
