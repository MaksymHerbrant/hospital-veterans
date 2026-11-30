import React,{useState} from 'react';

// Рендер структурованих блоків сторінок (імпортовані зі старого сайту: рядки з колонками, лічильники,
// слайдер фото, акордеони, вкладки, колектив відділення тощо). Тексти блоків редагуються в адмінпанелі.

const plain=h=>String(h||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const stroke={fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round'};
function CounterIcon({name}){
 const paths={
  bed:<><path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="10.5" r="2"/></>,
  users:<><circle cx="9" cy="8" r="3.2"/><path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1"/><circle cx="17" cy="9" r="2.4"/><path d="M17 14a4 4 0 0 1 4 4v1"/></>,
  user:<><circle cx="12" cy="8" r="3.6"/><path d="M5 20v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1"/></>,
  heartbeat:<><path d="M12 20s-8-4.6-8-10.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6C20 15.4 12 20 12 20z"/><path d="M4.5 12h4l1.5-3 2.5 6 1.5-3h5.5"/></>,
  'heart-o':<path d="M12 20s-8-4.6-8-10.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6C20 15.4 12 20 12 20z"/>,
  'check-square-o':<><rect x="4" y="4" width="16" height="16" rx="2"/><path d="m8 12 3 3 5-6"/></>,
  eyedropper:<><path d="m14 4 6 6M16 8l-9.5 9.5L4 20l2.5-2.5L16 8z"/><path d="m12 6 6 6"/></>,
  search:<><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/></>,
 };
 return <svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true" {...stroke}>{paths[name]||paths.check}{!paths[name]&&<><circle cx="12" cy="12" r="8"/><path d="m8.5 12 2.5 2.5 4.5-5"/></>}</svg>;
}

function Gallery({images}){
 const [i,setI]=useState(0);const n=images.length;const go=d=>setI(x=>(x+d+n)%n);
 return <div className="b-gallery" role="group" aria-roledescription="слайдер" aria-label="Фотографії">
  <div className="b-gallery-frame">{images.map((img,k)=><img key={img.src} src={img.src} alt={img.alt||''} loading={k?'lazy':'eager'} className={k===i?'active':''} aria-hidden={k!==i}/>)}</div>
  {n>1&&<><button type="button" className="b-gallery-arrow prev" onClick={()=>go(-1)} aria-label="Попереднє фото">‹</button><button type="button" className="b-gallery-arrow next" onClick={()=>go(1)} aria-label="Наступне фото">›</button><div className="b-gallery-dots">{images.map((img,k)=><button type="button" key={img.src} className={k===i?'active':''} onClick={()=>setI(k)} aria-label={`Фото ${k+1} з ${n}`}/>)}</div></>}
 </div>;
}

function Accordion({block,html}){
 const [open,setOpen]=useState(0);
 return <div className="b-accordion">{block.title&&<h2 className="b-title">{block.title}</h2>}{block.items.map((it,k)=><div key={k} className={'b-acc-item'+(open===k?' open':'')}><button type="button" aria-expanded={open===k} onClick={()=>setOpen(open===k?-1:k)}><span aria-hidden="true">{open===k?'−':'+'}</span>{it.title}</button>{open===k&&<div className="b-acc-body article-body" dangerouslySetInnerHTML={{__html:html(it.html)}}/>}</div>)}</div>;
}

function Tabs({block,html}){
 const [active,setActive]=useState(0);
 return <div className="b-tabs">{block.title&&<h2 className="b-title">{block.title}</h2>}<div className="b-tab-list" role="tablist">{block.items.map((it,k)=><button type="button" role="tab" key={k} aria-selected={active===k} className={active===k?'active':''} onClick={()=>setActive(k)}>{it.title}</button>)}</div><div className="b-tab-panel article-body" role="tabpanel" dangerouslySetInnerHTML={{__html:html(block.items[active]?.html||'')}}/></div>;
}

function Block({b,html,renderTeam}){
 switch(b.type){
  case 'html':return <div className="b-html article-body" dangerouslySetInnerHTML={{__html:html(b.html)}}/>;
  case 'stats':return <div className="b-stats">{b.items.map((s,k)=><div key={k}><span className="b-stat-icon"><CounterIcon name={s.icon}/></span><strong>{s.value}</strong><span className="b-stat-line"/><span>{s.label}</span></div>)}</div>;
  case 'separator':return <hr className="b-separator"/>;
  // Ширини колонок рахуються відносно самого рядка: вкладений рядок 3+2 ділить ширину як 3:2.
  case 'row':return <div className="b-row" style={{'--cols':b.cols.map(c=>`minmax(0,${c.width||1}fr)`).join(' ')}}>{b.cols.map((c,k)=><div key={k} className="b-col"><Blocks blocks={c.blocks} html={html} renderTeam={renderTeam}/></div>)}</div>;
  case 'gallery':return <Gallery images={b.images}/>;
  case 'accordion':return <Accordion block={b} html={html}/>;
  case 'tabs':return <Tabs block={b} html={html}/>;
  case 'cta':{const extra=b.html&&plain(b.html)!==plain(b.title+' '+(b.subtitle||''))&&plain(b.html)!==plain(b.title);return <div className="b-cta">{b.title&&<h2 className="b-title">{b.title}</h2>}{b.subtitle&&<p className="b-subtitle">{b.subtitle}</p>}{extra&&<div className="article-body" dangerouslySetInnerHTML={{__html:html(b.html)}}/>}</div>}
  case 'heading':{const H='h'+Math.min(Math.max(Number(b.level)||2,2),4);return <H className="b-heading">{b.text}</H>}
  case 'image':{const img=<img className="b-image" src={b.src} alt={b.alt||''} loading="lazy"/>;return b.href?<a href={b.href}>{img}</a>:img}
  case 'button':return <a className="b-button" href={b.href} {...(/^https?:/.test(b.href)?{target:'_blank',rel:'noopener noreferrer'}:{})}>{b.text} »</a>;
  case 'list':return <ul className="b-list">{b.items.map((x,k)=><li key={k}>{x}</li>)}</ul>;
  case 'team':return renderTeam(b.doctors);
  case 'tile':return <a className="b-tile" href={b.href||undefined}><span className="b-tile-image" style={b.image?{backgroundImage:`url('${b.image}')`}:undefined}/><strong>{b.title}</strong>{b.button&&<span className="b-tile-button">{b.button} »</span>}</a>;
  case 'cards':return <div className="b-cards">{b.items.map((c,k)=><article key={k}>{c.image&&<img src={c.image} alt="" loading="lazy"/>}<div><h3>{c.href?<a href={c.href}>{c.title}</a>:c.title}</h3>{c.date&&<time>{c.date}</time>}{c.text&&<p>{c.text}</p>}{c.href&&<a className="reference-read" href={c.href}>ЧИТАТИ ДАЛІ »</a>}</div></article>)}</div>;
  default:return null;
 }
}

export default function Blocks({blocks,html,renderTeam}){
 return <>{(blocks||[]).map((b,k)=><Block key={k} b={b} html={html} renderTeam={renderTeam}/>)}</>;
}
