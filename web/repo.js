// The owner and name in a GitHub link or in "owner/name".
export function parseRepo(text) {
  const [, owner, name] = text.trim().match(/^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([a-z\d](?:[a-z\d-]{0,38}))\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i) ?? [];
  return name && !/^\.+$/.test(name) ? { owner, name } : undefined;
}

// The names at the top of a public repo and its languages, or an error that says what to do.
export async function lookInside({ owner, name }) {
  const ask = what => fetch(`https://api.github.com/repos/${owner}/${name}/${what}`);
  const speaks = ask('languages').then(a => (a.ok ? a.json() : {}), () => ({})); // the names alone will do
  let answer;
  try { answer = await ask('contents/'); } catch { throw new Error('Could not reach GitHub. Check your connection and try again.'); }
  if (answer.status === 404) throw new Error(`No public repo at ${owner}/${name}. Check the spelling.`);
  if ([403, 429].includes(answer.status)) throw new Error('GitHub allows only so many lookups an hour. Try again later.');
  if (!answer.ok) throw new Error(`GitHub had a problem (${answer.status}). Try again in a minute.`);
  return { names: (await answer.json()).map(file => file.name), languages: await speaks };
}
