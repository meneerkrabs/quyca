export function language(query, browser) {
  const choice = query.get('taal');
  if (choice === 'nl' || choice === 'es') return choice;
  return query.has('test') || /^nl(?:-|$)/i.test(browser) ? 'nl' : 'es';
}
