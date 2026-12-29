// A step with no code, for the basics (content/basics/): colours on top of each
// other. Shapes on a small screen, drawn in order, each blended with what is under
// it the way gljch's blend() does it: the page's CSS mix-blend-mode follows the
// same rules as the canvas (add is the canvas's "lighter", CSS's plus-lighter).
// It passes itself, by its goal:
//   lamps  every shape is a lamp to switch on; it passes when they all are
//   modes  buttons switch the blend mode; it passes when each has been tried,
//          and says under the picture what the mode does (texts.modes)
//   choices  a question about the picture, with answer; with hidden: true the
//          shapes are only outlines until a choice is picked, then shown as they are
//
// Its lesson.json fields:
//   mix  shapes: [{ circle: [x, y, r] or rect: [x, y, w, h], color, alpha }],
//        names: the lamps' names, which a language translates,
//        paper (the screen's colour, "#000"), mode ("normal"), and one of:
//        lamps: true · modes: ["normal", "add", …] · choices, answer, hidden

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';
import { choiceButtons } from './choices.js';

const W = 400;
const H = 240;
const CSS = { normal: 'normal', add: 'plus-lighter' }; // the rest have the same name

function picture(step, { mode, on, isHidden }) {
  const shapes = step.shapes.map((shape, i) => {
    if (step.lamps && !on.includes(i)) return '';
    const look = isHidden
      ? 'fill="none" stroke="#888" stroke-width="2" stroke-dasharray="6 5"'
      : `fill="${escapeHtml(shape.color)}"${shape.alpha !== undefined ? ` fill-opacity="${shape.alpha}"` : ''} style="mix-blend-mode: ${CSS[mode] ?? mode}"`;
    if (shape.rect) {
      const [x, y, w, h] = shape.rect;
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${look}/>`;
    }
    const [x, y, r] = shape.circle;
    return `<circle cx="${x}" cy="${y}" r="${r}" ${look}/>`;
  }).join('');
  return `<svg class="board board--mix" viewBox="0 0 ${W} ${H}" role="img" translate="no">
    <g style="isolation: isolate"><rect class="board__screen" width="${W}" height="${H}" style="fill: ${escapeHtml(step.paper ?? '#000')}"/>${shapes}</g></svg>`;
  // The screen is in the group, so each shape blends with it too, as on the canvas.
}

export const mix = {
  selfCheck: true,
  render({ step, state, texts, seed }) {
    state.mode ??= step.mode ?? 'normal';
    state.on ??= [];
    state.tried ??= [state.mode];
    const isHidden = step.hidden && state.choice === undefined;
    const says = step.modes ? `  ·  ${escapeHtml(texts.modes[state.mode] ?? '')}` : '';
    const isPlain = step.lamps || (!step.modes && state.mode === 'normal'); // no blend() to show
    const code = isPlain ? '' : `<p class="learn__ask"><code translate="no">blend("${escapeHtml(state.mode)}")</code>${says}</p>`;
    let controls = '';
    if (step.lamps) {
      controls = `<div class="learn__switches">${step.shapes.map((shape, i) => `<button class="button learn__switch${state.on.includes(i) ? ' is-on' : ''}" data-lamp="${i}">${escapeHtml(step.names?.[i] ?? shape.color)}</button>`).join('')}</div>`;
    } else if (step.modes) {
      controls = `<div class="learn__switches learn__modes">${step.modes.map((mode) => `<button class="button learn__switch${state.mode === mode ? ' is-on' : ''}" data-mode="${mode}" translate="no">${escapeHtml(mode)}</button>`).join('')}</div>`;
    } else if (step.choices) {
      controls = `<p class="learn__note">${escapeHtml(texts.pickPlace)}</p><div class="learn__choices">${choiceButtons({ step, state, seed })}</div>`;
    }
    return `${step.listing ? `<div class="listing learn__listing" translate="no"><pre>${escapeHtml(step.listing)}</pre></div>` : ''}
      ${picture(step, { mode: state.mode, on: state.on, isHidden })}${code}${controls}`;
  },
  status({ step, state, texts }) {
    if (step.lamps) return texts.mixLamps;
    if (step.modes) {
      const left = step.modes.filter((mode) => !state.tried.includes(mode)).length;
      return left ? texts.mixModesLeft.replace('{n}', left) : '';
    }
    if (state.choice !== undefined && state.choice !== step.answer) return texts.askWrong;
    return '';
  },
  click(button, s) {
    const { step, state } = s;
    let isDone = false;
    if (button.dataset.lamp !== undefined) {
      const i = Number(button.dataset.lamp);
      state.on = state.on.includes(i) ? state.on.filter((one) => one !== i) : [...state.on, i];
      isDone = state.on.length === step.shapes.length;
    } else if (button.dataset.mode) {
      state.mode = button.dataset.mode;
      if (!state.tried.includes(state.mode)) state.tried.push(state.mode);
      isDone = step.modes.every((mode) => state.tried.includes(mode));
    } else if (button.dataset.choice) {
      state.choice = Number(button.dataset.choice);
      isDone = state.choice === step.answer;
    } else return false;
    if (isDone && !s.isPassed) s.pass();
    else s.refresh();
    return true;
  },
};
