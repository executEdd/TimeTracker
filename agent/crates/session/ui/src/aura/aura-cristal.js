/*!
 * Aura Cristal: personaje animado para el chatbot del time tracker.
 * Componente web autónomo (sin dependencias). Solo incluye este archivo:
 *
 *   <script src="aura-cristal.js"></script>
 *   <aura-cristal state="idle" size="160px"></aura-cristal>
 *
 * ATRIBUTOS
 *   state       idle | hello | listen | think | talk | alert | happy | sleep   (por defecto: idle)
 *   size        cualquier medida CSS: "64px", "10rem", "100%"                  (por defecto: 160px)
 *   background  cualquier fondo CSS: "transparent", "#0F1B2D",
 *               "linear-gradient(...)", "url(foto.jpg) center/cover"          (por defecto: transparent)
 *   radius      redondeo del fondo: "50%", "24px"                              (por defecto: 0)
 *   glass       "clear" (vidrio translúcido) | "solid" (para fondos claros)    (por defecto: clear)
 *   speed       multiplicador de duración: 0.5 = el doble de rápido, 2 = la mitad de rápido   (por defecto: 1)
 *   follow      si está presente, los ojos siguen al cursor en reposo/escuchando
 *   no-shadow   si está presente, oculta la sombra del piso
 *   look        "x y", cada uno de -1 a 1: hacia dónde mira ("0 1" = abajo). Gana a follow
 *   eyes        closed | peek: cierra los ojos, o cierra uno y se asoma con el otro. Gana al estado
 *   turn        grados que gira el cuerpo (negativo = hacia su izquierda), con transición
 *   no-appear   si está presente, no crece al aparecer (p. ej. cuando llega volando de otra vista)
 *
 * MÉTODOS (JavaScript)
 *   el.setState('think')                 cambia la animación de forma permanente
 *   el.play('happy', 2500)               reproduce una animación N ms y regresa a la anterior
 *   el.play('alert', 3000, 'sleep')      ...o a la que indiques al terminar
 *   el.state                             lee o escribe el estado actual
 *   AuraCristal.states                   lista de estados disponibles
 *
 * EVENTOS
 *   'aura-statechange'   detail: { state, previous }
 *
 * CÓMO CAMBIA DE ESTADO
 *   Es un solo dibujo que se transforma, no dos que se funden: los ojos cambian de forma
 *   (abiertos, entrecerrados, sonrisa, cerrados, sorpresa), los adornos de cada estado (z,
 *   chispas, ondas, puntos, aro de alerta) aparecen y se desvanecen, los colores del núcleo
 *   y del borde se mezclan, y los movimientos en bucle (saltar, sacudirse) terminan
 *   volviendo suave a su lugar. Además, algunos cambios tienen su propio gesto: despertar,
 *   dormirse, sobresaltarse, calmarse, agacharse antes de celebrar, levantar la mirada para
 *   pensar e inclinarse para escuchar.
 */
