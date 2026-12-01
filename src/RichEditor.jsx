import React, {useEffect, useRef, useState} from 'react';
import {MediaDialog, uploadImage} from './AdminMedia';

// Візуальний редактор тексту сторінок і новин: форматування, посилання, фото й галереї.
// Фото можна вставити кнопкою, перетягнути у текст або вставити з буфера обміну.
// Клік по фото відкриває панель: розмір, вирівнювання, підпис, опис, видалення.

const I = {
 undo: <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>,
 redo: <path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"/>,
 bold: <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zm0 7h7a3.5 3.5 0 0 1 0 7H7z"/>,
 italic: <path d="M14 5h-4m4 14h-4m3-14-2 14"/>,
 underline: <path d="M7 4v7a5 5 0 0 0 10 0V4M5 20h14"/>,
 ul: <><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></>,
 ol: <path d="M10 6h10M10 12h10M10 18h10M4 4h1.5v4M4 8h3M4 14.5c0-.8.7-1.5 1.5-1.5S7 13.7 7 14.5 4 17 4 18.5h3"/>,
 quote: <path d="M7 7h4v4c0 3-2 5-4 6m8-10h4v4c0 3-2 5-4 6"/>,
 link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>,
 unlink: <path d="m4 4 16 16M10 14a4 4 0 0 0 5.7 0M14 10a4 4 0 0 0-1.4-1M8.3 11.7l-3 3a4 4 0 0 0 5.7 5.7l1-1m4-8.1 3-3a4 4 0 0 0-5.7-5.7l-1 1"/>,
 image: <><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></>,
 clear: <path d="M6 5h12M12 5l-3 14M4 20l16-16"/>,
 left: <path d="M4 6h16M4 10h9M4 14h16M4 18h9"/>,
 center: <path d="M4 6h16M7.5 10h9M4 14h16M7.5 18h9"/>,
 right: <path d="M4 6h16M11 10h9M4 14h16M11 18h9"/>,
 trash: <path d="M5 7h14M10 7V4h4v3m-7 0 1 13h8l1-13"/>,
};
const Icon = ({name}) => <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{I[name]}</svg>;

const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const figureHtml = (src, {alt = '', caption = ''} = {}) =>
 `<figure class="rte-figure align-center size-large"><img src="${esc(src)}" alt="${esc(alt)}"><figcaption>${esc(caption)}</figcaption></figure><p><br></p>`;
const galleryHtml = srcs =>
 `<div class="rte-gallery" contenteditable="false">${srcs.map(s => `<img src="${esc(s)}" alt="">`).join('')}</div><p><br></p>`;

const SIZES = [['size-small', 'Мале'], ['size-medium', 'Середнє'], ['size-large', 'На всю ширину']];
const ALIGNS = [['align-left', 'left', 'Ліворуч, текст обтікає'], ['align-center', 'center', 'По центру'], ['align-right', 'right', 'Праворуч, текст обтікає']];

