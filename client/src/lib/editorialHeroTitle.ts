/**
 * Formatação visual do título no banner de artigos editoriais.
 *
 * O título original nunca é alterado. As linhas são apenas uma representação
 * da prévia, calculada contra uma referência de largura aproximada e limitada
 * a três linhas para proteger a área central escura do banner.
 */

export const EDITORIAL_HERO_TITLE_TARGET_UNITS = 14;
export const EDITORIAL_HERO_TITLE_MAX_LINES = 3;
const EDITORIAL_HERO_TITLE_SAFE_UNITS = EDITORIAL_HERO_TITLE_TARGET_UNITS * EDITORIAL_HERO_TITLE_MAX_LINES;
const EDITORIAL_HERO_TITLE_MAX_READABLE_LINE_UNITS = 18;

interface TitleToken {
  text: string;
  units: number;
  spaceBefore: boolean;
}

export interface EditorialHeroTitleLayout {
  lines: string[];
  lineUnits: number[];
  totalUnits: number;
  needsShortTitle: boolean;
}

/** Mede caracteres de forma aproximada, dando mais peso às formas largas. */
export const editorialHeroTitleUnits = (value: string): number => Array.from(value).reduce((total, character) => {
  if (/\s/.test(character)) return total + 0.35;
  if ('ilIjtfr'.includes(character)) return total + 0.48;
  if ('mwMW@%&'.includes(character)) return total + 1.28;
  if (/[A-ZÁÉÍÓÚÃÕÂÊÔÇ]/.test(character)) return total + 1.05;
  return total + 0.9;
}, 0);

const splitContinuousWord = (word: string): string[] => {
  const wordUnits = editorialHeroTitleUnits(word);
  if (wordUnits <= EDITORIAL_HERO_TITLE_TARGET_UNITS * 1.15) return [word];

  const chunkCount = Math.min(EDITORIAL_HERO_TITLE_MAX_LINES, Math.ceil(wordUnits / EDITORIAL_HERO_TITLE_TARGET_UNITS));
  const targetChunkUnits = wordUnits / chunkCount;
  const chunks: string[] = [];
  let chunk = '';
  let units = 0;
  for (const character of Array.from(word)) {
    const characterUnits = editorialHeroTitleUnits(character);
    if (chunk && units + characterUnits > targetChunkUnits && chunks.length < chunkCount - 1) {
      chunks.push(chunk);
      chunk = '';
      units = 0;
    }
    chunk += character;
    units += characterUnits;
  }
  if (chunk) chunks.push(chunk);
  return chunks;
};

const tokenizeTitle = (title: string): TitleToken[] => {
  const words = title.trim().split(/\s+/).filter(Boolean);
  return words.flatMap((word, wordIndex) => splitContinuousWord(word).map((text, chunkIndex) => ({
    text,
    units: editorialHeroTitleUnits(text),
    spaceBefore: wordIndex > 0 && chunkIndex === 0,
  })));
};

const lineMetrics = (tokens: TitleToken[], start: number, end: number): { text: string; units: number } => {
  let text = '';
  let units = 0;
  for (let index = start; index < end; index += 1) {
    const token = tokens[index];
    const hasSpace = index > start && token.spaceBefore;
    if (hasSpace) {
      text += ' ';
      units += 0.35;
    }
    text += token.text;
    units += token.units;
  }
  return { text, units };
};

const choosePartition = (tokens: TitleToken[], lineCount: number, totalUnits: number): { lines: string[]; lineUnits: number[]; cost: number } | null => {
  const target = totalUnits / lineCount;
  let best: { lines: string[]; lineUnits: number[]; cost: number } | null = null;

  const visit = (start: number, remainingLines: number, lines: string[], units: number[]): void => {
    const remainingTokens = tokens.length - start;
    if (remainingLines === 1) {
      if (remainingTokens < 1) return;
      const last = lineMetrics(tokens, start, tokens.length);
      const nextUnits = [...units, last.units];
      const range = Math.max(...nextUnits) - Math.min(...nextUnits);
      const cost = nextUnits.reduce((sum, value) => sum + (value - target) ** 2, 0)
        + range ** 2 * 1.5
        + Math.max(0, Math.max(...nextUnits) - EDITORIAL_HERO_TITLE_MAX_READABLE_LINE_UNITS) ** 2 * 2;
      const candidate = { lines: [...lines, last.text], lineUnits: nextUnits, cost };
      if (!best || candidate.cost < best.cost) best = candidate;
      return;
    }

    const latestEnd = tokens.length - (remainingLines - 1);
    for (let end = start + 1; end <= latestEnd; end += 1) {
      const line = lineMetrics(tokens, start, end);
      visit(end, remainingLines - 1, [...lines, line.text], [...units, line.units]);
    }
  };

  visit(0, lineCount, [], []);
  return best;
};

export const formatEditorialHeroTitle = (title: string): EditorialHeroTitleLayout => {
  const normalizedTitle = title.trim().replace(/\s+/g, ' ');
  if (!normalizedTitle) return { lines: [], lineUnits: [], totalUnits: 0, needsShortTitle: false };

  const tokens = tokenizeTitle(normalizedTitle);
  const totalUnits = tokens.reduce((sum, token, index) => sum + token.units + (index > 0 && token.spaceBefore ? 0.35 : 0), 0);
  const preferredLineCount = Math.min(
    EDITORIAL_HERO_TITLE_MAX_LINES,
    Math.max(1, Math.ceil(totalUnits / EDITORIAL_HERO_TITLE_TARGET_UNITS)),
  );

  const selected = choosePartition(tokens, Math.min(preferredLineCount, tokens.length), totalUnits)
    ?? { lines: [normalizedTitle], lineUnits: [totalUnits], cost: 0 };
  const maxLineUnits = Math.max(...selected.lineUnits);

  return {
    lines: selected.lines,
    lineUnits: selected.lineUnits,
    totalUnits,
    needsShortTitle: totalUnits > EDITORIAL_HERO_TITLE_SAFE_UNITS || maxLineUnits > EDITORIAL_HERO_TITLE_MAX_READABLE_LINE_UNITS,
  };
};
