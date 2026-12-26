import {useEffect,useRef,useState} from 'react';
import {UtensilsCrossed,X} from 'lucide-react';
import {api} from './api';
import {Modal} from './Maps';
type Photo={thumbnail:string;url:string;sourceUrl:string;creator:string;license:string;licenseUrl:string;provider:string};
const cache=new Map<string,Photo|null>();
const waiting=new Map<string,((photo:Photo|null)=>void)[]>();
const pending=new Map<string,Promise<Photo|null>>();
const listeners=new Set<()=>void>();
let timer:ReturnType<typeof setTimeout>|undefined;
async function flush(){
  timer=undefined;
  const ids=[...waiting.keys()].slice(0,8);if(!ids.length)return;
  const subscribers=ids.map(id=>[id,waiting.get(id)!] as const);ids.forEach(id=>waiting.delete(id));
  let photos:Record<string,Photo|null>={};try{photos=await api('/api/images',{dishIds:ids});}catch{/* The catalogue remains usable */}
  for(const [id,list] of subscribers){const photo=photos[id]??null;cache.set(id,photo);list.forEach(resolve=>resolve(photo));pending.delete(id);listeners.forEach(fn=>fn());}
  if(waiting.size)timer=setTimeout(flush,100);
}
function resolvePhoto(id:string):Promise<Photo|null>{
  if(cache.has(id))return Promise.resolve(cache.get(id)!);
  if(pending.has(id))return pending.get(id)!;
  const promise=new Promise<Photo|null>(resolve=>{waiting.set(id,[resolve]);timer??=setTimeout(flush,60);});pending.set(id,promise);return promise;
}
export function FoodPhoto({id,name,compact=false}:{id:string;name:string;compact?:boolean}){
  const element=useRef<HTMLDivElement>(null),[photo,setPhoto]=useState<Photo|null>(null),[ready,setReady]=useState(false),[broken,setBroken]=useState(false);
  useEffect(()=>{let live=true,started=false;setReady(false);setBroken(false);setPhoto(null);
    const load=()=>{if(started)return;started=true;void resolvePhoto(id).then(p=>{if(live){setPhoto(p);setReady(true);}});};
    const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))load();},{rootMargin:'200px'});
    if(element.current)observer.observe(element.current);return()=>{live=false;observer.disconnect();};
  },[id]);
  return <div ref={element} className={'food-photo '+(compact?'compact ':'')+(!ready?'skeleton':'')}>
    {photo&&!broken?<><img src={photo.thumbnail} alt={'Representative '+name} loading="lazy" decoding="async" sizes={compact?'80px':'(max-width:560px) 90vw, 300px'} onError={()=>setBroken(true)}/>{!compact&&<span className="photo-label">Representative photo</span>}</>:<span className="neutral-photo"><UtensilsCrossed size={compact?20:35}/>{!compact&&<small>{ready?'Photo unavailable':'Loading photo'}</small>}</span>}
    {photo&&!broken&&!compact&&<details className="photo-credit" onClick={e=>e.stopPropagation()}><summary>Photo credit</summary><span>{photo.creator} · <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a> · <a href={photo.sourceUrl} target="_blank" rel="noreferrer">Source</a></span></details>}
  </div>;
}

export function PhotoCredits(){
 const [,refresh]=useState(0),[open,setOpen]=useState(false);useEffect(()=>{const fn=()=>refresh(n=>n+1);listeners.add(fn);return()=>{listeners.delete(fn);};},[]);
 const photos=[...new Map([...cache.values()].filter((p):p is Photo=>p!==null).map(p=>[p.sourceUrl,p])).values()];
 return <footer className="photo-credits-entry" aria-label="Food photo attribution"><button className="photo-credits-link" aria-haspopup="dialog" onClick={()=>setOpen(true)}>Photo credits</button>{open&&<Modal close={()=>setOpen(false)} label="Photo credits" className="location-modal photo-credits-modal"><div className="modal-title"><h2>Photo credits</h2><button className="icon" aria-label="Close photo credits" onClick={()=>setOpen(false)}><X/></button></div><p>Representative food photography. Photos may be resized or cropped for display. Images do not establish ingredients or allergen safety.</p>{photos.length?<ul className="photo-credits-list">{photos.map((p,i)=><li key={p.sourceUrl}><strong>Photo {i+1} · {p.creator}</strong><div><a href={p.sourceUrl} target="_blank" rel="noreferrer">Original photograph</a><a href={p.licenseUrl} target="_blank" rel="noreferrer">{p.license}</a></div></li>)}</ul>:<p>Credits appear here as licensed food photos load.</p>}</Modal>}</footer>;
}
