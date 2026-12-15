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
// Whatever is missing is shown in English.

export const languages = [
  { code: 'en', name: 'English' },
  { code: 'bg', name: 'Български' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'ru', name: 'Русский' },
];
