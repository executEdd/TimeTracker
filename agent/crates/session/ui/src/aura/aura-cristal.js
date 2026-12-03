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
 */
(function () {
  const C = { navy: '#0F1B2D', ivory: '#F6F2EA', gold: '#C6A15B', gold2: '#E2C88F' };
  const STATES = ['idle', 'hello', 'listen', 'think', 'talk', 'alert', 'happy', 'sleep'];
  let uidCounter = 0;

  const CSS = `
  :host{display:inline-block;position:relative;width:var(--aura-size,160px);aspect-ratio:1/1;
        background:var(--aura-bg,transparent);border-radius:var(--aura-radius,0);overflow:hidden;
        --k:var(--aura-speed,1);line-height:0;vertical-align:middle}
  :host([hidden]){display:none}
  svg{width:100%;height:100%;overflow:visible}
  #box{position:relative}
  .layer{position:absolute;inset:0;transition:opacity calc(.45s*var(--k)) cubic-bezier(.4,0,.2,1)}
  .layer.in,.layer.out{opacity:0}
  .out .eyes{animation:crEyesOut calc(.18s*var(--k)) ease-in forwards}
  @keyframes crEyesOut{to{transform:scaleY(.1)}}
  .fresh .eyes{animation:crEyesIn calc(.4s*var(--k)) cubic-bezier(.2,.8,.2,1) calc(.14s*var(--k)) both}
  @keyframes crEyesIn{from{transform:scaleY(.1)}to{transform:scaleY(1)}}
  /* Transiciones con sentido entre estados. La clase t-* va en las dos capas (la que sale y la
     que entra), así el cuerpo se mueve igual en ambas mientras se funden. */
  .tr{transform-origin:100px 160px}
  /* Despertar: se estira y abre los ojos de a poco, con un parpadeo a medias. */
  .layer.t-wake{transition-duration:calc(.8s*var(--k))}
  .t-wake .tr{animation:crWake calc(1s*var(--k)) cubic-bezier(.3,.7,.3,1)}
  @keyframes crWake{0%{transform:translateY(5px) scale(1.04,.94)}45%{transform:translateY(-4px) scale(.97,1.05)}100%{transform:none}}
  .fresh.t-wake .eyes{animation:crEyesWake calc(1.1s*var(--k)) ease-out both}
  @keyframes crEyesWake{0%{transform:scaleY(.1)}30%{transform:scaleY(.55)}45%{transform:scaleY(.15)}100%{transform:scaleY(1)}}
  /* Dormirse: los ojos caen despacio y el cuerpo se asienta. */
  .layer.t-sleep{transition-duration:calc(.9s*var(--k));transition-delay:calc(.25s*var(--k))}
  .t-sleep .tr{animation:crSettle calc(1.3s*var(--k)) ease-in-out}
  @keyframes crSettle{40%{transform:translateY(5px) scale(1.03,.96)}100%{transform:none}}
  .out.t-sleep .eyes{animation:crEyesOut calc(.8s*var(--k)) ease-in forwards}
  .fresh.t-sleep .eyes{animation:none}
  /* Sobresalto (alerta): da un respingo y abre los ojos de golpe. */
  .layer.t-startle{transition-duration:calc(.15s*var(--k))}
  .t-startle .tr{animation:crStartle calc(.4s*var(--k)) cubic-bezier(.2,.9,.3,1.2)}
  @keyframes crStartle{30%{transform:translateY(-7px) scale(1.08)}100%{transform:none}}
  .fresh.t-startle .eyes,.out.t-startle .eyes{animation:none}
  /* Calmarse (sale de la alerta): suelta el aire. */
  .layer.t-calm{transition-duration:calc(.6s*var(--k))}
  .t-calm .tr{animation:crCalm calc(.9s*var(--k)) ease-out}
  @keyframes crCalm{35%{transform:translateY(3px) scale(1.04,.97)}100%{transform:none}}
  /* Antes de celebrar: se agacha para tomar impulso. */
  .t-crouch .tr{animation:crCrouch calc(.35s*var(--k)) ease-in-out}
  @keyframes crCrouch{60%{transform:translateY(4px) scale(1.07,.92)}100%{transform:none}}
  /* Pensar: levanta la mirada. */
  .t-lookup .tr{animation:crLookUp calc(.6s*var(--k)) ease-out}
  @keyframes crLookUp{40%{transform:translateY(-3px) rotate(-4deg)}100%{transform:none}}
  /* Escuchar: se inclina hacia ti. */
  .t-lean .tr{animation:crLean calc(.5s*var(--k)) ease-out}
  @keyframes crLean{45%{transform:scale(1.05)}100%{transform:none}}
  .fb{transform-box:fill-box;transform-origin:center}
  .float{animation:crFloat calc(4s*var(--k)) ease-in-out infinite}
  @keyframes crFloat{50%{transform:translateY(-7px)}}
  .blink{animation:crBlink calc(5s*var(--k)) infinite}
  @keyframes crBlink{0%,91%,97%,100%{transform:scaleY(1)}94%{transform:scaleY(.08)}}
  .core{animation:crBreath calc(3.2s*var(--k)) ease-in-out infinite}
  .core.fast{animation-duration:calc(1.1s*var(--k))}
  .core.slow{animation-duration:calc(6s*var(--k));opacity:.45}
  @keyframes crBreath{0%,100%{transform:scale(.88);opacity:.75}50%{transform:scale(1.16);opacity:1}}
  .shine{animation:crShine calc(6s*var(--k)) ease-in-out infinite}
  @keyframes crShine{0%,55%{transform:translateX(-150px)}100%{transform:translateX(150px)}}
  .ripple{animation:crRipple calc(2.4s*var(--k)) ease-out infinite}
  @keyframes crRipple{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.55);opacity:0}}
  .spin{transform-origin:100px 100px;animation:crSpin calc(2.6s*var(--k)) linear infinite}
  .spin.rev{animation-direction:reverse;animation-duration:calc(4s*var(--k))}
  @keyframes crSpin{to{transform:rotate(360deg)}}
  .scan{animation:crScan calc(2.6s*var(--k)) ease-in-out infinite}
  @keyframes crScan{0%,100%{transform:translate(-5px,-6px)}50%{transform:translate(6px,-6px)}}
  .talk{animation:crTalk calc(.9s*var(--k)) ease-in-out infinite}
  @keyframes crTalk{0%,100%{transform:scaleY(.25)}25%{transform:scaleY(1)}45%{transform:scaleY(.45)}70%{transform:scaleY(.9)}}
  .shake{animation:crShake calc(1.8s*var(--k)) ease-in-out infinite}
  @keyframes crShake{0%,30%,100%{transform:translateX(0)}5%{transform:translateX(-5px)}10%{transform:translateX(5px)}15%{transform:translateX(-4px)}20%{transform:translateX(3px)}25%{transform:translateX(-1px)}}
  .flash{animation:crFlash calc(1.8s*var(--k)) ease-in-out infinite}
  @keyframes crFlash{0%,100%{opacity:.15}15%{opacity:1}}
  .jump{transform-box:fill-box;transform-origin:50% 100%;animation:crJump calc(1.3s*var(--k)) cubic-bezier(.3,.7,.4,1) infinite}
  @keyframes crJump{0%,100%{transform:translateY(0) scale(1.07,.93)}35%{transform:translateY(-22px) scale(.96,1.04)}65%{transform:translateY(0) scale(1.06,.94)}80%{transform:translateY(-4px) scale(1)}}
  .spark{animation:crSpark calc(1.3s*var(--k)) ease-out infinite}
  @keyframes crSpark{0%{transform:scale(0) rotate(0);opacity:0}30%{transform:scale(1.2) rotate(45deg);opacity:1}100%{transform:scale(.4) rotate(90deg);opacity:0}}
  .z{animation:crZ calc(3.6s*var(--k)) ease-in infinite;opacity:0}
  @keyframes crZ{0%{transform:translate(0,0);opacity:0}20%{opacity:1}100%{transform:translate(18px,-46px);opacity:0}}
  .hello{animation:crHello calc(4.5s*var(--k)) cubic-bezier(.3,1.4,.5,1) 1 forwards}
  @keyframes crHello{0%{transform:scale(0);opacity:0}30%{transform:scale(1.08);opacity:1}45%,100%{transform:scale(1);opacity:1}}
  .wave{transform-box:fill-box;transform-origin:50% 100%;animation:crWave calc(1.1s*var(--k)) ease-in-out infinite}
  @keyframes crWave{0%,100%{transform:rotate(-14deg)}50%{transform:rotate(16deg)}}
  .look{transition:transform .12s ease-out}
  @media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important}}
  `;

  function render(state, id, glass, floorShadow, first) {
    const amber = state === 'alert';
    const coreA = amber ? '#FFD38A' : C.gold2, coreB = amber ? '#E08A2E' : C.gold;
    const coreCls = 'core fb' + ({ think: ' fast', talk: ' fast', alert: ' fast', sleep: ' slow' }[state] || '');
    const eyeRect = (y, h) => `<rect x="80" y="${y}" width="11" height="${h}" rx="5.5" fill="${C.ivory}"/><rect x="109" y="${y}" width="11" height="${h}" rx="5.5" fill="${C.ivory}"/>`;
    const arc = (d, w, op = 1) => `<path d="${d}" fill="none" stroke="${C.ivory}" stroke-width="${w}" stroke-linecap="round" opacity="${op}"/>`;

    let eyes;
    if (state === 'happy') eyes = arc('M78 100 Q85.5 89 93 100', 4.5) + arc('M107 100 Q114.5 89 122 100', 4.5);
    else if (state === 'sleep') eyes = arc('M79 99 Q85.5 104 92 99', 3.5, .8) + arc('M108 99 Q114.5 104 121 99', 3.5, .8);
    else if (state === 'think') eyes = `<g class="scan"><g class="blink fb">${eyeRect(88, 18)}</g></g>`;
    else if (state === 'listen') eyes = `<g class="blink fb">${eyeRect(83, 28)}</g>`;
    else if (state === 'alert') eyes = `<circle cx="85.5" cy="97" r="8" fill="${C.ivory}"/><circle cx="114.5" cy="97" r="8" fill="${C.ivory}"/><circle cx="85.5" cy="97" r="3.4" fill="${C.navy}"/><circle cx="114.5" cy="97" r="3.4" fill="${C.navy}"/>`;
    else eyes = `<g class="blink fb">${eyeRect(86, 24)}</g>`;

    let behind = '', inside = '', front = '';
    const star = (x, y, s = 1) => `M${x} ${y - 9 * s} l${2.6 * s} ${6.4 * s} ${6.4 * s} ${2.6 * s} ${-6.4 * s} ${2.6 * s} ${-2.6 * s} ${6.4 * s} ${-2.6 * s} ${-6.4 * s} ${-6.4 * s} ${-2.6 * s} ${6.4 * s} ${-2.6 * s}z`;
    if (state === 'listen') behind = [0, .8, 1.6].map(d => `<circle cx="100" cy="100" r="60" fill="none" stroke="${C.gold2}" stroke-width="1.5" class="ripple fb" style="animation-delay:calc(${d}s*var(--k))"/>`).join('');
    if (state === 'think') {
      const pts = (angles, r, rad, fill, op) => angles.map(a => `<circle cx="${(100 + r * Math.cos(a * Math.PI / 180)).toFixed(2)}" cy="${(100 + r * Math.sin(a * Math.PI / 180)).toFixed(2)}" r="${rad}" fill="${fill}" opacity="${op}"/>`).join('');
      inside = `<g class="spin">${pts([0, 120, 240], 30, 3.4, C.gold2, 1)}</g><g class="spin rev">${pts([60, 180, 300], 44, 2, '#fff', .7)}</g>`;
    }
    if (state === 'talk') front = `<ellipse cx="100" cy="123" rx="7" ry="5" fill="${C.ivory}" class="talk fb"/>`;
    if (state === 'alert') {
      behind = `<circle cx="100" cy="100" r="68" fill="none" stroke="#E8A64A" stroke-width="2.5" class="flash"/>`;
      front = `<g class="flash"><circle cx="158" cy="44" r="13" fill="#E8A64A"/><rect x="156" y="35" width="4" height="11" rx="2" fill="${C.navy}"/><circle cx="158" cy="51" r="2.2" fill="${C.navy}"/></g>`;
    }
    if (state === 'happy') front = [[34, 50, 0], [166, 40, .25], [160, 150, .5], [40, 148, .75], [100, 18, .4]]
      .map(([x, y, d]) => `<path d="${star(x, y)}" fill="${C.gold2}" class="spark fb" style="animation-delay:calc(${d}s*var(--k))"/>`).join('');
    if (state === 'sleep') front = [0, 1.2, 2.4].map((d, i) => `<text x="140" y="60" font-family="Cormorant Garamond,Georgia,serif" font-weight="600" font-size="${14 + i * 4}" fill="${C.gold2}" class="z" style="animation-delay:calc(${d}s*var(--k))">z</text>`).join('');
    if (state === 'hello') front = `<g class="wave"><path d="${star(155, 74, 1.2)}" fill="${C.gold2}"/></g><path d="M93 118 Q100 125 107 118" fill="none" stroke="${C.gold2}" stroke-width="2.6" stroke-linecap="round"/>`;

    // El crecimiento de 'hello' solo al aparecer por primera vez; después saluda flotando.
    const wrap = state === 'happy' ? 'jump' : state === 'alert' ? 'shake' : state === 'hello' && first ? 'hello fb' : 'float';
    const glassStops = glass === 'solid'
      ? `<stop offset="0" stop-color="#5A78A3"/><stop offset=".6" stop-color="#22365A"/><stop offset="1" stop-color="#0F1B2D"/>`
      : `<stop offset="0" stop-color="#9FB6D6" stop-opacity=".55"/><stop offset=".7" stop-color="#2A4266" stop-opacity=".55"/><stop offset="1" stop-color="#0F1B2D" stop-opacity=".88"/>`;

    return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Asistente Aura: ${state}">
      <defs>
        <radialGradient id="${id}g" cx="40%" cy="30%" r="80%">${glassStops}</radialGradient>
        <radialGradient id="${id}c"><stop offset="0" stop-color="${coreA}"/><stop offset=".5" stop-color="${coreB}" stop-opacity=".7"/><stop offset="1" stop-color="${coreB}" stop-opacity="0"/></radialGradient>
        <linearGradient id="${id}s" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <clipPath id="${id}k"><circle cx="100" cy="100" r="60"/></clipPath>
      </defs>
      ${floorShadow ? `<ellipse cx="100" cy="186" rx="38" ry="5" fill="#000" opacity=".22"/>` : ''}
      <g class="tr"><g class="${wrap}">
        ${behind}
        <circle cx="100" cy="100" r="40" fill="url(#${id}c)" class="${coreCls}"/>
        ${glass === 'solid' ? '' : inside}
        <circle cx="100" cy="100" r="60" fill="url(#${id}g)" stroke="${amber ? '#F2C27A' : '#CFE0F5'}" stroke-opacity=".55" stroke-width="1.2"/>
        ${glass === 'solid' ? `<circle cx="100" cy="100" r="30" fill="url(#${id}c)" class="${coreCls}" opacity=".55"/>` + inside : ''}
        <g clip-path="url(#${id}k)"><g transform="rotate(25 100 100)"><rect x="70" y="20" width="26" height="160" fill="url(#${id}s)" class="shine"/></g></g>
        <path d="M60 78 A44 44 0 0 1 96 50" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".55"/>
        <circle cx="140" cy="132" r="3" fill="#fff" opacity=".5"/>
        <g class="look"><g class="eyes fb">${eyes}</g></g>
        ${front}
      </g></g>
    </svg>`;
  }

  // Qué movimiento une dos estados. Sin uno propio, solo se funden con un parpadeo.
  function transitionFor(from, to) {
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

  class AuraCristal extends HTMLElement {
    static get observedAttributes() { return ['state', 'size', 'background', 'radius', 'glass', 'speed', 'follow', 'no-shadow']; }
    static get states() { return STATES.slice(); }

    constructor() {
      super();
      this._id = 'aura' + (++uidCounter);
      this._root = this.attachShadow({ mode: 'open' });
      this._root.innerHTML = `<style>${CSS}</style><div id="box" style="width:100%;height:100%"></div>`;
      this._box = this._root.getElementById('box');
      this._onMove = this._onMove.bind(this);
      this._timer = null;
      this._n = 0;
    }

    connectedCallback() { this._applyVars(); this._draw(); this._syncFollow(); }
    disconnectedCallback() { window.removeEventListener('mousemove', this._onMove); clearTimeout(this._timer); }

    attributeChangedCallback(name, oldV, newV) {
      if (!this.isConnected || oldV === newV) return;
      if (name === 'state') {
        this._draw();
        this.dispatchEvent(new CustomEvent('aura-statechange', { detail: { state: this.state, previous: oldV || 'idle' }, bubbles: true }));
      } else if (name === 'glass' || name === 'no-shadow') this._draw();
      else if (name === 'follow') this._syncFollow();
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

    _applyVars() {
      const set = (v, a) => { const val = this.getAttribute(a); val ? this.style.setProperty(v, val) : this.style.removeProperty(v); };
      set('--aura-size', 'size'); set('--aura-bg', 'background'); set('--aura-radius', 'radius'); set('--aura-speed', 'speed');
    }

    // Cada estado se dibuja en una capa nueva que se funde sobre la anterior: los ojos de la
    // anterior se cierran y los nuevos se abren, como un parpadeo hacia la nueva expresión.
    _draw() {
      const prev = this._layer;
      const k = parseFloat(this.getAttribute('speed')) || 1;
      const layer = document.createElement('div');
      layer.className = 'layer';
      // Ids únicos por capa: dos capas con el mismo id de degradado se pisarían los colores.
      layer.innerHTML = render(this.state, this._id + '_' + (++this._n), this.getAttribute('glass') === 'solid' ? 'solid' : 'clear', !this.hasAttribute('no-shadow'), !prev);
      // La flotación y el brillo siguen en la misma fase, así el cuerpo no salta al cambiar.
      const now = performance.now();
      const float = layer.querySelector('.float'), shine = layer.querySelector('.shine');
      if (float) float.style.animationDelay = `-${now % (4000 * k)}ms`;
      if (shine) shine.style.animationDelay = `-${now % (6000 * k)}ms`;
      const look = layer.querySelector('.look');
      const from = this._shown, to = this.state;
      this._shown = to;
      if (prev) {
        const t = transitionFor(from, to);
        prev.className = 'layer';
        if (t) { layer.classList.add('t-' + t); prev.classList.add('t-' + t); }
        const gaze = this._look && this._look.getAttribute('transform');
        if (gaze && ['idle', 'listen'].includes(this.state)) look.setAttribute('transform', gaze);
        this._box.querySelectorAll('.layer.out').forEach(l => l.remove());
        layer.classList.add('in', 'fresh');
        this._box.appendChild(layer);
        prev.classList.remove('fresh');
        prev.classList.add('out');
        layer.getBoundingClientRect();
        layer.classList.remove('in');
        setTimeout(() => prev.remove(), 1200 * k);
      } else this._box.appendChild(layer);
      this._layer = layer;
      this._look = look;
    }

    _syncFollow() {
      window.removeEventListener('mousemove', this._onMove);
      if (this.hasAttribute('follow')) window.addEventListener('mousemove', this._onMove, { passive: true });
      else if (this._look) this._look.removeAttribute('transform');
    }

    _onMove(e) {
      if (!this._look || !['idle', 'listen'].includes(this.state)) return;
      const r = this.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / 300);
      this._look.setAttribute('transform', `translate(${(dx / d * 8 * m).toFixed(1)} ${(dy / d * 6 * m).toFixed(1)})`);
    }
  }

  if (!customElements.get('aura-cristal')) customElements.define('aura-cristal', AuraCristal);
  window.AuraCristal = AuraCristal;
})();
