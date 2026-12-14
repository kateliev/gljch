// Offers a file that a program made. Nothing is saved or sent until somebody
// presses a button, so that a program cannot fill a phone with pictures. There
// is only one at a time: the newest.

import { $ } from '../shared/scripts/dom.js';
import { download } from '../shared/scripts/download.js';
import { drawIcons } from '../shared/icons/icons.js';

// texts: content/offer.js
export function createOffer(panel, { texts }) {
  panel.innerHTML = `
    <div class="offer__file" hidden>
      <span class="offer__preview"></span>
      <span class="offer__name"></span>
      <button class="button button--solid" data-share><i data-icon="share"></i><span class="button__label">${texts.share}</span></button>
      <button class="button" data-save><i data-icon="save"></i><span class="button__label">${texts.save}</span></button>
      <button class="button button--icon" data-close title="${texts.close}" aria-label="${texts.close}"><i data-icon="close"></i></button>
    </div>
    <div class="offer__recording" role="status" hidden></div>`;
  drawIcons(panel);
  const row = $('.offer__file', panel);
  const preview = $('.offer__preview', panel);
  const recording = $('.offer__recording', panel);
  let address = null;
  let clipVideo = null;

  function show({ blob, kind, name }) {
    close();
    const file = new File([blob], name, { type: blob.type });
    address = URL.createObjectURL(blob);
    const element = document.createElement(kind === 'clip' ? 'video' : 'img');
    if (kind === 'clip') {
      Object.assign(element, { muted: true, loop: true, autoplay: !document.hidden, playsInline: true });
      clipVideo = element;
    }
    element.src = address;
    preview.replaceChildren(element);
    $('.offer__name', panel).textContent = texts[kind];
    const share = $('[data-share]', panel);
    share.hidden = !navigator.canShare?.({ files: [file] });
    share.onclick = () => navigator.share({ files: [file] }).then(close, () => {}); // not sent: they changed their mind
    $('[data-save]', panel).onclick = () => { download(name, blob); close(); };
    row.hidden = false;
  }

  function close() {
    row.hidden = true;
    if (clipVideo) {
      clipVideo.pause();
      clipVideo.removeAttribute('src');
      clipVideo = null;
    }
    preview.replaceChildren();
    if (address) URL.revokeObjectURL(address);
    address = null;
  }

  document.addEventListener('visibilitychange', () => {
    if (!clipVideo) return;
    if (document.hidden) clipVideo.pause();
    else clipVideo.play().catch(() => {});
  });

  // seconds: how many are left, or null when it is over
  function showRecording(seconds) {
    recording.hidden = seconds === null;
    recording.textContent = seconds === null ? '' : texts.recording(seconds);
  }

  $('[data-close]', panel).onclick = close;
  return { show, showRecording };
}
