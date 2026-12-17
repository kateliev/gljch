// Changes a page that is on the screen into what new code makes of it,
// without loading it again: no white flash, the scroll stays, iframes keep
// their pages and animations keep going. Only the parts that differ change.
//
// It checks itself. The page it ends with must be exactly the page the code
// makes when it is loaded fresh, or it says no, and the page is loaded again
// instead. A mistake in here can cost a flash, never show a wrong page.
// Pages run no scripts, so changing one is the same as loading it.

const LOOK_AHEAD = 3; // nodes typed in, or taken out, at one place

// Says whether the window now shows what the code makes.
export function morph(win, code) {
  const doc = win.document;
  if (doc.readyState === 'loading') return false;
  const fresh = new DOMParser().parseFromString(code, 'text/html');
  // A doctype or none: the browser lays the page out another way. Frames: a
  // frameset is not a body, and is loaded, not changed.
  if (fresh.compatMode !== doc.compatMode || fresh.querySelector('frameset') || doc.querySelector('frameset')) return false;
  try {
    update(doc, doc.documentElement, fresh.documentElement);
  } catch {
    return false;
  }
  return doc.documentElement.outerHTML === fresh.documentElement.outerHTML;
}

function update(doc, old, fresh) {
  if (old.nodeType === Node.ELEMENT_NODE) updateAttributes(old, fresh);
  const wanted = [...fresh.childNodes];
  for (let i = 0; i < wanted.length; i++) {
    const want = wanted[i];
    let have = old.childNodes[i];
    if (have && !isSame(have, want)) {
      // Something was taken out here: what is wanted comes a little later.
      const later = [...old.childNodes].slice(i + 1, i + 1 + LOOK_AHEAD).findIndex((node) => isSame(node, want));
      if (later >= 0) {
        for (let n = 0; n <= later; n++) old.childNodes[i].remove();
        have = old.childNodes[i];
      } else {
        // Or something was put in.
        old.insertBefore(doc.importNode(want, true), have);
        continue;
      }
    }
    if (!have) old.append(doc.importNode(want, true));
    else if (have.nodeType === Node.ELEMENT_NODE) update(doc, have, want);
    else if (have.nodeValue !== want.nodeValue) have.nodeValue = want.nodeValue;
  }
  while (old.childNodes.length > wanted.length) old.lastChild.remove();
}

// The same kind of node: the same tag, and the same id if it has one.
function isSame(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return false;
  return a.nodeType !== Node.ELEMENT_NODE || a.id === b.id;
}

function updateAttributes(old, fresh) {
  for (const { name } of [...old.attributes]) if (!fresh.hasAttribute(name)) old.removeAttribute(name);
  for (const { name, value } of fresh.attributes) if (old.getAttribute(name) !== value) old.setAttribute(name, value);
}
