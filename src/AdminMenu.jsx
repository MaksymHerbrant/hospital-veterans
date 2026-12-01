import React, {useEffect, useMemo, useState} from 'react';
import {getMenu, DEFAULT_MENU, validateMenu, pageSlugFromHref, MENU_LIMITS, linkProblem, slugify, uniqueSlug, normSlug} from './menu.js';

// Керування меню сайту (лише суперадмін) і вибір місця нової сторінки в меню (усі ролі).

const newId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const clone = menu => JSON.parse(JSON.stringify(menu));
const decode = normSlug;
export const pageHref = slug => '/page/' + encodeURIComponent(decode(slug));

/** Де в меню є посилання на сторінку: [{parent, item}] (parent = null для верхнього рівня). */
export function findPageInMenu(menu, slug) {
 const target = decode(slug), out = [];
 for (const item of menu) {
  if (pageSlugFromHref(item.href) === target) out.push({parent: null, item});
  for (const c of item.children || []) if (pageSlugFromHref(c.href) === target) out.push({parent: item, item: c});
 }
 return out;
}

/** Додає пункт на сторінку: place = 'top' або id батьківського пункту. */
export function addPageToMenu(menu, place, {title, slug}) {
 const entry = {id: newId(), title, href: pageHref(slug)};
 if (place.startsWith('link:')) {
  const id = place.slice(5), relink = x => (x.id === id ? {...x, href: pageHref(slug)} : x);
  return menu.map(x => ({...relink(x), ...(x.children ? {children: x.children.map(relink)} : {})}));
 }
 if (place === 'top') return [...menu, entry];
 return menu.map(x => (x.id === place ? {...x, children: [...(x.children || []), entry]} : x));
}

export function removePageFromMenu(menu, slug) {
 const target = decode(slug);
 const keep = x => pageSlugFromHref(x.href) !== target;
 return menu.filter(x => keep(x) || x.children?.length).map(x => (x.children ? {...x, children: x.children.filter(keep)} : x));
}

/** Вибір місця сторінки в меню у формі редагування сторінки. */
export function PageMenuPlacement({data, slug, place, setPlace, menuTitle, setMenuTitle, canRelink}) {
 const menu = getMenu(data);
 const found = slug ? findPageInMenu(menu, slug) : [];
 // Пункти меню, посилання яких нікуди не веде: до них можна прив'язати цю сторінку (змінює наявний пункт — лише суперадмін).
 const broken = canRelink ? menu.flatMap(x => [x, ...(x.children || []).map(c => ({...c, parentTitle: x.title}))])
  .filter(x => linkProblem(x.href, data.pages)?.broken) : [];
 if (found.length) {
  return <div className="menu-placement"><strong>Розташування в меню</strong>
   <p>{found.map(({parent, item}) => (parent ? `${parent.title} → ${item.title}` : `${item.title} (верхній рівень)`)).join('; ')}</p>
   <small>Перейменувати, перемістити чи прибрати пункт можна в розділі «Меню».</small></div>;
 }
 return <div className="menu-placement">
  <label>Показати в меню
   <select value={place} onChange={e => setPlace(e.target.value)}>
    <option value="">Не додавати в меню (сторінка доступна за посиланням)</option>
    {broken.map(x => <option key={x.id} value={'link:' + x.id}>Прив’язати до пункту «{x.parentTitle ? x.parentTitle + ' → ' : ''}{x.title}» (зараз веде на {x.href})</option>)}
    {menu.filter(x => x.children?.length).map(x => <option key={x.id} value={x.id}>Підменю «{x.title}»</option>)}
    {menu.filter(x => !x.children?.length).map(x => <option key={x.id} value={x.id}>Новим підменю під «{x.title}»</option>)}
    <option value="top">Окремим пунктом верхнього рівня</option>
   </select>
  </label>
  {place && !place.startsWith('link:') && <label>Назва пункту в меню<input value={menuTitle} onChange={e => setMenuTitle(e.target.value)} maxLength={MENU_LIMITS.title} placeholder="Як у назві сторінки"/></label>}
  {place === 'top' && <small>Верхній рівень меню вже містить {menu.length} пункт(ів); забагато пунктів не поміщаються в шапку. Краще обрати підменю.</small>}
 </div>;
}

const SPECIAL_LINKS = [['/', 'Головна'], ['/news', 'Новини'], ['/pages', 'Структура госпіталю (перелік)'], ['/likari', 'Пошук лікаря']];

