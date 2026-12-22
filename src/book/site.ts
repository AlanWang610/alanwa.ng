// What every route starts from: the projects, the book set into pages, and the photographs.
import { getCollection, type CollectionEntry } from 'astro:content';
import { impose, type Book } from './book';
import { loadPhotos, type Ctx, type ProjectPage } from './photos';

export type Project = CollectionEntry<'projects'>;
/** A project as the book lists it. One with text of its own has a page of its own. */
export const entry = (p: Project) => ({ slug: p.id, ...p.data, page: !!p.body?.trim() });
let cache: Promise<{ book: Book; projects: Project[]; ctx: Ctx }> | undefined;

export function site() {
  return (cache ??= (async () => {
    const projects = (await getCollection('projects')).sort((a, b) => b.data.year.localeCompare(a.data.year) || a.data.title.localeCompare(b.data.title));
    const book = impose(projects.map(entry));
    return { book, projects, ctx: { photos: await loadPhotos() } };
  })());
}

const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
/** A project's own page: its markdown, with each section heading numbered as the book numbers them. */
export function projectPage(p: Project, index: number): ProjectPage {
  let n = 0;
  const html = (p.rendered?.html ?? '')
    .replace(/<h2[^>]*>(.*?)<\/h2>/g, (_, t) => `<h3 class="msec">${NUM[n++] ?? n}　${t}</h3>`)
    .replace(/<p>/g, '<p class="verse" lang="en">');
  return { no: String(index + 1).padStart(2, '0'), title: p.data.title, sub: [...p.data.tags, p.data.year].join(' ・ '), html };
}
