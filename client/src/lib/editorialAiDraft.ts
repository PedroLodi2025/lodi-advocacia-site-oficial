import type { EditorialArticleDraft } from './editorialTypes';

export function undoEditorialGeneration(
  current: EditorialArticleDraft,
  before: EditorialArticleDraft,
  generated: EditorialArticleDraft,
): EditorialArticleDraft {
  const restore = <T,>(value: T, old: T, proposed: T): T => value === proposed ? old : value;
  const sameFaq = (a: EditorialArticleDraft['faq'], b: EditorialArticleDraft['faq']) =>
    a.length === b.length && a.every((item, index) => item.question === b[index].question && item.answer === b[index].answer);
  let faq = current.faq;
  if (!sameFaq(before.faq, generated.faq)) {
    if (sameFaq(current.faq, generated.faq)) faq = before.faq;
    else if (before.faq.length === generated.faq.length && current.faq.length === generated.faq.length) {
      faq = current.faq.map((item, index) => ({
        question: restore(item.question, before.faq[index].question, generated.faq[index].question),
        answer: restore(item.answer, before.faq[index].answer, generated.faq[index].answer),
      }));
    }
  }
  return {
    ...current,
    title: restore(current.title, before.title, generated.title),
    summary: restore(current.summary, before.summary, generated.summary),
    slug: restore(current.slug, before.slug, generated.slug),
    seo: {
      ...current.seo,
      title: restore(current.seo.title, before.seo.title, generated.seo.title),
      description: restore(current.seo.description, before.seo.description, generated.seo.description),
      canonical_path: restore(current.seo.canonical_path, before.seo.canonical_path, generated.seo.canonical_path),
    },
    blocks: current.blocks.map((block, index) => ({
      ...block,
      subtitle: restore(block.subtitle, before.blocks[index].subtitle, generated.blocks[index].subtitle),
      text: restore(block.text, before.blocks[index].text, generated.blocks[index].text),
    })) as EditorialArticleDraft['blocks'],
    faq,
  };
}
