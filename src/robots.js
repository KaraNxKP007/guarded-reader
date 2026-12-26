// Reads robots.txt, the file where a site says which pages programs may open (RFC 9309).
const OUR_NAME = 'guardedreader';

export function robotsAllows(text, path) {
  const groups = [];
  let group, readingNames = false;
  for (const line of text.split(/\r\n|\r|\n/)) {
    const [, key, value] = line.replace(/#.*/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i) ?? [];
    const word = key?.toLowerCase();
    if (word === 'user-agent') {
      if (!readingNames) groups.push(group = { names: [], rules: [] });
      group.names.push(value.toLowerCase());
      readingNames = true;
    } else if (word === 'allow' || word === 'disallow') {
      readingNames = false;
      if (group && value) group.rules.push({ allow: word === 'allow', pattern: value });
    }
  }
  // Rules written for us win over the rules for everyone ("*").
  const ours = groups.filter((g) => g.names.includes(OUR_NAME));
  const rules = (ours.length ? ours : groups.filter((g) => g.names.includes('*'))).flatMap((g) => g.rules);
  // The longest matching rule decides. If two are equally long, "allow" wins.
  const best = rules.filter((r) => matches(r.pattern, path))
    .sort((a, b) => b.pattern.length - a.pattern.length || b.allow - a.allow)[0];
  return best?.allow ?? true;
}

// In a rule, "*" means any text and a "$" at the end means "the address stops here".
function matches(pattern, path) {
  const toEnd = pattern.endsWith('$');
  const [first, ...rest] = (toEnd ? pattern.slice(0, -1) : pattern).split('*');
  if (!path.startsWith(first)) return false;
  let at = first.length;
  const last = toEnd && rest.length ? rest.pop() : null;
  for (const piece of rest) {
    const found = path.indexOf(piece, at);
    if (found < 0) return false;
    at = found + piece.length;
  }
  if (last !== null) return path.length - last.length >= at && path.endsWith(last);
  return !toEnd || at === path.length;
}