export default function RichEditor({value, onChange, editorKey, placeholder = 'Почніть писати текст…'}) {
 const ref = useRef(null), wrap = useRef(null), range = useRef(null);
 const [dialog, setDialog] = useState(false);
 const [picked, setPicked] = useState(null); // вибране фото в тексті
 const [pos, setPos] = useState(null);
 const [state, setState] = useState({});
 const [busy, setBusy] = useState(0);
 const [err, setErr] = useState('');
 const [block, setBlock] = useState('p');

 useEffect(() => { if (ref.current) ref.current.innerHTML = value || ''; setPicked(null); }, [editorKey]);
 const emit = () => onChange(ref.current?.innerHTML || '');

 // Запам'ятовуємо позицію курсора, щоб вставити фото саме туди після закриття вікна.
 useEffect(() => {
  const onSel = () => {
   const sel = document.getSelection();
   if (!sel?.rangeCount || !ref.current?.contains(sel.anchorNode)) return;
   range.current = sel.getRangeAt(0).cloneRange();
   setState({bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'), underline: document.queryCommandState('underline'),
    ul: document.queryCommandState('insertUnorderedList'), ol: document.queryCommandState('insertOrderedList')});
   const b = String(document.queryCommandValue('formatBlock') || 'p').toLowerCase().replace(/[<>]/g, '');
   setBlock(['h2', 'h3', 'blockquote'].includes(b) ? b : 'p');
  };
  document.addEventListener('selectionchange', onSel);
  return () => document.removeEventListener('selectionchange', onSel);
 }, []);

 const restore = () => {
  ref.current?.focus();
  const sel = document.getSelection();
  if (range.current && ref.current?.contains(range.current.startContainer)) { sel.removeAllRanges(); sel.addRange(range.current); }
  else { const r = document.createRange(); r.selectNodeContents(ref.current); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); }
 };
 const run = (cmd, arg = null) => { restore(); document.execCommand(cmd, false, arg); emit(); };
 const insertHtml = html => { restore(); document.execCommand('insertHTML', false, html); emit(); };
 const setFormat = tag => run('formatBlock', tag === 'p' ? 'P' : tag.toUpperCase());

 const addLink = () => {
  const sel = document.getSelection();
  if (!sel || sel.isCollapsed) return setErr('Спершу виділіть слово чи фразу, з якої зробити посилання.');
  const url = window.prompt('Адреса посилання (https://..., /page/..., tel:..., mailto:...):', 'https://');
  if (!url || /^\s*(javascript|data|vbscript):/i.test(url)) return;
  setErr(''); run('createLink', url.trim());
  // Зовнішні посилання відкриваються в новій вкладці.
  if (/^https?:/i.test(url)) for (const a of ref.current.querySelectorAll(`a[href="${CSS.escape(url.trim())}"]`)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
  emit();
 };

 const uploadFiles = async files => {
  const list = [...files].filter(f => f.type.startsWith('image/'));
  if (!list.length) return;
  setErr(''); setBusy(n => n + list.length);
  const urls = [];
  for (const f of list) {
   try { urls.push(await uploadImage(f)); } catch (e) { setErr(e.message); } finally { setBusy(n => n - 1); }
  }
  if (urls.length) insertHtml(urls.length > 1 ? galleryHtml(urls) : figureHtml(urls[0]));
 };
 const onDrop = e => {
  if (!e.dataTransfer?.files?.length) return;
  e.preventDefault();
  const r = document.caretRangeFromPoint?.(e.clientX, e.clientY);
  if (r) range.current = r;
  uploadFiles(e.dataTransfer.files);
 };
 const onPaste = e => {
  const files = [...(e.clipboardData?.files || [])];
  if (files.some(f => f.type.startsWith('image/'))) { e.preventDefault(); uploadFiles(files); return; }
  // Текст з Word/інших сайтів вставляється без чужих стилів.
  const html = e.clipboardData?.getData('text/html');
  if (html) {
   e.preventDefault();
   const doc = new DOMParser().parseFromString(html, 'text/html');
   for (const el of doc.querySelectorAll('script,style,meta,link,o\\:p,xml')) el.remove();
   for (const el of doc.body.querySelectorAll('*')) {
    for (const a of [...el.attributes]) if (!['href', 'src', 'alt'].includes(a.name)) el.removeAttribute(a.name);
    if (['SPAN', 'FONT'].includes(el.tagName)) el.replaceWith(...el.childNodes);
   }
   document.execCommand('insertHTML', false, doc.body.innerHTML);
   emit();
  }
 };

 // ---------- панель вибраного фото
 const box = img => img.closest('figure.rte-figure') || img;
 const place = img => {
  if (!img || !wrap.current) return setPos(null);
  const w = wrap.current.getBoundingClientRect(), r = img.getBoundingClientRect();
  setPos({top: Math.max(r.top - w.top - 48, 52), left: Math.max(8, Math.min(r.left - w.left, w.width - 500))});
 };
 const onClick = e => {
  const img = e.target.closest?.('img');
  if (img && ref.current.contains(img)) { setPicked(img); place(img); }
  else setPicked(null);
 };
 const setClass = (prefix, cls) => {
  const el = box(picked);
  if (el.tagName === 'IMG' && !el.closest('figure')) {
   // Фото без рамки (зі старого сайту) обгортаємо, щоб працювали розмір і вирівнювання.
   const fig = document.createElement('figure');
   fig.className = 'rte-figure align-center size-large';
   el.replaceWith(fig); fig.append(el, document.createElement('figcaption'));
   return setClass(prefix, cls);
  }
  for (const c of [...el.classList]) if (c.startsWith(prefix)) el.classList.remove(c);
  el.classList.add(cls); emit(); place(picked);
 };
 const has = cls => box(picked)?.classList?.contains(cls);
 const inGallery = picked?.closest('.rte-gallery');
 const fig = picked?.closest('figure.rte-figure');
 const editAlt = () => { const v = window.prompt('Опис фото для незрячих і пошукових систем:', picked.alt || ''); if (v != null) { picked.alt = v.trim(); emit(); } };
 const editCaption = () => {
  let c = fig.querySelector('figcaption');
  const v = window.prompt('Підпис під фото (порожньо — без підпису):', c?.textContent || '');
  if (v == null) return;
  if (!c) { c = document.createElement('figcaption'); fig.append(c); }
  c.textContent = v.trim(); emit(); place(picked);
 };
 const removeImg = () => {
  const g = picked.closest('.rte-gallery');
  if (g && g.querySelectorAll('img').length > 1) picked.remove(); else (g || box(picked)).remove();
  setPicked(null); emit();
 };
 useEffect(() => { if (picked && !ref.current?.contains(picked)) setPicked(null); });

 const Btn = ({name, title, onClick: click, active}) => <button type="button" className={active ? 'on' : ''} title={title} aria-label={title} aria-pressed={active ?? undefined} onMouseDown={e => e.preventDefault()} onClick={click}><Icon name={name}/></button>;

 return <div className="rte-wrap" ref={wrap}>
  <div className="rte-toolbar" role="toolbar" aria-label="Форматування тексту">
   <div className="rte-group"><Btn name="undo" title="Скасувати (Ctrl+Z)" onClick={() => run('undo')}/><Btn name="redo" title="Повторити (Ctrl+Shift+Z)" onClick={() => run('redo')}/></div>
   <div className="rte-group"><select aria-label="Стиль абзацу" value={block} onMouseDown={() => { const s = document.getSelection(); if (s?.rangeCount && ref.current.contains(s.anchorNode)) range.current = s.getRangeAt(0).cloneRange(); }} onChange={e => setFormat(e.target.value)}>
    <option value="p">Звичайний текст</option><option value="h2">Заголовок</option><option value="h3">Підзаголовок</option><option value="blockquote">Цитата / важливо</option>
   </select></div>
   <div className="rte-group"><Btn name="bold" title="Жирний (Ctrl+B)" active={state.bold} onClick={() => run('bold')}/><Btn name="italic" title="Курсив (Ctrl+I)" active={state.italic} onClick={() => run('italic')}/><Btn name="underline" title="Підкреслений (Ctrl+U)" active={state.underline} onClick={() => run('underline')}/></div>
   <div className="rte-group"><Btn name="ul" title="Маркований список" active={state.ul} onClick={() => run('insertUnorderedList')}/><Btn name="ol" title="Нумерований список" active={state.ol} onClick={() => run('insertOrderedList')}/></div>
   <div className="rte-group"><Btn name="link" title="Додати посилання" onClick={addLink}/><Btn name="unlink" title="Прибрати посилання" onClick={() => run('unlink')}/></div>
   <div className="rte-group"><button type="button" className="rte-photo" onMouseDown={e => e.preventDefault()} onClick={() => setDialog(true)}><Icon name="image"/>Фото</button></div>
   <div className="rte-group"><Btn name="clear" title="Очистити форматування" onClick={() => run('removeFormat')}/></div>
  </div>
  {(busy > 0 || err) && <div className={'rte-status' + (err ? ' error' : '')}>{busy > 0 ? `Завантаження фото… (${busy})` : err}{err && <button type="button" onClick={() => setErr('')} aria-label="Закрити">×</button>}</div>}
  <div ref={ref} className="rte-editor" contentEditable suppressContentEditableWarning data-placeholder={placeholder}
   onInput={emit} onBlur={emit} onClick={onClick} onDrop={onDrop} onPaste={onPaste} onKeyUp={() => picked && setPicked(null)}/>
  {picked && pos && <div className="rte-imgbar" style={{top: pos.top, left: pos.left}} onMouseDown={e => e.preventDefault()}>
   {!inGallery && <>
    <div className="rte-imgbar-group">{SIZES.map(([c, t]) => <button type="button" key={c} className={has(c) ? 'on' : ''} onClick={() => setClass('size-', c)}>{t}</button>)}</div>
    <div className="rte-imgbar-group">{ALIGNS.map(([c, icon, t]) => <button type="button" key={c} title={t} aria-label={t} className={has(c) ? 'on' : ''} onClick={() => setClass('align-', c)}><Icon name={icon}/></button>)}</div>
    {fig && <button type="button" onClick={editCaption}>Підпис</button>}
   </>}
   <button type="button" onClick={editAlt}>Опис</button>
   <button type="button" className="danger" title="Видалити фото" aria-label="Видалити фото" onClick={removeImg}><Icon name="trash"/></button>
  </div>}
  <div className="rte-foot">Порада: фото можна перетягнути прямо в текст або вставити з буфера (Ctrl+V). Клацніть по фото, щоб змінити розмір чи підпис.</div>
  <MediaDialog open={dialog} onClose={() => setDialog(false)} onInsert={(urls, opts) => insertHtml(urls.length > 1 ? galleryHtml(urls) : figureHtml(urls[0], opts))}/>
 </div>;
}
