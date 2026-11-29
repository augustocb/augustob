// Brincadeira da bolinha vermelha no index. Cada clique avança um passo:
//
//   passo 1: ondas sobem por baixo, no lado direito da linha, e ficam ondulando
//   passo 2: a bolinha cresce e inunda de vermelho o container da direita;
//            no lugar dela brota uma bolinha branca
//   passo 3: tudo volta ao lugar (e o ciclo recomeça)
(() => {
  // camadas novas entram antes da bolinha no HTML: alguns navegadores (Safari)
  // desenham camadas animadas pela ordem do documento, ignorando o z-index
  const addLayer = (el) => document.body.insertBefore(el, document.querySelector(".ball"));

  let step = 0;            // índice em STEPS

  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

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

  // ---------- passo 3: tudo volta ----------
  function restore() {
    hideWaves();
    floodOut();
  }

  // ---------- API ----------
  // ordem dos cliques — fácil de reordenar ou acrescentar passos
  const STEPS = [showWaves, floodIn, restore];

  function next() {
    window.SiteBall.poke();
    const fn = STEPS[step];
    step = (step + 1) % STEPS.length;
    fn();
  }

  function reset() {
    hideWaves(true);
    floodReset();
    step = 0;
  }

  window.Play = { next, reset };
})();
