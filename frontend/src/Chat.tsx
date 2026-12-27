import {useEffect,useRef,useState} from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {Sparkles,Send,Square,Check,LoaderCircle,AlertCircle,Mic} from 'lucide-react';
import {api,streamChat,type Profile,type Cart,type Preview} from './api';
import {DishCard,OrderSummary,OrderTimeline,Notice} from './Product';
import {Bowl} from './Bowl';
import {LiveTrace} from './LiveDiscovery';
type Trace={name:string;data:any;error?:boolean};
type Msg={role:'user'|'assistant';text:string;traces?:Trace[]};
const money=(n:number)=>'₹'+n.toLocaleString('en-IN');
const labels:Record<string,string>={search_restaurants:'Searching restaurants and compatible dishes',get_menu:'Checking the restaurant menu',add_to_cart:'Updating your cart',view_cart:'Retrieving your current cart',preview_order:'Preparing your order preview',place_order:'Placing your confirmed order',set_order_constraints:'Applying request restrictions',update_cart:'Updating your cart',confirm_high_value:'Recording high-value approval',track_order:'Retrieving order status',list_orders:'Retrieving order history',cancel_order:'Cancelling your order',search_live_restaurants:'Finding live Google Maps restaurants',get_live_restaurant:'Loading live restaurant details'};
export function Chat({selected,profile,cart,add,onRefresh,onPreview}:{selected?:string;profile:Profile|null;cart:Cart|null;add:(id:string)=>void;onRefresh:()=>void;onPreview:(p:Preview)=>void}){
  const [messages,setMessages]=useState<Msg[]>([]),[id,setId]=useState<string|undefined>(selected),[text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[active,setActive]=useState(''),[high,setHigh]=useState(false),[last,setLast]=useState(''),[listening,setListening]=useState(false);
  const controller=useRef<AbortController|null>(null),bottom=useRef<HTMLDivElement>(null);
  useEffect(()=>{let live=true;if(selected)api('/api/conversations/'+selected).then(c=>{if(!live)return;setMessages(c.messages.map((m:any)=>({role:m.role,text:m.content,traces:m.traces})));setId(c.id);setActive(c.pending?.confirmationId??'');setHigh(c.pending?.stage===1);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;controller.current?.abort();};},[selected]);
  useEffect(()=>{bottom.current?.scrollIntoView({block:'nearest'});},[messages,busy]);
  async function send(value:string,confirmationId?:string){
    if(!value.trim()||busy)return;
    if(!confirmationId&&!/^(yes|confirm order|place order|confirm high value)[.! ]*$/i.test(value.trim())){setActive('');setHigh(false);}
    setLast(value);setText('');setError('');setBusy(true);
    setMessages(m=>[...m,{role:'user',text:value},{role:'assistant',text:'',traces:[]}]);
    const update=(fn:(m:Msg)=>Msg)=>setMessages(ms=>ms.map((m,i)=>i===ms.length-1?fn(m):m));
    controller.current=new AbortController();
    try{await streamChat({requestId:crypto.randomUUID(),text:value,conversationId:id,confirmationId},e=>{
      if(e.type==='conversation')setId(e.id);
      if(e.type==='text')update(m=>({...m,text:m.text+e.text}));
      if(e.type==='tool_start')update(m=>({...m,traces:[...(m.traces??[]),{name:e.name,data:null}]}));
      if(e.type==='tool_result'){
        if(e.name==='preview_order'&&e.data?.confirmationId){setActive(e.data.confirmationId);setHigh(false);}
        if(e.name==='confirm_high_value'&&!e.error)setHigh(true);
        if(e.name==='place_order'){setActive('');setHigh(false);}
        update(m=>({...m,traces:(m.traces??[]).map((t,i,a)=>i===a.length-1?{name:e.name,data:e.data,error:e.error}:t)}));onRefresh();
      }
      if(e.type==='error')setError(e.message+' You can continue browsing and ordering in Discover.');
    },controller.current.signal);}catch(e){setError((e as Error).name==='AbortError'?'Response stopped. Any completed cart changes are saved.':(e as Error).message);}finally{setBusy(false);onRefresh();}
  }
  function toggleVoice(){
    const Speech=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;
    if(!Speech){setError('Voice ordering is unavailable in this browser. You can type the request instead.');return;}
    if(listening){setListening(false);return;}
    const recognition=new Speech();let spoken='';recognition.lang='en-IN';recognition.interimResults=false;recognition.maxAlternatives=1;
    recognition.onstart=()=>setListening(true);
    recognition.onresult=(event:any)=>{spoken=Array.from(event.results).map((r:any)=>r[0].transcript).join(' ').trim();setText(spoken);};
    recognition.onerror=()=>{setListening(false);setError('Voice input was not captured. Please try again or type your request.');};
    recognition.onend=()=>{setListening(false);if(spoken)void send(spoken);};
    recognition.start();
  }
  const suggestions=[['Something spicy',"Order something spicy under ₹300 that arrives in 30 minutes. I'm vegetarian and allergic to peanuts."],['Jain-friendly lunch','Get me a light Jain lunch'],['Quick delivery','Find food that arrives within 30 minutes'],['Dinner for two','Get dinner for two under ₹500']];
  const hasPreview=messages.some(m=>m.traces?.some(t=>t.name==='preview_order'&&t.data?.confirmationId===active));
  const followups=cart?.items.length?['Make it two.','Swap it for something less spicy.','Show cheaper options.','Show my cart.','Remove the last item.']:['Find a quick breakfast.','Order my usual meal.','Where is my order?'];
  return <div className="chat-page"><div className="page-heading"><span className="eyebrow"><Sparkles size={14}/> GENIE WORKSPACE</span><h1>Food conversations</h1><p>Your personal guide to finding the right meal.</p>{profile&&<div className="preference-summary">{profile.diet} · {profile.allergens.length?'Avoid '+profile.allergens.join(', '):'No saved allergens'} · {money(profile.budget)} budget · {profile.city}</div>}<small>Saved preferences and cart restrictions apply across conversations. Switching chats keeps your cart.</small></div>
    {!messages.length?<div className="welcome"><div className="welcome-hero"><div><span className="hero-label">MEET GENIE</span><h2>What sounds good today?</h2><p>Tell me your cravings, diet or budget. I’ll find options that fit.</p></div><Bowl/></div><h3 className="suggestion-heading">Try asking</h3><div className="suggestions">{suggestions.map(([title,prompt])=><button key={title} onClick={()=>send(prompt)}><Sparkles size={18}/><span><strong>{title}</strong><small>{prompt}</small></span></button>)}</div></div>:<div className="messages" aria-live="polite">{messages.map((m,i)=><div className={'message '+m.role} key={i}><div className="message-label">{m.role==='assistant'?<><Sparkles size={16}/> Genie</>:'You'}</div><div className="markdown"><Markdown remarkPlugins={[remarkGfm]}>{m.text}</Markdown></div>{m.traces?.map((t,j)=><div className="trace" key={j}><div>{t.data===null?<LoaderCircle size={14} className="spin"/>:t.error?<AlertCircle size={14}/>:<Check size={14}/>} {labels[t.name]??t.name}</div>{t.error&&<Notice error={t.data?.error?.message??'This operation could not be completed.'}/>}
      {(t.name==='search_restaurants'||t.name==='get_menu')&&t.data?.items?.length>0&&<div className="recommendation-grid">{t.data.items.slice(0,4).map((r:any)=><DishCard key={r.dish.id} row={r} add={add}/>)}</div>}
      {(t.name==='search_live_restaurants'||t.name==='get_live_restaurant')&&t.data&&!t.error&&<LiveTrace data={t.data}/>}
      {t.name==='preview_order'&&t.data?.confirmationId&&<div className="inline-preview"><strong>Order preview · {money(t.data.total)}</strong>{t.data.items.map((x:any)=><span key={x.dishId}>{x.quantity} × {x.name} · {x.restaurantName} · {money(x.unitPrice*x.quantity)}</span>)}<span>Subtotal {money(t.data.subtotal)} · Fees {money(t.data.fee)}</span><span>{t.data.address} · {t.data.eta} min</span><small>Simulated checkout. No payment is collected.</small>{active===t.data.confirmationId?<><p>Would you like me to place this order?</p><button className="primary" disabled={busy} onClick={()=>send(high?'Confirm high value':'Confirm order',t.data.confirmationId)}>{high?'Confirm again and place':'Confirm this preview'}</button><button className="secondary" disabled={busy} onClick={()=>{onPreview(t.data);}}>Modify / review cart</button></>:<small>This preview is no longer selected. Request a new preview before ordering.</small>}</div>}
      {t.name==='place_order'&&t.data?.orderId&&<div className="inline-preview"><strong>Order confirmed · #{t.data.orderId.slice(0,8).toUpperCase()}</strong><a href={'/orders?order='+t.data.orderId}>Track your order</a></div>}
      {t.name==='track_order'&&t.data?.snapshot&&<div className="inline-preview"><OrderSummary order={t.data}/><OrderTimeline order={t.data}/><a href={'/orders?order='+t.data.orderId}>Open tracking and cancellation</a></div>}
    </div>)}</div>)}</div>}
    <div ref={bottom} style={{scrollMarginBottom:160}}/><Notice error={error}/>{error&&last&&<button className="secondary" disabled={busy} onClick={()=>send(last)}>Retry last request</button>}{messages.length>0&&<div className="followups">{followups.map(f=><button className="secondary" key={f} disabled={busy} onClick={()=>send(f)}>{f}</button>)}{hasPreview&&<button className="secondary" disabled={busy} onClick={()=>send(high?'Confirm high value':'Confirm order',active)}>Confirm order</button>}</div>}
    <form className="composer" onSubmit={e=>{e.preventDefault();void send(text);}}><textarea rows={2} value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();void send(text);}}} placeholder="Ask Genie about your next meal…" maxLength={3000} aria-label="Message Genie"/>{busy?<button type="button" className="send" aria-label="Stop response" onClick={()=>controller.current?.abort()}><Square size={17}/></button>:<><button type="button" className={'send voice-button '+(listening?'recording':'')} onClick={toggleVoice} aria-label={listening?'Stop voice input':'Speak your order'}><Mic size={18}/></button><button className="send" disabled={!text.trim()} aria-label="Send message"><Send size={19}/></button></>}</form><div className="composer-note">{busy?'Genie is working…':listening?'Listening… speak your order in English or Hinglish':'Enter to send · Shift+Enter for a new line · Tap the microphone for voice ordering'}</div></div>;
}
