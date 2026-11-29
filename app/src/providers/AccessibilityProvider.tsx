'use client';
import {createContext,useContext,useEffect,useSyncExternalStore,type ReactNode} from 'react';
type Size=100|125|150;
type Scheme='default'|'mono'|'yellow';
type Settings={enabled:boolean;fontSize:Size;colorScheme:Scheme};
const defaults:Settings={enabled:false,fontSize:100,colorScheme:'default'};
const key='yakutsk-accessibility', event='yakutsk-accessibility-change', initial=JSON.stringify(defaults);
let fallback:string|null=null;
function snapshot(){try{return fallback??localStorage.getItem(key)??(localStorage.getItem('yak-contrast')==='true'?JSON.stringify({enabled:true,fontSize:125,colorScheme:'yellow'}):initial)}catch{return fallback??initial}}
function subscribe(fn:()=>void){window.addEventListener(event,fn);window.addEventListener('storage',fn);return()=>{window.removeEventListener(event,fn);window.removeEventListener('storage',fn)}}
function parse(s:string):Settings{try{const v=JSON.parse(s);return {enabled:v.enabled===true,fontSize:v.fontSize===125||v.fontSize===150?v.fontSize:100,colorScheme:v.colorScheme==='mono'||v.colorScheme==='yellow'?v.colorScheme:'default'}}catch{return defaults}}
function save(v:Settings){const s=JSON.stringify(v);try{localStorage.setItem(key,s);fallback=null}catch{fallback=s}window.dispatchEvent(new Event(event))}
const Context=createContext<(Settings&{toggle:()=>void;setFontSize:(v:Size)=>void;setColorScheme:(v:Scheme)=>void;reset:()=>void})|null>(null);
export function AccessibilityProvider({children}:{children:ReactNode}){const s=parse(useSyncExternalStore(subscribe,snapshot,()=>initial));const {enabled,fontSize,colorScheme}=s;useEffect(()=>{const root=document.documentElement;root.dataset.accessibility=String(enabled);root.dataset.colorScheme=enabled?colorScheme:'default';root.style.fontSize=enabled?`${fontSize}%`:'';return()=>{delete root.dataset.accessibility;delete root.dataset.colorScheme;root.style.fontSize=''}},[enabled,fontSize,colorScheme]);return <Context.Provider value={{...s,toggle:()=>save({...parse(snapshot()),enabled:!parse(snapshot()).enabled}),setFontSize:v=>save({...parse(snapshot()),fontSize:v}),setColorScheme:v=>save({...parse(snapshot()),colorScheme:v}),reset:()=>save({...defaults,enabled:true})}}>{children}</Context.Provider>}
export function useAccessibility(){const c=useContext(Context);if(!c)throw new Error('AccessibilityProvider required');return c}
