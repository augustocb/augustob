(() => {
  let PROJECTS = [];
  const aboutLink = document.querySelector('.top-nav a[href="#/sobre"]');
  let ABOUT = null; // sobre.json: mesma estrutura de um trabalho
  const body = document.body;
  const line = document.querySelector(".line");
  const logoB = document.querySelector(".logo-b");
  const ball = document.querySelector(".ball");
  const nav = document.querySelector(".projects");
  const detail = document.querySelector(".detail");

  // Geometria (valores tirados do layout de referência em 1500×982)
  const ITEM_TOP = 331;     // centro vertical do primeiro item
  const ITEM_TOP_MOBILE = 241; // no celular a lista fica 90px mais para cima
  const ITEM_STEP = 32;     // espaçamento vertical entre itens
  const PERP_GAP = 20;      // distância perpendicular texto → linha (index)
  const SIDEBAR_X = 388;    // linha vertical no detalhe
  const DETAIL_GAP = 23;    // distância texto → linha (detalhe)
  const B_INDEX = -4;       // "b" em relação ao topo da linha (index)
  const B_DETAIL = 22;      // "b" em relação à linha (detalhe)
  const BALL_SIZE = 180;
  const BALL_SMALL = 24;
  const MOBILE = 760;
  const DURATION = 1000;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let current = null; // slug ou null (index)

  // ---------- lista ----------
  let items = [];
  function buildList() {
    // "hidden": true no projects.json tira o projeto da lista
    // (a página continua abrindo pelo link direto)
    items = PROJECTS.filter((p) => !p.hidden).map((p) => {
      const el = document.createElement("div");
      el.className = "item";
      const a = document.createElement("a");
      a.href = `#/${p.slug}`;
      a.textContent = p.title;
      el.appendChild(a);
      nav.appendChild(el);
      return { el, a, p };
    });
  }

  // ---------- estados ----------
  // A linha é descrita por um ponto (ax, ay) e um ângulo phi (radianos, a partir
  // da vertical, sentido horário). Itens e "b" são sempre derivados da linha,
  // então durante a transição eles a acompanham quadro a quadro e nunca a cruzam.
  function target() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const mobile = W <= MOBILE;
    const bW = logoB.offsetWidth;
    // no celular o "b" fica logo depois de "augusto" (não acompanha a linha)
    const logoEl = document.querySelector(".logo");
    const nameEl = document.querySelector(".logo-name");
    const bFix = mobile
      ? logoEl.offsetLeft + nameEl.offsetWidth + parseFloat(getComputedStyle(nameEl).fontSize) * 0.1
      : -1;

    if (current === null) {
      const topX = mobile ? W * 0.98 : W * 0.738;
      const botX = mobile ? W * 0.35 : W * 0.064;
      const phi = Math.atan2(topX - botX, H);
      return {
        ax: (topX + botX) / 2, ay: H / 2, phi,
        gap: PERP_GAP, bOff: B_INDEX, bMax: W - bW - 12, bFix,
        ballX: W * (mobile ? 0.78 : 0.731), ballY: H * (mobile ? 0.72 : 0.611),
        ballS: mobile ? 0.6 : 1, items: 1,
      };
    }
    if (!mobile) {
      return {
        ax: SIDEBAR_X, ay: H / 2, phi: 0,
        gap: DETAIL_GAP, bOff: B_DETAIL, bMax: W - bW - 12, bFix,
        ballX: W - 28, ballY: H - 40, ballS: BALL_SMALL / BALL_SIZE, items: 1,
      };
    }
    // celular, detalhe: linha horizontal sob o logo, lista some
    return {
      ax: W / 2, ay: 100, phi: Math.PI / 2,
      gap: PERP_GAP, bOff: B_INDEX, bMax: W - bW - 12, bFix,
      ballX: W - 28, ballY: H - 36, ballS: BALL_SMALL / BALL_SIZE, items: 0,
    };
  }

  let state = null;

  function render(s) {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const L = Math.ceil(Math.hypot(W, H) * 2.2);
    const tan = Math.tan(s.phi);
    const cos = Math.cos(s.phi);
    const xAt = (y) => s.ax + (s.ay - y) * tan;

    line.style.height = `${L}px`;
    line.style.transform =
      `translate(${s.ax - 0.5}px, ${s.ay - L / 2}px) rotate(${s.phi * 180 / Math.PI}deg)`;

    // "b" acompanha o topo da linha (fica fixo no canto se a linha estiver quase deitada)
    const top = cos > 0.35 ? xAt(0) + s.bOff : Infinity;
    const bx = s.bFix >= 0 ? s.bFix : Math.min(top, s.bMax);
    logoB.style.transform = `translateX(${bx}px)`;

    const hGap = s.gap / Math.max(cos, 0.05);
    items.forEach(({ el, a, p }, i) => {
      const yc = (W <= MOBILE ? ITEM_TOP_MOBILE : ITEM_TOP) + i * ITEM_STEP;
      const x = cos > 0.05 ? xAt(yc) - hGap : -400;
      el.style.transform = `translate(${x}px, ${yc - 10}px)`;
      el.style.opacity = s.items < 1 ? String(s.items) : "";
      el.style.visibility = s.items <= 0.01 ? "hidden" : "";
      if (p.slug === current) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  // ---------- animação ----------
  // cubic-bezier(0.7, 0, 0.25, 1)
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = (t) => ((ax * t + bx) * t + cx) * t;
    const sy = (t) => ((ay * t + by) * t + cy) * t;
    const dsx = (t) => (3 * ax * t + 2 * bx) * t + cx;
    return (x) => {
      let t = x;
      for (let i = 0; i < 8; i++) {
        const d = dsx(t);
        if (Math.abs(d) < 1e-6) break;
        t -= (sx(t) - x) / d;
      }
      t = Math.min(1, Math.max(0, t));
      return sy(t);
    };
  }
  const ease = bezier(0.7, 0, 0.25, 1);

  const lerp = (a, b, t) => a + (b - a) * t;
  let raf = 0;

  function animateTo(to) {
    cancelAnimationFrame(raf);
    ballTo(to, !state || reduceMotion.matches);
    if (!state || reduceMotion.matches) { state = to; render(state); return; }
    const from = { ...state };
    // a lista some rápido no celular (a linha deita e não há onde encostar)
    const fadeOut = to.items < from.items;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / DURATION);
      const e = ease(p);
      const s = {};
      for (const k in to) s[k] = lerp(from[k], to[k], e);
      if (fadeOut) s.items = Math.max(0, from.items - p * 4);
      else if (to.items > from.items) s.items = Math.max(0, (p - 0.6) / 0.4);
      state = s;
      render(s);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  // ---------- bolinha ----------
  // Tem seu próprio relógio: uma mola em vez da curva fixa de 1s do resto.
  // A velocidade estica a forma na direção do movimento e a achata na
  // perpendicular (área preservada), como uma gota. O tamanho encolhe/cresce
  // durante o trajeto, para ela chegar no canto já no tamanho final.
  const BALL_DELAY = 90;          // ms de atraso em relação à linha
  const POS_K = 55;               // rigidez da mola de posição
  const POS_C = 2 * Math.sqrt(POS_K) * 0.8;  // amortecimento (0.8 → overshoot mínimo)
  const SCALE_K = 70;
  const SCALE_C = 2 * Math.sqrt(SCALE_K);    // crítico, sem overshoot no tamanho
  const STRETCH_MAX = 0.3;        // distorção máxima (30%)
  const STRETCH_SPEED = 4000;     // px/s para chegar perto da distorção máxima
  const HOVER_SCALE = 1.14;       // quanto cresce com o mouse em cima
  const HOVER_K = 260;            // mola do hover: rígida e pouco amortecida,
  const HOVER_C = 2 * Math.sqrt(HOVER_K) * 0.32; // para dar uma leve "gelatina"
  const DRAG_K = 420;
  const DRAG_C = 2 * Math.sqrt(DRAG_K) * 0.55;

  const b = { x: 0, y: 0, s: 1, vx: 0, vy: 0, vs: 0, k: 1, a: 0, hs: 1, vh: 0 };
  let bGoal = null;
  let hoverGoal = 1;
  let bRaf = 0;
  let bLast = 0;
  let bStart = 0;
  let popHold = 0;
  let vanished = false;   // encolhida até sumir (volta com pop/show)
  let onVanished = null;  // chamado quando ela termina de sumir        // até quando a bolinha fica "murcha" antes de brotar
  let drag = null;        // arraste em andamento
  let free = false;       // foi arrastada: fica presa no container da direita
  let suppressClick = false;

  function drawBall() {
    const s = b.s * b.hs;
    ball.style.transform =
      `translate(${b.x}px, ${b.y}px) rotate(${b.a}rad) scale(${s * b.k}, ${s / b.k})`;
  }

  function wakeBall() {
    if (!bRaf && bGoal) {
      bLast = performance.now();
      bRaf = requestAnimationFrame(ballStep);
    }
  }

  function ballTo(t, snap) {
    bGoal = { x: t.ballX, y: t.ballY, s: t.ballS };
    free = false;
    if (snap) {
      cancelAnimationFrame(bRaf);
      bRaf = 0;
      Object.assign(b, bGoal, { vx: 0, vy: 0, vs: 0, k: 1, a: 0 });
      drawBall();
      return;
    }
    bStart = performance.now() + BALL_DELAY;
    wakeBall();
  }

  function ballStep(now) {
    const dt = Math.min(0.034, (now - bLast) / 1000);
    bLast = now;
    const n = 4, h = dt / n;
    for (let i = 0; i < n; i++) {
      // hover tem sua própria mola e roda sempre (inclusive durante o atraso)
      if (now >= popHold) {
        const hg = vanished ? 0 : hoverGoal;
        b.vh += (HOVER_K * (hg - b.hs) - HOVER_C * b.vh) * h;
        b.hs += b.vh * h;
        if (b.hs < 0) { b.hs = 0; b.vh = 0; }
        if (vanished && b.hs <= 0.001 && onVanished) {
          const cb = onVanished;
          onVanished = null;
          setTimeout(cb, 0);
        }
      }
      if (now < bStart) continue;
      // arrastando, a mola fica bem mais rígida para seguir o dedo/mouse
      const K = drag ? DRAG_K : POS_K;
      const C = drag ? DRAG_C : POS_C;
      b.vx += (K * (bGoal.x - b.x) - C * b.vx) * h;
      b.vy += (K * (bGoal.y - b.y) - C * b.vy) * h;
      b.vs += (SCALE_K * (bGoal.s - b.s) - SCALE_C * b.vs) * h;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.s += b.vs * h;
      // segurança: a bolinha nunca sai da tela
      const r = (BALL_SIZE / 2) * b.s * b.hs * b.k;
      const W = window.innerWidth, H = window.innerHeight;
      if (b.x > W - r) { b.x = W - r; b.vx = Math.min(0, b.vx); }
      if (b.x < r) { b.x = r; b.vx = Math.max(0, b.vx); }
      if (b.y > H - r) { b.y = H - r; b.vy = Math.min(0, b.vy); }
      if (b.y < r) { b.y = r; b.vy = Math.max(0, b.vy); }
      if (free) keepRightOfLine(b, r, true);
    }
    const speed = Math.hypot(b.vx, b.vy);
    // suaviza a distorção para não "estalar"
    const k = 1 + STRETCH_MAX * Math.tanh(speed / STRETCH_SPEED);
    b.k += (k - b.k) * Math.min(1, dt * 14);
    if (speed > 40) b.a = Math.atan2(b.vy, b.vx);
    drawBall();

    const settled =
      now >= bStart &&
      Math.abs(bGoal.x - b.x) < 0.2 && Math.abs(bGoal.y - b.y) < 0.2 &&
      Math.abs(bGoal.s - b.s) < 0.001 && speed < 2 && Math.abs(b.vs) < 0.002 &&
      b.k < 1.002 && Math.abs((vanished ? 0 : hoverGoal) - b.hs) < 0.001 && Math.abs(b.vh) < 0.01;
    if (settled) {
      Object.assign(b, bGoal, { vx: 0, vy: 0, vs: 0, k: 1, hs: vanished ? 0 : hoverGoal, vh: 0 });
      drawBall();
      bRaf = 0;
      return;
    }
    bRaf = requestAnimationFrame(ballStep);
  }

  // ---------- arrastar ----------
  // Sempre disponível: no index e no detalhe.
  // O container da direita é tudo à direita da linha (e dentro da tela).
  // n = normal da linha apontando para a direita; d = distância até a linha.
  function keepRightOfLine(p, r, hitVelocity) {
    if (!state) return;
    const nx = Math.cos(state.phi), ny = Math.sin(state.phi);
    const d = (p.x - state.ax) * nx + (p.y - state.ay) * ny;
    if (d < r) {
      p.x += (r - d) * nx;
      p.y += (r - d) * ny;
      if (hitVelocity) {
        const vn = p.vx * nx + p.vy * ny;
        if (vn < 0) { p.vx -= vn * nx; p.vy -= vn * ny; }
      }
    }
  }

  function clampGoal(x, y) {
    const r = (BALL_SIZE / 2) * b.s * hoverGoal;
    const W = window.innerWidth, H = window.innerHeight;
    const p = { x: Math.min(W - r, Math.max(r, x)), y: Math.min(H - r, Math.max(r, y)) };
    keepRightOfLine(p, r, false);
    p.x = Math.min(W - r, p.x);
    p.y = Math.min(H - r, Math.max(r, p.y));
    return p;
  }

  ball.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: b.x - e.clientX, oy: b.y - e.clientY, moved: false };
    try { ball.setPointerCapture(e.pointerId); } catch (_) { /* ponteiro já liberado */ }
  });
  ball.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
    if (!drag.moved) { drag.moved = true; free = true; ball.classList.add("is-dragging"); }
    const g = clampGoal(e.clientX + drag.ox, e.clientY + drag.oy);
    bGoal.x = g.x;
    bGoal.y = g.y;
    bStart = 0;
    wakeBall();
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // um arraste não conta como clique da brincadeira
    if (drag.moved) suppressClick = true;
    drag = null;
    ball.classList.remove("is-dragging");
    wakeBall();
  };
  ball.addEventListener("pointerup", endDrag);
  ball.addEventListener("pointercancel", endDrag);
  ball.addEventListener("dragstart", (e) => e.preventDefault());

  // hover: cresce um pouco, com uma leve oscilação
  ball.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "touch") return;
    hoverGoal = HOVER_SCALE;
    wakeBall();
  });
  ball.addEventListener("pointerleave", () => {
    hoverGoal = 1;
    wakeBall();
  });

  // usado pela brincadeira (play.js)
  window.SiteBall = {
    get: () => ({ x: b.x, y: b.y, r: (BALL_SIZE / 2) * b.s * b.hs, rBase: (BALL_SIZE / 2) * b.s * hoverGoal }),
    // "aperta" a bolinha: ela encolhe e volta pela mola do hover
    // troca a cor (a substituta branca da brincadeira)
    setWhite(on) {
      ball.classList.toggle("is-white", !!on);
    },
    // some na hora e brota de novo depois de `delay` ms, pela mola do hover
    // encolhe até sumir, com a mola do hover
    vanish(done) {
      vanished = true;
      popHold = 0;
      onVanished = done || null;
      if (b.hs <= 0.001 && onVanished) { onVanished = null; setTimeout(done, 0); return; }
      b.vh -= 2;
      wakeBall();
    },
    // reaparece na hora, já no tamanho normal
    show() {
      vanished = false;
      onVanished = null;
      popHold = 0;
      b.hs = hoverGoal;
      b.vh = 0;
      drawBall();
      wakeBall();
    },
    pop(delay = 0) {
      vanished = false;
      onVanished = null;
      b.hs = 0.001;
      b.vh = 0;
      popHold = performance.now() + delay;
      drawBall();
      wakeBall();
    },
    poke() {
      b.vh -= 3;
      wakeBall();
    },
  };
  // geometria atual da linha (play.js usa como parede)
  window.SiteLine = {
    get: () => state && { ax: state.ax, ay: state.ay, phi: state.phi },
  };

  // no index, cada clique na bolinha avança a brincadeira
  ball.addEventListener("click", (e) => {
    // um arraste nunca conta como clique (nem navega no detalhe)
    if (suppressClick) { suppressClick = false; e.preventDefault(); return; }
    if (current !== null) return; // no detalhe ela volta ao index
    e.preventDefault();
    if (window.Play) window.Play.next();
  });

  // ---------- conteúdo ----------
  // idioma de exibição; as datas ficam no JSON em ISO ("2026-09")
  const LOCALE = "pt-BR";

  // "2026-09" → "set/26" (pt-BR), "sep/26" (en), "sept/26" (es)
  function formatDate(iso) {
    const [y, m] = String(iso).split("-").map(Number);
    if (!y || !m) return iso;
    const d = new Date(Date.UTC(y, m - 1, 1));
    const month = new Intl.DateTimeFormat(LOCALE, { month: "short", timeZone: "UTC" })
      .format(d)
      .replace(/\.$/, "")
      .toLowerCase();
    return `${month}/${String(y).slice(-2)}`;
  }
  // transforma um link do YouTube no endereço do player (sem cookies)
  function embedUrl(url) {
    const m = String(url).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
    return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
  }

  function renderDetail(p) {
    const tags = (p.tags || []).map((t) => `<span>${t}</span>`).join("");
    const visit = p.url
      ? `<a class="visit" href="${p.url}" target="_blank" rel="noopener">${p.urlLabel || "visite o site"}</a>`
      : "";
    // body: lista de blocos — texto (string, aceita links em HTML) ou
    // imagem ({ "image": "caminho", "caption": "legenda" })
    //   texto:    "parágrafo"
    //   imagem:   { "image": "img/x.jpg", "alt": "…", "caption": "…" }
    //   galeria:  { "images": [{ "image": …, "alt": … }, …], "caption": "…" }
    //   vídeo:    { "embed": "https://www.youtube.com/watch?v=…", "caption": "…" }
    const cap = (b) => (b.caption ? `<figcaption>${b.caption}</figcaption>` : "");
    const imgTag = (i) => `<img src="${i.image}" alt="${i.alt || i.caption || ""}" loading="lazy">`;
    const blocks = (p.body || []).map((b) => {
      if (typeof b === "string") return `<p>${b}</p>`;
      if (b.images) {
        return `<figure class="gallery"><div class="gallery-row">${b.images.map(imgTag).join("")}</div>${cap(b)}</figure>`;
      }
      if (b.embed) {
        const src = embedUrl(b.embed);
        if (!src) return "";
        return `<figure class="embed"><iframe src="${src}" title="${b.title || b.caption || "vídeo"}" loading="lazy"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>${cap(b)}</figure>`;
      }
      return `<figure>${imgTag(b)}${cap(b)}</figure>`;
    }).join("");
    detail.innerHTML = `
      <article>
        <h1>${p.title}</h1>
        <div class="meta">${p.date ? `<time datetime="${p.date}">${formatDate(p.date)}</time>` : ""}${tags}</div>
        ${blocks}
        ${visit}
      </article>`;
    // links dos textos sempre em nova aba
    detail.querySelectorAll("article a[href]").forEach((a) => {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    });
    [...detail.querySelectorAll("article > *")].forEach((el, i) => {
      el.style.transitionDelay = `${i * 70}ms`;
    });
    document.title = `${p.title} — augusto b`;
  }

  let timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

  function showContent() {
    void detail.offsetWidth; // reflow para a transição de entrada acontecer
    detail.classList.remove("is-leaving");
    detail.classList.add("is-shown");
  }

  function setMode(isDetail) {
    body.classList.toggle("is-index", !isDetail);
    body.classList.toggle("is-detail", isDetail);
  }

  function go(slug, animate = true) {
    const p = (ABOUT && slug === ABOUT.slug ? ABOUT : PROJECTS.find((x) => x.slug === slug)) || null;
    const next = p ? p.slug : null;
    if (next === current && animate) return;
    const prev = current;
    current = next;
    clearTimers();
    closeZoom(true);
    if (aboutLink) {
      if (next === "sobre") aboutLink.setAttribute("aria-current", "page");
      else aboutLink.removeAttribute("aria-current");
    }
    if (window.Play) window.Play.reset();

    if (!animate) {
      setMode(!!p);
      if (p) { renderDetail(p); detail.classList.add("is-shown"); }
      state = target();
      render(state);
      ballTo(state, true);
      return;
    }

    if (!p) {
      // detalhe → index
      detail.classList.add("is-leaving");
      detail.classList.remove("is-shown");
      animateTo(target());
      later(() => {
        setMode(false);
        window.scrollTo(0, 0);
        detail.innerHTML = "";
        detail.classList.remove("is-leaving");
      }, 240);
      document.title = "augusto b — web & etc";
      return;
    }

    if (prev === null) {
      // index → detalhe
      setMode(true);
      renderDetail(p);
      detail.classList.remove("is-shown", "is-leaving");
      animateTo(target());
      later(showContent, 520);
    } else {
      // detalhe → detalhe
      detail.classList.add("is-leaving");
      render(state); // atualiza item ativo
      later(() => {
        window.scrollTo(0, 0);
        renderDetail(p);
        detail.classList.remove("is-shown", "is-leaving");
        later(showContent, 30);
      }, 240);
    }
  }

  function route(animate) {
    go(location.hash.replace(/^#\/?/, ""), animate);
  }

  // ---------- zoom nas imagens ----------
  // A imagem "sai" do lugar e cresce até ocupar quase a tela toda (FLIP com
  // transform); fecha com clique em qualquer lugar ou Esc, voltando ao lugar.
  let zoom = null;

  function openZoom(img) {
    if (zoom) return;
    const r = img.getBoundingClientRect();
    const W = window.innerWidth, H = window.innerHeight;
    const s = Math.min((W * 0.92) / r.width, (H * 0.9) / r.height);
    const dx = W / 2 - (r.left + r.width / 2);
    const dy = H / 2 - (r.top + r.height / 2);

    const overlay = document.createElement("div");
    overlay.className = "zoom";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", img.alt || "imagem ampliada");
    const big = document.createElement("img");
    big.className = "zoom-img";
    big.src = img.currentSrc || img.src;
    big.alt = img.alt;
    Object.assign(big.style, {
      left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
    });
    overlay.appendChild(big);
    document.body.appendChild(overlay);
    img.style.visibility = "hidden";
    document.documentElement.classList.add("zoom-open");

    zoom = { overlay, big, img };
    void overlay.offsetWidth;
    overlay.classList.add("is-open");
    big.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
    overlay.addEventListener("click", () => closeZoom());
  }

  function closeZoom(instant) {
    if (!zoom) return;
    const { overlay, big, img } = zoom;
    zoom = null;
    const done = () => {
      overlay.remove();
      img.style.visibility = "";
      document.documentElement.classList.remove("zoom-open");
    };
    if (instant) { done(); return; }
    // volta para onde a imagem está agora
    const r = img.getBoundingClientRect();
    Object.assign(big.style, {
      left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
    });
    big.style.transform = "none";
    overlay.classList.remove("is-open");
    big.addEventListener("transitionend", done, { once: true });
    setTimeout(done, 700); // garantia
  }

  detail.addEventListener("click", (e) => {
    const img = e.target.closest("figure img");
    if (img) openZoom(img);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeZoom();
  });

  // links desabilitados (sobre, idiomas)
  document.querySelectorAll('[aria-disabled="true"]').forEach((a) =>
    a.addEventListener("click", (e) => e.preventDefault())
  );

  window.addEventListener("hashchange", () => route(true));

  window.addEventListener("resize", () => {
    if (window.Play) window.Play.reset();
    cancelAnimationFrame(raf);
    state = target();
    render(state);
    ballTo(state, true);
  });

  const start = () => {
    buildList();
    route(false);
    // só mostra linha, "b", lista e bolinha depois de posicionados (fade suave)
    requestAnimationFrame(() => requestAnimationFrame(() => body.classList.remove("no-anim", "is-loading")));
  };
  // carrega os trabalhos e espera a fonte (para medir a largura do "b")
  Promise.all([
    fetch("projects.json", { cache: "no-cache" }).then((r) => r.json()),
    fetch("sobre.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => null),
    document.fonts ? document.fonts.ready : Promise.resolve(),
  ])
    .then(([data, about]) => { PROJECTS = data; ABOUT = about; start(); })
    .catch((err) => {
      console.error("erro ao carregar projects.json", err);
      body.classList.remove("is-loading");
    });
})();
