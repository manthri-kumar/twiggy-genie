import React,{useState,useEffect,type FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Routes,Route,Link,NavLink,Navigate,useNavigate,useLocation} from 'react-router-dom';
import {Sparkles,Compass,ShoppingBag,History,Plus,ShieldCheck,Clock3,ChevronRight,MapPin,Minus,Trash2,Menu,X,LogOut,ArrowRight,SlidersHorizontal,MessageSquare,AlertCircle,Users} from 'lucide-react';
import {api,session,type Profile,type Cart,type Preview} from './api';
import {Bowl} from './Bowl';
import './style.css';
import {Chat} from './Chat';
import {Preferences,Orders} from './Product';
import {GroupOrder} from './Group';
import {Discover} from './Discover';
import {LocationPicker,LocationPolicy} from './Maps';
import {FoodPhoto,PhotoCredits} from './Photos';
const money=(n:number)=>'₹'+n.toLocaleString('en-IN');
function Brand(){return <span className="brand"><span className="brand-mark"><Sparkles size={23} strokeWidth={2.4}/></span><span>Twiggy <b>Genie</b></span></span>}
function ErrorBox({error}:{error:string}){return error?<div className="error"><AlertCircle size={17}/>{error}</div>:null}
function App(){
  const [token,setToken]=useState(session.get()),[profile,setProfile]=useState<Profile|null>(null);
  useEffect(()=>{if(token) api<Profile>('/api/profile').then(setProfile).catch(()=>{session.clear();setToken(null);setProfile(null);});},[token]);
  const login=(t:string,p:Profile)=>{session.set(t);setToken(t);setProfile(p);};
  const logout=()=>{session.clear();setToken(null);setProfile(null);};
  return <Routes>
    <Route path="/location-privacy" element={<LocationPolicy/>}/><Route path="/location-terms" element={<LocationPolicy terms/>}/>
    <Route path="/" element={token?<Navigate to="/genie"/>:<Landing/>}/>
    <Route path="/login" element={<Auth signup={false} onLogin={login}/>}/>
    <Route path="/signup" element={<Auth signup onLogin={login}/>}/>
    <Route path="/*" element={token?<Workspace profile={profile} setProfile={setProfile} logout={logout}/>:<Navigate to="/login"/>}/>
  </Routes>;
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
    {signup&&<><label>City<input name="city" defaultValue="Bengaluru" required/></label><label>Delivery address<input name="address" required/></label><label>Diet<select name="diet">{['veg','jain','eggetarian','nonveg'].map(d=><option key={d}>{d}</option>)}</select></label></>}
    <ErrorBox error={error}/><button className="primary" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Log in'}</button>
    <p>{signup?'Already registered?':'New to Twiggy Genie?'} <Link to={signup?'/login':'/signup'}>{signup?'Log in':'Create account'}</Link></p></form></div>;
}
const navItems=[['/genie','Genie chat',Sparkles],['/discover','Discover',Compass],['/group','Group order',Users],['/orders','Orders',History],['/profile','Preferences',SlidersHorizontal]] as const;
function Workspace({profile,setProfile,logout}:{profile:Profile|null;setProfile:(p:Profile)=>void;logout:()=>void}){
  const [cart,setCart]=useState<Cart|null>(null),[error,setError]=useState(''),[preview,setPreview]=useState<Preview|null>(null),[high,setHigh]=useState(false),[drawer,setDrawer]=useState(false),[navOpen,setNavOpen]=useState(false),[convs,setConvs]=useState<{id:string;title:string;updatedAt?:string}[]>([]),[selected,setSelected]=useState<string|undefined>(),[revision,setRevision]=useState(0),[conversationSearch,setConversationSearch]=useState(''),[locationOpen,setLocationOpen]=useState(false);
  const nav=useNavigate(),location=useLocation();
  const refresh=()=>{api<Cart>('/api/cart').then(setCart).catch(e=>setError(e.message));api('/api/conversations').then(setConvs).catch(()=>{});};
  useEffect(refresh,[]);
  useEffect(()=>{const open=()=>setLocationOpen(true);window.addEventListener('twiggy:location',open);return()=>window.removeEventListener('twiggy:location',open);},[]);
  useEffect(()=>{const update=()=>refresh();window.addEventListener('focus',update);return()=>window.removeEventListener('focus',update);},[]);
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
      <div className="section-label history-label">RECENT CHATS</div><label className="conversation-search">Search conversations<input aria-label="Search conversations" value={conversationSearch} onChange={e=>setConversationSearch(e.target.value)}/></label><div className="recent">{convs.length?convs.filter(c=>c.title.toLowerCase().includes(conversationSearch.toLowerCase())).map(c=><div className="conversation-row" key={c.id}><button key={c.id} onClick={()=>{setSelected(c.id);setRevision(v=>v+1);setNavOpen(false);nav('/genie');}}><MessageSquare size={15}/><span>{c.title}<small>{c.updatedAt?new Date(c.updatedAt).toLocaleDateString():''}</small></span></button><button className="icon" aria-label={'Rename '+c.title} onClick={async()=>{const title=window.prompt('Conversation title',c.title);if(title?.trim()){try{await api('/api/conversations/'+c.id,{title},'PUT');refresh();}catch(e){setError((e as Error).message);}}}}>✎</button><button className="icon" aria-label={'Delete '+c.title} onClick={async()=>{if(window.confirm('Delete this conversation? Your cart will be kept.')){try{await api('/api/conversations/'+c.id,{},'DELETE');if(selected===c.id)newChat();refresh();}catch(e){setError((e as Error).message);}}}}><Trash2 size={13}/></button></div>):<p>Your conversations will appear here.</p>}</div>
      <div className="account"><Link to="/profile" aria-label="User profile"><span className="avatar">{profile?.name?.[0]?.toUpperCase()??'T'}</span></Link><div><strong>{profile?.name??'Account'}</strong><small>{profile?.city??'Loading'}</small></div><button className="icon" onClick={logout} aria-label="Log out"><LogOut size={18}/></button></div>
    </aside>
    {navOpen&&<button className="overlay" aria-label="Close navigation" onClick={()=>setNavOpen(false)}/>}
    <div className="main-area"><header className="topbar"><button className="icon mobile-menu" onClick={()=>setNavOpen(true)} aria-label="Open navigation"><Menu/></button><div className="crumb">Workspace <ChevronRight size={15}/> <strong>Twiggy Genie</strong></div><div className="top-actions"><button className="location location-select" aria-label="Change delivery location" onClick={()=>setLocationOpen(true)}><MapPin size={16}/><span><small>{profile?.address?.split(',')[0]?.slice(0,24)??'Delivery location'}</small><strong>{profile?.city??'Choose location'}</strong></span><ChevronRight size={13}/></button><button className="cart-toggle" onClick={()=>setDrawer(true)}><ShoppingBag size={18}/> Cart <b>{cart?.items.reduce((n,i)=>n+i.quantity,0)??0}</b></button></div></header>{profile?.deliveryAvailable===false&&<div className="service-availability-notice" role="status">Your address in {profile.city} is saved. Official Twiggy catalogue ordering is not available here yet. <Link to="/discover">Explore supported cities</Link></div>}
      <ErrorBox error={error}/>{error&&<button className="dismiss" onClick={()=>setError('')}>Dismiss</button>}
      <div className="workspace-body"><main className="content"><Routes>
        <Route path="/genie" element={<Chat key={revision} selected={selected} profile={profile} cart={cart} add={id=>mutate('add',id,1)} onRefresh={()=>{refresh();setPreview(null);}} onPreview={p=>{setPreview(p);setHigh(false);setDrawer(true);}}/>}/>
        <Route path="/discover" element={<Discover profile={profile} cart={cart} add={id=>mutate('add',id,1)} change={(id,q)=>mutate('set',id,q)}/>}/>
        <Route path="/group" element={<GroupOrder/>}/>
        <Route path="/profile" element={<Preferences profile={profile} save={p=>{setProfile(p);refresh();setPreview(null);}}/>}/>
        <Route path="/orders" element={<Orders onReorder={()=>{refresh();setPreview(null);setDrawer(true);}}/>}/>
        <Route path="*" element={<Navigate to="/genie"/>}/>
      </Routes></main>
      <aside className={'cart-panel '+(drawer?'drawer-open':'')+(location.pathname==='/orders'?' contextual-cart':'')}><div className="cart-heading"><div className="cart-icon"><ShoppingBag size={20}/></div><div><h2>Your cart</h2><small>Order summary</small></div><button className="icon close-drawer" onClick={()=>setDrawer(false)} aria-label="Close cart"><X size={19}/></button></div>
        {!cart?.items.length?<div className="cart-empty"><div className="empty-bag"><ShoppingBag size={28}/></div><strong>Your cart is empty</strong><p>Ask Genie to find a meal, or browse the catalogue.</p><Link to="/discover" onClick={()=>setDrawer(false)}>Explore food <ArrowRight size={15}/></Link></div>:<>
          <div className="cart-items">{cart.items.map(i=><div className="cart-item" key={i.dishId}><div className="cart-item-title"><FoodPhoto id={i.dishId} name={i.name} compact/><strong>{i.name}</strong></div><small>{i.restaurantName}</small><div className="item-row"><span>{money(i.unitPrice*i.quantity)}</span><div className="qty"><button onClick={()=>mutate('set',i.dishId,i.quantity-1)} aria-label="Decrease quantity"><Minus size={14}/></button>{i.quantity}<button onClick={()=>mutate('set',i.dishId,i.quantity+1)} aria-label="Increase quantity"><Plus size={14}/></button></div><button className="icon" onClick={()=>mutate('remove',i.dishId)} aria-label="Remove item"><Trash2 size={15}/></button></div></div>)}</div>
          <button className="secondary" onClick={()=>mutate('clear')}>Clear cart</button><div className="summary"><p>Budget {money(cart.budget)} · Remaining {money(Math.max(0,cart.budget-cart.total))}</p><div><span>Subtotal</span><b>{money(cart.subtotal)}</b></div><div><span>Delivery fee</span><b>{money(cart.fee)}</b></div><div className="total"><span>Total</span><b>{money(cart.total)}</b></div><p className="safe"><Clock3 size={15}/> {cart.eta} min · {cart.etaSource==='road'?'Google road estimate':'Approximate estimate'}</p><p className={cart.valid?'safe':'unsafe'}><ShieldCheck size={15}/>{cart.valid?'Catalogue checks passed':cart.issues.join(', ')}</p>
          <button className="primary" onClick={makePreview} disabled={!cart.valid}>Review order <ArrowRight size={16}/></button></div></>}
        {preview&&<div className="preview"><h3>Review your order</h3>{preview.items.map(i=><div className="receipt-item" key={i.dishId}><FoodPhoto id={i.dishId} name={i.name} compact/>{i.quantity} × {i.name}</div>)}<p><MapPin size={15}/> {preview.address}</p><strong>{money(preview.total)} · {preview.eta} min</strong><p>Subtotal {money(preview.subtotal)} · Fees {money(preview.fee)}</p><p>Simulated checkout. No payment is collected.</p><Link to="/profile" onClick={()=>{setPreview(null);setDrawer(false);}}>Change delivery address</Link><p>Expires at {new Date(preview.expires).toLocaleTimeString()}</p>
          <button className="primary" onClick={confirm}>{preview.additionalConfirmationRequired&&!high?'Confirm high-value order':high?'Confirm again and place':'Confirm and place order'}</button><button className="secondary" onClick={()=>setPreview(null)}>Cancel preview</button></div>}
        <div className="cart-note"><ShieldCheck size={18}/><span>Review your order before confirming. Allergen checks use catalogue data.</span></div>
        {cart?.limits&&Object.entries(cart.limits).some(([k,v])=>k==='allergens'?Array.isArray(v)&&v.length>0:v!=null)&&<button className="secondary" onClick={async()=>{try{setCart(await api<Cart>('/api/cart/reset-constraints',{}));setPreview(null);setHigh(false);}catch(e){setError((e as Error).message);}}}>Clear request filters</button>}
      </aside></div><PhotoCredits/></div>
    {locationOpen&&profile&&<LocationPicker profile={profile} close={()=>setLocationOpen(false)} saved={p=>{setProfile(p);setPreview(null);setHigh(false);refresh();}}/>}
    {drawer&&<button className="overlay cart-overlay" aria-label="Close cart" onClick={()=>setDrawer(false)}/>}
  </div>;
}
