import React, {useEffect, useRef, useState} from 'react';

// Фото в адмінці: стиснення перед завантаженням, бібліотека завантажених фото й вікно вибору.

const MAX_SIDE = 2000;      // довша сторона після стиснення, px
const MAX_BYTES = 2_000_000; // обмеження сервера після стиснення

async function postJson(url, body) {
 const r = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
 const d = await r.json().catch(() => ({}));
 if (!r.ok) throw Error(d.error || 'Не вдалося завантажити фото.');
 return d;
}

const blobToDataUrl = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(Error('Не вдалося прочитати файл.')); r.readAsDataURL(blob); });

/** Зменшує фото з телефона/камери до розумного розміру (JPEG), PNG із прозорістю лишає PNG. */
export async function prepareImage(file) {
 if (!/^image\//.test(file.type) || /heic|heif/i.test(file.type + file.name)) {
  throw Error(`«${file.name}»: формат не підтримується. Збережіть фото як JPEG або PNG.`);
 }
 if (file.size > 40 * 1024 * 1024) throw Error(`«${file.name}»: файл завеликий (понад 40 МБ).`);
 let bitmap;
 try { bitmap = await createImageBitmap(file, {imageOrientation: 'from-image'}); }
 catch { throw Error(`«${file.name}»: не вдалося відкрити зображення.`); }
 const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
 const keepPng = file.type === 'image/png' && file.size < MAX_BYTES && scale === 1;
 if (keepPng || (file.type === 'image/jpeg' && file.size < 600_000 && scale === 1)) return blobToDataUrl(file);
 const canvas = document.createElement('canvas');
 canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
 const ctx = canvas.getContext('2d');
 ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
 ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
 for (const q of [0.85, 0.75, 0.6]) {
  const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', q));
  if (blob && blob.size < MAX_BYTES) return blobToDataUrl(blob);
 }
 throw Error(`«${file.name}»: не вдалося стиснути фото до 2 МБ.`);
}

/** Стискає й завантажує файл, повертає адресу на сайті. */
export async function uploadImage(file) {
 const dataUrl = await prepareImage(file);
 const {url} = await postJson('/api/upload', {dataUrl});
 return url;
}

const imageFiles = list => [...(list || [])].filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name));

/**
 * Вікно вибору фото: вкладка завантаження (перетягнути / обрати файли) і бібліотека.
 * onInsert(urls, {alt, caption, gallery}) — вибрані фото.
 */
