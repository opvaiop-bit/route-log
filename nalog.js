/* ===== PUTNI NALOG (Route Log) ===== */
(function(){
const LIB="lib/";
const loadS=src=>new Promise((ok,no)=>{if(document.querySelector(`script[src="${src}"]`))return ok();const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>no(new Error("ne mogu da učitam "+src));document.head.appendChild(s)});
const getB=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(u+" → "+r.status);return new Uint8Array(await r.arrayBuffer())};
const two=n=>String(n).padStart(2,"0");
const ds=d=>d?dS(d):"";
const dsY=d=>{const x=toISO(d);if(!x)return"";const[y,m,dd]=x.split("-");return `${dd}.${m}.${y}`};
// holandska slova iz poštanskog broja (2676 LL Maasdijk) nisu deo mesta
const tc=s=>tc0(s).split(" / ").map(x=>x.replace(/^(?!DE |LA |LE |EL |ST )[A-Z]{2} (?=[A-ZČĆŠŽĐ])/,"").replace(/^DE /,"De ")).join(" / ");
const tc0=s=>String(s||"").replace(/\b([A-ZÄÖÜČĆŠŽĐ])([A-ZÄÖÜČĆŠŽĐ]{2,})\b/g,(m,a,b)=>a+b.toLowerCase());
const cc=s=>(String(s||"").match(/\(([A-Z]{1,3})\)(?!.*\([A-Z]{1,3}\))/)||[])[1]||"";
const fmtNum=(v,dec)=>{const n=numOf(v);if(n==null)return v||"";return n.toLocaleString("sr-RS",{minimumFractionDigits:dec,maximumFractionDigits:dec})};
const minOf=t=>{const m=String(t||"").match(/(\d{1,2}):(\d{2})/);return m?(+m[1])*60+(+m[2]):null};
const ts=(d,t)=>{const x=toISO(d),m=minOf(t);if(!x||m==null)return null;return dt(x).getTime()+m*60000};
let NL=null,PDFB=null;

function defaultPeriod(){const m=monday(iso(new Date()));return [iso(m),iso(plus(m,6))]}

window.nalogPop=function(){popStack=[];const[a,b]=defaultPeriod();
 const ime=(()=>{try{return localStorage.getItem("rl_ime_nalog")}catch(e){return null}})()||ME.ime||"";
 const ime2=POS.length?POS[0].ime:"";
 showPop("📄 Putni nalog",`<div class="help"><p>Izaberi period. Aplikacija sama sklopi nalog iz tvojih upisa: zadatke, vožnju po danima (deljenu u ponoć), gorivo, agregat, mesta utovara i istovara, troškove i početno i krajnje stanje.</p>
 <div class="crow"><label class="cf"><span>Od</span><input type="date" id="n_od" value="${a}"></label><label class="cf"><span>Do</span><input type="date" id="n_do" value="${b}"></label></div>
 <label class="cf"><span>1. ime vozača (kako te vodi firma)</span><input id="n_ime" value="${esc(ime)}"></label>
 <label class="cf"><span>2. ime vozača (samo za dvojnu posadu)</span><input id="n_ime2" value="${esc(ime2)}"></label>
 <button class="cbtn" data-act="nalogNext">Dalje: pregled podataka ›</button></div>`)};

/* ---- sklapanje podataka ---- */
function voznjaPoDanima(od,doo){
 const all=(DB.kilometraza||[]).filter(r=>!r.obrisano).map(r=>({r,t:ts(r.date,r.time)})).filter(x=>x.t!=null).sort((x,y)=>x.t-y.t||(x.r.redni_broj||0)-(y.r.redni_broj||0));
 const segs=[];let drv=false,st=0,who="",pz=0;
 for(const{r,t}of all){const tp=String(r.tip||"");
  if(DRIVE_START.test(tp)){if(drv)segs.push([st,t,who,pz]);drv=true;st=t;who=String(r.za_volanom||"");pz=0}
  else if(drv&&PAUSE_MIN.test(tp)){pz+=(+tp.match(PAUSE_MIN)[1])*60000}
  else if(DRIVE_STOP.test(tp)&&drv){segs.push([st,t,who,pz]);drv=false}}
 const ids=["",...POS.map(c=>String(c.id))];
 // delovi vožnje po danu (podela u ponoć); pauze iz komada se oduzimaju srazmerno
 const parts=[];
 for(const[s,e,w,p]of segs){if(e-s>14*3600000)continue;const k=(e-s-p)/(e-s||1);
  let a=s;while(a<e){const k0=iso(new Date(a));const b=Math.min(e,dt(k0).getTime()+864e5);parts.push({d:k0,a,b,min:Math.max(0,Math.round((b-a)*k/60000)),col:ids.indexOf(w)>0?"2":"1"});a=b}}
 const out=[];
 for(let d=dt(od);iso(d)<=doo;d=plus(d,1)){const k=iso(d);let v1=0,v2=0;
  const pp=parts.filter(x=>x.d==k);
  // očitavanje sa table („Dnevna vožnja H:MM“) – samo kad vozi jedan vozač
  let rd=null;if(!POS.length)(DB.kilometraza||[]).filter(r=>!r.obrisano&&toISO(r.date)==k).forEach(r=>{const m=String(r.notes||"").match(/Dnevna vožnja\s*(\d{1,2}):(\d{2})/i);const t=ts(r.date,r.time);if(m&&t!=null&&(!rd||t>rd.t))rd={t,v:(+m[1])*60+(+m[2])}});
  if(rd){v1=rd.v+pp.filter(x=>x.col=="1"&&x.a>=rd.t).reduce((s,x)=>s+x.min,0)+pp.filter(x=>x.col=="1"&&x.a<rd.t&&x.b>rd.t).reduce((s,x)=>s+Math.round(x.min*(x.b-rd.t)/(x.b-x.a)),0)}
  else v1=pp.filter(x=>x.col=="1").reduce((s,x)=>s+x.min,0);
  v2=pp.filter(x=>x.col=="2").reduce((s,x)=>s+x.min,0);
  // zbir sa table koji je vozač potvrdio na kraju smene, već podeljen u ponoć: [v1 25.12.26 3:05]
  const vt=[0,0];let ima=false,do_=0;(DB.kilometraza||[]).filter(r=>!r.obrisano).forEach(r=>{for(const m of String(r.notes||"").matchAll(/\[v([12]) (\d\d\.\d\d\.\d\d) (\d+):(\d\d)\]/g))if(toISO(m[2])==k){ima=true;vt[m[1]-1]+=(+m[3])*60+(+m[4]);do_=Math.max(do_,ts(r.date,r.time)||0)}});
  if(ima){v1=vt[0]+pp.filter(x=>x.col=="1"&&x.a>=do_).reduce((s,x)=>s+x.min,0);v2=vt[1]+pp.filter(x=>x.col=="2"&&x.a>=do_).reduce((s,x)=>s+x.min,0)}
  out.push({d:k,v1,v2})}
 return out}

function trailerAt(d){const x=toISO(d);
 const z=(DB.zamena_prikolice||[]).filter(r=>/zaka/i.test(r.tip||"")&&toISO(r.datum)&&toISO(r.datum)<=x).sort((a,b)=>(toISO(b.datum)+(b.vreme||"")).localeCompare(toISO(a.datum)+(a.vreme||"")))[0];
 if(z)return z.reg_broj_prikolice||"";
 const s=(DB.stanje||[]).filter(r=>toISO(r.datum)<=x).sort((a,b)=>toISO(b.datum).localeCompare(toISO(a.datum)))[0];return s?s.tp||"":""}

function buildN(od,doo,ime,ime2){
 const inP=d=>{const x=toISO(d);return x&&x>=od&&x<=doo};
 const st=(DB.stanje||[]).filter(r=>!r.obrisano);
 const poc=st.filter(r=>r.tip=="početno"&&toISO(r.datum)<=doo&&toISO(r.datum)>=iso(plus(dt(od),-1))).sort((a,b)=>toISO(a.datum).localeCompare(toISO(b.datum)))[0]
        ||st.filter(r=>r.tip=="krajnje"&&toISO(r.datum)<od).sort((a,b)=>toISO(b.datum).localeCompare(toISO(a.datum)))[0];
 const zav=st.filter(r=>r.tip=="krajnje"&&inP(r.datum)).sort((a,b)=>(toISO(b.datum)+(b.vreme||"")).localeCompare(toISO(a.datum)+(a.vreme||"")))[0];
 const km=(DB.kilometraza||[]).filter(r=>inP(r.date)).map(r=>({r,t:ts(r.date,r.time)})).filter(x=>x.t!=null).sort((a,b)=>a.t-b.t);
 const first=km[0];
 const odTxt=first?`${ds(first.r.date)}  ${first.r.time}`:`${ds(od)}  00:01`;
 const tegljac=(poc&&poc.tk)||((DB.gorivo||[]).filter(r=>r.tk).sort((a,b)=>(toISO(b.date)||"").localeCompare(toISO(a.date)||""))[0]||{}).tk||"";
 // zadaci
 // dodatni utovar/istovar (uz) ide odmah ispod svoje ture
 const redZ=r=>{const p=r.uz&&(DB.zadaci||[]).find(x=>String(x.id)==String(r.uz))||r;const u=(p.prekacenje||{}).preuzeo;return((u&&u.d)||toISO(p.pu_date)||"")+"|"+p.id+"|"+(r.uz?"1"+r.id:"0")};
 // prekačenje: predata tura se završava, a preuzeta počinje na mestu prekačenja
 const bilo={};const prekR=r=>{const g=r.uz||r.id,k=((r.uz?(DB.zadaci||[]).find(x=>String(x.id)==String(r.uz)):r)||{}).prekacenje;if(!k)return r;let o={...r};
  if(k.preuzeo&&(r.pu_addr||r.pu_date||!r.uz)){if(r.uz)return null;o._pk=1;o.pu_addr=k.preuzeo.m;o.pu_date=k.preuzeo.d;o._tp=k.preuzeo.reg}
  if(k.predao){if(k.predao.reg)o._tp=k.predao.reg;if((r.de_addr||r.de_date||!r.uz)&&!(k.predao.is||[]).includes(r.de_addr)){if(bilo[g])return null;bilo[g]=1;o._pk=1;o.de_addr=k.predao.m;o.de_date=k.predao.d}}
  return o};
 const zad=(DB.zadaci||[]).filter(r=>!r.otkazan&&!r.obrisano).sort((a,b)=>redZ(a).localeCompare(redZ(b))).map(prekR).filter(r=>r&&(inP(r.pu_date)||inP(r.de_date)||(toISO(r.pu_date)<od&&(!r.done||toISO(r.de_date)>=od))))
  .slice(0,11)
  .map(r=>{const a=tc(placeOf(r.pu_addr)),b=tc(placeOf(r.de_addr));const ca=cc(r.pu_addr),cb=cc(r.de_addr);
   return [a,ds(r.pu_date),b,ds(r.de_date),r._tp||trailerAt(r.pu_date),ca&&cb?`${ca} – ${cb}`:"",r._pk?"prekačenje":""]});
 // vožnja
 const voz=voznjaPoDanima(od,doo);
 // gorivo
 const gor=(DB.gorivo||[]).filter(r=>inP(r.date)).sort((a,b)=>(toISO(a.date)+" "+(a.time||"")).localeCompare(toISO(b.date)+" "+(b.time||"")));
 const mestoG=r=>{const m=String(r.notes||"").match(/^[\s\S]*?\([A-Z]{1,3}\)/);const p=placeOf(m?m[0]:String(r.notes||"").split(/[.,]/)[0]);return p.replace(/\s*\([A-Z]{1,3}\)$/,"")};
 const drz=r=>cc(r.notes)||"";
 const gorivoK=gor.filter(r=>numOf(r.gorivo_k)||numOf(r.adblue)).slice(0,6).map(r=>[ds(r.date),drz(r),mestoG(r),fmtNum(r.km,0),fmtNum(r.gorivo_k,2),fmtNum(r.adblue,2),nacinOf(r)]);
 const thermo=gor.filter(r=>numOf(r.gorivo_p)).slice(0,5).map(r=>{const h=(String(r.notes||"").match(/(\d[\d.]*)\s*h\b/)||[])[1]||"";return [ds(r.date),drz(r),mestoG(r),r.tp||trailerAt(r.date),h,fmtNum(r.gorivo_p,2),nacinOf(r)]});
 // prikolice: početak / kraj
 const prik=[];const addP=(reg,h,l,end)=>{if(!reg)return;let p=prik.find(x=>x[0]==reg);if(!p){if(prik.length>=3)return;p=[reg,"","","",""];prik.push(p)}if(end){p[3]=h||p[3];p[4]=l||p[4]}else if(!p[1]){p[1]=h||"";p[2]=l||""}};
 if(poc&&poc.tp)addP(poc.tp,fmtNum(poc.agregat_h,0),poc.gorivo_agregat?fmtNum(poc.gorivo_agregat,0):"",false);
 (DB.zamena_prikolice||[]).filter(r=>inP(r.datum)&&!/očitavanje/i.test(r.tip||"")).sort((a,b)=>(toISO(a.datum)+(a.vreme||"")).localeCompare(toISO(b.datum)+(b.vreme||""))).forEach(r=>{
  const end=/otka/i.test(r.tip||"");addP(r.reg_broj_prikolice,fmtNum(r.radni_sati_agregata,0),r.kolicina_goriva||"",end)});
 if(zav&&zav.tp)addP(zav.tp,fmtNum(zav.agregat_h,0),zav.gorivo_agregat?fmtNum(zav.gorivo_agregat,0):"",true);
 // mesta
 const mesta=[];const isArr=t=>/dolazak/i.test(t),isDep=t=>/kraj (utovara|istovara)|polazak/i.test(t);
 const city=x=>tc(placeOf(x)||"").replace(/\s*\([A-Z]{1,3}\)$/,"").toLowerCase();
 const crd=c=>{const m=String(c||"").match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);return m?[+m[1],+m[2]]:null};
 const same=(L,r)=>{const a=L._c,b=crd(r.coord);if(a&&b){const dy=(a[0]-b[0])*111,dx=(a[1]-b[1])*111*Math.cos(a[0]*Math.PI/180);if(Math.hypot(dx,dy)<3)return true}
  const c1=L._city,c2=city(r.mesto);return !!c1&&!!c2&&(c1==c2||String(r.mesto||"").toLowerCase().includes(c1)||String(L._raw||"").toLowerCase().includes(c2))};
 let lastT=0;for(const{r,t}of km){const tp=String(r.tip||""),pl=tc(placeOf(r.mesto)||r.mesto||"").replace(/^(Shell|Esso|Aral|Total|OMV|Agip|Eni)?\s*Autohof\s+/i,""),L=mesta[mesta.length-1];
  if(isDep(tp)||isArr(tp))lastT=t;
  if(isDep(tp)){if(L&&same(L,r)){L[3]=ds(r.date);L[4]=r.time;if(!L[5])L[5]=fmtNum(r.km,0);if(!L._c)L._c=crd(r.coord)}
   else{const R=[pl,"","",ds(r.date),r.time,fmtNum(r.km,0)];R._c=crd(r.coord);R._city=city(r.mesto);R._raw=r.mesto;mesta.push(R)}}
  else if(isArr(tp)){if(L&&same(L,r)&&!L[3])continue;const R=[pl,ds(r.date),r.time,"","",fmtNum(r.km,0)];R._c=crd(r.coord);R._city=city(r.mesto);R._raw=r.mesto;mesta.push(R)}}
 const lastK=[...km].reverse().find(x=>/kraj radnog|odmor/i.test(x.r.tip||"")&&!/polazak/i.test(x.r.tip||""));
 if(lastK&&lastK.t>lastT){const L=mesta[mesta.length-1];if(!L||!same(L,lastK.r)){const R=[tc(placeOf(lastK.r.mesto)||lastK.r.mesto||""),ds(lastK.r.date),lastK.r.time,"","",fmtNum(lastK.r.km,0)];mesta.push(R)}}
 // procena polaska/dolaska koji nije upisan: iz prvog i poslednjeg upisa oko mesta i razdaljine (70 km/h)
 const VM=70,dist=(x,y)=>{const k1=numOf(x.r.km),k2=numOf(y.r.km);if(k1!=null&&k2!=null&&k2>=k1&&k2-k1<1500)return k2-k1;
  const a=crd(x.r.coord),b=crd(y.r.coord);return a&&b?Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*111*Math.cos(a[0]*Math.PI/180))*1.25:null};
 const r5=t=>Math.round(t/300000)*300000,put=(R,i,t,ex)=>{const x=new Date(t);R[i]=ds(iso(x));R[i+1]=two(x.getHours())+":"+two(x.getMinutes());if(!ex)(R._pr=R._pr||{})[i]=1},
  STOP=/kraj radnog|početak (dnevnog|nedeljnog)? ?odmora|^pauza/i,GO=/nastavak vožnje|početak vožnje|^ukrcavanje/i;
 const at=R=>ts(R[1],R[2]),dp=R=>ts(R[3],R[4]);
 mesta.forEach((R,i)=>{
  if(R[2]&&!R[4]&&i<mesta.length-1){const t0=at(R),nx=mesta[i+1],tn=at(nx)??dp(nx);if(t0==null||tn==null)return;
   const w=km.filter(x=>x.t>=t0&&x.t<=tn),k=w.findIndex(x=>!same(R,x.r));if(k<1)return;
   const L=w[k-1],F=w[k],d=dist(L,F);if(GO.test(L.r.tip||""))return put(R,3,L.t,1);if(d==null)return;put(R,3,Math.min(F.t,Math.max(L.t,r5(F.t-d/VM*3600000))))}
  else if(!R[2]&&R[4]&&i>0){const t1=dp(R),pv=mesta[i-1],tp=dp(pv)??at(pv);if(t1==null||tp==null)return;
   const w=km.filter(x=>x.t>=tp&&x.t<=t1);let k=w.length-1;while(k>=0&&same(R,w[k].r))k--;if(k<0||k==w.length-1)return;
   const L=w[k],F=w[k+1],d=dist(L,F);if(STOP.test(F.r.tip||""))return put(R,1,F.t,1);if(d==null)return;put(R,1,Math.max(L.t,Math.min(F.t,r5(L.t+d/VM*3600000))))}});
 // troškovi
 // putarine zbirno po danu, državi i valuti; svaka vrsta plaćanja u svoju tabelu obrasca
 const PUT=/putarin|mostarin|tunel|\bmaut|\btoll|peage|péage|pedaggio|diodia/i,vlt=r=>(String(r.svota||"").toUpperCase().match(/[A-Z]{3}/)||["EUR"])[0],
  izn=v=>{let t=String(v??"").replace(/[^\d.,]/g,"");if(/,\d{1,2}$/.test(t))t=t.replace(/\./g,"").replace(",",".");else if(/^\d{1,3}([.,]\d{3})+$/.test(t))t=t.replace(/[.,]/g,"");else t=t.replace(/,/g,"");const n=parseFloat(t);return isFinite(n)?n:null},
  skr=t=>{const o=[],g={};(DB[t]||[]).filter(r=>!r.obrisano&&inP(r.datum)).sort((a,b)=>toISO(a.datum).localeCompare(toISO(b.datum))).forEach(r=>{const n=izn(r.svota),q={naziv:r.naziv||"",d:toISO(r.datum),dr:r.drzava||"",kar:/^R$|routex|rutex|ruteks|\bOMV\b/i.test(r.tip_kartice||"")||t=="troskovi_kredit"&&/vinjet|vignet/i.test(r.naziv||"")?"R":r.tip_kartice||"",n,v:vlt(r),br:1};
   if(PUT.test(q.naziv)&&n!=null){const k=[q.d,q.dr,q.v].join("|");if(g[k]){g[k].n+=n;g[k].br++;return}g[k]=q}o.push(q)});
   return o.map(q=>({naziv:q.br>1?`Putarine (${q.br})`:q.naziv,d:ds(q.d),dr:q.dr,kar:q.kar,sv:q.n==null?"":q.n.toLocaleString("sr-RS",{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:true})+" "+q.v}))};
 const tro={kredit:skr("troskovi_kredit"),gotovina:skr("troskovi_gotovina"),bez:skr("troskovi_bez_racuna")};
 const doTxt=`${ds(doo)}  23:59`;
 return{godina:od.slice(0,4),ime,ime2,od:odTxt,do:doTxt,tegljac,zadaci:zad,voz,gorivoK,thermo,datumDole:dsY(doo),
  p2:{pocGorivo:poc&&poc.gorivo_rez?fmtNum(poc.gorivo_rez,0)+" L":"",pocKomp:poc&&poc.kompjuter_l?fmtNum(poc.kompjuter_l,0)+" L":"",
   zavGorivo:zav&&zav.gorivo_rez?fmtNum(zav.gorivo_rez,0)+" L":"",zavKomp:zav&&zav.kompjuter_l?fmtNum(zav.kompjuter_l,0)+" L":"",prik,mesta:mesta.slice(0,15),troskovi:tro},
  _poc:poc,_zav:zav,_od:od,_do:doo}}

