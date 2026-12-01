// Меню сайту й нові сторінки: спільний код для браузера (шапка, адмінка) і сервера (перевірка перед збереженням).
// Меню має два рівні: пункти верхнього рівня й підменю. Глибше вкладення шапка не показує, тому й не дозволяється.

import {departments} from './departments.js';

export const MENU_LIMITS = {top: 12, children: 60, title: 80, href: 300};
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Стандартне меню (як на оригінальному сайті). Використовується, доки меню не змінено в адмінці.
export const DEFAULT_MENU = [
 {id: 'home', title: 'Головна', href: '/'},
 {id: 'news', title: 'Новини', href: '/news'},
 {id: 'structure', title: 'Структура госпіталю', href: '/pages', children: [
  {id: 'structure-all', title: 'Усі підрозділи', href: '/pages'},
  ...departments.map(([title, slug]) => ({id: 'dep-' + slug, title, href: '/page/' + encodeURIComponent(slug)})),
 ]},
 {id: 'paid', title: 'Платні послуги', href: '/page/platni-poslugy', children: [
  {id: 'paid-hospital', title: 'Госпіталь', href: '/page/platni-poslugy'},
  {id: 'paid-cardio', title: 'Кардіоцентр', href: '/page/platni-poslugy-kardioczentr'},
 ]},
 {id: 'public', title: 'Публічна інформація', href: '/page/publichna-informacziya'},
 {id: 'coop', title: 'Співпраця', href: '/page/programa-interreg-next-polshha-ukrayina-2021-2027'},
 {id: 'contacts', title: 'Контакти', href: '/page/kontakty'},
];

export const getMenu = data => (Array.isArray(data?.menu) && data.menu.length ? data.menu : DEFAULT_MENU);

