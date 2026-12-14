// Dynamic floating window manager. Centers a .window inside the live free space
// of the screen — accounting for the top masthead, the resizable help sidebar,
// the bottom phone control bar, the pretend-phone simulator, and the mobile
// virtual keyboard — while snapping widths to whole hatching steps (--step)
// and positions to whole pixels.

const SMALL_SCREEN = '(max-width: 700px), (max-height: 560px)';

function pxVar(styles, name, fallback) {
  const n = parseFloat(styles.getPropertyValue(name));
  return Number.isFinite(n) ? n : fallback;
}

export function createWindow(element, {
  maxWidth = 560,
  minWidth = 224,
  onLayout = null,
} = {}) {
  element.classList.add('window', 'shadow');

  let isListening = false;
  let inLayout = false;
  let rafId = 0;
  let lastW = -1;
  let lastH = -1;

  function setVarIfChanged(name, value) {
    if (element.style.getPropertyValue(name) !== value) {
      element.style.setProperty(name, value);
    }
  }

  function freeSpace(step, edge, shadow) {
    const vp = window.visualViewport;
    const vpLeft = vp ? vp.offsetLeft : 0;
    const vpTop = vp ? vp.offsetTop : 0;
    const vpWidth = vp ? vp.width : window.innerWidth;
    const vpHeight = vp ? vp.height : window.innerHeight;

    let left = vpLeft + edge;
    let right = vpLeft + vpWidth - edge - shadow;
    let top = vpTop + edge;
    let bottom = vpTop + vpHeight - edge - shadow;

    const masthead = document.querySelector('.top');
    if (masthead) {
      const box = masthead.getBoundingClientRect();
      if (box.height > 0) top = Math.max(top, Math.ceil(box.bottom + edge));
    }

    const help = document.getElementById('help');
    if (help && !help.hidden) {
      const box = help.getBoundingClientRect();
      const beforeHelp = Math.floor(box.left - edge - shadow);
      if (box.width > 0 && beforeHelp - left >= minWidth) {
        right = Math.min(right, beforeHelp);
      }
    }

    const simulator = document.getElementById('simulator');
    if (simulator && !simulator.hidden) {
      const box = simulator.getBoundingClientRect();
      const aboveSim = Math.floor(box.top - edge - shadow);
      if (box.height > 0 && aboveSim - top >= 96) bottom = Math.min(bottom, aboveSim);
    }

    if (matchMedia(SMALL_SCREEN).matches) {
      const bar = document.querySelector('.bar');
      if (bar) {
        const box = bar.getBoundingClientRect();
        const aboveBar = Math.floor(box.top - edge - shadow);
        if (box.height > 0 && aboveBar - top >= 96) bottom = Math.min(bottom, aboveBar);
      }
    }

    return {
      left,
      top,
      width: Math.max(step, right - left),
      height: Math.max(88, bottom - top),
    };
  }

  function layout() {
    if (element.hidden || inLayout) return;
    inLayout = true;
    try {
      const styles = getComputedStyle(document.documentElement);
      const step = Math.max(1, pxVar(styles, '--step', 8));
      const edge = pxVar(styles, '--edge', 16);
      const shadow = pxVar(styles, '--shadow', 8);

      const room = freeSpace(step, edge, shadow);
      const rawWidth = Math.min(maxWidth, room.width);
      const width = Math.max(step, Math.floor(rawWidth / step) * step);
      const maxHeight = Math.floor(room.height);

      setVarIfChanged('--win-w', `${width}px`);
      setVarIfChanged('--win-max-h', `${maxHeight}px`);

      onLayout?.({ width, maxHeight, room });

      const height = element.offsetHeight;
      const x = Math.floor(room.left + (room.width - width) / 2);
      const y = Math.max(Math.floor(room.top), Math.floor(room.top + (room.height - height) / 2));

      setVarIfChanged('--win-x', `${x}px`);
      setVarIfChanged('--win-y', `${y}px`);
      lastW = element.offsetWidth;
      lastH = height;
    } finally {
      inLayout = false;
    }
  }

  function scheduleLayout() {
    if (element.hidden || rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      layout();
    });
  }

  const resizeObserver = new ResizeObserver((entries) => {
    if (inLayout) return;
    if (entries.length === 1 && entries[0].target === element
      && element.offsetWidth === lastW && element.offsetHeight === lastH) return;
    scheduleLayout();
  });

  const mutationObserver = new MutationObserver((records) => {
    const isVisibilityChange = records.some((r) => r.attributeName === 'hidden' || r.attributeName === 'class');
    if (isVisibilityChange) layout();
    else scheduleLayout();
  });

  function attach() {
    if (isListening) return;
    isListening = true;
    resizeObserver.observe(element);
    resizeObserver.observe(document.documentElement);
    const help = document.getElementById('help');
    if (help) {
      resizeObserver.observe(help);
      mutationObserver.observe(help, { attributes: true, attributeFilter: ['hidden', 'style', 'class'] });
    }
    const simulator = document.getElementById('simulator');
    if (simulator) {
      mutationObserver.observe(simulator, { attributes: true, attributeFilter: ['hidden', 'class'] });
    }
    mutationObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    mutationObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', scheduleLayout);
    window.visualViewport?.addEventListener('resize', scheduleLayout);
    window.visualViewport?.addEventListener('scroll', scheduleLayout);
  }

  function detach() {
    if (!isListening) return;
    isListening = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    resizeObserver.disconnect();
    mutationObserver.disconnect();
    window.removeEventListener('resize', scheduleLayout);
    window.visualViewport?.removeEventListener('resize', scheduleLayout);
    window.visualViewport?.removeEventListener('scroll', scheduleLayout);
  }

  function open() {
    element.hidden = false;
    attach();
    layout();
  }

  function close() {
    if (element.hidden) return;
    element.hidden = true;
    detach();
  }

  return {
    open,
    close,
    layout,
    scheduleLayout,
    get isOpen() { return !element.hidden; },
  };
}
