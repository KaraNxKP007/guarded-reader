// [4] Output check: cleans the page text before the AI sees it.
export const MAX_CHARACTERS = 20_000;

const email = /[\p{L}\p{N}._%+'-]+(?:@|%40)[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/giu;
const secretInLink = /([?&#;][^=&#\s"]*(?:token|secret|session|sid|auth|password|passwd|key|code|signature|sig)[^=&#\s"]*=)[^&#\s"]+/gi;

export const hideSecrets = (text) => text.replace(email, '[email hidden]').replace(secretInLink, '$1[hidden]');

// Hide first, then cut. The other way round could leave half an email address.
export function cleanPage(text) {
  const clean = hideSecrets(text);
  return { text: clean.slice(0, MAX_CHARACTERS).toWellFormed(), wasCut: clean.length > MAX_CHARACTERS, fullLength: clean.length };
}
