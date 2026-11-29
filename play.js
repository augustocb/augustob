// Brincadeira da bolinha vermelha no index.
// Cada clique avança um passo; as letras viram corpos físicos (Matter.js)
// sincronizados com cópias em <span> por cima da página.
//
//   passo 1: ondas sobem por baixo, no lado direito da linha, e ficam ondulando
//   passo 2: a bolinha cresce e inunda de vermelho o container da direita;
//            no lugar dela brota uma bolinha branca
//   passo 3: o logo pende para a direita e as letras caem em sequência
//   passo 4: a lista de trabalhos explode e as letras se espalham no chão
//   passo 5: tudo volta ao lugar (e o ciclo recomeça)
(() => {
  const MATTER_SRC = "https://cdnjs.cloudflare.com/ajax/libs/matter-js/0.19.0/matter.min.js";
  const STEP_MS = 1000 / 60;

  // camadas novas entram antes da bolinha no HTML: alguns navegadores (Safari)
  // desenham camadas animadas pela ordem do documento, ignorando o z-index
  const addLayer = (el) => document.body.insertBefore(el, document.querySelector(".ball"));

  const layer = document.createElement("div");
  layer.className = "physics";
  layer.setAttribute("aria-hidden", "true");
  addLayer(layer);

  const ctx = document.createElement("canvas").getContext("2d");

  let M = null;            // Matter
  let engine = null;
  let letters = [];        // { span, body, home: {x, y}, group }
  let hidden = [];         // elementos originais escondidos
  let anims = [];          // funções (now) => terminou?
  let timers = [];
  let raf = 0, last = 0, acc = 0;
  let step = 0;            // índice em STEPS
  let busy = false;
  let lineWall = null;

  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const easeInCubic = (t) => t * t * t;
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function loadMatter() {
    if (window.Matter) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = MATTER_SRC;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  // ---------- mundo ----------
  function init() {
    M = window.Matter;
    const W = window.innerWidth;
    const H = window.innerHeight;
    engine = M.Engine.create({ positionIterations: 10, velocityIterations: 8 });
    engine.gravity.y = 1.15;
    const wall = { isStatic: true, friction: 0.6 };

    // a linha divide a tela: o container das letras é tudo à esquerda dela.
    // vira uma parede grossa colada no lado direito da linha.
    const { ax, ay, phi } = window.SiteLine.get();
    const T = 400;
    const L = Math.hypot(W, H) * 3;
    lineWall = M.Bodies.rectangle(
      ax + Math.cos(phi) * (T / 2),
      ay + Math.sin(phi) * (T / 2),
      T, L,
      { isStatic: true, angle: phi }
    );
    // lisa, para as letras deslizarem pela linha até o canto
    // (o Matter força atrito 1 em corpos estáticos, então ajusta depois de criar)
    lineWall.friction = 0;
    lineWall.frictionStatic = 0;
    // recorta a camada das letras no mesmo polígono, por segurança
    const tan = Math.tan(phi);
    const topX = ax + ay * tan;
    const botX = ax - (H - ay) * tan;
    layer.style.clipPath = `polygon(0 0, ${topX}px 0, ${botX}px ${H}px, 0 ${H}px)`;

    M.Composite.add(engine.world, [
      M.Bodies.rectangle(W / 2, H + T / 2, W * 3, T, wall),      // chão = base da página
      M.Bodies.rectangle(W / 2, -T / 2, W * 3, T, wall),         // teto = topo da tela
      M.Bodies.rectangle(-T / 2, H / 2, T, H * 3, wall),         // parede esquerda
      lineWall,                                                  // parede direita = linha
    ]);
    // paredes grossas (T) para nenhuma letra atravessar em alta velocidade;
    // um pouco de elasticidade para as letras baterem e voltarem
    // (o Matter zera isso em corpos estáticos, então ajusta depois de criar)
    for (const b of engine.world.bodies) b.restitution = 0.35;
    last = performance.now();
    acc = 0;
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    if (!engine) { raf = 0; return; }
    acc += Math.min(50, now - last);
    last = now;

    anims = anims.filter((fn) => !fn(now));

    while (acc >= STEP_MS) {
      M.Engine.update(engine, STEP_MS);
      acc -= STEP_MS;
    }

    for (const l of letters) {
      const p = l.body.position;
      l.span.style.transform =
        `translate(${p.x - l.home.x}px, ${p.y - l.home.y}px) rotate(${l.body.angle}rad)`;
    }
    raf = requestAnimationFrame(tick);
  }

  // ---------- letras ----------
  // Cada caractere vira um <span> idêntico na mesma posição e um corpo do
  // tamanho exato da tinta da letra (medido no canvas), para empilharem justo.
  function collect(root, group) {
    const out = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const cs = getComputedStyle(node.parentElement);
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const text = node.textContent;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (/\s/.test(ch)) continue;
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getBoundingClientRect();
        if (!r.width) continue;

        const m = ctx.measureText(ch);
        const fA = m.fontBoundingBoxAscent ?? r.height * 0.8;
        const fD = m.fontBoundingBoxDescent ?? r.height * 0.2;
        const base = r.top + (r.height - (fA + fD)) / 2 + fA;
        const left = r.left - m.actualBoundingBoxLeft;
        const right = r.left + m.actualBoundingBoxRight;
        const top = base - m.actualBoundingBoxAscent;
        const bottom = base + m.actualBoundingBoxDescent;
        const w = Math.max(3, right - left);
        const h = Math.max(3, bottom - top);
        const cx = (left + right) / 2;
        const cy = (top + bottom) / 2;

        const span = document.createElement("span");
        span.textContent = ch;
        Object.assign(span.style, {
          left: `${r.left}px`,
          top: `${r.top}px`,
          height: `${r.height}px`,
          lineHeight: `${r.height}px`,
          font: `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
          color: cs.color,
          transformOrigin: `${cx - r.left}px ${cy - r.top}px`,
        });
        layer.appendChild(span);

        const body = M.Bodies.rectangle(cx, cy, w, h, {
          friction: 0.5,
          frictionStatic: 0.9,
          frictionAir: 0.012,
          restitution: 0.18,
          density: 0.002,
          chamfer: { radius: Math.min(w, h) * 0.18 },
        });
        // cria dinâmico e só depois congela, para o Matter guardar a massa original
        M.Body.setStatic(body, true);
        M.Composite.add(engine.world, body);

        out.push({ span, body, home: { x: cx, y: cy }, group, right, bottom });
      }
    }
    letters.push(...out);
    return out;
  }

  function hide(el) {
    el.style.visibility = "hidden";
    hidden.push(el);
  }

  function release(l, vx = 0, vy = 0, av = 0) {
    M.Body.setStatic(l.body, false);
    M.Body.setVelocity(l.body, { x: vx, y: vy });
    M.Body.setAngularVelocity(l.body, av);
  }

  // ---------- passo 1: logo pende e cai ----------
  function dropLogo() {
    const name = document.querySelector(".logo-name");
    const sub = document.querySelector(".logo-sub");
    const word = collect(name, "logo");
    const ls = [...word, ...collect(sub, "logo")];
    hide(document.querySelector(".logo"));

    // pivô: canto inferior direito do "o"
    const lastLetter = word[word.length - 1];
    const pivot = { x: lastLetter.right, y: lastLetter.bottom };
    const MAX = 0.2;
    const TILT = 1100;
    const t0 = performance.now();

    anims.push((now) => {
      const p = Math.min(1, (now - t0) / TILT);
      // perde o equilíbrio aos poucos, com uma leve oscilação no começo
      const a = MAX * easeInCubic(p) + Math.sin(p * Math.PI * 3) * 0.012 * (1 - p);
      const cos = Math.cos(a), sin = Math.sin(a);
      for (const l of ls) {
        if (!l.body.isStatic) continue;
        const dx = l.home.x - pivot.x, dy = l.home.y - pivot.y;
        M.Body.setPosition(l.body, { x: pivot.x + dx * cos - dy * sin, y: pivot.y + dx * sin + dy * cos });
        M.Body.setAngle(l.body, a);
      }
      return p >= 1;
    });

    // da direita para a esquerda, uma de cada vez
    const order = [...ls].sort((a, b) => b.home.x - a.home.x);
    order.forEach((l, i) => {
      later(() => release(l, 0.8 + Math.random() * 0.6, 0, 0.02 + Math.random() * 0.03), TILT - 250 + i * 95);
    });
  }

  // ---------- passo 2: lista explode ----------
  function explodeList() {
    const nav = document.querySelector(".projects");
    const ls = collect(nav, "list");
    hide(nav);
    if (!ls.length) return;

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const l of ls) {
      minX = Math.min(minX, l.home.x); maxX = Math.max(maxX, l.home.x);
      minY = Math.min(minY, l.home.y); maxY = Math.max(maxY, l.home.y);
    }
    const ox = (minX + maxX) / 2;
    const oy = (minY + maxY) / 2 + 20;

    for (const l of ls) {
      const dx = l.home.x - ox, dy = l.home.y - oy;
      const d = Math.hypot(dx, dy) || 1;
      const speed = 9 + Math.random() * 13;
      release(
        l,
        (dx / d) * speed + (Math.random() - 0.5) * 4,
        (dy / d) * speed - 7 - Math.random() * 7,
        (Math.random() - 0.5) * 0.6
      );
    }
    // o chacoalhão também mexe nas letras que já estão no chão
    for (const l of letters) {
      if (l.group === "list" || l.body.isStatic) continue;
      const dx = l.body.position.x - ox;
      M.Body.setVelocity(l.body, {
        x: l.body.velocity.x + Math.sign(dx) * (2 + Math.random() * 3),
        y: l.body.velocity.y - 4 - Math.random() * 5,
      });
    }
  }

  // ---------- passo 1: ondas ----------
  // Linhas em zigue-zague no container da direita (à direita da linha).
  // Cada uma sobe com sua própria mola e depois ondula no seu próprio ritmo.
  const WAVE_ROWS = 5;
  const WAVE_GAP = 41;        // distância vertical entre as ondas
  const WAVE_BOTTOM = 23;     // centro da última onda em relação ao rodapé
  const WAVE_PERIOD = 73;     // largura de um "dente" completo
  const WAVE_AMP = 21;        // altura do dente (pico ao vale)
  const SVG_NS = "http://www.w3.org/2000/svg";

  let waves = null;           // { svg, rows, raf, last }

  const rand = (a, b) => a + Math.random() * (b - a);

  function showWaves() {
    if (waves) return;
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "waves");
    svg.setAttribute("aria-hidden", "true");
    addLayer(svg);

    const rows = [];
    for (let i = 0; i < WAVE_ROWS; i++) {
      const path = document.createElementNS(SVG_NS, "path");
      svg.appendChild(path);
      rows.push({
        path,
        index: i,
        // sobem juntas como um bloco (sem se cruzar); a de cima puxa a fila
        rise: 0, v: 0, goal: 0, start: performance.now() + i * 90,
        // ritmo próprio de cada uma
        bobAmp: rand(2.5, 4.5), bobSpeed: rand(1.6, 2.6), bobPhase: rand(0, 6.3),
        slosh: rand(10, 22), sloshSpeed: rand(0.9, 1.5), sloshPhase: rand(0, 6.3),
        ripple: rand(0.14, 0.26), rippleSpeed: rand(1.2, 2.2), ripplePhase: rand(0, 6.3),
      });
    }
    waves = { svg, rows, raf: 0, last: performance.now(), leaving: false };
    layoutWaves(true);
    waves.raf = requestAnimationFrame(tickWaves);
  }

  // deslocamento que tira todas de vista: o mesmo para todas, para o bloco
  // inteiro se mover junto sem uma onda cruzar a outra
  function hiddenOffset() {
    return WAVE_BOTTOM + (WAVE_ROWS - 1) * WAVE_GAP + WAVE_AMP + 30;
  }

  function layoutWaves(fromHidden) {
    const W = window.innerWidth;
    const H = window.innerHeight;
    waves.svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const { ax, ay, phi } = window.SiteLine.get();
    const tan = Math.tan(phi);
    const topX = ax + ay * tan;
    const botX = ax - (H - ay) * tan;
    // recorta no container da direita
    waves.svg.style.clipPath = `polygon(${topX}px 0, ${W}px 0, ${W}px ${H}px, ${botX}px ${H}px)`;
    waves.lineX = (y) => ax + (ay - y) * tan;
    if (fromHidden) for (const r of waves.rows) r.rise = hiddenOffset();
  }

  function hideWaves(instant) {
    if (!waves) return;
    if (instant) {
      cancelAnimationFrame(waves.raf);
      waves.svg.remove();
      waves = null;
      return;
    }
    waves.leaving = true;
    const now = performance.now();
    // descem a partir da de baixo, para continuarem sem se cruzar
    for (const r of waves.rows) {
      r.goal = hiddenOffset();
      r.start = now + (WAVE_ROWS - 1 - r.index) * 60;
    }
  }

  function tickWaves(now) {
    if (!waves) return;
    const dt = Math.min(0.034, (now - waves.last) / 1000);
    waves.last = now;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const t = now / 1000;
    const half = WAVE_PERIOD / 2;
    let allGone = true;

    for (const r of waves.rows) {
      // mola com overshoot leve: sobe, passa um pouco e assenta
      if (now >= r.start) {
        const K = waves.leaving ? 40 : 70;
        const C = 2 * Math.sqrt(K) * (waves.leaving ? 0.9 : 0.7);
        const n = 4, h = dt / n;
        for (let i = 0; i < n; i++) {
          r.v += (K * (r.goal - r.rise) - C * r.v) * h;
          r.rise += r.v * h;
        }
      }
      if (r.rise < hiddenOffset() - 1) allGone = false;

      const base = H - WAVE_BOTTOM - (WAVE_ROWS - 1 - r.index) * WAVE_GAP
        + r.rise + Math.sin(t * r.bobSpeed + r.bobPhase) * r.bobAmp;
      const slosh = Math.sin(t * r.sloshSpeed + r.sloshPhase) * r.slosh;
      // começa num pico encostado na linha (como no desenho) e vai até a borda
      const x0 = waves.lineX(base) - WAVE_PERIOD * 2 + slosh;
      let d = "";
      for (let k = 0, x = x0; x < W + WAVE_PERIOD; k++, x += half) {
        const amp = (WAVE_AMP / 2) *
          (1 + r.ripple * Math.sin(x * 0.011 - t * r.rippleSpeed + r.ripplePhase));
        const y = base + (k % 2 === 0 ? -amp : amp);
        d += `${k ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      r.path.setAttribute("d", d);
    }

    if (waves.leaving && allGone) { hideWaves(true); return; }
    waves.raf = requestAnimationFrame(tickWaves);
  }

  // ---------- passo 2: inundação vermelha ----------
  // Um círculo vermelho nasce do tamanho da bolinha, incha um pouco e depois
  // se espalha até cobrir todo o container da direita. Fica atrás de tudo
  // (linha, textos e ondas continuam na frente). A bolinha vira branca.
  let flood = null;           // { wrap, circle, cx, cy, R, s, x, y, raf }

  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  function floodTween(to, dur, ease, done) {
    const from = { x: flood.x, y: flood.y, s: flood.s };
    const t0 = performance.now();
    cancelAnimationFrame(flood.raf);
    const stepFn = (now) => {
      if (!flood) return;
      const p = Math.min(1, (now - t0) / dur);
      const e = ease(p);
      flood.x = from.x + (to.x - from.x) * e;
      flood.y = from.y + (to.y - from.y) * e;
      flood.s = from.s + (to.s - from.s) * e;
      flood.circle.style.transform =
        `translate(${flood.x - flood.cx}px, ${flood.y - flood.cy}px) scale(${flood.s})`;
      if (p < 1) flood.raf = requestAnimationFrame(stepFn);
      else if (done) done();
    };
    flood.raf = requestAnimationFrame(stepFn);
  }

  function floodIn() {
    if (flood) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const ball = window.SiteBall.get();
    const { ax, ay, phi } = window.SiteLine.get();
    const tan = Math.tan(phi);
    const topX = ax + ay * tan;
    const botX = ax - (H - ay) * tan;

    const wrap = document.createElement("div");
    wrap.className = "flood-wrap";
    wrap.setAttribute("aria-hidden", "true");
    wrap.style.clipPath = `polygon(${topX}px 0, ${W}px 0, ${W}px ${H}px, ${botX}px ${H}px)`;
    const circle = document.createElement("div");
    circle.className = "flood";
    // raio que alcança o canto mais distante da tela
    const R = Math.max(
      Math.hypot(ball.x, ball.y), Math.hypot(W - ball.x, ball.y),
      Math.hypot(ball.x, H - ball.y), Math.hypot(W - ball.x, H - ball.y)
    ) + 20;
    Object.assign(circle.style, {
      width: `${R * 2}px`, height: `${R * 2}px`,
      left: `${ball.x - R}px`, top: `${ball.y - R}px`,
    });
    wrap.appendChild(circle);
    addLayer(wrap);

    flood = { wrap, circle, cx: ball.x, cy: ball.y, R, x: ball.x, y: ball.y, s: ball.r / R, raf: 0 };
    circle.style.transform = `scale(${flood.s})`;

    // a bolinha some (o vermelho dela agora é o círculo) e só brota branca
    // depois que o vermelho cobriu o container inteiro
    window.SiteBall.setWhite(true);
    window.SiteBall.pop(Infinity);

    // incha… e se espalha
    floodTween({ x: ball.x, y: ball.y, s: (ball.r * 1.3) / R }, 280, easeOutCubic, () => {
      floodTween({ x: ball.x, y: ball.y, s: 1 }, 1250, easeInOutCubic, () => {
        window.SiteBall.pop(0);
      });
    });
  }

  // recolhe o vermelho para dentro da bolinha, onde quer que ela esteja
  // primeiro a bolinha branca some; depois o vermelho recolhe até o lugar
  // dela e vira a bolinha vermelha de novo
  function floodOut() {
    if (!flood) return;
    const f = flood;
    cancelAnimationFrame(f.raf);
    window.SiteBall.vanish(() => {
      if (flood !== f) return;
      const ball = window.SiteBall.get();
      floodTween({ x: ball.x, y: ball.y, s: Math.max(ball.rBase, 4) / f.R }, 1000, easeInOutCubic, () => {
        window.SiteBall.setWhite(false);
        window.SiteBall.show();
        f.wrap.remove();
        if (flood === f) flood = null;
      });
    });
  }

  function floodReset() {
    if (!flood) return;
    cancelAnimationFrame(flood.raf);
    flood.wrap.remove();
    flood = null;
    window.SiteBall.setWhite(false);
    window.SiteBall.pop(0); // caso tenha sido interrompido antes de a branca brotar
  }

  // ---------- passo 5: tudo volta ----------
  function restore() {
    hideWaves();
    floodOut();
    busy = true;
    const now = performance.now();
    let end = now;
    const DUR = 1100;
    // as que estão mais longe de casa saem primeiro
    const sorted = [...letters].sort(
      (a, b) =>
        Math.hypot(b.body.position.x - b.home.x, b.body.position.y - b.home.y) -
        Math.hypot(a.body.position.x - a.home.x, a.body.position.y - a.home.y)
    );
    sorted.forEach((l, i) => {
      M.Body.setStatic(l.body, true);
      const from = { x: l.body.position.x, y: l.body.position.y, a: l.body.angle };
      // volta pelo caminho angular mais curto
      const TAU = Math.PI * 2;
      const homeA = l.homeAngle || 0;
      const d = from.a - homeA;
      const toA = from.a - (((d % TAU) + TAU + Math.PI) % TAU - Math.PI);
      const start = now + i * 9;
      end = Math.max(end, start + DUR);
      anims.push((t) => {
        const p = Math.min(1, Math.max(0, (t - start) / DUR));
        const e = easeInOutCubic(p);
        // um arco suave para cima no caminho de volta
        const lift = Math.sin(p * Math.PI) * 60;
        M.Body.setPosition(l.body, {
          x: from.x + (l.home.x - from.x) * e,
          y: from.y + (l.home.y - from.y) * e - lift,
        });
        M.Body.setAngle(l.body, from.a + (toA - from.a) * e);
        return p >= 1;
      });
    });
    later(() => { cleanup(); busy = false; }, end - now + 60);
  }

  function cleanup() {
    timers.forEach(clearTimeout);
    timers = [];
    anims = [];
    hidden.forEach((el) => (el.style.visibility = ""));
    hidden = [];
    letters = [];
    layer.innerHTML = "";
    layer.style.clipPath = "";
    lineWall = null;
    if (engine) {
      M.Composite.clear(engine.world, false);
      M.Engine.clear(engine);
      engine = null;
    }
    cancelAnimationFrame(raf);
    raf = 0;
  }

  // ---------- API ----------
  // ordem dos cliques — fácil de reordenar ou acrescentar passos
  // (dropLogo e explodeList saíram da sequência; o código continua acima)
  const STEPS = [showWaves, floodIn, restore];

  async function next() {
    if (busy) return;
    window.SiteBall.poke();
    const fn = STEPS[step];
    step = (step + 1) % STEPS.length;
    if (fn === restore) {
      if (letters.length) restore(); else { hideWaves(); floodOut(); cleanup(); }
      return;
    }
    if (fn === showWaves || fn === floodIn) { fn(); return; }
    if (!engine) {
      busy = true;
      try { await loadMatter(); } catch (e) { busy = false; step = 0; console.error(e); return; }
      busy = false;
      init();
    }
    fn();
  }

  function reset() {
    hideWaves(true);
    floodReset();
    if (!engine && !letters.length && step === 0) return;
    cleanup();
    step = 0;
    busy = false;
  }

  window.Play = { next, reset };
})();