function linkStatus(href, pages) {
 const problem = linkProblem(href, pages);
 if (problem) return {warn: true, broken: problem.broken, text: problem.text};
 const slug = pageSlugFromHref(href);
 const page = slug != null && pages.find(p => decode(p.slug) === slug);
 return page ? {text: page.title} : null;
}

function Row({item, pages, onChange, onUp, onDown, onRemove, extra, onCreatePage}) {
 const status = linkStatus(item.href, pages);
 return <div className="menu-row">
  <input aria-label="Назва пункту" value={item.title} onChange={e => onChange({...item, title: e.target.value})} maxLength={MENU_LIMITS.title} placeholder="Назва пункту"/>
  <div className="menu-href">
   <input aria-label="Посилання" list="menu-links" value={item.href || ''} onChange={e => {
    const href = e.target.value;
    const page = pages.find(p => pageHref(p.slug) === href);
    onChange({...item, href, title: item.title || page?.title || ''});
   }} placeholder="/page/... або https://..."/>
   {status && <small className={status.warn ? 'warn' : ''}>{status.warn ? '⚠ ' : '→ '}{status.text}</small>}
   {(status?.broken || !item.href) && onCreatePage && <button type="button" className="menu-create-page" onClick={onCreatePage}>+ Створити сторінку для цього пункту</button>}
  </div>
  <div className="menu-row-actions">
   {extra}
   <button type="button" onClick={onUp} disabled={!onUp} aria-label="Вище">↑</button>
   <button type="button" onClick={onDown} disabled={!onDown} aria-label="Нижче">↓</button>
   <button type="button" className="remove" onClick={onRemove} aria-label="Видалити пункт">✕</button>
  </div>
 </div>;
}

const move = (list, i, d) => { const a = [...list]; [a[i], a[i + d]] = [a[i + d], a[i]]; return a; };