/* ---- pregled ---- */
const hm2=n=>[String(Math.floor(n/60)),two(n%60)];
window.nalogReview=function(){const od=gv("n_od"),doo=gv("n_do");if(!od||!doo||od>doo){alert("Izaberi ispravan period.");return}
 const ime=gv("n_ime"),ime2=gv("n_ime2");try{localStorage.setItem("rl_ime_nalog",ime)}catch(e){}
 NL=buildN(od,doo,ime,ime2);const N=NL,P=N.p2;
 const warn=[];if(!N._poc)warn.push("Nema početnog stanja – gorivo i kompjuter na početku ostaju prazni.");if(!N._zav)warn.push("Nema krajnjeg stanja u periodu – upiši ga na kraju nedelje (🏁 Krajnje stanje).");
 [["kredit",9,"na kredit"],["gotovina",11,"u gotovini"],["bez",3,"bez računa"]].forEach(([k,n,l])=>{if(P.troskovi[k].length>n)warn.push(`Troškova ${l} ima ${P.troskovi[k].length}, a na obrazac staje ${n}. Ostali se ne vide u PDF-u: ${P.troskovi[k].slice(n).map(r=>r.naziv+" "+r.sv).join(", ")}.`)});
 const sumV=k=>N.voz.reduce((s,x)=>s+x[k],0);
 let h=`<div class="help">${warn.map(w=>`<p class="cerr">${esc(w)}</p>`).join("")}
 <h4>Zadaci (${N.zadaci.length})</h4><ul>${N.zadaci.map(r=>`<li>${esc(r[0])} ${esc(r[1])} → ${esc(r[2])} ${esc(r[3])} · ${esc(r[4])}${r[6]?" · <b>"+r[6]+"</b>":""}</li>`).join("")||"<li>—</li>"}</ul>
 <h4>Vožnja po danima (h:min)</h4><p class="chint">Podeljeno u ponoć. Možeš da ispraviš pre pravljenja PDF-a.</p>
 <table style="font-size:20px;border-collapse:collapse">${N.voz.map((x,i)=>`<tr><td style="padding:4px 10px">${ds(x.d)}</td><td><input id="v1_${i}" value="${hm2(x.v1).join(":")}" style="width:80px;font-size:20px"></td>${(N.ime2||POS.length)?`<td><input id="v2_${i}" value="${hm2(x.v2).join(":")}" style="width:80px;font-size:20px"></td>`:""}</tr>`).join("")}
 <tr><td style="padding:4px 10px"><b>Ukupno</b></td><td><b>${hm2(sumV("v1")).join(":")}</b></td>${(N.ime2||POS.length)?`<td><b>${hm2(sumV("v2")).join(":")}</b></td>`:""}</tr></table>
 <h4>Gorivo</h4><ul>${N.gorivoK.map(r=>`<li>${r.map(esc).join(" · ")}</li>`).join("")||"<li>—</li>"}</ul>
 <h4>Agregat</h4><ul>${N.thermo.map(r=>`<li>${r.map(esc).join(" · ")}</li>`).join("")||"<li>—</li>"}</ul>
 <h4>Početno / krajnje</h4><ul><li>Gorivo: ${esc(P.pocGorivo||"—")} → ${esc(P.zavGorivo||"—")}</li><li>Kompjuter: ${esc(P.pocKomp||"—")} → ${esc(P.zavKomp||"—")}</li>${P.prik.map(p=>`<li>${esc(p[0])}: ${esc(p[1]||"—")} h → ${esc(p[3]||"—")} h</li>`).join("")}</ul>
 <h4>Mesta (${P.mesta.length})</h4>${P.mesta.some(r=>r._pr)?`<p class="chint">≈ znači da vreme nije bilo upisano, pa ga je aplikacija procenila.</p>`:""}<ul>${P.mesta.map(r=>`<li>${esc(r[0])} · dol. ${r._pr&&r._pr[1]?"≈ ":""}${esc(r[1])} ${esc(r[2])} · pol. ${r._pr&&r._pr[3]?"≈ ":""}${esc(r[3])} ${esc(r[4])} · ${esc(r[5])} km</li>`).join("")||"<li>—</li>"}</ul>
 <h4>Troškovi</h4>${[["kredit","Firmina kartica"],["gotovina","Gotovina ili moja kartica"],["bez","Bez računa"]].map(([k,l])=>P.troskovi[k].length?`<p><b>${l}</b></p><ul>${P.troskovi[k].map(r=>`<li>${[r.naziv,r.d,r.dr,r.sv].filter(Boolean).map(esc).join(" · ")}</li>`).join("")}</ul>`:"").join("")||"<ul><li>—</li></ul>"}
 <button class="cbtn" data-act="nalogPdf">📄 Napravi PDF</button><div id="n_pdf"></div></div>`;
 showPop("📄 Nalog "+ds(od)+" – "+ds(doo),h)};

