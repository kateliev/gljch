// gljch's own reference, where the commands a learner's programs have used
// light up. It grows with them, and the rest is there all along.

export function knowing(reference, progress) {
  let section = null;

  const light = () => {
    for (const row of section.querySelectorAll('.reference__row[data-name]')) row.toggleAttribute('data-known', progress.knows(row.dataset.name));
  };

  return {
    ...reference,
    mount(where, { actions }) {
      section = where;
      light();
      actions.on('trace', ({ calls }) => { if (progress.know(Object.keys(calls))) light(); });
    },
    render(content, help) {
      const html = reference.render(content, help);
      return html.replace(/data-name="([^"]+)"/g, (whole, name) => (progress.knows(name) ? `${whole} data-known` : whole));
    },
  };
}