(function () {
  const C = { navy: '#0F1B2D', ivory: '#F6F2EA', gold: '#C6A15B', gold2: '#E2C88F' };
  const STATES = ['idle', 'hello', 'listen', 'think', 'talk', 'alert', 'happy', 'sleep'];
  const EASE = 'cubic-bezier(.22,1,.36,1)';
  let uidCounter = 0;

  const CSS = `
  :host{display:inline-block;position:relative;width:var(--aura-size,160px);aspect-ratio:1/1;
        background:var(--aura-bg,transparent);border-radius:var(--aura-radius,0);overflow:hidden;
        --k:var(--aura-speed,1);--eye:.45s;line-height:0;vertical-align:middle}
  :host([hidden]){display:none}
  svg{width:100%;height:100%;overflow:visible}
  .fb{transform-box:fill-box;transform-origin:center}
  .tr,.act{transform-origin:100px 160px}

  /* Ojos: cambian de forma con una transición de la propiedad d. */
  .eye{transition:d calc(var(--eye)*var(--k)) ${EASE}}
  .eyes{transition:opacity calc(.5s*var(--k)) ease}
  [data-s=sleep] .eyes{opacity:.8}
  .blink{animation:crBlink calc(5s*var(--k)) infinite}
  [data-s=sleep] .blink,[data-s=happy] .blink,[data-s=alert] .blink{animation:none}
  @keyframes crBlink{0%,91%,97%,100%{transform:scaleY(1)}94%{transform:scaleY(.08)}}
  .scan{animation:crScan calc(2.6s*var(--k)) ease-in-out infinite}
  @keyframes crScan{0%,100%{transform:translate(-5px,-6px)}50%{transform:translate(6px,-6px)}}
  .look{transition:transform .12s ease-out}
  [data-gaze] .look{transition:transform calc(.35s*var(--k)) ${EASE}}
  .turn{transform-origin:100px 100px;transition:transform calc(.5s*var(--k)) ${EASE}}
  [data-eyes=closed] .blink{animation:none}

  /* Adornos de cada estado: siempre dibujados, visibles solo en su estado. */
  .acc{opacity:0;transition:opacity calc(.4s*var(--k)) ease}
  [data-s=sleep] .a-sleep,[data-s=happy] .a-happy,[data-s=listen] .a-listen,
  [data-s=think] .a-think,[data-s=talk] .a-talk,[data-s=alert] .a-alert,
  [data-s=hello] .a-hello{opacity:1}

  /* Núcleo y borde: los colores se mezclan al cambiar. */
  .cA,.cB{transition:stop-color calc(.5s*var(--k)) ease}
  .cA{stop-color:${C.gold2}} .cB{stop-color:${C.gold}}
  [data-s=alert] .cA{stop-color:#FFD38A} [data-s=alert] .cB{stop-color:#E08A2E}
  .rim{stroke:#CFE0F5;transition:stroke calc(.5s*var(--k)) ease}
  [data-s=alert] .rim{stroke:#F2C27A}
  .glow{transition:opacity calc(.8s*var(--k)) ease;opacity:1}
  [data-s=sleep] .glow{opacity:.45}
  .core{animation:crBreath calc(3.2s*var(--k)) ease-in-out infinite}
  @keyframes crBreath{0%,100%{transform:scale(.88);opacity:.75}50%{transform:scale(1.16);opacity:1}}

  /* Movimientos continuos. */
  .float{animation:crFloat calc(4s*var(--k)) ease-in-out infinite}
  @keyframes crFloat{50%{transform:translateY(-7px)}}
  .shine{animation:crShine calc(6s*var(--k)) ease-in-out infinite}
  @keyframes crShine{0%,55%{transform:translateX(-150px)}100%{transform:translateX(150px)}}
  .ripple{animation:crRipple calc(2.4s*var(--k)) ease-out infinite}
  @keyframes crRipple{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.55);opacity:0}}
  .spin{transform-origin:100px 100px;animation:crSpin calc(2.6s*var(--k)) linear infinite}
  .spin.rev{animation-direction:reverse;animation-duration:calc(4s*var(--k))}
  @keyframes crSpin{to{transform:rotate(360deg)}}
  .talk{animation:crTalk calc(.9s*var(--k)) ease-in-out infinite}
  @keyframes crTalk{0%,100%{transform:scaleY(.25)}25%{transform:scaleY(1)}45%{transform:scaleY(.45)}70%{transform:scaleY(.9)}}
  .flash{animation:crFlash calc(1.8s*var(--k)) ease-in-out infinite}
  @keyframes crFlash{0%,100%{opacity:.15}15%{opacity:1}}
  .spark{animation:crSpark calc(1.3s*var(--k)) ease-out infinite}
  @keyframes crSpark{0%{transform:scale(0) rotate(0);opacity:0}30%{transform:scale(1.2) rotate(45deg);opacity:1}100%{transform:scale(.4) rotate(90deg);opacity:0}}
  .z{animation:crZ calc(3.6s*var(--k)) ease-in infinite;opacity:0}
  @keyframes crZ{0%{transform:translate(0,0);opacity:0}20%{opacity:1}100%{transform:translate(18px,-46px);opacity:0}}
  .wave{transform-box:fill-box;transform-origin:50% 100%;animation:crWave calc(1.1s*var(--k)) ease-in-out infinite}
  @keyframes crWave{0%,100%{transform:rotate(-14deg)}50%{transform:rotate(16deg)}}

  /* Bucles del cuerpo por estado. Empiezan y terminan en reposo para entrar sin saltos. */
  .jump{animation:crJump calc(1.4s*var(--k)) cubic-bezier(.3,.7,.4,1) infinite}
  @keyframes crJump{0%,100%{transform:none}20%{transform:translateY(2px) scale(1.04,.96)}50%{transform:translateY(-10px) scale(.98,1.02)}75%{transform:translateY(0) scale(1.02,.98)}}
  .shake{animation:crShake calc(1.8s*var(--k)) ease-in-out infinite}
  @keyframes crShake{0%,30%,100%{transform:translateX(0)}5%{transform:translateX(-4px)}10%{transform:translateX(4px)}15%{transform:translateX(-3px)}20%{transform:translateX(2px)}25%{transform:translateX(-1px)}}

  @media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important}}
  `;

  // Forma de cada ojo como cuatro curvas con la misma estructura, para poder pasar de una a
  // otra con una transición: centro x, línea media y, ancho, borde de arriba y de abajo.
  // Si el borde de abajo queda por encima de la línea media, el ojo es una media luna.
  function eyePath(x, y, w, top, bottom) {
    const a = 0.552;
    const up = (y - top) * a, down = (bottom - y) * a;
    const f = n => +n.toFixed(2);
    return `M${f(x - w)} ${f(y)}C${f(x - w)} ${f(y - up)} ${f(x - w * a)} ${f(top)} ${f(x)} ${f(top)}` +
      `C${f(x + w * a)} ${f(top)} ${f(x + w)} ${f(y - up)} ${f(x + w)} ${f(y)}` +
      `C${f(x + w)} ${f(y + down)} ${f(x + w * a)} ${f(bottom)} ${f(x)} ${f(bottom)}` +
      `C${f(x - w * a)} ${f(bottom)} ${f(x - w)} ${f(y + down)} ${f(x - w)} ${f(y)}Z`;
  }
  const EYE = {
    open: [98, 5.5, 86, 110],     // reposo, saludo, hablando
    tall: [97, 5.5, 83, 111],     // escuchando
    short: [97, 5.5, 88, 106],    // pensando
    smile: [100, 7.5, 92, 96.5],  // celebrando: media luna hacia arriba
    closed: [99, 6.5, 100, 102.5],// dormido: línea curva hacia abajo
    wide: [97, 8, 89, 105],       // alerta: ojos redondos
    peek: [99, 5, 92.5, 105.5],   // asomándose: un ojo chico, a la altura de los cerrados
  };
  const EYE_OF = { idle: 'open', hello: 'open', talk: 'open', listen: 'tall', think: 'short', happy: 'smile', sleep: 'closed', alert: 'wide' };
  const LOOP_OF = { happy: 'jump', alert: 'shake' };

  // Gesto propio de algunos cambios: duración (ms), velocidad de los ojos (s) y movimiento.
  const GESTURES = {
    wake: { ms: 1000, eye: 0.9, kf: [{ transform: 'translateY(5px) scale(1.04,.94)' }, { transform: 'translateY(-4px) scale(.97,1.05)', offset: .45 }, { transform: 'none' }] },
    sleep: { ms: 1300, eye: 0.8, kf: [{ transform: 'none' }, { transform: 'translateY(5px) scale(1.03,.96)', offset: .4 }, { transform: 'none' }] },
    startle: { ms: 400, eye: 0.15, kf: [{ transform: 'none' }, { transform: 'translateY(-7px) scale(1.08)', offset: .3 }, { transform: 'none' }] },
    calm: { ms: 900, eye: 0.6, kf: [{ transform: 'none' }, { transform: 'translateY(3px) scale(1.04,.97)', offset: .35 }, { transform: 'none' }] },
    crouch: { ms: 380, eye: 0.3, kf: [{ transform: 'none' }, { transform: 'translateY(4px) scale(1.06,.93)', offset: .6 }, { transform: 'none' }] },
    lookup: { ms: 600, eye: 0.45, kf: [{ transform: 'none' }, { transform: 'translateY(-3px) rotate(-4deg)', offset: .4 }, { transform: 'none' }] },
    lean: { ms: 500, eye: 0.4, kf: [{ transform: 'none' }, { transform: 'scale(1.05)', offset: .45 }, { transform: 'none' }] },
  };
  function gestureFor(from, to) {
    if (from === to) return null;
    if (to === 'sleep') return 'sleep';
    if (from === 'sleep') return 'wake';
    if (to === 'alert') return 'startle';
    if (from === 'alert') return 'calm';
    if (to === 'happy') return 'crouch';
    if (to === 'think') return 'lookup';
    if (to === 'listen') return 'lean';
    return null;
  }

  function render(id, glass, floorShadow) {
    const star = (x, y, s = 1) => `M${x} ${y - 9 * s} l${2.6 * s} ${6.4 * s} ${6.4 * s} ${2.6 * s} ${-6.4 * s} ${2.6 * s} ${-2.6 * s} ${6.4 * s} ${-2.6 * s} ${-6.4 * s} ${-6.4 * s} ${-2.6 * s} ${6.4 * s} ${-2.6 * s}z`;
    const pts = (angles, r, rad, fill, op) => angles.map(a => `<circle cx="${(100 + r * Math.cos(a * Math.PI / 180)).toFixed(2)}" cy="${(100 + r * Math.sin(a * Math.PI / 180)).toFixed(2)}" r="${rad}" fill="${fill}" opacity="${op}"/>`).join('');
    const delay = d => `style="animation-delay:calc(${d}s*var(--k))"`;

    const ripples = `<g class="acc a-listen">${[0, .8, 1.6].map(d => `<circle cx="100" cy="100" r="60" fill="none" stroke="${C.gold2}" stroke-width="1.5" class="ripple fb" ${delay(d)}/>`).join('')}</g>`;
    const ring = `<g class="acc a-alert"><circle cx="100" cy="100" r="68" fill="none" stroke="#E8A64A" stroke-width="2.5" class="flash"/></g>`;
    const thinking = `<g class="acc a-think"><g class="spin">${pts([0, 120, 240], 30, 3.4, C.gold2, 1)}</g><g class="spin rev">${pts([60, 180, 300], 44, 2, '#fff', .7)}</g></g>`;
    const core = r => `<g class="glow"><circle cx="100" cy="100" r="${r}" fill="url(#${id}c)" class="core fb"/></g>`;
    const glassStops = glass === 'solid'
      ? `<stop offset="0" stop-color="#5A78A3"/><stop offset=".6" stop-color="#22365A"/><stop offset="1" stop-color="#0F1B2D"/>`
      : `<stop offset="0" stop-color="#9FB6D6" stop-opacity=".55"/><stop offset=".7" stop-color="#2A4266" stop-opacity=".55"/><stop offset="1" stop-color="#0F1B2D" stop-opacity=".88"/>`;
    const sparks = `<g class="acc a-happy">${[[34, 50, 0], [166, 40, .25], [160, 150, .5], [40, 148, .75], [100, 18, .4]].map(([x, y, d]) => `<path d="${star(x, y)}" fill="${C.gold2}" class="spark fb" ${delay(d)}/>`).join('')}</g>`;
    const zs = `<g class="acc a-sleep">${[0, 1.2, 2.4].map((d, i) => `<text x="140" y="60" font-family="Cormorant Garamond,Georgia,serif" font-weight="600" font-size="${14 + i * 4}" fill="${C.gold2}" class="z" ${delay(d)}>z</text>`).join('')}</g>`;
    const badge = `<g class="acc a-alert"><g class="flash"><circle cx="158" cy="44" r="13" fill="#E8A64A"/><rect x="156" y="35" width="4" height="11" rx="2" fill="${C.navy}"/><circle cx="158" cy="51" r="2.2" fill="${C.navy}"/></g></g>`;
    const mouth = `<g class="acc a-talk"><ellipse cx="100" cy="123" rx="7" ry="5" fill="${C.ivory}" class="talk fb"/></g>`;
    const hello = `<g class="acc a-hello"><g class="wave"><path d="${star(155, 74, 1.2)}" fill="${C.gold2}"/></g><path d="M93 118 Q100 125 107 118" fill="none" stroke="${C.gold2}" stroke-width="2.6" stroke-linecap="round"/></g>`;
    const pupils = `<g class="acc a-alert"><circle cx="85.5" cy="97" r="3.4" fill="${C.navy}"/><circle cx="114.5" cy="97" r="3.4" fill="${C.navy}"/></g>`;

    return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img">
      <defs>
        <radialGradient id="${id}g" cx="40%" cy="30%" r="80%">${glassStops}</radialGradient>
        <radialGradient id="${id}c"><stop offset="0" class="cA"/><stop offset=".5" class="cB" stop-opacity=".7"/><stop offset="1" class="cB" stop-opacity="0"/></radialGradient>
        <linearGradient id="${id}s" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <clipPath id="${id}k"><circle cx="100" cy="100" r="60"/></clipPath>
      </defs>
      ${floorShadow ? `<ellipse cx="100" cy="186" rx="38" ry="5" fill="#000" opacity=".22"/>` : ''}
      <g class="float"><g class="act"><g class="tr"><g class="turn">
        ${ripples}${ring}
        ${core(40)}
        ${glass === 'solid' ? '' : thinking}
        <circle cx="100" cy="100" r="60" fill="url(#${id}g)" class="rim" stroke-opacity=".55" stroke-width="1.2"/>
        ${glass === 'solid' ? `<g opacity=".55">${core(30)}</g>` + thinking : ''}
        <g clip-path="url(#${id}k)"><g transform="rotate(25 100 100)"><rect x="70" y="20" width="26" height="160" fill="url(#${id}s)" class="shine"/></g></g>
        <path d="M60 78 A44 44 0 0 1 96 50" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".55"/>
        <circle cx="140" cy="132" r="3" fill="#fff" opacity=".5"/>
        <g class="look"><g class="scanner"><g class="eyes"><g class="blink fb">
          <path class="eye" data-x="85.5" fill="${C.ivory}"/><path class="eye" data-x="114.5" fill="${C.ivory}"/>
        </g>${pupils}</g></g></g>
        ${mouth}${hello}${sparks}${zs}${badge}
      </g></g></g></g>
    </svg>`;
  }

  class AuraCristal extends HTMLElement {
    static get observedAttributes() { return ['state', 'size', 'background', 'radius', 'glass', 'speed', 'follow', 'no-shadow', 'look', 'eyes', 'turn']; }
    static get states() { return STATES.slice(); }

    constructor() {
      super();
      this._id = 'aura' + (++uidCounter);
      this._root = this.attachShadow({ mode: 'open' });
      this._root.innerHTML = `<style>${CSS}</style><div id="box" style="width:100%;height:100%"></div>`;
      this._box = this._root.getElementById('box');
      this._onMove = this._onMove.bind(this);
      this._timer = null;
      this._shown = null;
    }

    connectedCallback() {
      this._applyVars();
      this._build();
      this._syncFollow();
      // Aparece una sola vez, con un crecimiento suave.
      if (!this.hasAttribute('no-appear')) this._animate(this._root.querySelector('.act'), [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], 450);
    }
    disconnectedCallback() { window.removeEventListener('mousemove', this._onMove); clearTimeout(this._timer); }

    attributeChangedCallback(name, oldV, newV) {
      if (!this.isConnected || oldV === newV) return;
      if (name === 'state') {
        this._apply();
        this.dispatchEvent(new CustomEvent('aura-statechange', { detail: { state: this.state, previous: oldV || 'idle' }, bubbles: true }));
      } else if (name === 'glass' || name === 'no-shadow') this._build();
      else if (name === 'follow') this._syncFollow();
      else if (name === 'look') this._applyLook();
      else if (name === 'eyes') { this._svg.style.setProperty('--eye', '.4s'); this._applyEyes(); }
      else if (name === 'turn') this._applyTurn();
      else this._applyVars();
    }

    get state() { const s = this.getAttribute('state'); return STATES.includes(s) ? s : 'idle'; }
    set state(s) { this.setState(s); }

    setState(s) {
      if (!STATES.includes(s)) { console.warn('[aura-cristal] estado desconocido:', s, '· usa:', STATES.join(', ')); return this; }
      clearTimeout(this._timer);
      this.setAttribute('state', s);
      return this;
    }

    play(s, ms = 2500, then) {
      const back = then || this._resting || this.state;
      this.setState(s);
      this._resting = back;
      this._timer = setTimeout(() => { this._resting = null; this.setAttribute('state', back); }, ms);
      return this;
    }

    get _k() { return parseFloat(this.getAttribute('speed')) || 1; }

    _applyVars() {
      const set = (v, a) => { const val = this.getAttribute(a); val ? this.style.setProperty(v, val) : this.style.removeProperty(v); };
      set('--aura-size', 'size'); set('--aura-bg', 'background'); set('--aura-radius', 'radius'); set('--aura-speed', 'speed');
    }

    // Dibuja el personaje una vez; los cambios de estado solo lo transforman (_apply).
    _build() {
      this._box.innerHTML = render(this._id, this.getAttribute('glass') === 'solid' ? 'solid' : 'clear', !this.hasAttribute('no-shadow'));
      this._svg = this._box.querySelector('svg');
      this._look = this._box.querySelector('.look');
      this._turn = this._box.querySelector('.turn');
      this._shown = null;
      this._loop = null;
      this._apply();
      this._applyLook();
      this._applyTurn();
    }

    _apply() {
      const to = this.state, from = this._shown;
      if (from === to) return;
      this._shown = to;
      const svg = this._svg;
      svg.setAttribute('aria-label', 'Asistente Aura: ' + to);

      const gesture = from && GESTURES[gestureFor(from, to)];
      svg.style.setProperty('--eye', (gesture ? gesture.eye : 0.45) + 's');
      svg.dataset.s = to;
      if (gesture) this._animate(svg.querySelector('.tr'), gesture.kf, gesture.ms);

      this._applyEyes();
      if (!['idle', 'listen'].includes(to) && !this.hasAttribute('look')) this._setLook(0, 0);

      this._setLoop(svg.querySelector('.scanner'), to === 'think' ? 'scan' : null);
      this._setLoop(svg.querySelector('.act'), LOOP_OF[to] || null);
    }

    // Ojos: misma estructura de curvas, así la transición de d los transforma (también entre
    // un ojo cerrado y uno que se asoma). Sin soporte para transicionar d (WebKitGTK), cambian
    // de golpe, sin romper nada. `eyes` gana a la forma del estado.
    _applyEyes() {
      const svg = this._svg;
      if (!svg) return;
      const mode = this.getAttribute('eyes');
      const own = EYE[EYE_OF[this._shown || this.state]];
      const shapes = mode === 'closed' ? [EYE.closed, EYE.closed] : mode === 'peek' ? [EYE.closed, EYE.peek] : [own, own];
      svg.dataset.eyes = mode === 'closed' || mode === 'peek' ? mode : '';
      svg.querySelectorAll('.eye').forEach((eye, i) => {
        const [y, w, top, bottom] = shapes[i];
        const d = eyePath(+eye.dataset.x, y, w, top, bottom);
        eye.setAttribute('d', d);
        eye.style.d = `path("${d}")`;
      });
    }

    // Mirada: desplaza los ojos hasta 8 de lado y 6 hacia arriba o abajo (unidades del dibujo).
    _setLook(x, y) {
      if (this._look) this._look.style.transform = x || y ? `translate(${(x * 8).toFixed(1)}px,${(y * 6).toFixed(1)}px)` : '';
    }

    _applyLook() {
      const value = this.getAttribute('look');
      if (!this._svg) return;
      if (value === null) {
        delete this._svg.dataset.gaze;
        this._setLook(0, 0);
        return;
      }
      const clamp = n => Math.max(-1, Math.min(1, Number.isFinite(n) ? n : 0));
      const [x, y] = value.trim().split(/\s+/).map(Number);
      this._svg.dataset.gaze = '';
      this._setLook(clamp(x), clamp(y));
    }

    _applyTurn() {
      const deg = parseFloat(this.getAttribute('turn')) || 0;
      if (this._turn) this._turn.style.transform = deg ? `rotate(${deg}deg) translateX(${(deg * 0.3).toFixed(1)}px)` : '';
    }

    // Cambia el movimiento en bucle de `el` sin saltos: el anterior vuelve suave a reposo
    // desde donde estaba, y recién entonces empieza el nuevo.
    _setLoop(el, cls) {
      if (!el) return;
      el.dataset.want = cls || '';
      const prev = el.dataset.loop || '';
      if (prev === (cls || '')) return;
      el.dataset.loop = cls || '';
      const start = () => { if (cls && el.dataset.want === cls) el.classList.add(cls); };
      if (!prev) return start();
      const current = getComputedStyle(el).transform;
      el.classList.remove(prev);
      const settle = current && current !== 'none' ? this._animate(el, [{ transform: current }, { transform: 'none' }], 350) : null;
      if (settle) settle.finished.then(start, start); else start();
    }

    _animate(el, keyframes, ms) {
      if (!el || !el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
      return el.animate(keyframes, { duration: ms * this._k, easing: EASE });
    }

    _syncFollow() {
      window.removeEventListener('mousemove', this._onMove);
      if (this.hasAttribute('follow')) window.addEventListener('mousemove', this._onMove, { passive: true });
      else if (!this.hasAttribute('look')) this._setLook(0, 0);
    }

    _onMove(e) {
      if (!this._look || this.hasAttribute('look') || !['idle', 'listen'].includes(this.state)) return;
      const r = this.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / 300);
      this._setLook(dx / d * m, dy / d * m);
    }
  }

  if (!customElements.get('aura-cristal')) customElements.define('aura-cristal', AuraCristal);
  window.AuraCristal = AuraCristal;
})();
