import React,{useState,useEffect,type FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Routes,Route,Link,NavLink,Navigate,useNavigate} from 'react-router-dom';
import {Sparkles,Compass,ShoppingBag,History,Plus,Send,ShieldCheck,Clock3,Leaf,Flame,UtensilsCrossed,ChevronRight,MapPin,Minus,Trash2,Menu,X,LogOut,Check,ArrowRight,SlidersHorizontal,MessageSquare,AlertCircle} from 'lucide-react';
import {api,session,streamChat,type Profile,type Cart,type Preview} from './api';
import {Bowl} from './Bowl';
import './style.css';
const cities=['Bengaluru','Mumbai','Delhi','Hyderabad','Chennai','Pune'];
const money=(n:number)=>'₹'+n.toLocaleString('en-IN');
function Brand(){return <span className="brand"><span className="brand-mark"><Sparkles size={23} strokeWidth={2.4}/></span><span>Twiggy <b>Genie</b></span></span>}
function ErrorBox({error}:{error:string}){return error?<div className="error"><AlertCircle size={17}/>{error}</div>:null}
function App(){
  const [token,setToken]=useState(session.get()),[profile,setProfile]=useState<Profile|null>(null);
  useEffect(()=>{if(token) api<Profile>('/api/profile').then(setProfile).catch(()=>{session.clear();setToken(null);setProfile(null);});},[token]);
  const login=(t:string,p:Profile)=>{session.set(t);setToken(t);setProfile(p);};
  const logout=()=>{session.clear();setToken(null);setProfile(null);};
  return <Routes>
    <Route path="/" element={token?<Navigate to="/genie"/>:<Landing/>}/>
    <Route path="/login" element={<Auth signup={false} onLogin={login}/>}/>
    <Route path="/signup" element={<Auth signup onLogin={login}/>}/>
    <Route path="/*" element={token?<Workspace profile={profile} setProfile={setProfile} logout={logout}/>:<Navigate to="/login"/>}/>
  </Routes>;
}
function Chat({selected,onRefresh}:{selected?:string;onRefresh:()=>void;onPreview:(p:Preview)=>void}){
  type Msg={role:'user'|'assistant';text:string;traces?:{name:string;data:any;error?:boolean}[]};
  const [messages,setMessages]=useState<Msg[]>([]),[id,setId]=useState<string|undefined>(selected),[text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[active,setActive]=useState(''),[highStage,setHighStage]=useState(false);
  useEffect(()=>{if(selected) api('/api/conversations/'+selected).then(c=>setMessages(c.messages.map((m:any)=>({role:m.role,text:m.content})))).catch(e=>setError(e.message));},[selected]);
  async function send(value:string,confirmationId?:string){
    if(!value.trim()||busy)return;
    if(!confirmationId&&!/^(yes|confirm order|place order|confirm high value)[.! ]*$/i.test(value.trim())) {setActive('');setHighStage(false);}
    setText('');setError('');setBusy(true);
    setMessages(m=>[...m,{role:'user',text:value},{role:'assistant',text:'',traces:[]}]);
    const update=(fn:(m:Msg)=>Msg)=>setMessages(ms=>ms.map((m,i)=>i===ms.length-1?fn(m):m));
    try{await streamChat({text:value,conversationId:id,confirmationId},e=>{
      if(e.type==='conversation')setId(e.id);
      if(e.type==='text')update(m=>({...m,text:m.text+e.text}));
      if(e.type==='tool_start')update(m=>({...m,traces:[...(m.traces??[]),{name:e.name,data:null}]}));
      if(e.type==='tool_result'){
        if(e.name==='preview_order'&&e.data?.confirmationId){setActive(e.data.confirmationId);setHighStage(false);}
        if(e.name==='confirm_high_value'&&!e.error)setHighStage(true);
        if(e.name==='place_order'){setActive('');setHighStage(false);}
        update(m=>({...m,traces:(m.traces??[]).map((t,i,a)=>i===a.length-1?{name:e.name,data:e.data,error:e.error}:t)}));onRefresh();
      }
      if(e.type==='error'){setError(e.message);setActive('');setHighStage(false);}
    });}catch(e){setError((e as Error).message);}finally{setBusy(false);onRefresh();}
  }
  const suggestions=[{icon:Flame,title:'Something spicy',prompt:'Find spicy vegetarian food under ₹300'},{icon:Leaf,title:'Jain-friendly lunch',prompt:'Find a Jain-friendly lunch'},{icon:Clock3,title:'Quick delivery',prompt:'Find food that arrives within 30 minutes'},{icon:UtensilsCrossed,title:'Dinner for two',prompt:'Find dinner for two under ₹500'}];
  return <div className="chat-page"><div className="page-heading"><div><span className="eyebrow"><span className="live-dot"/> GENIE WORKSPACE</span><h1>Food conversations</h1><p>Your personal guide to finding the right meal.</p></div></div>
    {!messages.length?<div className="welcome"><div className="welcome-hero"><div><span className="hero-label"><Sparkles size={14}/> MEET GENIE</span><h2>What sounds good today?</h2><p>Tell me your cravings, diet or budget. I’ll find options that fit.</p></div><Bowl/></div>
      <div className="suggestion-heading"><h3>Try asking</h3><span>Quick starts</span></div><div className="suggestions">{suggestions.map(({icon:Icon,title,prompt})=><button key={title} onClick={()=>send(prompt)}><span className="suggest-icon"><Icon size={19}/></span><span><strong>{title}</strong><small>{prompt}</small></span><ChevronRight size={17}/></button>)}</div>
      <div className="trust-line"><ShieldCheck size={17}/> Your dietary preferences and allergens are checked against the catalogue.</div>
    </div>:<div className="messages">{messages.map((m,i)=><div className={'message '+m.role} key={i}><div className="message-label">{m.role==='assistant'?<><Sparkles size={16}/> Genie</>:'You'}</div>
      {m.text&&<p>{m.text}</p>}{m.traces?.map((t,j)=><div className="trace" key={j}><div><Check size={14}/> {({search_restaurants:'Searching restaurants',get_menu:'Checking menu',add_to_cart:'Updating cart',view_cart:'Checking cart',preview_order:'Preparing order preview',place_order:'Placing confirmed order',set_order_constraints:'Checking restrictions',update_cart:'Updating cart',confirm_high_value:'Confirming high-value order'} as Record<string,string>)[t.name]??t.name}</div>
        {t.error&&<small>{t.data?.error?.message??'Tool failed'}</small>}
        {t.name==='search_restaurants'&&t.data?.items?.slice(0,5).map((r:any)=><div className="result-row" key={r.dish.id}><strong>{r.dish.name}</strong><span>{money(r.dish.price)} · {r.eta} min · {r.restaurant.name}</span></div>)}
        {t.name==='preview_order'&&t.data?.confirmationId&&<div className="inline-preview"><strong>Order preview · {money(t.data.total)}</strong>{t.data.items.map((x:any)=><span key={x.dishId}>{x.quantity} × {x.name} · {x.restaurantName}</span>)}<span>Subtotal {money(t.data.subtotal)} · Fees {money(t.data.fee)}</span><span>{t.data.address} · {t.data.eta} min</span>{active===t.data.confirmationId&&<button className="primary" disabled={busy} onClick={()=>send(highStage?'Confirm high value':'Confirm order',t.data.confirmationId)}>{highStage?'Confirm again and place':'Confirm this preview'}</button>}</div>}
      </div>)}</div>)}</div>}
    <ErrorBox error={error}/><form className="composer" onSubmit={e=>{e.preventDefault();void send(text);}}><input value={text} onChange={e=>setText(e.target.value)} placeholder="Ask Genie about your next meal…" maxLength={3000} aria-label="Message Genie"/><button className="send" disabled={busy||!text.trim()} aria-label="Send message"><Send size={19}/></button></form>
    <div className="composer-note">{busy?'Genie is working…':'Review all order details before confirming.'}</div>
  </div>;
}
function Discover({add}:{add:(id:string)=>void}){
  const [query,setQuery]=useState(''),[rows,setRows]=useState<any[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(false),[menu,setMenu]=useState<{id:string;name:string}|null>(null);
  async function search(){setLoading(true);setError('');try{const r=await api('/api/search',{dishName:query||undefined,limit:30});setRows(r.items);}catch(e){setError((e as Error).message);}finally{setLoading(false);}}
  async function openMenu(id:string,name:string){setLoading(true);setError('');try{const r=await api('/api/menu/'+id);setMenu({id,name});setRows(r.items);}catch(e){setError((e as Error).message);}finally{setLoading(false);}}
  useEffect(()=>{void search();},[]);
  return <div className="standard-page"><span className="eyebrow">CATALOGUE</span><h1>{menu?menu.name:'Discover food'}</h1><p>Browse dishes that match your saved preferences.</p>{menu?<button className="secondary" onClick={()=>{setMenu(null);void search();}}>Back to discovery</button>:<form className="search-form" onSubmit={e=>{e.preventDefault();void search();}}><input placeholder="Search dishes" value={query} onChange={e=>setQuery(e.target.value)}/><button className="primary">Search</button></form>}<ErrorBox error={error}/>
    {loading?<p>Loading dishes…</p>:<div className="food-grid">{rows.map(r=><article className="food-card" key={r.dish.id}><span className="food-category"><Leaf size={14}/> {r.dish.veg_type}</span><h3>{r.dish.name}</h3><p>{r.restaurant.name} · {r.restaurant.cuisine}</p><small><Clock3 size={14}/> {r.eta} min · {r.dish.allergens.length?'Contains '+r.dish.allergens.join(', '):'No listed allergens'}</small><div><strong>{money(r.dish.price)}</strong><button className="secondary" onClick={()=>add(r.dish.id)}><Plus size={15}/> Add</button></div>{!menu&&<button className="menu-link" onClick={()=>openMenu(r.restaurant.id,r.restaurant.name)}>View restaurant menu <ChevronRight size={14}/></button>}</article>)}</div>}
    {!loading&&!rows.length&&<p>No matching dishes found.</p>}</div>;
}
function Preferences({profile,save}:{profile:Profile|null;save:(p:Profile)=>void}){
  const [error,setError]=useState(''),[success,setSuccess]=useState(false);
  if(!profile)return <p>Loading profile…</p>;
  async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);try{
    const lat=String(f.get('lat')).trim(),lng=String(f.get('lng')).trim();
    const p=await api<Profile>('/api/profile',{...profile,name:f.get('name'),address:f.get('address'),city:f.get('city'),diet:f.get('diet'),lat:lat?Number(lat):null,lng:lng?Number(lng):null,allergens:String(f.get('allergens')).split(',').map(x=>x.trim()).filter(Boolean),budget:Number(f.get('budget'))},'PUT');
    save(p);setSuccess(true);setError('');
  }catch(e){setError((e as Error).message);setSuccess(false);}}
  return <div className="standard-page"><span className="eyebrow">ACCOUNT</span><h1>Preferences</h1><p>These settings apply to every search and order.</p><form className="settings-form" onSubmit={submit}>
    <label>Name<input name="name" defaultValue={profile.name} required/></label><label>Delivery address<input name="address" defaultValue={profile.address} required/></label>
    <label>City<select name="city" defaultValue={profile.city}>{cities.map(c=><option key={c}>{c}</option>)}</select></label>
    <label>Diet<select name="diet" defaultValue={profile.diet}>{['veg','jain','eggetarian','nonveg'].map(d=><option key={d}>{d}</option>)}</select></label>
    <label>Allergens (comma separated)<input name="allergens" defaultValue={profile.allergens.join(', ')} placeholder="peanut, dairy"/></label>
    <label>Default budget (₹)<input name="budget" type="number" min="1" defaultValue={profile.budget} required/></label>
    <label>Delivery latitude (optional)<input name="lat" type="number" step="any" min="-90" max="90" defaultValue={profile.lat??''}/></label>
    <label>Delivery longitude (optional)<input name="lng" type="number" step="any" min="-180" max="180" defaultValue={profile.lng??''}/></label>
    <ErrorBox error={error}/>{success&&<p className="safe">Preferences saved.</p>}<button className="primary">Save preferences</button></form></div>;
}
function Orders(){
  const [orders,setOrders]=useState<any[]>([]),[selected,setSelected]=useState<string|null>(new URLSearchParams(location.search).get('order')),[detail,setDetail]=useState<any>(null),[error,setError]=useState('');
  const load=()=>api('/api/orders').then(setOrders).catch(e=>setError(e.message));
  useEffect(()=>{void load();},[]);
  useEffect(()=>{if(!selected)return;const refresh=()=>api('/api/orders/'+selected).then(setDetail).catch(e=>setError(e.message));void refresh();const t=setInterval(refresh,10000);return()=>clearInterval(t);},[selected]);
  async function cancel(){try{await api('/api/orders/'+selected+'/cancel',{});setDetail(await api('/api/orders/'+selected));void load();}catch(e){setError((e as Error).message);}}
  return <div className="standard-page"><span className="eyebrow">YOUR ACTIVITY</span><h1>Orders</h1><p>View your order history and live status.</p><ErrorBox error={error}/>
    {selected&&detail&&<div className="order-detail"><h2>Order tracking</h2><p>{detail.orderId}</p><div className="timeline">{detail.timeline.map((x:any)=><span key={x.status}><Check size={15}/> {x.status.replaceAll('_',' ')}</span>)}</div>
      {['PLACED','ACCEPTED'].includes(detail.status)&&<button className="secondary" onClick={cancel}>Cancel order</button>}</div>}
    {orders.length?orders.map(o=><button className="order-row" key={o.orderId} onClick={()=>setSelected(o.orderId)}><span><strong>{o.status.replaceAll('_',' ')}</strong><small>{new Date(o.created).toLocaleString()}</small></span><b>{money(o.total)}</b><ChevronRight size={17}/></button>):<p>No orders yet.</p>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><BrowserRouter><App/></BrowserRouter></React.StrictMode>);

function Landing(){return <div className="landing"><header className="landing-nav"><Brand/><div><Link className="text-link" to="/login">Log in</Link><Link className="primary" to="/signup">Get started <ArrowRight size={17}/></Link></div></header>
  <main className="landing-hero"><div><span className="eyebrow"><Sparkles size={15}/> YOUR FOOD ASSISTANT</span><h1>Your cravings.<br/><em>One conversation away.</em></h1><p>Discover food that fits your diet, budget and schedule. Genie helps you find a meal and lets you review every order.</p><Link className="primary large" to="/signup">Start ordering <ArrowRight size={19}/></Link></div><div className="landing-art"><Bowl/></div></main></div>}
function Auth({signup,onLogin}:{signup:boolean;onLogin:(t:string,p:Profile)=>void}){
  const nav=useNavigate(),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError('');const f=new FormData(e.currentTarget);
    try{const email=String(f.get('email')),password=String(f.get('password'));
      const data=signup?await api('/api/auth/signup',{password,profile:{name:f.get('name'),email,address:f.get('address'),city:f.get('city'),diet:f.get('diet'),allergens:[],budget:1000}}):await api('/api/auth/login',{email,password});
      onLogin(data.token,data.profile);nav('/genie');
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <div className="auth-page"><Link to="/"><Brand/></Link><form className="auth-card" onSubmit={submit}><span className="eyebrow">TWIGGY ACCOUNT</span><h1>{signup?'Create your account':'Welcome back'}</h1><p>{signup?'Set up your delivery details to get started.':'Log in to continue your food conversations.'}</p>
    {signup&&<label>Name<input name="name" required maxLength={100}/></label>}
    <label>Email<input name="email" type="email" required autoComplete="email"/></label><label>Password<input name="password" type="password" minLength={8} required autoComplete={signup?'new-password':'current-password'}/></label>
    {signup&&<><label>City<select name="city">{cities.map(c=><option key={c}>{c}</option>)}</select></label><label>Delivery address<input name="address" required/></label><label>Diet<select name="diet">{['veg','jain','eggetarian','nonveg'].map(d=><option key={d}>{d}</option>)}</select></label></>}
    <ErrorBox error={error}/><button className="primary" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Log in'}</button>
    <p>{signup?'Already registered?':'New to Twiggy Genie?'} <Link to={signup?'/login':'/signup'}>{signup?'Log in':'Create account'}</Link></p></form></div>;
}
const navItems=[['/genie','Genie chat',Sparkles],['/discover','Discover',Compass],['/orders','Orders',History],['/profile','Preferences',SlidersHorizontal]] as const;
function Workspace({profile,setProfile,logout}:{profile:Profile|null;setProfile:(p:Profile)=>void;logout:()=>void}){
  const [cart,setCart]=useState<Cart|null>(null),[error,setError]=useState(''),[preview,setPreview]=useState<Preview|null>(null),[high,setHigh]=useState(false),[drawer,setDrawer]=useState(false),[navOpen,setNavOpen]=useState(false),[convs,setConvs]=useState<{id:string;title:string}[]>([]),[selected,setSelected]=useState<string|undefined>(),[revision,setRevision]=useState(0);
  const nav=useNavigate();
  const refresh=()=>{api<Cart>('/api/cart').then(setCart).catch(e=>setError(e.message));api('/api/conversations').then(setConvs).catch(()=>{});};
  useEffect(refresh,[]);
  const mutate=async(operation:string,dishId?:string,quantity?:number)=>{try{setError('');setCart(await api<Cart>('/api/cart',{operation,dishId,quantity}));setPreview(null);setHigh(false);}catch(e){setError((e as Error).message);}};
  const makePreview=async()=>{try{setError('');setHigh(false);setPreview(await api<Preview>('/api/orders/preview',{}));setDrawer(true);}catch(e){setError((e as Error).message);}};
  const confirm=async()=>{
    if(!preview)return;
    try{if(preview.additionalConfirmationRequired&&!high){await api('/api/orders/confirm-high',{confirmationId:preview.confirmationId});setHigh(true);return;}
      const o=await api('/api/orders/place',{confirmationId:preview.confirmationId});setPreview(null);setHigh(false);setDrawer(false);refresh();nav('/orders?order='+o.orderId);
    }catch(e){setError((e as Error).message);setPreview(null);}
  };
  const newChat=()=>{setSelected(undefined);setRevision(v=>v+1);setNavOpen(false);nav('/genie');};
  return <div className="app-shell">
    <aside className={'sidebar '+(navOpen?'open':'')}><div className="side-brand"><Brand/><button className="icon mobile-close" onClick={()=>setNavOpen(false)} aria-label="Close navigation"><X/></button></div>
      <button className="new-chat" onClick={newChat}><Plus size={18}/> New conversation</button>
      <div className="section-label">WORKSPACE</div><nav>{navItems.map(([path,label,Icon])=><NavLink key={path} to={path} onClick={()=>setNavOpen(false)}><Icon size={19}/>{label}</NavLink>)}</nav>
      <div className="section-label history-label">RECENT CHATS</div><div className="recent">{convs.length?convs.map(c=><button key={c.id} onClick={()=>{setSelected(c.id);setRevision(v=>v+1);setNavOpen(false);nav('/genie');}}><MessageSquare size={15}/><span>{c.title}</span></button>):<p>Your conversations will appear here.</p>}</div>
      <div className="account"><span className="avatar">{profile?.name?.[0]?.toUpperCase()??'T'}</span><div><strong>{profile?.name??'Account'}</strong><small>{profile?.city??'Loading'}</small></div><button className="icon" onClick={logout} aria-label="Log out"><LogOut size={18}/></button></div>
    </aside>
    {navOpen&&<button className="overlay" aria-label="Close navigation" onClick={()=>setNavOpen(false)}/>}
    <div className="main-area"><header className="topbar"><button className="icon mobile-menu" onClick={()=>setNavOpen(true)} aria-label="Open navigation"><Menu/></button><div className="crumb">Workspace <ChevronRight size={15}/> <strong>Twiggy Genie</strong></div><div className="top-actions"><span className="location"><MapPin size={16}/>{profile?.city??'Your city'}</span><button className="cart-toggle" onClick={()=>setDrawer(true)}><ShoppingBag size={18}/> Cart <b>{cart?.items.reduce((n,i)=>n+i.quantity,0)??0}</b></button></div></header>
      <ErrorBox error={error}/>{error&&<button className="dismiss" onClick={()=>setError('')}>Dismiss</button>}
      <div className="workspace-body"><main className="content"><Routes>
        <Route path="/genie" element={<Chat key={revision} selected={selected} onRefresh={()=>{refresh();setPreview(null);}} onPreview={p=>{setPreview(p);setHigh(false);setDrawer(true);}}/>}/>
        <Route path="/discover" element={<Discover add={id=>mutate('add',id,1)}/>}/>
        <Route path="/profile" element={<Preferences profile={profile} save={p=>{setProfile(p);refresh();setPreview(null);}}/>}/>
        <Route path="/orders" element={<Orders/>}/>
        <Route path="*" element={<Navigate to="/genie"/>}/>
      </Routes></main>
      <aside className={'cart-panel '+(drawer?'drawer-open':'')}><div className="cart-heading"><div className="cart-icon"><ShoppingBag size={20}/></div><div><h2>Your cart</h2><small>Order summary</small></div><button className="icon close-drawer" onClick={()=>setDrawer(false)} aria-label="Close cart"><X size={19}/></button></div>
        {!cart?.items.length?<div className="cart-empty"><div className="empty-bag"><ShoppingBag size={28}/></div><strong>Your cart is empty</strong><p>Ask Genie to find a meal, or browse the catalogue.</p><Link to="/discover" onClick={()=>setDrawer(false)}>Explore food <ArrowRight size={15}/></Link></div>:<>
          <div className="cart-items">{cart.items.map(i=><div className="cart-item" key={i.dishId}><strong>{i.name}</strong><small>{i.restaurantName}</small><div className="item-row"><span>{money(i.unitPrice*i.quantity)}</span><div className="qty"><button onClick={()=>mutate('set',i.dishId,i.quantity-1)} aria-label="Decrease quantity"><Minus size={14}/></button>{i.quantity}<button onClick={()=>mutate('set',i.dishId,i.quantity+1)} aria-label="Increase quantity"><Plus size={14}/></button></div><button className="icon" onClick={()=>mutate('remove',i.dishId)} aria-label="Remove item"><Trash2 size={15}/></button></div></div>)}</div>
          <div className="summary"><div><span>Subtotal</span><b>{money(cart.subtotal)}</b></div><div><span>Delivery fee</span><b>{money(cart.fee)}</b></div><div className="total"><span>Total</span><b>{money(cart.total)}</b></div><p className="safe"><Clock3 size={15}/> {cart.eta} min estimated</p><p className={cart.valid?'safe':'unsafe'}><ShieldCheck size={15}/>{cart.valid?'Catalogue checks passed':cart.issues.join(', ')}</p>
          <button className="primary" onClick={makePreview} disabled={!cart.valid}>Review order <ArrowRight size={16}/></button></div></>}
        {preview&&<div className="preview"><h3>Review your order</h3>{preview.items.map(i=><p key={i.dishId}>{i.quantity} × {i.name}</p>)}<p><MapPin size={15}/> {preview.address}</p><strong>{money(preview.total)} · {preview.eta} min</strong><p>Expires at {new Date(preview.expires).toLocaleTimeString()}</p>
          <button className="primary" onClick={confirm}>{preview.additionalConfirmationRequired&&!high?'Confirm high-value order':high?'Confirm again and place':'Confirm and place order'}</button><button className="secondary" onClick={()=>setPreview(null)}>Cancel preview</button></div>}
        <div className="cart-note"><ShieldCheck size={18}/><span>Review your order before confirming. Allergen checks use catalogue data.</span></div>
        {cart?.limits&&Object.entries(cart.limits).some(([k,v])=>k==='allergens'?Array.isArray(v)&&v.length>0:v!=null)&&<button className="secondary" onClick={async()=>{try{setCart(await api<Cart>('/api/cart/reset-constraints',{}));setPreview(null);setHigh(false);}catch(e){setError((e as Error).message);}}}>Clear request filters</button>}
      </aside></div></div>
    {drawer&&<button className="overlay cart-overlay" aria-label="Close cart" onClick={()=>setDrawer(false)}/>}
  </div>;
}