/* ---- PDF ---- */
window.nalogPdf=async function(){const N=NL;if(!N)return;const box=document.getElementById("n_pdf");box.innerHTML=`<p class="chint">Pravim PDF…</p>`;
 try{
  N.voz.forEach((x,i)=>{const a=document.getElementById("v1_"+i),b=document.getElementById("v2_"+i);if(a)x.v1=minOf(a.value)||0;if(b)x.v2=minOf(b.value)||0});
  await loadS(LIB+"pdf-lib.min.js");await loadS(LIB+"fontkit.umd.min.js");
  const{PDFDocument,rgb}=PDFLib;
  const[tpl,fr,fb]=await Promise.all([getB(LIB+"putni_nalog.pdf"),getB(LIB+"DejaVuSans.ttf"),getB(LIB+"DejaVuSans-Bold.ttf")]);
  const doc=await PDFDocument.load(tpl);doc.registerFontkit(fontkit);
  const R=await doc.embedFont(fr,{subset:true}),B=await doc.embedFont(fb,{subset:true});
  const[p1,p2]=doc.getPages();const ink=rgb(0.05,0.1,0.45);
  const T=(pg,s,x,y,size=7,bold=false,maxW=0)=>{if(s==null||s==="")return;s=String(s);const f=bold?B:R;let z=size;if(maxW)while(z>4.5&&f.widthOfTextAtSize(s,z)>maxW)z-=0.25;pg.drawText(s,{x,y,size:z,font:f,color:ink})};
  T(p1,N.godina,365.2,744.2,9,true);T(p1,N.ime,121.7,707.2,7.5,true,150);
  T(p1,N.od,283.0,707.2,7);T(p1,N.do,373.3,707.2,7);T(p1,N.tegljac,483.6,693.2,9,true);
  if(N.ime2){T(p1,N.ime2,121.7,690.2,7.5,true,150);T(p1,N.od,283.0,690.2,7);T(p1,N.do,373.3,690.2,7)}
  const zx=[[64.3,138],[206.4,36],[244.9,122],[371.5,44],[419.0,62],[485,80]];
  N.zadaci.forEach((r,i)=>{r.slice(0,6).forEach((v,j)=>T(p1,v,zx[j][0],605.2-18.1*i,6.6,false,zx[j][1]));
   // napomena u praznom polju desno od relacije
   if(r[6]){T(p1,"preka-",536.7,608.2-18.1*i,5.6,false,18.5);T(p1,"čenje",536.7,601.6-18.1*i,5.6,false,18.5)}});
  let s1=0,s2=0;const dual=!!N.ime2;
  N.voz.slice(0,13).forEach((x,i)=>{const y=354.1-18.1*i;s1+=x.v1;s2+=x.v2;T(p1,ds(x.d),57.5,y,6.8);const a=hm2(x.v1);T(p1,a[0],107.2,y,7.5,true);T(p1,a[1],139.7,y,7.5,true);
   if(dual){const b=hm2(x.v2);T(p1,b[0],172.2,y,7.5,true);T(p1,b[1],204.7,y,7.5,true)}});
  const yU=354.1-18.1*13,u1=hm2(s1);T(p1,u1[0],107.2,yU,7.5,true);T(p1,u1[1],139.7,yU,7.5,true);if(dual){const u2=hm2(s2);T(p1,u2[0],172.2,yU,7.5,true);T(p1,u2[1],204.7,yU,7.5,true)}
  const gx=[[242.9,36],[281.4,20],[304.1,110],[418.7,42],[463.2,38],[504.7,25],[534,20]];
  N.gorivoK.forEach((r,i)=>r.forEach((v,j)=>T(p1,v,gx[j][0],341.9-18.1*i,6.3,false,gx[j][1])));
  const tx=[[242.9,36],[281.4,20],[304.1,95],[403.3,50],[456.6,34],[493.8,29],[529,24]];
  N.thermo.forEach((r,i)=>r.forEach((v,j)=>T(p1,v,tx[j][0],191.2-18.1*i,6.3,false,tx[j][1])));
  T(p1,N.datumDole,64.1,13.7,8,true);
  const P=N.p2;T(p2,P.pocGorivo,160.7,746.1,8,true);T(p2,P.pocKomp,160.7,714.3,8,true);T(p2,P.zavGorivo,430.6,746.1,8,true);T(p2,P.zavKomp,430.6,714.3,8,true);
  const py=[[687.6,671.3],[655.0,638.8],[622.5,606.2]];
  P.prik.forEach((r,i)=>{const[y1,y2]=py[i];T(p2,r[0],185.1,y1,8,true);T(p2,r[1],176.3,y2,8);T(p2,r[2],246.8,y2,8);T(p2,r[0],185.1+269.9,y1,8,true);T(p2,r[3],176.3+269.9,y2,8);T(p2,r[4],246.8+269.9,y2,8)});
  const mx=[[43.7,130],[178.9,40],[221.4,40],[263.8,40],[306.3,46],[356.6,60]];
  P.mesta.forEach((r,i)=>r.forEach((v,j)=>T(p2,v,mx[j][0],554.3-13.5*i,6.8,false,mx[j][1])));
  const KR=[["naziv",42.5,82],["d",130.5,40],["dr",175.5,38],["kar",218.5,40],["sv",263,40]],GT=[["naziv",309.8,82],["d",398,40],["dr",443.5,40],["sv",489.5,62]],
   trT=(l,kol,y,n)=>l.slice(0,n).forEach((r,i)=>kol.forEach(([k,x,w])=>T(p2,r[k],x,y-14.27*i,6.5,false,w)));
  trT(P.troskovi.kredit,KR,245.6,9);trT(P.troskovi.gotovina,GT,245.6,11);trT(P.troskovi.bez,GT,74.3,3);
  doc.setTitle(`Putni nalog ${ds(N._od)} – ${ds(N._do)} – ${N.ime}`);
  PDFB=await doc.save();
  const fn=`Putni nalog ${ds(N._od).replace(/\./g,"-")} do ${ds(N._do).replace(/\./g,"-")}.pdf`;
  const url=URL.createObjectURL(new Blob([PDFB],{type:"application/pdf"}));
  let arhMsg="";
  try{if(!ARH.some(a=>a.od_datum<=N._od&&a.do_datum>=N._do)){
    const{error}=await sb.from("arhive").insert({od_datum:N._od,do_datum:N._do,opis:"Putni nalog "+ds(N._od)+" – "+ds(N._do)});
    if(error)throw error;const ar=await sb.from("arhive").select("*").order("od_datum",{ascending:false});ARH=ar.data||[];
    arhMsg=`<p class="chint">🗄 Period ${ds(N._od)} – ${ds(N._do)} je prebačen u arhivu. Nezavršen zadatak ostaje na početnoj strani.</p>`;
    try{cur=null;closeDetail();render()}catch(e){}}
  }catch(e){arhMsg=`<p class="cerr">Nalog je gotov, ali period nije prebačen u arhivu: ${esc(e.message||String(e))}</p>`}
  box.innerHTML=`<p class="cok">✔ Nalog je spreman.</p>${arhMsg}<a class="cbtn" style="display:block;text-align:center;text-decoration:none" href="${url}" download="${esc(fn)}">⬇ Preuzmi PDF</a><div id="n_prev"></div>`;
  await loadS(LIB+"pdf.min.js");pdfjsLib.GlobalWorkerOptions.workerSrc=LIB+"pdf.worker.min.js";
  const pdf=await pdfjsLib.getDocument({data:PDFB.slice()}).promise;const pv=document.getElementById("n_prev");
  for(let n=1;n<=pdf.numPages;n++){const pg=await pdf.getPage(n);const vp=pg.getViewport({scale:1.8});const c=document.createElement("canvas");c.width=vp.width;c.height=vp.height;c.style.cssText="width:100%;border:1px solid #888;margin:8px 0;background:#fff";pv.appendChild(c);await pg.render({canvasContext:c.getContext("2d"),viewport:vp}).promise}
 }catch(e){box.innerHTML=`<p class="cerr">PDF nije napravljen: ${esc(e.message||String(e))}</p>`}};
})();
