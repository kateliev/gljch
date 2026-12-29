// A step with no code, for the basics (content/basics/): a point to drag round
// a circle, and its shadow. Seen from the side, the point only goes down and up:
// that is Math.sin, from -1 at the top to 1 at the bottom (down is more, as y
// is). Seen from below, it only goes left and right: Math.cos. The angle is the
// colour wheel's, 0 at the right and clockwise round to 360 (wheel.js).
//
// It passes itself when the point is at the step's `to`.
// lesson.json fields: from, to, show: "sin" | "cos" | "both"

const R = 110; // the circle, in the board's own units
const SIN_X = 160; // the line at the side, for the shadow of sin
const COS_Y = 150; // the line under it, for the shadow of cos
const SNAP = 15;

const round = (angle) => ((angle % 360) + 360) % 360;
const sinOf = (angle) => Math.sin((angle * Math.PI) / 180);
const cosOf = (angle) => Math.cos((angle * Math.PI) / 180);
const say = (n) => (Math.abs(n) < 0.005 ? '0' : n.toFixed(2)); // not -0.00

function orbitOf(angle, show, radians = false) {
  const [x, y] = [cosOf(angle) * R, sinOf(angle) * R];
  const hasSin = show !== 'cos';
  const hasCos = show !== 'sin';
  const sweep = angle === 0 ? '' : `<path class="board__sweep" d="M${R} 0A${R} ${R} 0 ${angle > 180 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}"/>`;
  const labels = radians ? ['0', 'π/2', 'π', '3π/2'] : ['0°', '90°', '180°', '270°'];
  const inset = radians ? 26 : 24;
  const marks = [0, 90, 180, 270].map((at, i) => `<text class="board__orbit-mark" x="${(cosOf(at) * (R - inset)).toFixed(1)}" y="${(sinOf(at) * (R - inset) + 5).toFixed(1)}">${labels[i]}</text>`).join('');
  const side = hasSin ? `<path class="board__axis" d="M${SIN_X} ${-R}V${R}"/>
    <text class="board__orbit-end" x="${SIN_X + 12}" y="${-R + 5}">-1</text><text class="board__orbit-end" x="${SIN_X + 12}" y="${R + 5}">1</text>
    <path class="board__shade" d="M${x.toFixed(2)} ${y.toFixed(2)}H${SIN_X}"/><circle class="board__shadow" cx="${SIN_X}" cy="${y.toFixed(2)}" r="9"/>` : '';
  const under = hasCos ? `<path class="board__axis" d="M${-R} ${COS_Y}H${R}"/>
    <text class="board__orbit-end" x="${-R}" y="${COS_Y + 24}">-1</text><text class="board__orbit-end" x="${R}" y="${COS_Y + 24}">1</text>
    <path class="board__shade" d="M${x.toFixed(2)} ${y.toFixed(2)}V${COS_Y}"/><circle class="board__shadow" cx="${x.toFixed(2)}" cy="${COS_Y}" r="9"/>` : '';
  const rad = ((angle * Math.PI) / 180).toFixed(2);
  const readout = [radians ? `<tspan>${angle}° · ${rad}</tspan>` : `<tspan>${angle}°</tspan>`];
  if (hasSin) readout.push(`<tspan>sin ${say(sinOf(angle))}</tspan>`);
  if (hasCos) readout.push(`<tspan>cos ${say(cosOf(angle))}</tspan>`);
  const gap = radians && hasSin && hasCos ? '  ' : '   ';
  return `<svg class="board board--orbit" viewBox="-155 -140 385 330" role="img" translate="no">
    <circle class="board__orbit" r="${R}"/>${sweep}${marks}
    <path class="board__radius" d="M0 0L${x.toFixed(2)} ${y.toFixed(2)}"/>
    ${side}${under}
    <circle class="board__handle" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="13"/>
    <text class="board__orbit-readout" x="-150" y="182">${readout.join(`<tspan>${gap}</tspan>`)}</text>
  </svg>`;
}

export const orbit = {
  selfCheck: true,
  render({ step, state }) {
    state.angle ??= step.from ?? 0;
    return orbitOf(state.angle, step.show ?? 'both', Boolean(step.radians));
  },
  status: ({ texts }) => texts.orbitHelp,
  pointer(event, s) {
    const svg = event.target.closest('svg.board--orbit');
    if (!svg || event.button > 0) return false;
    event.preventDefault();
    const { step, state } = s;
    const area = svg.parentElement; // it catches the pointer: the circle itself is drawn again on every move
    const move = (moved) => {
      const board = area.querySelector('svg.board--orbit');
      const point = new DOMPoint(moved.clientX, moved.clientY).matrixTransform(board.getScreenCTM().inverse());
      const angle = round(Math.round((Math.atan2(point.y, point.x) * 180) / Math.PI / SNAP) * SNAP);
      if (angle === state.angle) return;
      state.angle = angle;
      board.outerHTML = orbitOf(angle, step.show ?? 'both', Boolean(step.radians));
    };
    const end = () => {
      area.removeEventListener('pointermove', move);
      area.removeEventListener('pointerup', end);
      area.removeEventListener('pointercancel', end);
      if (state.angle === round(step.to) && !s.isPassed) s.pass();
    };
    area.setPointerCapture(event.pointerId);
    area.addEventListener('pointermove', move);
    area.addEventListener('pointerup', end);
    area.addEventListener('pointercancel', end);
    move(event);
    return true;
  },
};