export function MediaDialog({open, onClose, onInsert, multiple = true, title = 'Додати фото'}) {
 const [library, setLibrary] = useState([]);
 const [selected, setSelected] = useState([]);
 const [busy, setBusy] = useState(0);
 const [error, setError] = useState('');
 const [alt, setAlt] = useState('');
 const [caption, setCaption] = useState('');
 const [drag, setDrag] = useState(false);
 const [url, setUrl] = useState('');
 const input = useRef(null);
 useEffect(() => {
  if (!open) return;
  setSelected([]); setError(''); setAlt(''); setCaption(''); setUrl('');
  fetch('/api/media').then(r => r.json()).then(d => setLibrary(d.files || [])).catch(() => {});
  const esc = e => e.key === 'Escape' && onClose();
  window.addEventListener('keydown', esc);
  return () => window.removeEventListener('keydown', esc);
 }, [open]);
 if (!open) return null;

 const toggle = src => setSelected(s => (s.includes(src) ? s.filter(x => x !== src) : multiple ? [...s, src] : [src]));
 const upload = async files => {
  const list = imageFiles(files);
  if (!list.length) return setError('Оберіть файли зображень (JPEG, PNG, WebP).');
  setError(''); setBusy(n => n + list.length);
  const done = [], errors = [];
  await Promise.all(list.map(async f => {
   try { done.push(await uploadImage(f)); } catch (e) { errors.push(e.message); } finally { setBusy(n => n - 1); }
  }));
  if (done.length) {
   setLibrary(l => [...done.map(u => ({url: u, time: Date.now()})), ...l]);
   setSelected(s => (multiple ? [...s, ...done] : [done[0]]));
  }
  if (errors.length) setError(errors.join(' '));
 };
 const addUrl = () => {
  const u = url.trim();
  if (!/^https:\/\/\S+$/i.test(u) && !/^\/wp-content\/uploads\/\S+$/.test(u)) return setError('Вставте адресу, що починається з https:// або /wp-content/uploads/.');
  setLibrary(l => [{url: u, time: Date.now()}, ...l]); toggle(u); setUrl(''); setError('');
 };
 const insert = () => { onInsert(selected, {alt: alt.trim(), caption: caption.trim(), gallery: selected.length > 1}); onClose(); };

 return <div className="media-overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
  <div className="media-dialog" role="dialog" aria-modal="true" aria-label={title}>
   <div className="media-head"><h2>{title}</h2><button type="button" className="media-close" onClick={onClose} aria-label="Закрити">×</button></div>
   <div className={'media-drop' + (drag ? ' drag' : '')}
    onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
    onDrop={e => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
    onClick={() => input.current?.click()} role="button" tabIndex={0} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}>
    <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4m0 0-4 4m4-4 4 4"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>
    <strong>{busy ? `Завантаження… залишилось ${busy}` : 'Перетягніть фото сюди або натисніть, щоб обрати'}</strong>
    <span>JPEG, PNG, WebP. Великі фото з телефона автоматично зменшуються.</span>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple={multiple} style={{display:'none'}} onChange={e => { upload(e.target.files); e.target.value = ''; }}/>
   </div>
   <div className="media-url"><input value={url} onChange={e => setUrl(e.target.value)} placeholder="або вставте посилання на фото: https://…" onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addUrl())}/><button type="button" onClick={addUrl}>Додати</button></div>
   {error && <p className="error">{error}</p>}
   <div className="media-label">Бібліотека фото {multiple && <small>— можна вибрати кілька: вони вставляться галереєю</small>}</div>
   <div className="media-grid">
    {library.map(f => {
     const k = selected.indexOf(f.url);
     return <button type="button" key={f.url} className={k >= 0 ? 'chosen' : ''} onClick={() => toggle(f.url)} aria-pressed={k >= 0}>
      <img src={f.url} alt="" loading="lazy"/>{k >= 0 && <b>{multiple ? k + 1 : '✓'}</b>}
     </button>;
    })}
    {!library.length && <p className="media-empty">Тут з’являться завантажені фото.</p>}
   </div>
   {selected.length === 1 && <div className="media-meta">
    <label>Опис фото для незрячих (alt)<input value={alt} onChange={e => setAlt(e.target.value)} placeholder="Наприклад: Лікарі відділення під час обходу"/></label>
    <label>Підпис під фото (необов’язково)<input value={caption} onChange={e => setCaption(e.target.value)}/></label>
   </div>}
   <div className="media-foot">
    <span>{selected.length ? `Вибрано: ${selected.length}` : 'Нічого не вибрано'}</span>
    <button type="button" className="preview-toggle" onClick={onClose}>Скасувати</button>
    <button type="button" className="button" disabled={!selected.length || busy > 0} onClick={insert}>{selected.length > 1 ? `Вставити галерею (${selected.length})` : 'Вставити'}</button>
   </div>
  </div>
 </div>;
}

/** Поле «одне фото» (головне фото сторінки, фото новини): прев’ю, змінити, прибрати. */
export function ImageField({label, value, onChange, hint}) {
 const [open, setOpen] = useState(false);
 return <div className="image-field">
  <span className="image-field-label">{label}</span>
  {value
   ? <div className="image-field-preview"><img src={value} alt=""/><div><button type="button" className="preview-toggle" onClick={() => setOpen(true)}>Змінити фото</button><button type="button" className="delete-button" onClick={() => onChange('')}>Прибрати</button></div></div>
   : <button type="button" className="image-field-empty" onClick={() => setOpen(true)}>+ Додати фото</button>}
  {hint && <small>{hint}</small>}
  <MediaDialog open={open} onClose={() => setOpen(false)} multiple={false} title={label} onInsert={urls => onChange(urls[0])}/>
 </div>;
}
