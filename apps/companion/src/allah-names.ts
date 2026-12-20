import { ALLAH_NAMES } from '@noor/lifestyle';
import { foldSearch } from '@noor/quran-content';

const compactName = (text: string) =>
  text.replace(/[ʿʾ'\s-]/g, '').replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u');

const index = ALLAH_NAMES.map((name) => ({
  name,
  spelling: compactName(foldSearch(name.transliteration)),
  text: foldSearch([name.arabic, name.translation, name.meaning.en, name.meaning.ar].join(' ')),
}));

export function searchAllahNames(query: string) {
  const folded = foldSearch(query);
  if (!folded) return ALLAH_NAMES;

  const spelling = compactName(folded);
  return index
    .filter((entry) => entry.text.includes(folded) || (spelling.length > 0 && entry.spelling.includes(spelling)))
    .map((entry) => entry.name);
}
