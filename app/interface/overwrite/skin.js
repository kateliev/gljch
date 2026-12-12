// What programs can do to the interface's lines and shadows: ui.color() (filled
// buttons follow it, through --fill), ui.wiggle() and the rest. Everything is a
// CSS custom property on the page, or an SVG filter that those lines use
// (shared/styles/lines.css). Text is never
// touched, and reset() takes it all back.

const SVG = 'http://www.w3.org/2000/svg';
const STYLES = ['solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'inset', 'outset'];

const number = (value, low, high, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : fallback;
};

export function createSkin() {
  const root = document.documentElement.style;
  const changed = new Set();
  const filters = { blur: 0, wiggle: 0, glitch: 0 };
  const svg = addFilters();

  function setVar(name, value) {
    root.setProperty(name, value);
    changed.add(name);
  }

  // Every call picks new noise, so calling one in a loop makes the lines move.
  function noise(id, scale) {
    const filter = svg.getElementById(id);
    filter.querySelector('feTurbulence').setAttribute('seed', Math.floor(Math.random() * 1000));
    filter.querySelector('feDisplacementMap').setAttribute('scale', scale);
  }

  function updateFilter() {
    const parts = [];
    if (filters.wiggle) parts.push('url(#ui-wiggle)');
    if (filters.glitch) parts.push('url(#ui-glitch)');
    if (filters.blur) parts.push(`blur(${filters.blur}px)`);
    setVar('--ui-filter', parts.join(' ') || 'none');
  }

  const commands = {
    color: (css) => setVar('--rule', String(css)),
    thick: (px) => setVar('--line', `${number(px, 0, 24, 2)}px`),
    style: (name) => setVar('--ui-line-style', STYLES.includes(name) ? name : 'solid'),
    fade: (a) => setVar('--ui-lines-opacity', number(a, 0, 1, 1)),
    blur: (px) => { filters.blur = number(px, 0, 40); updateFilter(); },
    wiggle: (amount) => {
      filters.wiggle = number(amount, 0, 100);
      noise('ui-wiggle', filters.wiggle);
      updateFilter();
    },
    glitch: (amount) => {
      filters.glitch = number(amount, 0, 400);
      noise('ui-glitch', filters.glitch);
      updateFilter();
    },
    // A CSS background, or angle, line width and gap for new hatching
    hatch: (angle, width, gap) => {
      if (typeof angle === 'string') return setVar('--hatch', angle);
      const w = number(width, 0, 64, 3);
      const g = number(gap, 0, 128, 5);
      setVar('--hatch', `repeating-linear-gradient(${number(angle, -3600, 3600, 135)}deg, var(--rule) 0 ${w}px, var(--paper) ${w}px ${w + g}px)`);
    },
    shadow: (size, start) => {
      setVar('--shadow', `${number(size, 0, 96, 8)}px`);
      if (start !== undefined) setVar('--shadow-start', `${number(start, -96, 96, 14)}px`);
    },
    // Any custom property of the page: the raw way, like ctx for drawing
    css: (name, value) => {
      if (/^--[\w-]+$/.test(name)) setVar(name, String(value));
    },
    reset,
  };

  function apply({ name, args = [] }) {
    if (Object.hasOwn(commands, name)) commands[name](...args);
  }

  function reset() {
    for (const name of changed) root.removeProperty(name);
    changed.clear();
    Object.keys(filters).forEach((key) => { filters[key] = 0; });
  }

  return { apply, reset };
}

function addFilters() {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position: absolute; width: 0; height: 0';
  svg.innerHTML = `
    <filter id="ui-wiggle" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="turbulence" baseFrequency="0.03" numOctaves="2"/>
      <feDisplacementMap in="SourceGraphic" scale="0" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="ui-glitch" x="-20%" y="-10%" width="140%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.0005 0.2" numOctaves="1"/>
      <feColorMatrix values="1 0 0 0 0  0 0 0 0 0.5  0 0 1 0 0  0 0 0 1 0"/>
      <feDisplacementMap in="SourceGraphic" scale="0" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`;
  document.body.append(svg);
  return svg;
}
