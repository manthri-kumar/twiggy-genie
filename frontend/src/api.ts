export const base=(import.meta.env.VITE_API_URL??(import.meta.env.PROD?'https://twiggy-genie-k3lg.onrender.com':'http://localhost:4000')).replace(/\/$/,'');
export const session={get:()=>sessionStorage.getItem('twiggy_token'),set:(t:string)=>sessionStorage.setItem('twiggy_token',t),clear:()=>sessionStorage.removeItem('twiggy_token')};
export async function api<T=any>(path:string,body?:unknown,method?:string):Promise<T>{
  const r=await fetch(base+path,{method:method??(body===undefined?'GET':'POST'),headers:{'Content-Type':'application/json',...(session.get()?{Authorization:'Bearer '+session.get()}: {})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await r.json();
  if(!r.ok) throw Error(data.error?.message??'Request failed');
  return data;
}
export async function streamChat(body:unknown,onEvent:(e:any)=>void,signal?:AbortSignal) {
  const r=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.get()},body:JSON.stringify(body),signal});
  if(!r.ok){const d=await r.json();throw Error(d.error?.message??'Chat unavailable');}
  const reader=r.body!.getReader(),decoder=new TextDecoder();let buffer='',completed=false,failed=false;
  const emit=(event:any)=>{if(event.type==='done')completed=true;if(event.type==='error')failed=true;onEvent(event);};
  while(true){const {value,done}=await reader.read();buffer+=decoder.decode(value,{stream:!done});
    const lines=buffer.split('\n');buffer=lines.pop()??'';
    for(const line of lines) if(line.trim()) emit(JSON.parse(line));
    if(done) break;
  }
  if(buffer.trim()) emit(JSON.parse(buffer));
  if(!completed&&!failed)throw Error('Genie response was interrupted. Your cart is saved. Refresh it before retrying.');
}
export type Profile={name:string;email:string;address:string;city:string;diet:string;allergens:string[];budget:number;lat:number|null;lng:number|null;locationSource?:string;locationExpiresAt?:string;placeId?:string;apartment?:string;landmark?:string;streetAddress?:string;locationNotes?:string;state?:string;postalCode?:string;countryCode?:string;serviceCity?:string|null;deliveryAvailable?:boolean;evaluationMode?:boolean};
export type Cart={items:{dishId:string;name:string;restaurantId:string;restaurantName:string;quantity:number;unitPrice:number}[];subtotal:number;fee:number;total:number;eta:number;etaSource?:'road'|'approximate';valid:boolean;issues:string[];budget:number;version:number;limits?:Record<string,unknown>};
export type Preview=Cart & {confirmationId:string;expires:string;address:string;additionalConfirmationRequired:boolean};
