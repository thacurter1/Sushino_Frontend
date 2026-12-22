(function(root){
 'use strict';
 const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 function rome(now){return Object.fromEntries(formatter.formatToParts(now).map(p=>[p.type,p.value]));}
 function dateKey(p){return p.year+'-'+p.month+'-'+p.day;}
 function lastDate(now){const day=new Date(dateKey(rome(now))+'T12:00:00Z');day.setUTCDate(day.getUTCDate()+1);return day.toISOString().slice(0,10);}
 const kitchenClosures=new Set(['2026-12-24','2026-12-25','2027-01-01']);
 function windows(date){
  if(kitchenClosures.has(date))return [];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return [];
  const d=new Date(date+'T12:00:00Z');
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==date)return [];
  const day=d.getUTCDay();
  return [...(day===0||day>=4?[[750,900]]:[]),[1170,day>=3&&day<=6?1380:1410]];
 }
 const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 function slots(date,now=new Date(),lunchOnly=false){
  const p=rome(now),today=dateKey(p),minimum=Number(p.hour)*60+Number(p.minute)+Number(p.second)/60+30;
  if(date<today||date>lastDate(now))return [];
  const out=[];
  for(const [start,end] of windows(date).filter(([start])=>!lunchOnly||start<900))for(let m=start;m+30<=end;m+=30){if(date>today||m>=minimum)out.push(clock(m)+'-'+clock(m+30));}
  return out;
 }
 function valid(mode,date,slot,now=new Date(),lunchOnly=false){return ['ritiro','delivery'].includes(mode)&&slots(date,now,lunchOnly).includes(slot);}
 function isLunchCart(cart,handles){return (cart.items||[]).some(item=>handles.includes(item.handle)||item.product_type==='Tropical Box Pranzo');}
 function isGiftOnlyCart(cart){const items=cart.items||[];return items.length>0&&items.every(item=>item.gift_card===true||item.handle==='tropical-gift-card');}
 function lunchNotice(date,now=new Date()){
  if(slots(date,now,true).length)return '';
  const today=dateKey(rome(now)),day=new Date(today+'T12:00:00Z');
  const pretty=value=>new Intl.DateTimeFormat('it-IT',{timeZone:'Europe/Rome',weekday:'long',day:'numeric',month:'long'}).format(new Date(value+'T12:00:00Z'));
  const closed=!windows(date).some(([start])=>start<900);
  const prefix=closed?'Nel giorno selezionato la cucina è chiusa a pranzo.':'Per il giorno selezionato non ci sono più fasce di pranzo prenotabili con almeno 30 minuti di anticipo.';
  let next='';
  for(let i=0;i<8;i++){
   const candidate=day.toISOString().slice(0,10);
   // Find the next actual lunch, even when outside today's preorder horizon.
   if(windows(candidate).some(([start])=>start<900)&&(candidate>today||slots(candidate,now,true).length)){next=candidate;break;}
   day.setUTCDate(day.getUTCDate()+1);
  }
  if(!next)return prefix+' Le Tropical Box Pranzo sono disponibili da giovedì a domenica, 12:30–15:00.';
  const opening=new Date(next+'T12:00:00Z');opening.setUTCDate(opening.getUTCDate()-1);
  const action=next>lastDate(now)?'Potrai preordinarlo da '+pretty(opening.toISOString().slice(0,10))+': accettiamo preordini solo per oggi e domani.':'Scegli questa data e una fascia di pranzo disponibile.';
  return prefix+' Le Tropical Box Pranzo si possono ordinare solo a pranzo. Prossimo pranzo disponibile: '+pretty(next)+', 12:30–15:00. '+action+' Per ordinare a cena, rimuovi le box pranzo e scegli gli altri piatti del menu.';
 }
 const giftLine='SUSHINO31 - 1 BOTTIGLIA PROSECCO OMAGGIO (verificare prodotti oltre 60 EUR e maggiore eta)';
 function dinner(date,slot,now=new Date()){
  const local=rome(now);
  return date==='2026-12-31'&&dateKey(local)===date&&clock(+local.hour*60 + +local.minute)>='19:30'&&slot>='19:30'&&slots(date,now).includes(slot);
 }
 function promo(cart,code,date,slot,now=new Date()){
  if(!code.trim())return '';
  if(code.trim().toUpperCase()!=='SUSHINO31')return 'Codice omaggio non valido. Correggilo o svuota il campo.';
  if(!dinner(date,slot,now))return 'Omaggio valido solo per la cena del 31 dicembre.';
  if(cart.currency!=='EUR'||!(cart.total_price>6000)||isGiftOnlyCart(cart))return 'Servono almeno 60,01 € di prodotti dopo gli sconti, consegna esclusa. Aggiungi prodotti o cancella il codice.';
  return giftLine;
 }
 function orderNote(note,apply){
  const clean=(note||'').split('\n').filter(line=>line!==giftLine).join('\n');
  return apply?[giftLine,clean].filter(Boolean).join('\n'):clean;
 }
 const api={slots,valid,windows,isLunchCart,isGiftOnlyCart,lastDate,lunchNotice,dinner,promo,orderNote,giftLine};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.SushinoServiceTime=api;
 if(typeof document==='undefined')return;
 function init(){
  const mode=document.getElementById('sushino-service-mode'),date=document.getElementById('sushino-service-date'),slot=document.getElementById('sushino-service-slot'),error=document.getElementById('sushino-service-error'),button=document.querySelector('[data-sushino-checkout]');
  if(!mode||!date||!slot||!button||mode.dataset.ready)return;
  mode.dataset.ready='true';let busy=false,lunchOnly=false,giftOnly=false;
  const serviceFields=document.getElementById('sushino-service-fields');
  const panel=document.getElementById('capodanno'),input=document.getElementById('capodanno-code'),info=document.getElementById('capodanno-info');
  let latestCart={};
  function showPromo(){
   if(!panel)return;
   panel.hidden=giftOnly||!dinner(date.value,slot.value);
   if(panel.hidden){input.value='';return;}
   const result=promo(latestCart,input.value,date.value,slot.value);
   info.textContent=result===giftLine?'Una bottiglia di Prosecco in omaggio per ordine, solo per maggiorenni. Non reinserire il codice al pagamento.':result||'Valido sopra 60 € di prodotti, consegna esclusa. Solo per maggiorenni.';
  }
  slot.addEventListener('change',showPromo);
  input?.addEventListener('input',showPromo);
  function showServiceFields(){if(serviceFields)serviceFields.hidden=giftOnly;for(const field of [mode,date,slot])field.required=!giftOnly;}
  const lunchHandles=(button.dataset.lunchHandles||'').split(',').filter(Boolean);
  const lunchMessage=()=>lunchNotice(date.value,new Date())||'Le Tropical Box Pranzo sono disponibili solo giovedì, venerdì, sabato e domenica, dalle 12:30 alle 15:00. Scegli una fascia di pranzo oppure rimuovi le box pranzo.';
  const keys={mode:'Sushino - Modalita',date:'Sushino - Data',slot:'Sushino - Fascia'};
  function populate(){
   const previous=slot.value;date.min=dateKey(rome(new Date()));date.max=lastDate(new Date());
   slot.replaceChildren(new Option('Scegli una fascia oraria',''));
   const available=slots(date.value,new Date(),lunchOnly);for(const s of available)slot.add(new Option(s.replace('-',' – '),s));
   if(available.includes(previous))slot.value=previous;
   slot.disabled=!date.value||available.length===0;
   showPromo();
   if(!giftOnly && kitchenClosures.has(date.value)){
    error.textContent='Il 24 e 25 dicembre e il 1° gennaio siamo chiusi sia per la consegna a domicilio sia per il ritiro. Puoi preordinare per il giorno successivo alla chiusura con un giorno di anticipo.';
   }else{
    error.textContent=!giftOnly && date.value && !available.length
     ? (lunchOnly?lunchMessage():'Nessuna fascia disponibile: puoi prenotare solo per oggi o domani.') : '';
   }
  }
  date.addEventListener('change',populate);mode.addEventListener('change',populate);
  document.addEventListener('sushino:cart-loaded',event=>{
   if(busy)return;giftOnly=isGiftOnlyCart(event.detail);showServiceFields();lunchOnly=isLunchCart(event.detail,lunchHandles);const a=event.detail.attributes||{};
   if(!mode.value)mode.value=a[keys.mode]==='Ritiro'?'ritiro':a[keys.mode]==='Consegna a domicilio'?'delivery':'';
   if(!date.value)date.value=a[keys.date]||dateKey(rome(new Date()));
   latestCart=event.detail;
   const old=slot.value||a[keys.slot];populate();if(slots(date.value,new Date(),lunchOnly).includes(old))slot.value=old;
   if(!input?.value&&latestCart.note?.split('\n').includes(giftLine)&&dinner(date.value,slot.value)&&input)input.value='SUSHINO31';
   showPromo();
  });
  button.addEventListener('click',async event=>{
   event.preventDefault();if(busy)return;
   if(!giftOnly&&!valid(mode.value,date.value,slot.value,new Date(),lunchOnly)){
    populate();
    if(kitchenClosures.has(date.value)){date.focus();return;}
    error.textContent=lunchOnly?lunchMessage():'Scegli ritiro o consegna, giorno e una fascia ancora disponibile (almeno 30 minuti di anticipo).';
    (!mode.value?mode:!date.value?date:slot).focus();return;
   }
   busy=true;button.disabled=true;mode.disabled=true;date.disabled=true;slot.disabled=true;button.setAttribute('aria-disabled','true');const label=button.textContent;button.textContent='Salvataggio orario…';error.textContent='';
   try{
    if(giftOnly){
     const base=button.dataset.root||'/';
     const check=await fetch(base+'cart.js');
     if(!check.ok)throw Error('Non riesco a verificare il carrello. Riprova.');
     const latest=await check.json();
     if(!isGiftOnlyCart(latest)){giftOnly=false;showServiceFields();lunchOnly=isLunchCart(latest,lunchHandles);populate();throw Error('Il carrello contiene anche cibo: scegli ritiro o consegna e una fascia oraria.');}
     const attributes={[keys.mode]:'',[keys.date]:'',[keys.slot]:''};
     const saved=await fetch(base+'cart/update.js',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({attributes,note:orderNote(latest.note,false)})});
     if(!saved.ok)throw Error('Non riesco ad aggiornare il carrello. Riprova.');
     const confirmed=await saved.json();
     if(!confirmed.item_count||!isGiftOnlyCart(confirmed)||Object.entries(attributes).some(([k,v])=>(confirmed.attributes?.[k]||'')!==v))throw Error('Il carrello è cambiato: riaprilo e riprova.');
     window.location.assign(button.dataset.checkoutUrl);return;
    }
    const attributes={[keys.mode]:mode.value==='ritiro'?'Ritiro':'Consegna a domicilio',[keys.date]:date.value,[keys.slot]:slot.value};
    const base=button.dataset.root||'/';
    const current=button.sushinoVerifiedCart||latestCart;
    const code=input?.value||'';
    const result=promo(current,code,date.value,slot.value);
    if(result&&result!==giftLine)throw Error(result);
    const note=orderNote(current.note,result===giftLine);
    const response=await fetch(base+'cart/update.js',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({attributes,...(note!==(current.note||'')?{note}:{})})});
    if(!response.ok)throw Error('Non riesco a salvare l’orario. Riprova.');
    const cart=await response.json();
    if((cart.note||'')!==note||promo(cart,code,date.value,slot.value)!==result)throw Error('Carrello cambiato. Riaprilo e verifica il codice omaggio.');
    if(!cart.item_count||Object.entries(attributes).some(([k,v])=>cart.attributes?.[k]!==v))throw Error('Carrello o orario non confermato. Riapri il carrello e riprova.');
    lunchOnly=isLunchCart(cart,lunchHandles);
    if(!valid(mode.value,date.value,slot.value,new Date(),lunchOnly)){populate();throw Error(lunchOnly?lunchMessage():'La fascia è scaduta durante il salvataggio. Scegli un nuovo orario.');}
    window.location.assign(button.dataset.checkoutUrl);
   }catch(e){error.textContent=e.message||'Collegamento non riuscito. Riprova.';}
   finally{busy=false;button.disabled=false;mode.disabled=false;date.disabled=false;slot.disabled=false;button.removeAttribute('aria-disabled');button.textContent=label;}
  });
  populate();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})(typeof globalThis!=='undefined'?globalThis:this);
