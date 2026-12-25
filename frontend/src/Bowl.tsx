export function Bowl(){
  const grains=Array.from({length:83},(_,i)=>{
    const a=i*2.39996,r=8+Math.sqrt(i/83)*53;
    return <ellipse key={i} cx={105+Math.cos(a)*r} cy={107+Math.sin(a)*r} rx="3.8" ry="1.8" transform={'rotate('+((i*37)%180)+' '+(105+Math.cos(a)*r)+' '+(107+Math.sin(a)*r)+')'} fill={['#fff0bc','#efc675','#f9dd91'][i%3]}/>;
  });
  return <svg className="bowl-art" viewBox="0 0 220 220" role="img" aria-label="Illustrated bowl of rice and vegetables">
    <defs><radialGradient id="plate"><stop stopColor="#fffaf0"/><stop offset=".78" stopColor="#f3e4cc"/><stop offset="1" stopColor="#d6b991"/></radialGradient><radialGradient id="food"><stop stopColor="#e8a342"/><stop offset="1" stopColor="#bd6324"/></radialGradient></defs>
    <ellipse cx="111" cy="117" rx="98" ry="96" fill="#784019" opacity=".16"/>
    <circle cx="108" cy="108" r="99" fill="url(#plate)" stroke="#c9a57e" strokeWidth="2"/>
    <circle cx="108" cy="108" r="84" fill="url(#food)" stroke="#ddc29e" strokeWidth="3"/>
    {grains}
    {Array.from({length:20},(_,i)=>{const a=i*2.4,r=13+Math.sqrt(i/20)*37;const x=139+Math.cos(a)*r*.72,y=93+Math.sin(a)*r;return <g key={i} transform={'translate('+x+' '+y+') rotate('+i*31+')'}><rect x="-6" y="-5" width="12" height="10" rx="3" fill={i%3===0?'#9b421e':'#e77825'} stroke="#b45d24"/><path d="M-3 -2 L3 -3" stroke="#f5b154" strokeWidth="1.5"/></g>})}
    {Array.from({length:18},(_,i)=>{const a=i*2.4,r=7+Math.sqrt(i/18)*31;return <ellipse key={i} cx={109+Math.cos(a)*r} cy={148+Math.sin(a)*r*.65} rx="7" ry="3.5" fill={i%2?'#4e792c':'#729442'} transform={'rotate('+i*33+' '+(109+Math.cos(a)*r)+' '+(148+Math.sin(a)*r*.65)+')'}/>})}
    {Array.from({length:12},(_,i)=><path key={i} d="M0 0 Q-10 -10 0 -15 Q9 -8 0 0" fill={i%2?'#438345':'#64994b'} transform={'translate('+(82+(i%4)*12)+' '+(68+Math.floor(i/4)*8)+') rotate('+i*37+')'}/>)}
    <path d="M48 139 Q53 160 76 165 L81 143 Z" fill="#d5a62e" stroke="#f4dc72" strokeWidth="3"/>
    <path d="M52 142 L77 160 M60 144 L76 157 M69 143 L78 155" stroke="#fff0a3" strokeWidth="1.4"/>
  </svg>;
}
