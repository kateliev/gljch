// Before the landing page, gljch itself was at the top of the site, and links
// to programs from then still come here: a program after the # (or anything
// after the ?) goes on to play-js/, as it always did. Only the bare address
// stays and sees the landing page. Runs before anything is drawn.

if (location.search || location.hash.length > 1) location.replace(`play-js/${location.search}${location.hash}`);
