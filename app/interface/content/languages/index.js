// The languages of the help and the tooltips. Everything else stays in English:
// the words on the buttons, what the status says, and all code, comments too.
//
// English is where everything is written first, in its usual place. A language
// is a folder here, named by its code, with the same things in it:
//
//   guide.html       the whole guide. What is inside <code> stays as it is.
//   help.json        the help's own words, like content/help/help.json
//   reference.json   { groups: { English: …, }, commands: { name: summary, } }
//   examples.json    { "file.js": { title, note }, } (the code stays English)
//   tips.json        { "English tooltip": "translated", }
//
// At runtime, whatever is missing or empty falls back to English. Shipped
// languages are checked by smoke_test.py: every command, example, help key and
// UI tooltip (every title="" outside #help and translate="no") must be there,
// with no stale keys left behind, and every inline code token — calls(),
// { objects }, --properties and ASCII "double-quoted" JS strings — must match
// English (use language quotes like „…“ or « … » when quoting ordinary words).

export const languages = [
  { code: 'en', name: 'English' },
  { code: 'bg', name: 'Български' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'ru', name: 'Русский' },
];
