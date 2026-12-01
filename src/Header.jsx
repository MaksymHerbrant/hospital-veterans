import React,{useState} from 'react';

import {departments} from './departments.js';
import {DEFAULT_MENU} from './menu.js';
export {departments};
export const departmentUrl=slug=>'/page/'+encodeURIComponent(slug);
const booking='https://portal-doctor3.eleks.com/web/HospitalVeteransYuriiaLypy/registration.html';
export default function Header({teams=[],menu:items=DEFAULT_MENU}){
 const [menu,setMenu]=useState(false),[expanded,setExpanded]=useState('');
 const params=new URLSearchParams(location.search),onSearch=location.pathname==='/likari';
 const [search,setSearch]=useState(onSearch);
 const toggle=name=>setExpanded(current=>current===name?'':name);
 return <><div className="top"><div className="wrap top-inner"><span>✚ &nbsp; МИ ПРАЦЮЄМО 24/7</span><span>Контакт-центр госпіталю &nbsp; <a href="tel:0800203050">0 800 20 30 50</a><i/> Екстрена медична допомога &nbsp; <a href="tel:0683107417">068 310 74 17</a></span></div></div><header className="site-header"><div className="wrap header"><a className="brand" href="/"><img src="/wp-content/uploads/2023/09/logo-color-lightblue-00badf.png" alt="Логотип госпіталю"/><span><strong>Львівський обласний госпіталь</strong><small>ветеранів війн та репресованих ім. Ю. Липи</small></span></a><div className="header-contact"><span className="phone-icon">☎</span><span><small>Контакт-центр</small><a href="tel:0800203050">0 800 20 30 50</a></span></div><button type="button" className="search-toggle" onClick={()=>setSearch(!search)} aria-expanded={search} aria-controls="doctor-search"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/></svg><b>Пошук лікаря</b></button><a className="button header-btn" href={booking} target="_blank" rel="noopener noreferrer">Онлайн-запис на прийом <span>↗</span></a><a className="mobile-bookmark" href={booking} target="_blank" rel="noopener noreferrer" aria-label="Онлайн-запис на прийом">♟</a><button className="menu-toggle" onClick={()=>setMenu(!menu)} aria-label={menu?'Закрити меню':'Відкрити меню'} aria-expanded={menu}>☰</button></div>{search&&<form id="doctor-search" className="doctor-search" action="/likari" method="get" role="search"><div className="wrap"><label>Пошук лікаря<input name="q" defaultValue={onSearch?params.get('q')||'':''} placeholder="Пошук за прізвищем" autoFocus={!onSearch}/></label><label>Відділення<select name="g" defaultValue={onSearch?params.get('g')||'':''} key={teams.length}><option value="">Всі відділення</option>{teams.map(t=><option key={t.slug} value={t.slug}>{t.title}</option>)}</select></label><button className="button">Знайти</button></div></form>}<nav className={menu?'open':''} aria-label="Основна навігація"><div className="wrap nav-inner">{items.map(item=><MenuItem key={item.id} item={item} expanded={expanded===item.id} onToggle={()=>toggle(item.id)}/>)}<a className="nav-book" href={booking} target="_blank" rel="noopener noreferrer">Записатися ↗</a></div></nav></header></>;
}

const isExternal=href=>/^https?:/i.test(href);
const linkProps=href=>isExternal(href)?{target:'_blank',rel:'noopener noreferrer'}:{};
const isCurrent=href=>{try{return decodeURIComponent(location.pathname)===decodeURIComponent(href)}catch{return location.pathname===href}};
// Пункт меню: простий лінк або випадне підменю (довгі підменю показуються широкою сіткою, як «Структура госпіталю»).
function MenuItem({item,expanded,onToggle}){
 const href=item.href||'';
 if(!item.children?.length)return <a className={isCurrent(href)?'active':''} href={href} {...linkProps(href)}>{item.title}</a>;
 const mega=item.children.length>8;
 const openOnly=e=>{if(!href||mega){e.preventDefault();onToggle()}};
 return <div className={'dropdown '+(mega?'department-menu ':'')+(expanded?'expanded':'')}><div className="dropdown-title"><a href={href||'#'} onClick={openOnly} aria-expanded={expanded} {...(href?linkProps(href):{})}>{item.title}</a><button type="button" onClick={onToggle} aria-label={`Показати підменю «${item.title}»`} aria-expanded={expanded}>⌄</button></div><div className={'dropdown-content'+(mega?' mega-menu':'')}>{item.children.map(c=><a key={c.id} href={c.href} {...linkProps(c.href)}>{c.title}</a>)}</div></div>;
}