export function MenuEditor({data, persist, setError, setMessage, onPageCreated}) {
 const saved = useMemo(() => getMenu(data), [data]);
 const [menu, setMenu] = useState(() => clone(saved));
 const [busy, setBusy] = useState(false);
 const [opened, setOpened] = useState(() => new Set());
 useEffect(() => setMenu(clone(saved)), [saved]);
 const dirty = JSON.stringify(menu) !== JSON.stringify(saved);
 const pages = data.pages || [];
 useEffect(() => {
  if (!dirty) return;
  const warn = e => { e.preventDefault(); e.returnValue = ''; };
  window.addEventListener('beforeunload', warn);
  return () => window.removeEventListener('beforeunload', warn);
 }, [dirty]);

 const setTop = (i, item) => setMenu(menu.map((x, k) => (k === i ? item : x)));
 const setChild = (i, j, child) => setTop(i, {...menu[i], children: menu[i].children.map((c, k) => (k === j ? child : c))});
 const removeTop = i => {
  const item = menu[i];
  const n = item.children?.length || 0;
  if (!window.confirm(n ? `Видалити пункт «${item.title}» разом з підменю (${n} пункт.)? Самі сторінки залишаться на сайті.` : `Видалити пункт «${item.title}»?`)) return;
  setMenu(menu.filter((_, k) => k !== i));
 };
 const moveChild = (i, j, targetId) => {
  const child = menu[i].children[j];
  setMenu(menu.map((x, k) => {
   if (k === i) { const children = x.children.filter((_, m) => m !== j); return children.length ? {...x, children} : {...x, children: undefined}; }
   if (x.id === targetId) return {...x, children: [...(x.children || []), child]};
   return x;
  }));
 };
 // Створює чернетку сторінки з назвою пункту, ставить пункту її адресу й зберігає меню разом зі сторінкою.
 const createPage = (i, j) => async () => {
  const item = j == null ? menu[i] : menu[i].children[j];
  if (!item.title.trim()) return setError('Спершу введіть назву пункту меню.');
  const fromHref = slugify(String(item.href || '').replace(/^\/(page\/)?/, '').replace(/\//g, '-'));
  const slug = uniqueSlug(slugify(item.title) || fromHref, pages);
  const page = {id: newId(), slug, title: item.title.trim(), status: 'draft', content: '<p>Текст сторінки</p>'};
  const fixed = {...item, href: pageHref(slug)};
  const next = j == null ? menu.map((x, k) => (k === i ? fixed : x)) : menu.map((x, k) => (k === i ? {...x, children: x.children.map((c, m) => (m === j ? fixed : c))} : x));
  const err = validateMenu(next);
  if (err) return setError(err);
  setError(''); setMessage(''); setBusy(true);
  try { await persist({...data, pages: [...pages, page], menu: next}); onPageCreated?.(page.id); }
  catch (e) { setError(e.message); }
  finally { setBusy(false); }
 };
 const save = async () => {
  setError(''); setMessage('');
  const cleaned = menu.map(x => ({...x, title: x.title.trim(), href: (x.href || '').trim(),
   ...(x.children?.length ? {children: x.children.map(c => ({...c, title: c.title.trim(), href: (c.href || '').trim()}))} : {children: undefined})}));
  const err = validateMenu(cleaned);
  if (err) return setError(err);
  setBusy(true);
  try { await persist({...data, menu: cleaned}); setMessage('Меню збережено. Зміни вже видно на сайті.'); }
  catch (e) { setError(e.message); }
  finally { setBusy(false); }
 };

 return <div className="menu-editor">
  <p>Меню має два рівні: пункти в шапці й підменю, яке випадає під ними. Видалення пункту не видаляє саму сторінку.
   Посилання: оберіть сторінку зі списку (почніть вводити назву або «/page/») чи вставте повну адресу https://.</p>
  <datalist id="menu-links">
   {SPECIAL_LINKS.map(([href, title]) => <option key={href} value={href}>{title}</option>)}
   {pages.map(p => <option key={p.id} value={pageHref(p.slug)}>{p.title}{p.status === 'draft' ? ' (чернетка)' : ''}</option>)}
  </datalist>
  {menu.map((item, i) => <section className="menu-group" key={item.id}>
   <Row item={item} pages={pages} onCreatePage={createPage(i)} onChange={x => setTop(i, x)} onUp={i > 0 ? () => setMenu(move(menu, i, -1)) : null}
    onDown={i < menu.length - 1 ? () => setMenu(move(menu, i, 1)) : null} onRemove={() => removeTop(i)}/>
   {(item.children?.length || 0) > 8 && !opened.has(item.id)
    ? <div className="menu-children"><button type="button" className="menu-add" onClick={() => setOpened(new Set([...opened, item.id]))}>Показати підменю ({item.children.length} пункт.)</button></div>
    : <div className="menu-children">
    {(item.children || []).map((c, j) => <Row key={c.id} item={c} pages={pages} onCreatePage={createPage(i, j)} onChange={x => setChild(i, j, x)}
     onUp={j > 0 ? () => setTop(i, {...item, children: move(item.children, j, -1)}) : null}
     onDown={j < item.children.length - 1 ? () => setTop(i, {...item, children: move(item.children, j, 1)}) : null}
     onRemove={() => { const children = item.children.filter((_, k) => k !== j); setTop(i, {...item, children: children.length ? children : undefined}); }}
     extra={menu.length > 1 && <select aria-label="Перемістити в інше підменю" value="" onChange={e => e.target.value && moveChild(i, j, e.target.value)}>
      <option value="">Перемістити…</option>
      {menu.filter(x => x.id !== item.id).map(x => <option key={x.id} value={x.id}>до «{x.title}»</option>)}
     </select>}/>)}
    <button type="button" className="menu-add" onClick={() => setTop(i, {...item, children: [...(item.children || []), {id: newId(), title: '', href: ''}]})}>+ Пункт підменю</button>
   </div>}
  </section>)}
  <button type="button" className="menu-add top" disabled={menu.length >= MENU_LIMITS.top} onClick={() => setMenu([...menu, {id: newId(), title: '', href: ''}])}>+ Пункт верхнього рівня</button>
  <div className="editor-actions menu-actions">
   <button type="button" className="button" disabled={!dirty || busy} onClick={save}>{busy ? 'Збереження…' : 'Зберегти меню'}</button>
   {dirty && <button type="button" className="preview-toggle" onClick={() => setMenu(clone(saved))}>Скасувати зміни</button>}
   <button type="button" className="delete-button" onClick={() => { if (window.confirm('Замінити меню стандартним (як на старому сайті)? Додані вами пункти зникнуть з меню, але сторінки залишаться. Зміни набудуть сили після «Зберегти меню».')) setMenu(clone(DEFAULT_MENU)); }}>Відновити стандартне меню</button>
  </div>
 </div>;
}