// Транслітерація за постановою КМУ № 55 (2010), спрощено для адрес сторінок.
const TR = {а:'a',б:'b',в:'v',г:'h',ґ:'g',д:'d',е:'e',є:'ie',ж:'zh',з:'z',и:'y',і:'i',ї:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ь:'',ю:'iu',я:'ia',ы:'y',э:'e',ё:'io',ъ:''};
export function slugify(text) {
 return String(text || '').toLowerCase().replace(/[’'ʼ`]/g, '')
  .split('').map(ch => TR[ch] ?? ch).join('')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
}

/** Дозволені посилання: внутрішні шляхи (/page/...) або повні https:// адреси. */
export function safeHref(href) {
 const h = String(href ?? '').trim();
 if (!h) return true; // пункт без посилання лише відкриває підменю
 if (h.length > MENU_LIMITS.href) return false;
 if (/^\/(?!\/)[^\s<>"]*$/.test(h)) return true;
 if (/^https:\/\/[^\s<>"]+$/i.test(h)) { try { new URL(h); return true; } catch { return false; } }
 if (/^(tel|mailto):[^\s<>"]+$/i.test(h)) return true;
 return false;
}

/** Перевіряє меню й повертає текст першої помилки або порожній рядок. */
export function validateMenu(menu) {
 if (!Array.isArray(menu)) return 'Меню має бути списком пунктів.';
 if (menu.length > MENU_LIMITS.top) return `У верхньому рівні меню може бути не більше ${MENU_LIMITS.top} пунктів.`;
 const ids = new Set();
 const check = (item, where) => {
  if (!item || typeof item !== 'object') return `Некоректний пункт ${where}.`;
  const title = typeof item.title === 'string' ? item.title.trim() : '';
  if (!title) return `Пункт ${where} не має назви.`;
  if (title.length > MENU_LIMITS.title) return `Назва «${title.slice(0, 30)}…» задовга (максимум ${MENU_LIMITS.title} символів).`;
  if (typeof item.id !== 'string' || !item.id || ids.has(item.id)) return `Пункт «${title}» має некоректний або повторюваний ідентифікатор.`;
  ids.add(item.id);
  if (!safeHref(item.href)) return `Пункт «${title}»: дозволені лише посилання виду /page/..., https://..., tel: або mailto:.`;
  return '';
 };
 for (const [i, item] of menu.entries()) {
  const err = check(item, `верхнього рівня № ${i + 1}`);
  if (err) return err;
  if (item.children != null) {
   if (!Array.isArray(item.children)) return `Підменю пункту «${item.title}» має бути списком.`;
   if (item.children.length > MENU_LIMITS.children) return `У підменю «${item.title}» може бути не більше ${MENU_LIMITS.children} пунктів.`;
   for (const [j, child] of item.children.entries()) {
    const e = check(child, `№ ${j + 1} у підменю «${item.title}»`);
    if (e) return e;
    if (child.children?.length) return `Підменю може мати лише один рівень вкладення («${child.title}»).`;
   }
  }
  if (!String(item.href || '').trim() && !item.children?.length) return `Пункт «${item.title}» не має ні посилання, ні підменю.`;
 }
 return '';
}

/** Лишає в меню тільки дозволені поля (зайві дані з браузера не потрапляють у базу). */
export function cleanMenu(menu) {
 const one = x => ({id: String(x.id), title: String(x.title).trim(), href: String(x.href || '').trim()});
 return menu.map(x => ({...one(x), ...(x.children?.length ? {children: x.children.map(one)} : {})}));
}

/** Чи складається зміна лише з додавання нових пунктів (так можна редактору; решта — тільки суперадміну). */
export function onlyAdditions(oldMenu, newMenu) {
 const oldIds = new Set();
 for (const x of oldMenu) { oldIds.add(x.id); for (const c of x.children || []) oldIds.add(c.id); }
 const strip = list => list.filter(x => oldIds.has(x.id))
  .map(x => ({id: x.id, title: x.title, href: x.href || '', children: strip(x.children || [])}));
 const norm = list => list.map(x => ({id: x.id, title: x.title, href: x.href || '', children: norm(x.children || [])}));
 return JSON.stringify(strip(newMenu)) === JSON.stringify(norm(oldMenu));
}

/** Шлях сторінки з посилання меню (/page/slug → slug), щоб знаходити пункти, що ведуть на неї. */
export function pageSlugFromHref(href) {
 const m = String(href || '').match(/^\/page\/([^?#]+)/);
 return m ? normSlug(m[1]) : null;
}

/** Адреса сторінки без %-кодування (деякі імпортовані адреси закодовані двічі). */
export function normSlug(slug) {
 let s = String(slug ?? '');
 for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(s); i++) { try { s = decodeURIComponent(s); } catch { break; } }
 return s;
}

// Внутрішні адреси, які сайт уміє показувати (усе інше відкриває головну сторінку).
const ROUTES = [/^\/$/, /^\/(news|pages|likari|material)\/?$/, /^\/(news|page|project|team-members|team-group)\/[^/]+\/?$/];
/** Стан посилання пункту меню: null — усе гаразд/порожнє, {broken|draft, text} — проблема. */
export function linkProblem(href, pages = []) {
 const h = String(href || '').trim().split(/[?#]/)[0];
 if (!h || !h.startsWith('/')) return null;
 if (!ROUTES.some(r => r.test(h))) return {broken: true, text: 'За цим посиланням нічого немає: сторінки сайту мають адреси /page/...'};
 const slug = pageSlugFromHref(h);
 if (slug == null) return null;
 const page = pages.find(p => normSlug(p.slug) === slug);
 if (!page) return {broken: true, text: 'Сторінку не знайдено'};
 if (page.status === 'draft') return {draft: true, text: 'Чернетка: відвідувачі цього пункту не побачать'};
 return null;
}

/** Вільна адреса для нової сторінки: base, base-2, base-3… */
export function uniqueSlug(base, pages = []) {
 const taken = new Set(pages.map(p => normSlug(p.slug)));
 const root = base || 'storinka';
 let slug = root, n = 2;
 while (taken.has(slug)) slug = `${root}-${n++}`;
 return slug;
}
