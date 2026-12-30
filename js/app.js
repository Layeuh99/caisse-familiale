/* ---------- outils ---------- */
import{configure}from'./firebase-config.js';
import{connecter,deconnecter,suivreConnexion,envoyerLien,changerMotDePasse,creerCompte,inscrire,versMail,versNom,parNomSeul}from'./auth.js';
import{nid,ecrireUn,suivreCollection,suivreDoc,lireDoc}from'./base.js';
import{ROLES,DROITS,suivreMoi,suivreComptes,noterConnexion,devenirResponsable,modifierCompte,suivreAcces,lireAcces,creerAcces,modifierAcces,supprimerAcces,rejoindre}from'./comptes.js';
import{MAX,microPossible,ouvrirMicro,versMp3,adresse}from'./son.js';
import{enLettres,pdfRecu,imageRecu,preparerSignature,tampon}from'./recu.js';
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const M=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const MC=['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
const cap=s=>s[0].toUpperCase()+s.slice(1);
const p2=n=>String(n).padStart(2,'0');
/* un mois = un entier (année*12 + mois) ; en base : "2027-01" */
const mi=s=>{const[a,b]=String(s||'').split('-');return a*12+(b-1)};
const ms=i=>Math.floor(i/12)+'-'+p2(i%12+1);
const ml=i=>M[i%12]+' '+Math.floor(i/12);
const DEB=mi('2027-01');
const auj=()=>{const d=new Date();return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())};
const cur=()=>mi(auj());
/* mois en cours de collecte : janvier 2027 tant qu'il n'a pas commencé */
const act=()=>Math.max(cur(),DEB);
/* mois comptable d'un mouvement : ce qui arrive avant janvier 2027 compte pour janvier */
const mc=x=>{const k=String(x.date).slice(0,7);return k<'2027-01'?'2027-01':k};
const fd=s=>{const[a,b,c]=String(s||'').split('-');return c?c+'/'+b+'/'+a:'date inconnue'};
const fn=n=>Math.round(n).toLocaleString('fr-FR').replace(/\s/g,'\u202f');
const sf=n=>fn(n)+'<span class="uf">\u00a0F</span>';
const fm=n=>fn(n)+'\u00a0F';
const pc=(a,b)=>b?Math.round(a/b*100)+'\u00a0%':'—';
const num=s=>+String(s??'').replace(/\D/g,'')||0;
const S=(a,f=x=>x)=>a.reduce((t,x)=>t+(+f(x)||0),0);
const pl=(n,s,p)=>n+' '+(n>1?(p||s+'s'):s);
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const NOM='Seutou Daouda Diaw',DEVISE='Unis dans la foi, pour perpétuer son héritage';
const MODES=['Espèces','Wave','Orange Money','Banque','Autre'];
const CATS=['Ziar','Cérémonie','Décès et condoléances','Santé','Scolarité','Alimentation','Aide à un membre','Transport','Matériel'];
const pref=(k,v)=>{try{if(v===undefined)return localStorage.getItem('caisse.'+k);localStorage.setItem('caisse.'+k,v)}catch{return null}};

/* ---------- données ---------- */
const D={membres:[],cotisations:[],operations:[],reglages:{}};
const charge={};let dem=null,dems=[];/* demandes d'ajout à la liste : la mienne, et toutes pour les trésoriers */let sgn=null,sigs={},bur=null; // bureau : {liste:[{nom,poste}], fixe:[{u,poste} ou {nom,poste} pour un groupe]}
// signatures : celle du responsable (sgn) et celles des autres trésoriers (sigs, par compte), jamais dans le dépôt
const posteDe=x=>{const n=nomPar(x);return(bur?.fixe||[]).find(f=>f.u===x.par)?.poste||(bur?.liste||[]).find(b=>!b.groupe&&norm(b.nom)===norm(n))?.poste||''};
// le reçu porte la signature de la personne qui a encaissé
const visa=x=>{const du=!x.par||x.par===sgn?.par||comptes.some(c=>c.id===x.par&&c.role==='responsable')||(x.par===uid&&chef()),s=du?sgn:sigs[x.par];return{signature:s?.image||'',signataire:s?.nom||(peut&&!du?nomPar(x):''),role:du?'Le responsable de la caisse':posteDe(x)||'Pour la caisse',qui:du?'':x.par}};
let moi=null,acces=[],comptes=[],tousComptes=[],peut=false,fini=false,panne='';/* nom actuel de la personne qui a enregistré, sinon celui noté ce jour-là */
const nomPar=x=>tousComptes.find(c=>c.id===x.par)?.nom||(moi&&x.par===uid?moi.nom:'')||x.parNom||'';
const chef=()=>moi?.role==='responsable',fam=()=>moi?.role==='famille';
/* un visiteur de la famille voit les cotisations, pas les dépenses ni le solde */
/* ceux qui regardent seulement ont une vue simple : des images, des couleurs, peu de mots. Seuls les trésoriers ont l'interface complète. */
const simple=()=>!!moi&&!peut;
const visible=v=>v==='bureau'||(simple()?v==='accueil'||(v==='argent'&&!fam()):v!=='argent');
/* chaque action a une seule place : encaisser dans Cotisations, les fiches dans Membres */
const encaisse=()=>peut&&st.v==='cotisations';
const st={v:'accueil',m:Math.max(cur(),DEB),a:Math.max(Math.floor(cur()/12),2027),q:'',f:'tous',fo:'sortie',qo:'',tri:'reste',sel:null,sel2:null,g:'c',gm:null,plus:60};
let ouvert=null;

/* index calculé une fois par changement de données */
let X;
function indexer(){
  const pay={},par={};
  const cot=D.cotisations.filter(c=>!c.annule),ops=D.operations.filter(o=>!o.annule);
  for(const c of cot){const k=c.membre+'|'+mi(c.mois);pay[k]=(pay[k]||0)+(+c.montant||0);(par[k]=par[k]||[]).push(c)}
  const tar=[...(D.reglages.tarifs?.length?D.reglages.tarifs:[{de:'2027-01',H:2000,F:1000}])].sort((a,b)=>mi(a.de)-mi(b.de));
  X={pay,par,cot,ops,tar,mb:Object.fromEntries(D.membres.map(m=>[m.id,m]))};
}
const tarif=i=>{let t=X.tar[0];for(const x of X.tar)if(mi(x.de)<=i)t=x;return t};
/* la liste ne contient que les petits-fils et petites-filles ; les juniors, trop jeunes, ne cotisent pas encore. Sans choix, la personne cotise. */
const LIEN={petit:['Petit-fils','Petite-fille','Petits-fils et petites-filles'],enfant:['Junior','Junior','Juniors']};
const rang=m=>LIEN[m.lien]?m.lien:'';
const sexe=m=>m.cat==='F'?'Femme':'Homme';
const lien=m=>LIEN[m.lien]?LIEN[m.lien][m.cat==='F'?1:0]:'À classer';
const cotise=m=>m.lien!=='enfant';
/* un membre désactivé ne doit plus rien à partir du mois noté dans « inactif » */
const parti=m=>!!m.inactif||!!(m.fin&&mi(m.fin)<act());
const du=(m,i)=>!cotise(m)||(m.inactif&&i>=mi(m.inactif))||i<Math.max(DEB,mi(m.debut||'2027-01'))||(m.fin&&i>mi(m.fin))||(m.exempt||[]).includes(ms(i))?0:+tarif(i)[m.cat]||0;
const verse=(m,i)=>X.pay[m.id+'|'+i]||0;
const reste=(m,i)=>Math.max(0,du(m,i)-verse(m,i));
const limite=i=>{const a=Math.floor(i/12),b=i%12,j=new Date(a,b+1,0).getDate();return ms(i)+'-'+p2(Math.min(j,D.reglages.limite||10))};
/* date à laquelle le mois a été réglé en entier */
const regle=(m,i)=>{const d=du(m,i);let t=0;for(const p of [...(X.par[m.id+'|'+i]||[])].sort((x,y)=>String(x.date).localeCompare(String(y.date)))){t+=+p.montant;if(t>=d)return p.date}return null};
const depasse=i=>auj()>limite(i);
const etat=(m,i)=>{const d=du(m,i),v=verse(m,i);if(!d)return v?'ok':'na';if(v>=d)return regle(m,i)>limite(i)?'tard':'ok';if(depasse(i))return v?'partiel':'retard';if(v)return'partiel';return i<=act()?'attente':'avenir'};
const paye=e=>e==='ok'||e==='tard';
const ETAT={ok:'Payé',tard:'Payé en retard',partiel:'Partiel',retard:'En retard',attente:'À payer',avenir:'À venir',na:'Non dû'};
const SIG={ok:'✓',tard:'✓',partiel:'½',retard:'!',attente:'·',avenir:'',na:'–'};
const actifs=i=>D.membres.filter(m=>du(m,i)>0||verse(m,i)>0);
const tri=a=>[...a].sort((x,y)=>String(x.nom).localeCompare(String(y.nom),'fr'));
const retards=m=>{const r=[];for(let i=Math.max(DEB,mi(m.debut||'2027-01'));i<=cur();i++)if(depasse(i)&&reste(m,i))r.push(i);return r};
const doit=m=>S(retards(m),i=>reste(m,i));
const signe=o=>o.sens==='entree'?+o.montant:o.sens==='sortie'?-o.montant:0;
const solde=()=>S(X.cot,c=>c.montant)+S(X.ops,signe);
const moisStat=(i,l=actifs(i))=>({du:S(l,m=>du(m,i)),ver:S(l,m=>verse(m,i)),util:S(l,m=>Math.min(verse(m,i),du(m,i))),n:l.filter(m=>du(m,i)>0).length,ok:l.filter(m=>du(m,i)>0&&!reste(m,i)).length});
const flux=i=>{const k=ms(i),d=x=>mc(x)===k;return{cot:S(X.cot.filter(d),c=>c.montant),ent:S(X.ops.filter(o=>o.sens==='entree'&&d(o)),o=>o.montant),dep:S(X.ops.filter(o=>o.sens==='sortie'&&d(o)),o=>o.montant)}};
const soldeAvant=i=>{const k=ms(i);return S(X.cot.filter(c=>mc(c)<k),c=>c.montant)+S(X.ops.filter(o=>mc(o)<k),signe)};
const premierDu=m=>{for(let i=Math.max(DEB,mi(m.debut||'2027-01')),n=0;n<240;i++,n++)if(reste(m,i))return i;return null};
/* répartit une somme sur les mois dus, à partir d'un mois */
function repartir(m,i,somme){const l=[];for(let n=0;n<120&&somme>0;n++,i++){const r=reste(m,i);if(r){const x=Math.min(r,somme);l.push({i,x});somme-=x}}return{l,trop:somme}}

/* ---------- écriture ---------- */
const now=()=>new Date().toISOString();
/* Téléphone et note des membres : rangés à part, dans « prive », que les visiteurs de la famille ne peuvent pas lire.
   priv reste nul tant que la base ne connaît pas cette règle : la fiche garde alors ces champs. */
let priv=null,mbrut=[],range=false;
const fusion=()=>{D.membres=priv?mbrut.map(m=>priv[m.id]?{...m,tel:priv[m.id].tel||m.tel||'',note:priv[m.id].note||m.note||''}:m):mbrut};
const separer=l=>!priv?l:l.flatMap(t=>{if(t.c!=='membres')return[t];if(t.op==='del')return priv[t.id]?[t,{c:'prive',id:t.id,op:'del'}]:[t];const d=t.data;if(!('tel'in d)&&!('note'in d))return[t];
  const p={tel:d.tel??priv[t.id]?.tel??'',note:d.note??priv[t.id]?.note??''};return[...(p.tel||p.note||priv[t.id]?[{c:'prive',id:t.id,data:p}]:[]),{...t,data:{...d,tel:'',note:''}}]});
async function ranger(){if(range||!chef()||!priv||!charge.membres)return;const l=mbrut.filter(m=>m.tel||m.note);if(!l.length)return;range=true;try{await ecrire(l.map(m=>({c:'membres',id:m.id,op:'upd',data:{tel:m.tel||'',note:m.note||''}})))}catch{}range=false}
async function ecrire(taches){taches=separer(taches); // [{c,id,op,data}]
  if(!fini)throw{code:'attente'};
  /* les champs privés d'abord : rien n'est effacé de la fiche avant d'être rangé */
  const pv=t=>t.c==='prive'&&t.op!=='del';if(taches.some(pv)&&!taches.every(pv)){await ecrire(taches.filter(pv));taches=taches.filter(t=>!pv(t))}
  for(let i=0;i<taches.length;i+=10)await Promise.all(taches.slice(i,i+10).map(t=>ecrireUn(t,moi)));
}
const raison=e=>({attente:'Les données ne sont pas encore chargées. Réessayez dans un instant.','hors-ligne':'Pas de réseau. Rien n’a été enregistré.','son-illisible':'Ce fichier audio ne peut pas être lu sur ce téléphone. Essayez de l’enregistrer directement ici.','son-court':'L’enregistrement est trop court.','son-long':'L’audio dépasse 2 minutes. Choisissez un message plus court.','son-muet':'On n’entend rien. Vérifiez le micro et recommencez.',unavailable:'Le réseau est trop lent. Vérifiez dans la liste avant de recommencer.','permission-denied':'Enregistrement refusé : votre compte n’a pas ce droit.','not-found':'Cet élément n’existe plus.','resource-exhausted':'La limite gratuite du jour est atteinte. Réessayez demain.','auth/invalid-email':'Cette adresse mail n’est pas valide.','auth/missing-password':'Saisissez votre mot de passe.','auth/invalid-credential':'Nom d’utilisateur ou mot de passe incorrect.','auth/wrong-password':'Mot de passe incorrect.','auth/user-not-found':'Nom d’utilisateur ou mot de passe incorrect.','auth/user-disabled':'Ce compte est désactivé.','auth/email-already-in-use':'Un compte existe déjà avec cette adresse, hors de la caisse. Il faut le supprimer dans la console Firebase, puis recommencer.','auth/too-many-requests':'Trop d’essais. Attendez quelques minutes.','auth/quota-exceeded':'La limite de mails du jour est atteinte. Réessayez demain.','auth/network-request-failed':'Pas de réseau. Réessayez.','auth/weak-password':'Ce mot de passe est trop simple.'}[e?.code]||'Enregistrement impossible. Vérifiez la connexion puis réessayez.');
const TE=$('toast');let tt;function toast(t,b,f,bon){const e=TE;($('dlg').open?$('dlg'):document.body).append(e);e.textContent='';const s=document.createElement('span');s.textContent=t;e.append(s);if(b){const k=document.createElement('button');k.textContent=b;k.onclick=()=>{e.hidden=true;f()};e.append(k)}e.classList.toggle('bon',!!bon);e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,b?8000:4000)}
const faire=async(t,msg,b,f)=>{try{await ecrire(t);if(msg)toast(msg,b,f,1);return true}catch(e){toast(raison(e));return false}};
async function copier(t){try{await navigator.clipboard.writeText(t);toast('Texte copié')}catch{toast('Copie refusée : sélectionnez le texte à la main')}}
function telecharger(n,d){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([d]));a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);toast('Fichier prêt : '+n)}

/* ---------- vues ---------- */
const VUES=[['accueil','Accueil','<path d="M4 11l8-7 8 7v9H4z"/>'],['cotisations','Cotisations','<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M9 15l2 2 4-4"/>'],['depenses','Dépenses','<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>'],['stats','Bilan','<path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/>'],['membres','Membres','<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3.5 3.5 0 010 6.500M18 14.500c2 .8 3 2.700 3 5.500"/>'],['argent','Argent','<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14.500h2"/>'],['bureau','Bureau','<rect x="3" y="8" width="18" height="12" rx="2.500"/><path d="M9 8V6a2 2 0 012-2h2a2 2 0 012 2v2M3 13h18"/>']];
const calme=matchMedia('(prefers-reduced-motion:reduce)').matches;
$('nav').innerHTML=VUES.map(v=>`<button data-a="vue" data-x="${v[0]}" id="n-${v[0]}"><svg viewBox="0 0 24 24" aria-hidden="true">${v[2]}</svg><span>${v[1]}</span></button>`).join('');

const ed=h=>peut?h:'';
const av=m=>`<span class="av ${m.cat==='F'?'F':'H'}" aria-hidden="true">${esc(String(m.nom||'?').trim().split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase())}</span>`;
const tag=e=>`<span class="tag ${e}">${ETAT[e]}</span>`;
const bar=(a,b,c='--cot')=>`<div class="bar"><i style="width:${b?Math.min(100,a/b*100):0}%;background:var(${c})"></i></div>`;
const chips=(a,l,s)=>`<div class="chips">${l.map(([k,t])=>`<button data-a="${a}" data-x="${esc(k)}" id="ch-${a}-${esc(k)}" aria-pressed="${k==s}">${esc(t)}</button>`).join('')}</div>`;
const listeMois=l=>{if(!l.length)return'';const o=[];for(const i of l){const y=Math.floor(i/12);const g=o.find(x=>x.y===y);g?g.m.push(M[i%12]):o.push({y,m:[M[i%12]]})}return o.map(g=>g.m.join(', ')+' '+g.y).join(' ; ')};

function mouvement(o,gl){ // cotisation ou opération
  const c=!!o.membre&&!!o.mois,m=c&&X.mb[o.membre];
  const t=c?(m?m.nom:'Ancien membre'):o.libelle,s=c?1:o.sens==='entree'?1:o.sens==='sortie'?-1:0;
  const d=c?'Cotisation de '+ml(mi(o.mois)):o.sens==='transfert'?`Transfert ${o.mode} vers ${o.vers}`:o.categorie||'';
  const li=`<div class="li"><span class="pic ${s>0?'e':s<0?'d':''}" aria-hidden="true"><svg viewBox="0 0 24 24">${s>0?'<path d="M12 5v13M6 12l6 6 6-6"/>':s<0?'<path d="M12 19V6M6 12l6-6 6 6"/>':'<path d="M4 9h14l-4-4M20 15H6l4 4"/>'}</svg></span><button class="t" data-a="dlg" data-x="${c?'cot':'op'}:${esc(o.id)}"><b style="${o.annule?'text-decoration:line-through':''}">${esc(t)}</b><span class="mu sm">${esc([fd(o.date),d,o.sens==='transfert'?'':o.mode,o.beneficiaire,nomPar(o)&&'par '+nomPar(o)].filter(Boolean).join(' · '))}</span></button><b class="nw">${s<0?'−':s?'+':''}${fm(+o.montant||0)}</b></div>`;
  if(!gl||!peut||o.annule)return li;
  return`<div class="gl" tabindex="-1">${li}<div class="ga"><button class="gm" tabindex="-1" data-a="dlg" data-x="${c?'cot':'op'}:${esc(o.id)}">Modifier</button><button class="gx" tabindex="-1" data-a="annuler" data-x="${c?'cotisations':'operations'}:${esc(o.id)}">Annuler</button></div></div>`}

/* derniers paiements : un versement de plusieurs mois tient sur une ligne */
function derniers(n){const g={};for(const c of X.cot){const k=c.recu||c.id,x=g[k]=g[k]||{c,k,l:[],t:0};x.l.push(c);x.t+=+c.montant}
  return[...Object.values(g),...X.ops.map(o=>({o,c:o}))].sort((x,y)=>String(y.c.cree).localeCompare(String(x.c.cree))).slice(0,n)}
function ligneP(x){const o=x.o,m=!o&&X.mb[x.c.membre],l=!o&&x.l.map(c=>mi(c.mois)).sort((a,b)=>a-b),neg=o?.sens==='sortie',tard=!o&&x.l.some(c=>c.date>limite(mi(c.mois))),par=nomPar(x.c);
  const pic=m?av(m):`<span class="pic ${neg?'d':'e'}" aria-hidden="true"><svg viewBox="0 0 24 24">${neg?'<path d="M12 19V6M6 12l6-6 6 6"/>':'<path d="M12 5v13M6 12l6 6 6-6"/>'}</svg></span>`;
  return`<button class="pp" data-a="dlg" data-x="${o?'op:'+esc(o.id):x.c.recu?'recu:'+esc(x.c.recu):'cot:'+esc(x.c.id)}"><span class="ppi">${pic}<span class="g1"><b>${esc(o?o.libelle:m?m.nom:'Ancien membre')}</b><small>${esc(o?o.categorie||o.mode:l.length>1?cap(M[l[0]%12])+' à '+ml(l.at(-1)):cap(ml(l[0])))}</small></span><span class="r"><b>${o?.sens==='transfert'?'':neg?'−':'+'}${fm(o?+o.montant:x.t)}</b><small>${fd(x.c.date)}</small></span></span><span class="ppb"><span>${esc(x.c.mode)}${par?', par '+esc(par):''}</span><em>${o?{sortie:'Dépense',entree:'Entrée',transfert:'Transfert'}[o.sens]:tard?'Payé en retard':'Payé'}</em></span></button>`}

const ini=n=>String(n||'?').trim().split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase();
const av2=m=>av(m);
/* prénom seul, ou de quoi distinguer deux personnes */
const DEUX=/^(mame|pape|pa|ya|el|ndeye|abdoul|cheikh|serigne|baba|mouhamed)$/i;
const prenom=m=>{const w=String(m.nom).trim().split(/\s+/);return DEUX.test(w[0])&&w.length>2&&!/^\(/.test(w[2])?w[0]+' '+w[1]:w[0]};
const court=m=>{const p=prenom(m),w=String(m.nom).trim().split(/\s+/).slice(p.split(' ').length);return D.membres.some(x=>x.id!==m.id&&prenom(x)===p)?(p+' '+((w.find(x=>/\d/.test(x))||'').replace(/\D/g,'')||w.at(-1)||'')).trim():p};
let G; // calculs de l'année affichée sur l'accueil
const gval=x=>st.g==='c'?x.ver:st.g==='d'?x.dep:x.solde;
function graphe(){const l=G.lm,vu=x=>st.g!=='s'||x.i<=act()||x.cot+x.ent+x.dep,mx=Math.max(1,...l.map(x=>st.g==='c'?Math.max(x.du,x.ver):vu(x)?gval(x):0));if(st.gm==null)st.gm=Math.max(0,Math.min(11,act()-st.a*12));
  if(st.g==='s')return courbeS(l.map(x=>vu(x)?Math.max(0,gval(x)):null),mx);
  return`<div class="cols g-${st.g}">${l.map((x,k)=>`<button data-a="gsel" data-x="${k}" id="g-${k}" aria-pressed="${k===st.gm}" aria-label="${ml(x.i)}"><i style="--n:${k};height:${st.g==='c'?x.du/mx*100:100}%;${st.g==='c'?'':'background:none'}"><i style="height:${st.g==='c'?(x.du?Math.min(100,x.ver/x.du*100):0):vu(x)?Math.max(0,gval(x))/mx*100:0}%"></i></i></button>`).join('')}</div><div class="ax">${MC.map(x=>`<span>${x[0]}</span>`).join('')}</div><p class="cap" id="gcap">${gcap()}</p>`}
/* le solde : une courbe, un point par mois, une bulle sur le mois choisi */
function courbeS(v,mx,leg=1){const h=y=>92-y/mx*72,x=k=>(k+.5)/12*100,p=v.map((y,k)=>y==null?null:[x(k),h(y)]).filter(Boolean),t=p.map(q=>q.join(' ')).join(' L');
  return`<div class="crb"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="gs" x2="0" y2="1"><stop class="a"/><stop class="b" offset="1"/></linearGradient></defs>${p.length>1?`<path class="aire" d="M${t} L${p.at(-1)[0]} 100 L${p[0][0]} 100Z"/>`:''}<path class="trait" pathLength="1" d="M${t}"/></svg>${v.map((y,k)=>`<button data-a="gsel" data-x="${k}" id="g-${k}" aria-pressed="${k===st.gm}" ${y==null?`aria-label="${ml(G.lm[k].i)}">`:`aria-label="${fm(y)} ${cap(ml(G.lm[k].i))}"><i style="--n:${k};top:${h(y)}%"></i><b style="top:${h(y)}%" class="${k<2?'g':k>8?'d':''}">${fm(y)} <small>${cap(ml(G.lm[k].i))}</small></b>`}</button>`).join('')}</div><div class="ax">${MC.map(x=>`<span>${x[0]}</span>`).join('')}</div>${leg?`<p class="cap" id="gcap">${gcap()}</p>`:''}`}
const gcap=()=>{const x=G.lm[st.gm],m=`<b>${cap(ml(x.i))}</b> : `;return m+(st.g==='c'?`${fm(x.ver)} versés sur ${fm(x.du)}, ${x.ok} sur ${pl(x.n,'membre')} à jour.`:st.g==='d'?(x.dep?`${fm(x.dep)} de dépenses.`:'aucune dépense.'):`${fm(x.solde)} en caisse à la fin du mois.`)};

const V={
accueil(){
  const c=act(),s=moisStat(c),l=tri(actifs(c)),a=st.a,f=flux(c),dm=f.cot+f.ent-f.dep,p=s.du?Math.floor(s.util/s.du*100):0,b=G=calcul(a);
  const ic=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`,rond=(x,t,d,k='dlg')=>`<button data-a="${k}" data-x="${x}"><span>${ic(d)}</span>${t}</button>`;
  const oeil=`<button class="oeil" id="boeil" data-a="oeil" aria-label="Masquer le solde" aria-pressed="${document.body.classList.contains('cache')}">${ic('<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>')}</button>`,mvt=dm?(dm>0?'+':'−')+fm(Math.abs(dm))+' pour '+ml(c):'';
  $('hero').innerHTML=`<div class="hero"><div class="w"><div class="poche" id="poche"><button class="carte" data-a="dlg" data-x="ziar"><img src="icons/portrait.webp" alt="" width="30" height="30"><b>${esc(nomC())}</b><span>${pl(l.length,'cotisant')}</span></button><svg class="cuir" aria-hidden="true"><defs><linearGradient id="gc" x2="0" y2="1"><stop class="g1"/><stop class="g2" offset="1"/></linearGradient><filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .22 -.05"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs><path/><path class="gr"/><path class="cou"/><circle r="6" cy="30"/><circle r="6" cy="30"/></svg>
  <div class="dd"><p>${fam()?'Versé pour '+ml(c):'Solde de la caisse'}</p><div class="sl"><p class="big" id="solde">${sf(vuSolde)}</p>${oeil}</div>${mvt&&!fam()?`<p class="mvt">${mvt}</p>`:''}</div></div>
  <div class="ronds">${simple()?bEcoute()+(fam()?'':rond('messages','Message','<path d="M4 5h16v11H10l-5 4v-4H4z"/>')):(fam()?'':rond('messages','Message du mois','<path d="M4 5h16v11H10l-5 4v-4H4z"/>'))+(rond('ziar','Ziar','<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>'))}</div></div></div>`;coudre();
  compter();
  if(!D.membres.length)return carteDemandes()+vide();
  if(simple())return carteMsg()+carteInstal()+vueSimple();
  const ret=tri(D.membres).map(m=>({m,r:retards(m)})).filter(x=>x.r.length).sort((x,y)=>doit(y.m)-doit(x.m)),dette=S(ret,x=>doit(x.m)),av=S(X.cot.filter(x=>mi(x.mois)>c),x=>x.montant);
  const j=Math.round((new Date(limite(c)+'T12:00')-new Date(auj()+'T12:00'))/864e5),jl=+limite(c).slice(8);
  const mur=(k,n)=>{const q=[...l].sort((x,y)=>paye(etat(x,c))-paye(etat(y,c))),y=moisStat(c,q),v=st['mur'+k]||q.length<=12?q:q.slice(0,8);return q.length?`<div class="mur"><p class="row sp"><b>${n}</b><span class="mu">${y.ok} sur ${y.n}, ${fm(y.ver)}</span></p><div class="pieces">${v.map((m,z)=>{const e=etat(m,c);return`<button class="p-${e}" style="--n:${Math.min(z,20)}" data-a="dlg" data-x="case:${esc(m.id)}:${c}"><i aria-hidden="true">${paye(e)?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>':esc(ini(m.nom))}</i><span aria-hidden="true">${esc(court(m))}</span><span class="vh">${esc(m.nom)}, ${ETAT[e].toLowerCase()}</span></button>`}).join('')}</div>${q.length>12?`<button class="lnk" data-a="mur" data-x="${k}">${st['mur'+k]?'Réduire':`Voir les ${q.length} ${n.toLowerCase()}`}</button>`:''}</div>`:''};
  const tu=(x,n,t,k,d,m)=>`<button class="tuile ${k}" data-a="tuile" data-x="${x}"><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg><b data-n="${n}" data-m="${m||''}">${m?fn(n):fm(n)}</b><span>${t}</span></button>`;
  const der=derniers(4);
  const R=2*Math.PI*52;
  return carteDemandes()+carteMsg()+carteInstal()+`<div class="col1"><section class="dm"><div class="row sp"><h2>Derniers paiements</h2>${fam()?'':'<button class="voir" data-a="toutvoir">Tout voir</button>'}</div>${der.map(ligneP).join('')||'<p class="mu">Rien d’enregistré pour l’instant.</p>'}</section>
  <section class="mois1"><div class="row sp"><h2>${cap(ml(c))}</h2><span class="cd ${j<0?'ko':j<=3?'wa':''}">${j>1?`Encore ${j} jours, limite le ${jl}`:j===1?`Dernier jour demain, le ${jl}`:j===0?'Dernier jour pour payer':`Limite du ${jl} dépassée`}</span></div>
  <div class="tb"><svg class="roue" viewBox="0 0 120 120" role="img" aria-label="${p} % encaissé"><circle cx="60" cy="60" r="52"/><circle class="v" cx="60" cy="60" r="52" stroke-dasharray="${R*p/100} ${R}" style="--R:${R}" ${p?'':'opacity="0"'}/><text x="60" y="64" id="rp" data-n="${p}" data-m="%">${p} %</text><text class="s" x="60" y="82">encaissé</text></svg>
  <div><p><b class="gros" data-n="${s.ver}">${fm(s.ver)}</b></p><p class="mu">sur ${fm(s.du)} attendus</p><p style="margin-top:8px;font-weight:600">${s.du-s.util?`Il reste ${fm(s.du-s.util)} à recevoir`:s.du?'Tout le monde a payé':'Rien n’est attendu'}</p></div></div>
  ${mur('M','Membres')}<p class="mu sm lp"><span><i class="p-ok"></i>payé</span><span><i class="p-attente"></i>à payer</span><span><i class="p-partiel"></i>partiel</span><span><i class="p-tard"></i>payé en retard</span><span><i class="p-retard"></i>en retard</span></p></section></div>
  <div class="cote">${carteZiar()}<div class="tuiles">${tu('non',s.n-s.ok,s.n-s.ok>1?'doivent encore payer':'doit encore payer','','<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>','n')}${tu('retard',dette,'en retard',dette?'ko':'','<path d="M12 4l9 16H3zM12 10v4M12 17v.2"/>')}${fam()?'':tu('dep',f.dep,'dépensés ce mois','','<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>')+tu('avance',av,'versés d’avance','','<path d="M4 12h14M13 6l6 6-6 6"/>')}</div>
  <section class="an"><div class="row sp"><h2>Année ${a}</h2></div>${fam()?'':chips('gmode',[['c','Cotisations'],['d','Dépenses'],['s','Solde']],st.g)}${graphe()}</section></div>
`},

cotisations(){
  if(!D.membres.length)return vide();
  const i=st.m,all=tri(actifs(i)),s=moisStat(i);
  let l=all.filter(m=>st.f==='tous'||(st.f==='non'?reste(m,i)>0:st.f==='oui'?!reste(m,i):st.f==='retard'?retards(m).includes(i):m.cat===st.f));if(st.q)l=l.filter(m=>norm(m.nom).includes(norm(st.q)));
  return`${ed('<button class="btn gros1" data-a="dlg" data-x="payer">Encaisser une cotisation</button>')}<section><div class="mois"><button data-a="mois" data-x="-1" aria-label="Mois précédent" ${i<=DEB?'disabled style="opacity:.35"':''}>‹</button><h2>${cap(ml(i))}</h2><button data-a="mois" data-x="1" aria-label="Mois suivant">›</button></div>
  <div style="margin:18px 0"><div class="row sp" style="margin-bottom:8px"><span><b style="font-size:22px">${fm(s.ver)}</b> sur ${fm(s.du)}</span><b>${s.ok} sur ${s.n} à jour</b></div>${bar(s.util,s.du)}<p class="mu sm" style="margin-top:8px">Tarif : homme ${fm(tarif(i).H)}, femme ${fm(tarif(i).F)}. À payer au plus tard le ${fd(limite(i))} ; après, c’est un retard.</p></div>
  <input id="q" type="search" placeholder="Rechercher un membre" aria-label="Rechercher un membre" value="${esc(st.q)}" style="margin-bottom:10px">
  ${chips('filtre',[['tous','Tous'],['non','Non payés'],['oui','Payés'],['retard','En retard']],st.f)}</section>
  <section>${l.map(m=>{const e=etat(m,i),r=reste(m,i);return`<div class="li">${av(m)}<button class="t" data-a="dlg" data-x="membre:${esc(m.id)}"><b>${esc(m.nom)}</b><span class="mu sm">${sexe(m)}, ${verse(m,i)?fm(verse(m,i))+' sur ':''}${fm(du(m,i))}</span></button>${paye(e)||!peut?tag(e):(e==='attente'||e==='avenir'?'':tag(e))+`<button class="btn" style="padding:8px 12px" data-a="vite" data-x="${esc(m.id)}" aria-label="Encaisser ${fm(r)}, ${esc(m.nom)}">${fm(r)}</button>`}</div>`}).join('')||'<p class="mu">Aucun membre ne correspond.</p>'}
  ${ed('<p class="mu sm" style="margin-top:12px">Touchez le montant pour encaisser tout de suite. Touchez le nom pour un paiement partiel, une avance ou l’historique.</p>')}</section>
`},

bureau(){const l=bur?.liste||[];if(!l.length)return`<div class="empty"><h2>Bureau</h2><p>${chef()?'Ajoutez les membres du bureau dans les comptes.':'Le bureau n’est pas encore inscrit.'}</p>${chef()?'<button class="btn" data-a="dlg" data-x="comptes">Gérer le bureau</button>':''}</div>`;
  const g=POLES.map((p,k)=>({p,k,q:l.filter(x=>pole(x.poste)===k).sort((a,b)=>second(a.poste)-second(b.poste))})).filter(x=>x.q.length);let z=0;
  return`<div class="row sp bh"><h2>Le bureau</h2><b class="mu">${pl(l.filter(x=>!x.groupe).length,'personne')}</b></div>${simple()&&parle()?`<div class="ronds un">${bEcoute()}</div>`:''}<div class="poles">${g.map(({p,q},k)=>`<section class="pole" style="--k:${k}"><div class="ph2"><i><svg viewBox="0 0 24 24" aria-hidden="true">${p[2].replaceAll('<path ','<path pathLength="1" ').replaceAll('<circle ','<circle pathLength="1" ').replaceAll('<rect ','<rect pathLength="1" ')}</svg></i><h3>${p[0]}</h3></div>${q.map(x=>{const m=D.membres.find(m=>norm(m.nom)===norm(x.nom));return`<div class="pers${second(x.poste)?'':' un'}" style="--n:${Math.min(z++,16)}">${x.groupe?'':av(m||{nom:x.nom,cat:'H'})}<span><b>${esc(x.nom)}</b>${x.groupe?'':`<small>${esc(x.poste)}</small>`}</span></div>`}).join('')}</section>`).join('')}</div>${chef()?'<button class="btn2" data-a="dlg" data-x="comptes">Gérer le bureau</button>':''}`},

argent(){const e=S(X.cot,c=>c.montant)+S(X.ops.filter(o=>o.sens==='entree'),o=>o.montant),d=S(X.ops.filter(o=>o.sens==='sortie'),o=>o.montant),l=X.ops.filter(o=>o.sens==='sortie').sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,30),g=(k,f,t,v)=>`<div class="ag ${k}"><i>${pict(f)}</i><span>${t}</span><b>${fm(v)}</b></div>`;
  return`<section class="ags">${g('in','bas','Entré',e)}${g('out','haut','Sorti',d)}${g('net','porte','Reste',solde())}</section><div class="ronds un">${bEcoute()}</div><section class="dm"><h2>Dépenses</h2>${l.map(o=>ligneP({o,c:o})).join('')||'<p class="mu">Aucune dépense.</p>'}</section>`},

depenses(){
  const src={sortie:X.ops.filter(o=>o.sens==='sortie'),entree:X.ops.filter(o=>o.sens==='entree'),cot:X.cot,tout:[...X.cot,...X.ops],annule:[...D.cotisations,...D.operations].filter(o=>o.annule)}[st.fo];
  let l=[...src].sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.cree).localeCompare(String(a.cree)));
  if(st.qo)l=l.filter(o=>norm([o.libelle,o.categorie,o.beneficiaire,o.note,o.mode,X.mb[o.membre]?.nom].join(' ')).includes(norm(st.qo)));
  const vus=l.slice(0,st.plus);let k='';
  return`<section><div class="row sp"><h2>Dépenses et mouvements</h2><b>Solde ${fm(solde())}</b></div>
  ${ed(`<div class="row" style="margin:14px 0"><button class="btn" data-a="dlg" data-x="op:sortie">Ajouter une dépense</button><button class="btn2" data-a="dlg" data-x="op:entree">Autre entrée</button><button class="btn2" data-a="dlg" data-x="op:transfert">Transfert</button></div>`)}
  <input id="qo" type="search" placeholder="Motif, catégorie, bénéficiaire" aria-label="Rechercher un mouvement" value="${esc(st.qo)}" style="margin:0 0 10px">
  ${chips('filtreo',[['sortie','Dépenses'],['entree','Autres entrées'],['cot','Cotisations'],['tout','Tout'],['annule','Annulés']],st.fo)}</section>
  <section>${vus.map(o=>{const m=mc(o);let h='';if(m!==k){k=m;const g=l.filter(x=>mc(x)===m),t=S(g,x=>x.membre&&x.mois?x.montant:signe(x));h=`<div class="row sp" style="padding-top:20px"><h3>${/^\d{4}-\d\d$/.test(m)?cap(ml(mi(m))):'Sans date'}</h3><b class="mu">${st.fo==='annule'?'':(t<0?'−':'+')+fm(Math.abs(t))}</b></div>`}return h+mouvement(o,1)}).join('')||`<div class="empty"><h3>${st.qo?'Aucun résultat':'Rien ici pour le moment'}</h3>${st.fo==='sortie'&&!st.qo?'<p>Chaque dépense garde son motif, sa catégorie, sa date, le bénéficiaire et le moyen de paiement.</p>':''}</div>`}
  ${peut&&vus.length&&st.fo!=='annule'?'<p class="mu sm" style="margin-top:12px">Glissez une ligne vers la gauche pour la modifier ou l’annuler, ou touchez-la pour voir le détail.</p>':''}${l.length>vus.length?`<button class="btn2" data-a="plus" style="margin-top:14px">Afficher la suite (${l.length-vus.length})</button>`:''}</section>`},

stats(){return D.membres.length||X.ops.length?bilan():vide()},

membres(){
  if(!D.membres.length)return vide();
  const l=tri(D.membres),q=l.filter(m=>!parti(m));
  const F=[['tous','Tous'],['petit','Petits-fils et petites-filles'],['enfant','Juniors'],['','À classer']],nb=k=>l.filter(m=>!parti(m)&&(k==='tous'||rang(m)===k)).length,fl=st.fl??'tous',vus=q.filter(m=>fl==='tous'||rang(m)===fl);
  const lig=(m,n)=>`<div class="li ${m.id===st.neuf?'neuf':''}"><span class="num">${n}</span>${av(m)}<button class="t" data-a="dlg" data-x="membre:${esc(m.id)}"><b>${esc(m.nom)}</b><span class="mu sm">${sexe(m)}${m.tel?', '+esc(m.tel):''}</span></button><button class="lien l-${rang(m)||'non'}" ${peut?`data-a="dlg" data-x="lien:${esc(m.id)}"`:'disabled'}>${lien(m)}</button></div>`;
  const p=l.filter(parti),n=q.length,h=q.filter(m=>m.cat==='H').length,co=q.filter(cotise).length;
  return`<section><h2>${pl(n,'membre')}</h2><p class="mu" style="margin:4px 0 12px">${pl(h,'homme')} et ${pl(n-h,'femme')}. ${pl(co,'personne cotise','personnes cotisent')} chaque mois.${nb('')?` ${nb('')} à classer, compt${nb('')>1?'ées':'ée'} comme cotisant${nb('')>1?'es':'e'} en attendant.`:''}</p>${ed('<div class="row"><button class="btn" data-a="dlg" data-x="fiche">Ajouter un membre</button><button class="btn2" data-a="dlg" data-x="classer">Classer les membres</button><button class="btn2" data-a="dlg" data-x="liste">Coller une liste</button></div>')}<div style="margin-top:14px">${chips('flien',F.filter(f=>f[0]==='tous'||nb(f[0])).map(([k,t])=>[k,`${t} ${nb(k)}`]),fl)}</div></section><section class="lst">${vus.map((m,i)=>lig(m,i+1)).join('')||'<p class="mu">Personne dans cette catégorie.</p>'}</section>${p.length?`<section><h2>${pl(p.length,'membre désactivé','membres désactivés')}</h2><p class="mu" style="margin:4px 0 8px">Ils ne cotisent plus. Leurs anciens versements restent dans la caisse.</p><div class="off">${p.map((m,i)=>lig(m,i+1)).join('')}</div></section>`:''}`}
};
/* ---------- bureau : un pôle par fonction, reconnu dans le nom du poste ---------- */
const POLES=[['Présidence',/pr[ée]siden/i,'<path d="M12 4l2.400 5 5.600.700-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z"/>'],
['Secrétariat',/secr[ée]t/i,'<path d="M4 20l1-4.500L16 4.500 19.500 8 8.500 19zM14 6.500L17.500 10"/>'],
['Trésorerie',/tr[ée]sor/i,'<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14.500h2"/>'],
['Comptes',/commissai|compte/i,'<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5M8 10.500l2 2 3-3.500"/>'],
['Organisation',/organis/i,'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4M9 15l2 2 4-4"/>'],
['Communication',/communic/i,'<path d="M4 10v4h3l9 4.500v-13L7 10zM19 9.500c1.200 1.400 1.200 3.600 0 5M8 14l1.500 5.500"/>'],
['Affaires sociales',/social/i,'<path d="M12 20S4 15 4 9.500A4.200 4.200 0 0112 7.500a4.200 4.200 0 018 2C20 15 12 20 12 20z"/>'],
['Cuisine',/cuisin/i,'<path d="M4 11h16v3a6 6 0 01-6 6h-4a6 6 0 01-6-6zM8 7.500c0-1.500 1.500-1.500 1.500-3M13 7.500c0-1.500 1.500-1.500 1.500-3"/>'],
['Conseil des sages',/sage/i,'<circle cx="12" cy="8" r="3"/><circle cx="5.500" cy="10.500" r="2"/><circle cx="18.500" cy="10.500" r="2"/><path d="M7 19c.5-3.500 2.300-5 5-5s4.500 1.500 5 5M2.500 17c.3-2 1.300-3 3-3M21.500 17c-.3-2-1.300-3-3-3"/>'],
['Autres postes',/^/,'<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>']];
const pole=p=>POLES.findIndex(x=>x[1].test(p)),second=p=>/vice|adjoint|second|suppl/i.test(p);
/* la liste visible par tous suit les comptes, sans jamais contenir les liens d'accès */
let ecritB='';
async function suivreBureau(){if(!chef()||bur===null||!pretB.a||!pretB.c)return;
  const fixe=(bur.fixe||[]).filter(f=>f.nom||comptes.some(c=>c.id===f.u)),liste=[...fixe.map(f=>(f.nom?{nom:f.nom,poste:f.poste,groupe:true}:{nom:comptes.find(c=>c.id===f.u).nom,poste:f.poste})),...acces.filter(a=>a.type==='bureau'&&!temoin(a)).sort((x,y)=>x.ordre-y.ordre).map(a=>({nom:a.nom,poste:a.poste}))];
  const j=JSON.stringify([liste.map(x=>[x.nom,x.poste]),fixe.map(x=>[x.u,x.poste])]);if(j===ecritB||j===JSON.stringify([(bur.liste||[]).map(x=>[x.nom,x.poste]),(bur.fixe||[]).map(x=>[x.u,x.poste])]))return;
  ecritB=j;try{await ecrire([{c:'reglages',id:'bureau',data:{liste,fixe}}])}catch{ecritB=''}}
const pretB={a:0,c:0};
/* compte témoin : montre au responsable ce que voit le bureau, absent des listes */
const TEMOIN='Témoin',temoin=a=>a?.type==='bureau'&&a.nom===TEMOIN&&a.poste==='Compte témoin';
/* ---------- vue simple ---------- */
const PICT={ok:'<path d="M5 12.500l4.500 4.500L19 7.500"/>',ko:'<path d="M7 7l10 10M17 7L7 17"/>',att:'<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>',bas:'<path d="M12 5v14M6 13l6 6 6-6"/>',haut:'<path d="M12 19V5M6 11l6-6 6 6"/>',porte:'<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14.500h2"/>',son:'<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 010 6M18 6.500a8 8 0 010 11"/>',tel:'<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14"/>',stop:'<rect x="7" y="7" width="10" height="10" rx="2"/>'};
const pict=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${PICT[k]}</svg>`;
/* vert : payé ; rouge : en retard ; gris : pas encore payé */
const sig=e=>paye(e)?['ok','ok','Payé']:e==='retard'||e==='partiel'?['ko','ko',e==='partiel'?'Pas tout payé':'Pas payé']:e==='na'?['na','att','Ne cotise pas']:['att','att','Pas encore payé'];
const lui=()=>{const l=D.membres.filter(m=>!parti(m)),c=pref('moi'),d=dem?.etat==='ok'&&l.find(m=>m.id===dem.membre);return d?d:c==='non'||c==='vu'?null:l.find(m=>m.id===c)||l.find(m=>norm(m.nom)===norm(moi.nom))||null};
const parle=()=>'speechSynthesis'in window&&typeof SpeechSynthesisUtterance==='function';
const bEcoute=()=>parle()?`<button data-a="ecouter" id="becoute"><span>${pict('son')}</span>Écouter</button>`:'';
function phrase(){
  const mt=st.v==='accueil'&&carteMsg()&&triMsg()[0];return(mt&&mt.texte?`Message du mois. ${mt.texte}. `:'')+phrase1()}
function phrase1(){
  if(st.v==='bureau')return'Le bureau. '+[...(bur?.liste||[])].sort((a,b)=>pole(a.poste)-pole(b.poste)||second(a.poste)-second(b.poste)).map(x=>`${x.poste} : ${x.nom}.`).join(' ');
  if(st.v==='argent'){const e=S(X.cot,c=>c.montant)+S(X.ops.filter(o=>o.sens==='entree'),o=>o.montant),d=S(X.ops.filter(o=>o.sens==='sortie'),o=>o.montant);return`Argent entré : ${e} francs. Argent sorti : ${d} francs. Il reste ${solde()} francs dans la caisse.`}
  const i=st.m,l=actifs(i),n=l.filter(m=>paye(etat(m,i))).length,m=lui(),j=+limite(i).slice(8);let t=`${ml(i)}. ${n<2?`${n||'Aucune'} personne a payé`:n+' personnes ont payé'}, sur ${l.length}. `;
  t+=n===l.length?'Tout le monde a payé. Merci. ':depasse(i)?`${l.length-n} n'ont pas payé. La date est dépassée. `:`Il faut payer avant le ${j} ${M[Math.floor(i%12)]}. `;
  if(m&&cotise(m)){const e=etat(m,i),r=retards(m);t+=`${m.nom}, ${paye(e)?'vous avez payé. Merci.':e==='na'?'':`vous devez payer ${reste(m,i)} francs.`}`;if(r.length&&doit(m)!==reste(m,i))t+=` En tout, vous avez ${doit(m)} francs de retard.`}
  return t}
const carteDem=(k,t,x)=>`<button class="moi f-${k==='att'?'na':k}" data-a="dlg" data-x="demande"><i>${k==='att'?pict('att'):'?'}</i><span><b>${t}</b><small>${x}</small></span></button>`;
/* pour les trésoriers : qui demande à entrer dans la liste */
const attente=()=>dems.filter(d=>d.etat==='attente').sort((a,b)=>String(a.cree).localeCompare(String(b.cree)));
const quiEst=d=>`${d.cat==='F'?'Femme':'Homme'}, ${d.lien==='enfant'?'junior':d.cat==='F'?'petite-fille':'petit-fils'}`;
function carteDemandes(){const l=peut?attente():[];return l.length?`<section class="arrive"><div><h2>${l.length>1?l.length+' nouveaux membres':'Nouveau membre'}</h2><p>${l.length>1?'Ces personnes demandent':'Cette personne demande'} à entrer dans la liste.</p></div>${l.map(d=>`<div class="li"><button class="t" data-a="dlg" data-x="dmd:${esc(d.id)}"><b>${esc(d.nom)}</b><span class="mu sm">${quiEst(d)}</span></button><button class="btn" data-a="dlg" data-x="dmd:${esc(d.id)}">Vérifier</button></div>`).join('')}</section>`:''}
/* noms voisins : au moins deux mots en commun */
const voisins=n=>{const t=x=>norm(x).split(/[^a-z0-9]+/).filter(w=>w.length>1),a=t(n);return D.membres.filter(m=>{const c=t(m.nom).filter(w=>a.includes(w)).length;return c>1||norm(m.nom)===norm(n)}).slice(0,4)};
function vueSimple(){
  const i=st.m,l=tri(actifs(i)),n=l.filter(m=>paye(etat(m,i))).length,m=lui(),f=st.sf||'',jr=tri(D.membres).filter(x=>!cotise(x)&&!parti(x));
  const face=(x,z)=>{const[c,p,t]=sig(etat(x,i));return`<button class="fa f-${c}" style="--n:${Math.min(z,14)}" data-a="dlg" data-x="membre:${esc(x.id)}"><i aria-hidden="true">${esc(ini(x.nom))}<em>${pict(p)}</em></i><span aria-hidden="true">${esc(court(x))}</span><span class="vh">${esc(x.nom)}, ${t}</span></button>`};
  const gr=()=>{const q=l.filter(x=>!f||(f==='ok')===paye(etat(x,i)));return q.length?`<section><h2>Membres</h2><div class="faces">${q.map(face).join('')}</div></section>`:''};
  let c='';if(m){const e=etat(m,i),[k,p,t]=sig(cotise(m)?e:'na'),r=doit(m);c=`<button class="moi f-${k}" data-a="dlg" data-x="membre:${esc(m.id)}"><i>${pict(p)}</i><span><small>${esc(m.nom)}</small><b>${t}</b>${reste(m,i)&&cotise(m)?`<small>${fm(reste(m,i))}${r>reste(m,i)?`, en tout ${fm(r)}`:''}</small>`:''}</span></button>`}
  else if(dem?.etat==='attente')c=carteDem('att','Demande envoyée','Les trésoriers vont la confirmer');
  else if(dem?.etat==='non')c=carteDem('na','Demande à revoir','Nous n’avons pas pu la confirmer. Touchez ici');
  else if(pref('moi')==='non')c=carteDem('na','Pas encore dans la liste ?','Touchez ici pour être ajouté');
  else if(pref('moi')!=='vu')c=`<button class="moi f-na" data-a="dlg" data-x="quisuisje"><i>?</i><span><b>Qui êtes-vous ?</b><small>Touchez ici, puis votre nom</small></span></button>`;
  if(m&&dem?.etat==='ok'&&pref('bienvu')!==dem.membre)c=`<section class="arrive"><div><h2>Bienvenue dans la famille, ${esc(m.nom.split(' ')[0])}</h2><p>Votre nom est dans la liste. Vos cotisations s’affichent ici.</p></div><button class="btn2" data-a="bienvu" data-x="${esc(dem.membre)}">Merci</button></section>`+c;
  return`${c}<section class="sv"><div class="mois"><button data-a="mois" data-x="-1" aria-label="Mois précédent" ${i<=DEB?'disabled style="opacity:.35"':''}>‹</button><h2>${cap(ml(i))}</h2><button data-a="mois" data-x="1" aria-label="Mois suivant">›</button></div>
  <div class="duo">${[['ok','ok',n,'ont payé'],['non',depasse(i)?'ko':'att',l.length-n,depasse(i)?'n’ont pas payé':'pas encore']].map(([k,p,v,t])=>`<button class="d-${k==='non'&&!depasse(i)?'att':k}" data-a="sfiltre" data-x="${k}" aria-pressed="${f===k}"><i>${pict(p)}</i><b>${v}</b><span>${t}</span></button>`).join('')}</div></section>
  ${carteZiar()}${gr()}${jr.length&&!f?`<section><h2>Juniors</h2><p class="mu sm">Trop jeunes, ils ne cotisent pas encore.</p><div class="faces">${jr.map((x,z)=>`<div class="fa f-jr" style="--n:${z}"><i>${esc(ini(x.nom))}</i><span>${esc(court(x))}</span></div>`).join('')}</div></section>`:''}`}
/* ---------- messages : un texte, une voix, ou les deux ---------- */
let msgs=[],brou=null,micro=null,lect={id:'',a:null,att:false}; // brou : son prêt à publier ; lect : son en cours
const mmss=n=>Math.floor(n/60)+':'+p2(Math.floor(n%60)),SON={play:'<path d="M8 5.500v13l11-6.500z" fill="currentColor"/>',pause:'<path d="M8 6v12M16 6v12"/>',micro:'<rect x="9" y="3.500" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0013 0M12 18v3"/>',msg:'<path d="M4 5h16v11H10l-5 4v-4H4z"/>',poub:'<path d="M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7"/>'};
const MUET='data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
const icS=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${SON[k]}</svg>`;
const lecteur=(id,m)=>`<div class="son" data-son="${esc(id)}" data-duree="${+m.duree||0}"><button type="button" class="jouer" data-a="jouer" data-x="${esc(id)}" aria-label="Écouter le message">${icS('play')}</button><div class="ondes" aria-hidden="true">${[...String(m.ondes||'').replace(/\D/g,'').padEnd(40,'3').slice(0,40)].map(h=>`<i style="--h:${+h}"></i>`).join('')}</div><b>${mmss(+m.duree||0)}</b></div>`;
const corpsMsg=m=>`${m.audio?lecteur(m.id,m):''}${m.texte?`<p class="mtx">${esc(m.texte)}</p>`:''}`;
const triMsg=()=>[...msgs].sort((a,b)=>String(b.cree).localeCompare(String(a.cree)));
const auteur=m=>`${esc(nomPar(m)||'')}, ${fd(m.date)}`;
function carteMsg(){const l=triMsg(),m=l[0];if(!m||(new Date(auj())-new Date(m.date))/864e5>40)return'';const neuf=pref('msgvu')!==m.id;
  return`<section class="msg" data-msg="${esc(m.id)}"><div class="row sp"><h2><span class="mic">${icS(m.audio?'micro':'msg')}</span>Message du mois</h2>${neuf?'<span class="tag neuf1">Nouveau</span>':''}</div>${corpsMsg(m)}<div class="row sp"><span class="mu sm">${auteur(m)}</span>${!m.audio&&parle()?`<button class="btn2" data-a="liremsg" data-x="${esc(m.id)}">${pict('son')}Écouter</button>`:''}</div>${l.length>1?`<button class="lnk" data-a="dlg" data-x="tousmsg">Voir les ${l.length} messages</button>`:''}</section>`}
/* le son n'est téléchargé qu'au premier appui, puis gardé le temps de la visite */
const sons={};
const peindreSon=()=>document.querySelectorAll('[data-son]').forEach(e=>{const moi=e.dataset.son===lect.id,a=lect.a,d=+e.dataset.duree||1,t=moi&&a?a.currentTime:0,joue=moi&&a&&!a.paused;e.classList.toggle('joue',!!joue);e.classList.toggle('charge',moi&&lect.att);const b=e.querySelector('.jouer'),k=joue?'pause':'play';if(b.dataset.k!==k){b.dataset.k=k;b.innerHTML=icS(k);b.setAttribute('aria-label',joue?'Mettre en pause':'Écouter le message')}e.querySelector('b').textContent=mmss(t||d);const n=t/d*40;e.querySelectorAll('.ondes i').forEach((x,i)=>x.classList.toggle('lu',i<n))});
const taire=()=>{lect.a?.pause();lect={id:'',a:null,att:false};peindreSon()};
const vuMsg=id=>{if(pref('msgvu')===id||triMsg()[0]?.id!==id)return;pref('msgvu',id);document.querySelector('.neuf1')?.remove()};
const arretMicro=()=>{if(micro){clearInterval(micro.h);micro.c?.abandonner();micro=null}};
function peindreBrou(){const z=$('zson');if(!z)return;
  z.innerHTML=micro?`<div class="enr"><button type="button" class="jouer rec" data-a="finmicro" aria-label="Arrêter l’enregistrement">${pict('stop')}</button><div class="ondes vif" aria-hidden="true">${'<i style="--h:0"></i>'.repeat(40)}</div><b id="tmic">0:00</b></div><p class="mu sm">Parlez. Touchez le carré quand vous avez fini. 2 minutes au plus.</p>`:
    brou==='att'?'<p class="mu">Préparation du son…</p>':brou?lecteur('brouillon',brou)+`<button type="button" class="lnk" data-a="otson">Effacer cet audio et recommencer</button>`:
    `<div class="row">${microPossible()?`<button type="button" class="btn2 bmic" data-a="micro">${icS('micro')}Enregistrer ma voix</button>`:''}<button type="button" class="btn2" data-a="choixson">Choisir un audio</button></div>`;peindreSon()}
async function preparer(b){brou='att';peindreBrou();try{brou=await versMp3(b);sons.brouillon&&URL.revokeObjectURL(sons.brouillon);sons.brouillon=adresse(brou.mp3)}catch(e){brou=null;if($('err'))erreur(raison(e));else toast(raison(e))}peindreBrou()}
/* ---------- installation sur le téléphone ---------- */
const UA=navigator.userAgent,IOS=/iphone|ipad|ipod/i.test(UA)||(/macintosh/i.test(UA)&&navigator.maxTouchPoints>1),ANDROID=/android/i.test(UA);
const installee=()=>matchMedia('(display-mode:standalone)').matches||navigator.standalone===true;
const carteInstal=()=>installee()||pref('pasinst')?'':`<div class="inst2"><img src="icons/icon-192.png" alt="" width="52" height="52"><button class="btn" data-a="installer">${pict('tel')}Installer l’application</button><button class="fermi" data-a="pasinst" aria-label="Ne plus proposer">×</button></div>`;
const vide=()=>`<div class="empty"><h2>Commencez par les membres</h2><p>Inscrivez chaque personne, homme ou femme. Les cotisations se font ensuite en choisissant un nom dans cette liste.</p>${peut?'<div class="row"><button class="btn" data-a="dlg" data-x="fiche">Ajouter un membre</button><button class="btn2" data-a="dlg" data-x="liste">Coller une liste</button></div>':'<p>Le responsable de la caisse n’a encore inscrit personne.</p>'}</div>`;

/* ---------- bilan ---------- */
function calcul(a){
  const c=act(),mois=[...Array(12).keys()].map(k=>a*12+k),ech=mois.filter(i=>i<=c);
  const lm=mois.map(i=>({i,...moisStat(i),...flux(i),H:moisStat(i,actifs(i).filter(m=>m.cat==='H')),F:moisStat(i,actifs(i).filter(m=>m.cat==='F'))}));
  let s=soldeAvant(mois[0]);const report=s;for(const x of lm){s+=x.cot+x.ent-x.dep;x.solde=s}
  const e=lm.filter(x=>x.i<=c),aj={du:S(e,x=>x.du),util:S(e,x=>x.util)};
  const mb=D.membres.map(m=>{let d=0,v=0,ok=0,n=0,al=0,nb=0,rt=0,av=0;
    for(const i of mois){const q=du(m,i);if(i>c){av+=verse(m,i);continue}if(!q)continue;d+=q;v+=Math.min(q,verse(m,i));const plein=!reste(m,i);if(plein)ok++;n++;if(depasse(i)&&!plein)rt+=reste(m,i);
      if(plein||depasse(i)){nb++;if(plein&&regle(m,i)<=limite(i))al++}}
    return{m,du:d,ver:v,ok,n,al,nb,rt,av}}).filter(x=>x.n||x.av);
  const ks=[ms(mois[0]),ms(mois[11])],dans=x=>{const k=mc(x);return k>=ks[0]&&k<=ks[1]};
  const dep=X.ops.filter(o=>o.sens==='sortie'&&dans(o)),ent=X.ops.filter(o=>o.sens==='entree'&&dans(o)),cot=X.cot.filter(dans);
  const gr=(l,f)=>{const o={};for(const x of l){const k=f(x)||'Sans catégorie';(o[k]=o[k]||{k,n:0,t:0}).n++;o[k].t+=+x.montant||0}return Object.values(o).sort((x,y)=>y.t-x.t)};
  const totDep=S(dep,o=>o.montant),nbE=Math.max(1,ech.length),moy=totDep/nbE;
  const futur=mois.filter(i=>i>c).length,resteAn=S(lm,x=>x.du-x.util);
  return{lm,e,aj,mb,dep,ent,cot,report,totDep,moy,futur,resteAn,ech,cats:gr(dep,o=>o.categorie),benef:gr(dep.filter(o=>o.beneficiaire),o=>o.beneficiaire),modes:gr(cot,o=>o.mode),duAn:S(lm,x=>x.du),verAn:S(lm,x=>x.ver),av:S(lm.filter(x=>x.i>c),x=>x.ver),rt:S(mb,x=>x.rt)}}
const annees=()=>{const y=new Set([2027]);for(let a=2027;a<=Math.floor(cur()/12);a++)y.add(a);for(const c of X.cot)y.add(Math.floor(mi(c.mois)/12));for(const o of X.ops){const a=+String(o.date).slice(0,4);if(a>=2027)y.add(a)}y.add(st.a);return[...y].filter(a=>a>=2027&&a<2200).sort()};
let B;
function bilan(){
  const a=st.a,b=B=calcul(a),hf=k=>{const l=b.e.map(x=>x[k]);return{du:S(l,x=>x.du),util:S(l,x=>x.util),n:b.mb.filter(x=>x.m.cat===k).length,an:S(b.lm,x=>x[k].du)}},H=hf('H'),F=hf('F');
  const max=Math.max(1,...b.lm.map(x=>Math.max(x.du,x.ver))),mx2=Math.max(1,...b.lm.map(x=>Math.max(x.cot+x.ent,x.dep)));
  const dff=b.ech.length?b.ech.at(-1)-a*12:0;if(st.sel==null||st.sel>11)st.sel=dff;if(st.sel2==null)st.sel2=dff;
  const kp=(v,t)=>`<div><b>${v}</b><span>${t}</span></div>`;
  const ent=S(b.cot,x=>x.montant)+S(b.ent,x=>x.montant),proj=solde()+b.resteAn-b.moy*b.futur;
  const pts=[],me=b.e.filter(x=>x.du);
  if(b.aj.du)pts.push(`${pc(b.aj.util,b.aj.du)} des cotisations échues sont encaissées, soit ${fm(b.aj.util)} sur ${fm(b.aj.du)}.`);
  if(me.length>1){const t=[...me].sort((x,y)=>y.util/y.du-x.util/x.du);if(t[0].util/t[0].du!==t.at(-1).util/t.at(-1).du)pts.push(`Meilleur mois : ${ml(t[0].i)} (${pc(t[0].util,t[0].du)}). Mois le plus faible : ${ml(t.at(-1).i)} (${pc(t.at(-1).util,t.at(-1).du)}).`)}
  if(H.du&&F.du)pts.push(`Recouvrement : ${pc(H.util,H.du)} chez les hommes, ${pc(F.util,F.du)} chez les femmes.`);
  if(b.cats.length)pts.push(`Premier poste de dépense : ${esc(b.cats[0].k)}, ${fm(b.cats[0].t)} (${pc(b.cats[0].t,b.totDep)} des dépenses).`);
  if(b.av)pts.push(`${fm(b.av)} ont été versés d’avance pour les mois à venir.`);
  if(!b.ech.length)pts.push(`Les cotisations de ${a} n’ont pas encore commencé.`);
  const TR={reste:(x,y)=>y.rt-x.rt||(y.du-y.ver)-(x.du-x.ver),taux:(x,y)=>(y.n?y.ok/y.n:0)-(x.n?x.ok/x.n:0),nom:()=>0};
  const mb=tri(b.mb.map(x=>({...x,nom:x.m.nom}))).sort(TR[st.tri]);
  const ou=MODES.map(k=>({k,t:S(X.cot.filter(c=>c.mode===k),c=>c.montant)+S(X.ops,o=>(o.mode===k?(o.sens==='entree'?+o.montant:-o.montant):0)+(o.sens==='transfert'&&o.vers===k?+o.montant:0))})).filter(x=>x.t);
  const mo=Math.max(1,...ou.map(x=>Math.abs(x.t)));
  const qui=Object.values(b.cot.reduce((o,c)=>{const k=nomPar(c)||'Inconnu';(o[k]=o[k]||{k,n:0,t:0}).n++;o[k].t+=+c.montant;return o},{})).sort((x,y)=>y.t-x.t);
  const an=annees();
  G=b;if(st.gm==null)st.gm=Math.max(0,Math.min(11,act()-a*12));const sv=b.lm.map(x=>x.i<=act()||x.cot+x.ent+x.dep?Math.max(0,x.solde):null),bl=st.bl||'r',rl=tri(b.mb.map(x=>({...x,nom:x.m.nom}))).filter(x=>bl==='r'?x.rt:!x.rt).sort((x,y)=>y.rt-x.rt);
  const inst=x=>`<button class="pp" data-a="dlg" data-x="${x.rt?'relance':'membre'}:${esc(x.m.id)}"><span class="ppi">${av(x.m)}<span class="g1"><b>${esc(x.m.nom)}</b><small>${lien(x.m)}</small></span><span class="r"><b>${fm(x.rt||x.ver+x.av)}</b><small>${x.rt?'en retard':'versés'}</small></span></span><span class="ppb"><span>${x.ok} mois sur ${x.n}</span><em>${x.rt?'Relancer':x.n&&x.ok<x.n?'À payer':'À jour'}</em></span></button>`;
  return`<div class="ana"><div class="anh"><button data-a="vue" data-x="accueil" aria-label="Retour à l’accueil"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 6l-6 6 6 6"/></svg></button><h2>Bilan ${a}</h2><button data-a="dlg" data-x="bilantxt" aria-label="Résumé à partager"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01"/></svg></button></div>${an.length>1?chips('an',an.map(x=>[x,x]),a):''}
  <p class="mu">Solde total</p><p class="big">${sf(solde())}</p>${courbeS(sv,Math.max(1,...sv),0)}
  <div class="t3"><div><span>Versé</span><b>${fm(b.verAn)}</b></div><div><span>En retard</span><b>${fm(b.rt)}</b></div><div><span>Attendu</span><b>${fm(b.duAn)}</b></div></div></div>
  <section class="inst"><div class="sg2">${[['r','En retard'],['o','À jour']].map(([k,t])=>`<button data-a="bseg" data-x="${k}" id="bs-${k}" aria-pressed="${k===bl}">${t}</button>`).join('')}</div>${rl.slice(0,6).map(inst).join('')||`<p class="mu" style="padding:10px 4px">${bl==='r'?'Personne n’est en retard.':'Personne pour l’instant.'}</p>`}${rl.length>6?`<button class="lnk" data-a="carte" data-x="${bl==='r'?'retard':'oui'}">Voir les ${rl.length}</button>`:''}</section>
  <section class="kpi">${kp(fm(solde()),'solde actuel')}${kp(pc(b.aj.util,b.aj.du),'taux de recouvrement à ce jour')}${kp(fm(b.rt),'en retard')}${kp(fm(b.totDep),'dépensés en '+a)}${kp(fm(b.verAn),'versés pour les mois de '+a)}${kp(fm(b.duAn),'attendus sur toute l’année')}${kp(fm(b.moy),'de dépenses par mois en moyenne')}${kp(ent?pc(b.totDep,ent):'—','des entrées de l’année dépensées')}</section>
  ${pts.length?`<section><h2>À retenir</h2><ul class="pts">${pts.map(p=>`<li>${p}</li>`).join('')}</ul></section>`:''}
  <section><h2>Cotisations attendues et versées</h2><div class="leg"><span><i style="background:var(--cot)"></i>Versé pour le mois</span><span><i style="background:var(--ln)"></i>Attendu</span></div>
  <div class="cols">${b.lm.map((x,k)=>`<button data-a="sel" data-x="${k}" id="s1-${k}" aria-pressed="${k===st.sel}" aria-label="${ml(x.i)}"><i style="height:${x.du/max*100}%;overflow:hidden"><i style="height:${x.du?Math.min(100,x.ver/x.du*100):0}%"></i></i></button>`).join('')}</div><div class="ax">${MC.map(x=>`<span>${x[0]}</span>`).join('')}</div><p class="cap" id="cap1">${cap1()}</p></section>
  <div class="pair"><section><h2>Hommes et femmes</h2>${[['H','Hommes',H,'--h'],['F','Femmes',F,'--f']].map(([k,n,x,c])=>`<div class="hb"><b>${n}, ${pl(x.n,'membre')}</b><b>${pc(x.util,x.du)}</b>${bar(x.util,x.du,c)}<span class="mu sm" style="grid-column:1/-1">${fm(x.util)} versés sur ${fm(x.du)} échus, reste ${fm(x.du-x.util)}. Prévu sur l’année : ${fm(x.an)}.</span></div>`).join('')}</section>
  <section><h2>Où se trouve l’argent</h2>${ou.map(x=>`<div class="hb"><b>${esc(x.k)}</b><span>${fm(x.t)}</span>${bar(Math.max(0,x.t),mo,'--ent')}</div>`).join('')||'<p class="mu">Aucun mouvement enregistré.</p>'}</section></div>
  <section><h2>Entrées et dépenses par mois</h2><div class="leg"><span><i style="background:var(--ent)"></i>Entrées reçues</span><span><i style="background:var(--dep)"></i>Dépenses</span></div>
  <div class="cols">${b.lm.map((x,k)=>`<button data-a="sel2" data-x="${k}" id="s2-${k}" aria-pressed="${k===st.sel2}" aria-label="${ml(x.i)}"><i style="background:var(--ent);height:${(x.cot+x.ent)/mx2*100}%"></i><i style="background:var(--dep);height:${x.dep/mx2*100}%"></i></button>`).join('')}</div><div class="ax">${MC.map(x=>`<span>${x[0]}</span>`).join('')}</div><p class="cap" id="cap2">${cap2()}</p></section>
  <div class="pair"><section><h2>Dépenses par catégorie</h2>${b.cats.map(x=>`<div class="hb"><b>${esc(x.k)}</b><span>${fm(x.t)}, ${pc(x.t,b.totDep)}</span>${bar(x.t,b.cats[0].t,'--dep')}<span class="mu sm" style="grid-column:1/-1">${pl(x.n,'dépense')}, ${fm(x.t/x.n)} en moyenne</span></div>`).join('')||'<p class="mu">Aucune dépense en '+a+'.</p>'}</section>
  <section><h2>Plus grosses dépenses</h2>${[...b.dep].sort((x,y)=>y.montant-x.montant).slice(0,5).map(x=>mouvement(x)).join('')||'<p class="mu">Aucune dépense en '+a+'.</p>'}${b.benef.length?`<h3 style="margin:22px 0 8px">Par bénéficiaire</h3>${b.benef.slice(0,6).map(x=>`<div class="row sp" style="padding:5px 0"><span>${esc(x.k)}</span><b>${fm(x.t)}</b></div>`).join('')}`:''}</section></div>
  <section><h2>Moyens de paiement des cotisations</h2>${b.modes.map(x=>`<div class="hb"><b>${esc(x.k)}</b><span>${fm(x.t)}, ${pc(x.t,S(b.modes,y=>y.t))}</span>${bar(x.t,b.modes[0].t)}</div>`).join('')||'<p class="mu">Aucun versement daté de '+a+'.</p>'}</section>
  <section><h2>Qui a encaissé</h2><p class="mu" style="margin-bottom:12px">Cotisations reçues en ${a}, selon la personne qui les a enregistrées.</p>${qui.map(x=>`<div class="hb"><b>${esc(x.k)}</b><span>${fm(x.t)}</span>${bar(x.t,qui[0].t,'--ent')}<span class="mu sm" style="grid-column:1/-1">${pl(x.n,'versement')}</span></div>`).join('')||'<p class="mu">Aucun versement daté de '+a+'.</p>'}</section>
  <section><h2>Tableau de l’année</h2><p class="leg"><span>✓ payé (orange : après la date limite)</span><span>½ partiel</span><span>! en retard</span><span>· à payer</span><span>– non dû</span></p><div class="scroll" tabindex="0" role="region" aria-label="Tableau à faire défiler"><table class="gr"><thead><tr><th>Membre</th>${MC.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${tri(D.membres).filter(m=>b.lm.some(x=>du(m,x.i)||verse(m,x.i))).map(m=>`<tr><td>${esc(m.nom)}</td>${b.lm.map(x=>{const e=etat(m,x.i);return`<td><span class="c-${e}" title="${ml(x.i)} : ${ETAT[e]}">${SIG[e]}</span></td>`}).join('')}</tr>`).join('')}</tbody></table></div></section>
  <section><h2>Assiduité des membres</h2><p class="mu" style="margin-bottom:10px">Mois échus de ${a}. « À l’heure » compte les mois réglés en entier au plus tard à la date limite.</p>${chips('tri',[['reste','Plus gros retards'],['taux','Plus assidus'],['nom','Alphabétique']],st.tri)}
  <div class="scroll" tabindex="0" role="region" aria-label="Tableau à faire défiler"><table><thead><tr><th>Membre</th><th>Mois payés</th><th>Versé</th><th>Reste</th><th>En retard</th><th>À l’heure</th><th>Avance</th></tr></thead><tbody>${mb.map(x=>`<tr><td>${esc(x.m.nom)}</td><td>${x.ok} / ${x.n}</td><td>${fm(x.ver)}</td><td>${fm(x.du-x.ver)}</td><td>${x.rt?`<span class="tag retard">${fm(x.rt)}</span>`:'0'}</td><td>${pc(x.al,x.nb)}</td><td>${x.av?fm(x.av):'0'}</td></tr>`).join('')}</tbody></table></div></section>
  <section><h2>Détail mois par mois</h2><div class="scroll" tabindex="0" role="region" aria-label="Tableau à faire défiler"><table><thead><tr><th>Mois</th><th>Attendu</th><th>Versé pour<br>le mois</th><th>Taux</th><th>Hommes<br>à jour</th><th>Femmes<br>à jour</th><th>Entrées<br>reçues</th><th>Dépenses</th><th>Solde<br>fin de mois</th></tr></thead><tbody>${b.report?`<tr><td>Report</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td>${fm(b.report)}</td></tr>`:''}${b.lm.map(x=>`<tr><td>${cap(M[x.i%12])}</td><td>${fm(x.du)}</td><td>${fm(x.ver)}</td><td>${pc(x.util,x.du)}</td><td>${x.H.ok} / ${x.H.n}</td><td>${x.F.ok} / ${x.F.n}</td><td>${fm(x.cot+x.ent)}</td><td>${fm(x.dep)}</td><td>${x.i<=act()||x.cot+x.ent+x.dep?fm(x.solde):''}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td>${fm(b.duAn)}</td><td>${fm(b.verAn)}</td><td>${pc(S(b.lm,x=>x.util),b.duAn)}</td><td></td><td></td><td>${fm(S(b.lm,x=>x.cot+x.ent))}</td><td>${fm(b.totDep)}</td><td></td></tr></tfoot></table></div><p class="mu sm" style="margin-top:10px">« Versé pour le mois » suit le mois réglé. « Entrées reçues » suit la date où l’argent est arrivé, avances et autres entrées comprises.</p></section>
  ${an.length>1?`<section><h2>Comparaison des années</h2><div class="scroll" tabindex="0" role="region" aria-label="Tableau à faire défiler"><table><thead><tr><th>Année</th><th>Attendu</th><th>Versé</th><th>Taux</th><th>Dépenses</th></tr></thead><tbody>${an.map(y=>{const z=calcul(y);return`<tr><td>${y}</td><td>${fm(z.duAn)}</td><td>${fm(z.verAn)}</td><td>${pc(S(z.lm,x=>x.util),z.duAn)}</td><td>${fm(z.totDep)}</td></tr>`}).join('')}</tbody></table></div></section>`:''}
  ${a>=Math.floor(cur()/12)&&a<=Math.max(2027,Math.floor(cur()/12))?`<section class="empty"><h2>Solde estimé fin ${a}</h2><p class="big" style="font-size:38px;margin:10px 0">${fm(proj)}</p><p style="margin-bottom:0">Solde actuel de ${fm(solde())}, plus ${fm(b.resteAn)} de cotisations restant à recevoir pour ${a}, moins ${fm(b.moy)} de dépenses moyennes sur ${b.futur} mois à venir. L’estimation suppose que tout le monde paie.</p></section>`:''}
  <section><h2>Exporter</h2><div class="row"><button class="btn2" data-a="csv" data-x="mouv">Mouvements (Excel, CSV)</button><button class="btn2" data-a="csv" data-x="annee">Tableau ${a} (Excel, CSV)</button><button class="btn2" data-a="dlg" data-x="bilantxt">Résumé à partager</button></div></section>`}
const cap1=()=>{const x=B.lm[st.sel];return`<b>${cap(ml(x.i))}</b> : ${fm(x.ver)} versés sur ${fm(x.du)} (${pc(x.util,x.du)}). À jour : ${x.ok} sur ${pl(x.n,'membre')}.`};
const cap2=()=>{const x=B.lm[st.sel2];return`<b>${cap(ml(x.i))}</b> : ${fm(x.cot)} de cotisations, ${fm(x.ent)} d’autres entrées, ${fm(x.dep)} de dépenses. Résultat : ${fm(x.cot+x.ent-x.dep)}.`};
/* ---------- fenêtres ---------- */
const tete=t=>`<div class="dh"><h2 id="dt">${esc(t)}</h2><button type="button" data-a="fermer" aria-label="Fermer">×</button></div>`;
const seg=(n,l,v)=>`<div class="seg">${l.map(([k,t],j)=>`<label><input type="radio" name="${n}" id="f-${n}-${j}" value="${k}" ${k===v?'checked':''}><span>${t}</span></label>`).join('')}</div>`;
const sel=(id,l,v)=>`<select id="${id}">${l.map(o=>{const[k,t]=Array.isArray(o)?o:[o,o];return`<option value="${esc(k)}" ${k==v?'selected':''}>${esc(t)}</option>`}).join('')}</select>`;
const optMois=(de,n)=>[...Array(n)].map((_,k)=>[ms(de+k),cap(ml(de+k))]);
const mont=(v='')=>`<label>Montant (F CFA)<input id="f-montant" inputmode="numeric" autocomplete="off" value="${v?fn(v):''}"></label>`;
const modeDef=()=>MODES.includes(pref('mode'))?pref('mode'):'Espèces';
const segLien=v=>seg('lien',[['petit','Petit-fils ou petite-fille'],['enfant','Junior']],v)+'<p class="mu sm">Un junior est encore trop jeune : il ne cotise pas.</p>';
const rad=n=>document.querySelector(`#dlg [name=${n}]:checked`)?.value;
const val=i=>$('f-'+i)?.value.trim()??'';
const E=()=>'<div class="err" id="err" hidden></div>';
const erreur=t=>{$('err').textContent=t;$('err').hidden=false;$('err').scrollIntoView({block:'nearest'});return false};
const dateOk=d=>/^20\d\d-\d\d-\d\d$/.test(d);
const trace=o=>`<p class="mu sm">${o.ref?'Référence : '+esc(o.ref)+'. ':''}Enregistré par ${esc(nomPar(o)||'inconnu')}${o.majNom?', modifié par '+esc(o.majNom):''}.</p>`;
const champRef=v=>`<label>Référence Wave ou Orange Money (facultatif)<input id="f-ref" autocomplete="off" autocapitalize="characters" value="${esc(v)}"></label>`;
/* une même transaction ne doit pas être comptée deux fois */
const refPrise=(r,sauf)=>r&&[...X.cot,...X.ops].find(o=>o.ref&&norm(o.ref)===norm(r)&&o.id!==sauf);
const ligneMsg=m=>`<div class="lm">${corpsMsg(m)}<div class="row sp"><span class="mu sm">${auteur(m)}</span>${peut||m.par===uid?`<button type="button" class="lnk ko" data-a="supmsg" data-x="${esc(m.id)}">Supprimer</button>`:!m.audio&&parle()?`<button class="lnk" data-a="liremsg" data-x="${esc(m.id)}">Écouter</button>`:''}</div></div>`;
const AVION='<svg class="avion" viewBox="0 0 320 92" aria-hidden="true"><path class="tr" d="M14 74C70 84 92 22 140 30s34 48 74 36 34-34 52-38"/><g><path d="M-22 -4L22 -20 6 20-2 4z"/><path class="pli" d="M22 -20L-2 4"/></g></svg>';
/* chaque fenêtre : {h: html, ok: fonction d'enregistrement, on: réaction à la saisie} */
const W={
fiche(id){if(id&&!/^[HF]$/.test(id)&&!X.mb[id])return null;const m=X.mb[id]||{},n=mi(m.debut||'2027-01'),k=/^[HF]$/.test(id||'')?id:m.cat;return{h:tete(m.id?'Modifier la fiche':'Nouveau membre')+`<label>Nom complet<input id="f-nom" autocomplete="off" value="${esc(m.nom)}"></label>${seg('cat',[['H','Homme'],['F','Femme']],k)}<p style="font-weight:600;font-size:15px;margin-bottom:-8px">Place dans la famille</p>${segLien(m.id?m.lien||'':'petit')}
  <details ${m.id?'open':''}><summary>${m.id?'Autres informations':'Ajouter un téléphone ou une note'}</summary><div class="in2"><label>Téléphone<input id="f-tel" inputmode="tel" autocomplete="off" value="${esc(m.tel)}"></label><label>Note<input id="f-note" autocomplete="off" value="${esc(m.note)}"></label><div class="two"><label>Cotise à partir de${sel('f-debut',optMois(DEB,Math.max(48,n-DEB+12)),m.debut||'2027-01')}</label><label>Dernier mois dû${sel('f-fin',[['','Sans fin'],...optMois(DEB,Math.max(48,cur()-DEB+24))],m.fin||'')}</label></div></div></details>
  ${E()}<button class="btn">${m.id?'Enregistrer':'Ajouter à la liste'}</button>${m.id?'':'<button type="button" class="btn2" data-a="encore">Ajouter, puis un autre</button>'}${m.id&&chef()?`<button type="button" class="lnk" data-a="supmembre" data-x="${esc(m.id)}">Supprimer cette fiche</button>`:''}`,
  init(){if(!m.id&&matchMedia('(pointer:fine)').matches)$('f-nom').focus()},
  async ok(){const encore=A.enc;A.enc=0;const nom=val('nom'),cat=rad('cat'),debut=val('debut'),fin=val('fin');if(!nom)return erreur('Indiquez le nom.');if(!cat)return erreur('Choisissez homme ou femme.');if(fin&&mi(fin)<mi(debut))return erreur('Le dernier mois dû précède le premier mois.');
    if(D.membres.some(x=>x.id!==m.id&&norm(x.nom)===norm(nom)))return erreur('Un membre porte déjà ce nom. Ajoutez un surnom pour les distinguer.');
    const d={nom,cat,lien:rad('lien')||'',tel:val('tel'),debut,fin,note:val('note')},i=m.id||nid();const ok=await faire([m.id?{c:'membres',id:i,op:'upd',data:d}:{c:'membres',id:i,data:{...d,exempt:[],cree:now()}}],m.id?'Fiche modifiée':`${nom} est dans la liste`);
    if(ok&&!m.id){st.neuf=i;if(encore){setTimeout(()=>ouvrir('fiche:'+cat),30);return false}A.vue('membres')}return ok}}},
liste(){return{h:tete('Coller une liste')+`<p>Une personne par ligne, avec H ou F à la fin, puis le téléphone si vous l’avez.</p><p class="note">Prénom Nom, H<br>Prénom Nom, F, 77 000 00 00</p><p style="font-weight:600;font-size:15px;margin-bottom:-8px">Ces personnes sont</p>${segLien('petit')}<label>Liste des membres<textarea id="f-liste" rows="8"></textarea></label><div id="apercu" class="sm mu"></div>${E()}<button class="btn">Ajouter ces membres</button>`,
  on(){const l=lire(val('liste'));$('apercu').textContent=l.ok.length||l.ko.length?`Reconnus : ${pl(l.ok.length,'membre')}, ${l.ok.filter(x=>x.cat==='H').length} hommes et ${l.ok.filter(x=>x.cat==='F').length} femmes.${l.ko.length?' À corriger : '+l.ko.join(' | '):''}`:''},
  async ok(){const l=lire(val('liste'));if(l.ko.length)return erreur('Lignes à corriger (catégorie manquante ou nom déjà présent) : '+l.ko.join(' | '));if(!l.ok.length)return erreur('La liste est vide.');return faire(l.ok.map(x=>({c:'membres',id:nid(),data:{...x,lien:rad('lien')||'petit',debut:'2027-01',fin:'',note:'',exempt:[],cree:now()}})),'Ajout terminé : '+pl(l.ok.length,'membre'))}}},
quisuisje(){return{v:1,h:tete('Touchez votre nom')+`<div class="faces">${tri(D.membres).filter(m=>!parti(m)).map(m=>`<button class="fa f-jr" data-a="cestmoi" data-x="${esc(m.id)}"><i>${esc(ini(m.nom))}</i><span>${esc(m.nom)}</span></button>`).join('')}</div><button class="btn2" data-a="cestmoi" data-x="non">Je ne suis pas dans la liste</button>`}},
demande(){if(!moi||peut)return null;const d=dem&&!(dem.etat==='ok'&&!X.mb[dem.membre])?dem:null;
  if(d?.etat==='ok')return{v:1,h:tete('Bienvenue')+'<p>Votre nom est déjà dans la liste.</p>'};
  if(d?.etat==='attente')return{v:1,h:tete('Demande envoyée')+AVION+`<p>Merci ${esc(d.nom.split(' ')[0])}. Les trésoriers vont vérifier, puis votre nom apparaîtra tout seul dans la liste.</p><p>L’application ne fait pas sonner leur téléphone. Vous pouvez les prévenir.</p><a class="btn" target="_blank" rel="noopener" href="${wa(`Bonjour, je viens de demander à entrer dans la liste de ${nomC()}. Je suis ${d.nom}, enfant de ${d.parent}. Vous pouvez vérifier ma demande dans l’application :\n${SITE}`)}">Prévenir sur WhatsApp</a><button class="btn2" data-a="corriger">Corriger ma demande</button>`};
  return W.demform()},
demform(){const d=dem||{};return{h:tete('Entrer dans la liste')+`<p>${d.etat==='non'?'Nous n’avons pas pu confirmer votre demande. Vérifiez les informations et renvoyez-la, ou parlez-en à un trésorier.':'Présentez-vous. Les trésoriers vérifient, puis votre nom rejoint la liste.'}</p><label>Nom complet<input id="f-nom" autocomplete="name" maxlength="100" value="${esc(d.nom||(moi.nom===TEMOIN?'':moi.nom))}"></label>${seg('cat',[['H','Homme'],['F','Femme']],d.cat)}${seg('lien',[['petit','Adulte'],['enfant','Junior']],d.lien||'petit')}<p class="mu sm">Un junior est encore trop jeune : il ne cotise pas.</p><label>Fils ou fille de<input id="f-parent" autocomplete="off" maxlength="100" placeholder="Nom du père ou de la mère" value="${esc(d.parent)}"></label><label>Téléphone<input id="f-tel" type="tel" inputmode="tel" autocomplete="tel" maxlength="40" value="${esc(d.tel)}"></label><p class="mu sm">Seuls les trésoriers voient cette demande.</p>${E()}<button class="btn">Envoyer ma demande</button><button type="button" class="lnk" data-a="cestmoi" data-x="vu">Je veux seulement regarder</button>`,
  async ok(){const nom=val('nom'),cat=rad('cat'),parent=val('parent'),tel=val('tel');if(nom.split(/\s+/).length<2)return erreur('Indiquez votre prénom et votre nom.');if(!cat)return erreur('Choisissez homme ou femme.');if(!parent)return erreur('Indiquez le nom de votre père ou de votre mère.');
    if(D.membres.some(m=>!parti(m)&&norm(m.nom)===norm(nom)))return erreur('Ce nom est déjà dans la liste. Revenez en arrière et touchez-le.');
    const data={nom,cat,lien:rad('lien')||'petit',parent,tel,etat:'attente',membre:'',cree:now()};if(!await faire([{c:'demandes',id:uid,data}],''))return false;dem={...data,id:uid};pref('moi','non');rendre();ouvert=null;pile=[];ouvrir('demande');return false}}},
dmd(id){const d=dems.find(x=>x.id===id);if(!peut||!d)return null;if(d.etat!=='attente')return{v:1,h:tete(d.nom)+'<p>Cette demande est déjà traitée.</p>'};const v=voisins(d.nom),n=act();
  return{h:tete('Nouveau membre')+`<p>Compte : <b>${esc(d.parNom)}</b></p><p>Fils ou fille de <b>${esc(d.parent)}</b>${d.tel?`<br>Téléphone : <a href="tel:${esc(d.tel.replace(/[^+\d]/g,''))}">${esc(d.tel)}</a>`:''}</p>${v.length?`<div class="note"><p><b>Déjà dans la liste ?</b> Si c’est la même personne, touchez son nom.</p><div class="row" style="margin-top:10px">${v.map(m=>`<button type="button" class="btn2" data-a="relier" data-x="${esc(id)}:${esc(m.id)}">${esc(m.nom)}</button>`).join('')}</div></div>`:''}<label>Nom dans la liste<input id="f-nom" autocomplete="off" maxlength="100" value="${esc(d.nom)}"></label>${seg('cat',[['H','Homme'],['F','Femme']],d.cat)}${segLien(d.lien)}<label>Cotise à partir de${sel('f-debut',optMois(DEB,Math.max(24,n-DEB+12)),ms(n))}</label>${E()}<button class="btn">Accepter</button><button type="button" class="btn2" data-a="dlg" data-x="relie:${esc(id)}">C’est déjà un membre</button><button type="button" class="lnk" data-a="pasconnu" data-x="${esc(id)}">Je ne peux pas confirmer</button>`,
  async ok(){const nom=val('nom');if(!nom)return erreur('Indiquez le nom.');const i='d'+id;if(D.membres.some(m=>m.id!==i&&norm(m.nom)===norm(nom)))return erreur('Un membre porte déjà ce nom. Touchez son nom si c’est la même personne, sinon ajoutez un surnom.');
    try{if(!D.membres.some(m=>m.id===i))await ecrire([{c:'membres',id:i,data:{nom,cat:rad('cat'),lien:rad('lien')||'petit',tel:d.tel||'',note:'Fils ou fille de '+d.parent,debut:val('debut'),fin:'',exempt:[],cree:now()}}]);await ecrire([{c:'demandes',id,op:'upd',data:{etat:'ok',membre:i}}])}catch(e){return erreur(raison(e))}toast(nom+' est dans la liste','','',1);return true}}},
relie(id){const d=dems.find(x=>x.id===id);if(!peut||!d)return null;return{v:1,h:tete('Qui est '+d.nom+' ?')+`<p>Touchez son nom dans la liste.</p><div class="faces">${tri(D.membres).filter(m=>!parti(m)).map(m=>`<button class="fa f-jr" data-a="relier" data-x="${esc(id)}:${esc(m.id)}"><i>${esc(ini(m.nom))}</i><span>${esc(m.nom)}</span></button>`).join('')}</div>`}},
simplef(id){const m=X.mb[id],a=st.a,r=doit(m),[k,p,t]=sig(cotise(m)?etat(m,st.m):'na');return{v:1,h:tete(m.nom)+`<div class="moi f-${k}"><i>${pict(p)}</i><span><small>${cotise(m)?cap(ml(st.m)):'Junior'}</small><b>${t}</b></span></div>${r?`<div class="moi f-ko"><i>${pict('ko')}</i><span><small>Retard</small><b>${fm(r)}</b></span></div>`:''}${cotise(m)?`<div class="mois"><button data-a="anm" data-x="-1" aria-label="Année précédente">‹</button><h3>${a}</h3><button data-a="anm" data-x="1" aria-label="Année suivante">›</button></div><div class="cals">${M.map((n,z)=>{const[c,q,u]=sig(etat(m,a*12+z));return`<div class="f-${c}" role="img" aria-label="${n}, ${u}"><i>${c==='att'||c==='na'?'':pict(q)}</i>${cap(MC[z])}</div>`}).join('')}</div>`:''}`}},
installer(){const et=(n,t,d='')=>`<li><b>${n}</b><span>${t}</span>${d?`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`:''}</li>`,PART='<path d="M12 3v12M8 6.500L12 3l4 3.500M6 11H5v10h14V11h-1"/>',AJ='<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.500v7M8.500 12h7"/>',TROIS='<path d="M12 5h.01M12 12h.01M12 19h.01"/>',dansapp=/FBAN|FBAV|FB_IAB|Instagram|WhatsApp|; wv\)/i.test(UA),lien=location.host+location.pathname+location.search;
  const c=IOS?`<ol class="et">${dansapp?et(0,'Ouvrez d’abord cette page dans Safari'):''}${et(1,'Touchez Partager',PART)}${et(2,'Touchez « Sur l’écran d’accueil »',AJ)}${et(3,'Touchez « Ajouter »',PICT.ok)}</ol>`:ANDROID?(dansapp?`<p>Il faut ouvrir la page dans Chrome pour l’installer.</p><a class="btn" href="intent://${esc(lien)}#Intent;scheme=https;package=com.android.chrome;end">Ouvrir dans Chrome</a>`:`<ol class="et">${et(1,'Touchez les trois points, en haut à droite',TROIS)}${et(2,'Touchez « Installer l’application » ou « Ajouter à l’écran d’accueil »',PICT.tel)}${et(3,'Touchez « Installer »',PICT.ok)}</ol>`):'<p>Dans Edge ou Chrome, ouvrez le menu du navigateur, puis « Applications » et « Installer ce site en tant qu’application ». Sur téléphone, ouvrez cette page avec Chrome ou Safari.</p>';
  return{v:1,h:tete('Installer l’application')+`<div class="zi"><img class="ico" src="icons/icon-192.png" alt="" width="96" height="96"></div>${c}<p class="mu sm">L’image de notre grand-père apparaît ensuite avec vos autres applications.${IOS?' La première fois, connectez-vous de nouveau.':''}</p>`}},
membre(id){const m=X.mb[id];if(!m)return null;if(simple())return W.simplef(id);const a=st.a,r=retards(m),l=D.cotisations.filter(c=>c.membre===id).sort((x,y)=>String(y.date).localeCompare(String(x.date))||String(y.mois).localeCompare(String(x.mois))),t=S(l.filter(c=>!c.annule),c=>c.montant);
  return{v:1,h:tete(m.nom)+`<p class="mu">${m.cat==='H'?'Homme':'Femme'}, ${lien(m).toLowerCase()}${m.lien==='petit'?' de notre grand-père':''}. ${cotise(m)?'Cotise depuis '+ml(mi(m.debut)):'Ne cotise pas'}${m.fin?' jusqu’à '+ml(mi(m.fin)):''}${m.inactif?'. <b>Désactivé depuis '+ml(mi(m.inactif))+'</b>':''}${m.tel&&!fam()?' · '+esc(m.tel):''}${m.note&&!fam()?'<br>'+esc(m.note):''}</p>
  <div class="two"><div><b style="font-size:24px">${fm(t)}</b><br><span class="mu sm">versés au total</span></div><div><b style="font-size:24px">${fm(doit(m))}</b><br><span class="mu sm">en retard</span></div></div>
  ${ed(`<div class="row">${encaisse()&&cotise(m)?`<button class="btn" data-a="dlg" data-x="payer:${esc(id)}">Encaisser</button>`:''}${st.v==='membres'?`<button class="btn" data-a="dlg" data-x="fiche:${esc(id)}">Modifier la fiche</button><button class="btn2" data-a="dlg" data-x="lien:${esc(id)}">Place dans la famille</button>`:''}${cotise(m)?`<button class="btn2" data-a="dlg" data-x="relance:${esc(id)}">${r.length?'Relancer':'Message'}</button>`:''}</div>${st.v==='membres'?`<div class="row"><button class="btn2" data-a="mbactif" data-x="${esc(id)}">${parti(m)?'Réactiver':'Désactiver'}</button>${chef()?`<button class="btn2 dang" data-a="supmembre" data-x="${esc(id)}">Supprimer</button>`:''}</div>`:''}`)}
  <div class="mois"><button data-a="anm" data-x="-1" aria-label="Année précédente">‹</button><h3>${a}</h3><button data-a="anm" data-x="1" aria-label="Année suivante">›</button></div>
  <div class="cal">${M.map((n,k)=>{const i=a*12+k,e=etat(m,i);return`<button class="c-${e}" data-a="dlg" data-x="case:${esc(id)}:${i}">${cap(n)}<small>${e==='partiel'?fn(verse(m,i))+' / '+fn(du(m,i)):ETAT[e]}</small></button>`}).join('')}</div>
  <h3>Versements</h3><div>${l.slice(0,60).map(c=>mouvement(c)).join('').replaceAll(`<b style="">${esc(m.nom)}</b>`,'')||'<p class="mu">Aucun versement.</p>'}</div>`}},
case(id,i){const m=X.mb[id];i=+i;if(!m)return null;const e=etat(m,i),ex=(m.exempt||[]).includes(ms(i)),l=X.par[id+'|'+i]||[];
  return{v:1,h:tete(cap(ml(i)))+`<p>${esc(m.nom)} : ${ETAT[e].toLowerCase()}${du(m,i)?`, ${fm(verse(m,i))} versés sur ${fm(du(m,i))}`:''}${ex?' (dispensé)':''}.</p>${l.map(x=>mouvement(x)).join('')}
  ${encaisse()?`<div class="row">${reste(m,i)?`<button class="btn" data-a="dlg" data-x="payer:${esc(id)}:${i}">Encaisser</button>`:''}${ex||(du(m,i)&&!verse(m,i))?`<button class="btn2" data-a="exempt" data-x="${esc(id)}:${i}">${ex?'Annuler la dispense':'Dispenser de ce mois'}</button>`:''}</div>`:peut&&reste(m,i)?`<button class="btn2" data-a="versmois" data-x="${esc(id)}:${i}">Ouvrir dans Cotisations</button>`:''}<button class="lnk" data-a="dlg" data-x="membre:${esc(id)}">Retour à la fiche</button>`}},
payer(id,i){const c=act();let m=X.mb[id]||null,neuf=false;
  const carte=()=>`<div class="li qui">${av(m)}<span class="t"><b>${esc(m.nom)}</b><span class="mu sm">${m.cat==='H'?'Homme':'Femme'}${neuf?', nouveau membre':''}</span></span><button type="button" class="btn2" data-a="nommer" data-x="">Changer</button></div>`;
  const noms=()=>{const q=val('cherche'),l=tri(D.membres).filter(x=>cotise(x)&&!parti(x)&&norm(x.nom).includes(norm(q))),nc=q?tri(D.membres).filter(x=>!cotise(x)&&!parti(x)&&norm(x.nom).includes(norm(q))):[];
    const ex=D.membres.some(x=>norm(x.nom)===norm(q));
    return l.map(x=>`<button type="button" class="nom" data-a="nommer" data-x="${esc(x.id)}">${av(x)}<b>${esc(x.nom)}<small>${sexe(x)}</small></b>${tag(etat(x,c))}</button>`).join('')+nc.slice(0,5).map(x=>`<p class="note"><b>${esc(x.nom)}</b> : junior, ne cotise pas encore. <button type="button" class="lnk" data-a="dlg" data-x="lien:${esc(x.id)}">Changer sa place</button></p>`).join('')+(q&&!ex?`<div class="note"><p>« ${esc(q)} » n’est pas dans la liste. L’inscrire maintenant ?</p><div class="row" style="margin-top:10px"><button type="button" class="btn2" data-a="nommer" data-x="+H">C’est un homme</button><button type="button" class="btn2" data-a="nommer" data-x="+F">C’est une femme</button></div></div>`:'')+(!q&&!l.length?'<p class="mu">Tapez un nom pour l’inscrire et encaisser.</p>':'')};
  const poser=()=>{$('qui').innerHTML=m?carte():`<label>Qui a payé ?<input id="f-cherche" type="search" autocomplete="off" placeholder="Tapez un nom ou choisissez dans la liste"></label><div id="noms">${noms()}</div>`;$('suite').hidden=!m;if(!m)return;
    const k=i?+i:premierDu(m);if(k!=null){const s=$('f-mois');if(!s.querySelector(`[value="${ms(k)}"]`))s.add(new Option(cap(ml(k)),ms(k)));s.value=ms(k);$('f-montant').value=fn(reste(m,k))}dire()};
  const plan=()=>{const s=num(val('montant'));return m&&s?repartir(m,mi(val('mois')),s):null};
  const dire=()=>{const p=plan(),e=$('apercu'),d=val('date');e.hidden=!p;if(!p)return;const t=p.l.filter(x=>d>limite(x.i));e.innerHTML=p.l.length?'Compte pour : '+p.l.map(x=>`<b>${ml(x.i)}</b> (${fm(x.x)})`).join(', ')+'.'+(t.length?` Versé après la date limite : ${t.length>1?'ces mois seront marqués':'ce mois sera marqué'} en retard.`:'')+(p.trop?` <b>${fm(p.trop)} dépassent ce qui est dû.</b>`:''):'<b>Rien n’est dû à partir de ce mois.</b>'};
  return{h:tete('Encaisser une cotisation')+`<div id="qui"></div><div id="suite" class="in2" hidden><div class="two"><label>Pour le mois de${sel('f-mois',optMois(DEB,Math.max(24,c-DEB+24)),ms(c))}</label>${mont()}</div>
  <div class="chips">${[1,2,3,6,12].map(n=>`<button type="button" data-a="nbmois" data-x="${n}">${n} mois</button>`).join('')}</div>
  <div class="two"><label>Payé le<input id="f-date" type="date" max="${auj()}" value="${auj()}"></label><label>Moyen${sel('f-mode',MODES,modeDef())}</label></div><div class="note" id="apercu" hidden></div>
  <details><summary>Référence du paiement ou note</summary><div class="in2">${champRef('')}<label>Note<input id="f-note" autocomplete="off"></label></div></details>${E()}<button class="btn">Enregistrer le paiement</button></div>`,
  init:poser,qui:()=>m,dire,
  nommer(x){i=null;if(x[0]==='+'){m={id:nid(),nom:val('cherche'),cat:x[1],lien:'petit',debut:'2027-01',fin:'',exempt:[]};neuf=true}else{m=X.mb[x]||null;neuf=false}poser()},
  on(e){if(e.target.id==='f-cherche')$('noms').innerHTML=noms();else if(m){if(e.target.id==='f-mois')$('f-montant').value=fn(reste(m,mi(val('mois'))));dire()}},
  async ok(){if(!m)return false;const p=plan(),d=val('date');if(!p)return erreur('Indiquez le montant reçu.');if(!p.l.length)return erreur('Rien n’est dû à partir de ce mois.');if(p.trop)return erreur(`${fm(p.trop)} dépassent ce qui est dû. Réduisez le montant ou enregistrez le surplus dans « Autre entrée ».`);if(!dateOk(d))return erreur('Indiquez la date.');if(d>auj())return erreur('La date est dans le futur.');
    const q=refPrise(val('ref'));if(q)return erreur('Cette référence est déjà enregistrée, le '+fd(q.date)+' pour '+fm(q.montant)+'.');pref('mode',val('mode'));const recu=nid();
    const ok=await faire([...(neuf?[{c:'membres',id:m.id,data:{nom:m.nom,cat:m.cat,lien:'petit',tel:'',debut:'2027-01',fin:'',note:'',exempt:[],cree:now()}}]:[]),...p.l.map(x=>({c:'cotisations',id:nid(),data:{membre:m.id,mois:ms(x.i),montant:x.x,date:d,mode:val('mode'),ref:val('ref'),note:val('note'),recu,cree:now()}}))],'');if(ok)setTimeout(()=>ouvrir('recu:'+recu+':1'),40);return false}}},
recu(r,neuf){const l=D.cotisations.filter(c=>c.recu===r&&!c.annule).sort((a,b)=>mi(a.mois)-mi(b.mois));if(!l.length)return null;const m=X.mb[l[0].membre]||{nom:'Ancien membre'},t=S(l,c=>c.montant),c0=l[0];
  const d=m.id?doit(m):0,suiv=m.id?premierDu(m):null;
  return W.papier({...visa(c0),solde:l.every(c=>!m.id||!reste(m,mi(c.mois)))&&fd(c0.date),caisse:nomC(),titre:'Reçu de cotisation',numero:numero(c0.date,r),champs:[['Reçu de',m.nom],['Payé le',fd(c0.date)],['Moyen de paiement',c0.mode],['Référence',c0.ref],['Encaissé par',nomPar(c0)]],entetes:['Mois','Montant','Situation'],tableau:grouper(l.map(c=>{const i=mi(c.mois);return{i,n:+c.montant,e:m.id&&reste(m,i)?'Reste '+fm(reste(m,i)):c.date>limite(i)?'Réglé en retard':'Réglé'}})),total:fm(t),lettres:enLettres(t),note:d?`Il reste ${fm(d)} en retard (${listeMois(retards(m))}).`:suiv!=null?`Prochaine cotisation : ${ml(suiv)}, au plus tard le ${fd(limite(suiv))}.`:''},m.nom+' '+ms(mi(c0.mois)),m.tel,neuf,
  `${nomC()}\nReçu de ${m.nom} : ${fm(t)}\nPour : ${listeMois(l.map(c=>mi(c.mois)))}\nDate : ${fd(c0.date)}, ${c0.mode}\n${d?'Reste en retard : '+fm(d):'Vous êtes à jour. Merci.'}`)},
justif(id){const o=X.ops.find(x=>x.id===id);if(!o||o.sens==='transfert')return null;const s=o.sens==='sortie';
  return W.papier({...visa(o),caisse:nomC(),titre:s?'Justificatif de dépense':'Reçu de versement',numero:numero(o.date,id),champs:[[s?'Motif':'Origine',o.libelle],['Catégorie',o.categorie],[s?'Bénéficiaire':'Reçu de',o.beneficiaire],['Date',fd(o.date)],['Moyen de paiement',o.mode],['Référence',o.ref],['Enregistré par',nomPar(o)],['Note',o.note]],total:fm(o.montant),lettres:enLettres(o.montant)},(s?'Depense ':'Versement ')+o.libelle,'',false,`${nomC()}\n${s?'Dépense':'Versement'} : ${o.libelle}\nMontant : ${fm(o.montant)}\nDate : ${fd(o.date)}, ${o.mode}`)},
papier(p,nom,tel,neuf,txt){p.etabli=fd(auj());p.couleur=document.documentElement.dataset.c;p.tampon=p.solde?tampon({caisse:p.caisse,date:p.solde,couleur:p.couleur}).catch(()=>null):null;const fichier=(norm(p.titre).split(' ')[0]+'_'+norm(nom)).replace(/[^a-z0-9-]+/g,'_').replace(/_+$/,'');let n=String(tel||'').replace(/\D/g,'');if(n.length===9)n='221'+n;
  const img=imageRecu(p).then(b=>new File([b],fichier+'.jpg',{type:'image/jpeg'}));img.catch(()=>{});const lienwa=`https://wa.me/${n}?text=${encodeURIComponent(txt)}`,prendre=(b,nom)=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=nom;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000)};
  return{v:1,h:tete(neuf?'Paiement enregistré':p.titre)+`<div class="impr"><div class="fente"></div><div class="papier"><div class="pent"><img src="icons/portrait.webp" alt="" width="54" height="54"><div><b>${esc(p.caisse)}</b><span>${esc(p.titre)}<br>N° ${esc(p.numero)}</span></div></div>
  <dl>${p.champs.filter(x=>x[1]).map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${p.tableau?`<dl class="tab">${p.tableau.map(x=>`<div><dt>${esc(x[0])}</dt><dd>${esc(x[1])}<small>${esc(x[2])}</small></dd></div>`).join('')}</dl>`:''}
  <p class="tot"><span>Montant</span><b>${esc(p.total)}</b></p><p class="let">Arrêté à la somme de ${esc(p.lettres)} francs CFA.</p>${p.note?`<p class="let">${esc(p.note)}</p>`:''}
  <div class="sgn${p.solde?' paye':''}">${p.solde?`<img class="tamp" alt="Tampon : payé le ${esc(p.solde)}" hidden>`:''}<span>${esc(p.role)}</span>${p.signature?`<img alt="Signature de ${esc(p.signataire)}" src="${esc(p.signature)}">`:''}<b>${esc(p.signataire)}</b></div></div></div>
  ${!p.signature&&(chef()||p.qui===uid)?`<button class="btn2" data-a="dlg" data-x="signature${p.qui&&p.qui!==uid?':'+esc(p.qui):''}">Ajouter ${p.qui&&p.qui!==uid?'la signature de '+esc(p.signataire):'ma signature'}</button>`:''}<button class="btn" data-a="envoyer">Envoyer sur WhatsApp</button><div class="row"><button class="btn2 g1" data-a="image">Télécharger l’image</button><button class="btn2 g1" data-a="pdf">Télécharger le PDF</button></div><a class="lnk" target="_blank" rel="noopener" href="${lienwa}">Envoyer un message écrit, sans image</a>`,
  init(){if(neuf)pluie(document.querySelector('.impr'));p.tampon?.then(t=>{const i=document.querySelector('dialog .tamp');if(i&&t){i.src=t;i.hidden=false}})},
  async pdf(){try{prendre(await pdfRecu(p),fichier+'.pdf');toast('Reçu prêt : '+fichier+'.pdf')}catch{toast('Le PDF n’a pas pu être créé. Vérifiez le réseau, puis recommencez.')}},
  async image(){try{prendre(await img,fichier+'.jpg');toast('Reçu prêt : '+fichier+'.jpg')}catch{toast('L’image n’a pas pu être créée. Téléchargez le PDF.')}},
  // Téléphone : l'image part par le menu de partage. Ordinateur : elle est copiée, et la discussion s'ouvre.
  async envoyer(){try{const f=await img;
    if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]}))return void await navigator.share({files:[f]});
    let ok=false;try{await navigator.clipboard.write([new ClipboardItem({'image/png':imageRecu(p,'image/png')})]);ok=true}catch{prendre(f,f.name)}
    window.open(lienwa,'_blank','noopener');toast(ok?'Image copiée : collez-la dans la discussion avec Ctrl+V':'Image téléchargée : ajoutez-la dans la discussion')}catch(e){if(e?.name!=='AbortError')toast('L’envoi n’a pas abouti. Téléchargez l’image.')}}}},
signature(id){const soi=!id||id===uid;if(!soi&&!chef())return null;const c=soi?moi:tousComptes.find(x=>x.id===id);if(!c)return null;const s0=soi&&chef()?sgn:sigs[soi?uid:id],autres=soi&&chef()?comptes.filter(x=>x.role==='gestionnaire'):[];
  let img=s0?.image||'',dessin=false;return{h:tete(soi?'Ma signature':'Signature de '+c.nom)+`<p class="mu">${soi?'Elle s’ajoute aux reçus des paiements que vous encaissez.':'Elle s’ajoute aux reçus des paiements encaissés par '+esc(c.nom)+'. Mettez seulement la signature que cette personne vous a donnée.'} Seules les personnes qui remplissent la caisse y ont accès.</p><div class="pad"><canvas id="pad" width="900" height="400" aria-label="Zone pour signer"></canvas><p id="padt">Signez ici avec le doigt</p></div><div class="row"><button type="button" class="btn2" data-a="padvide">Effacer</button><button type="button" class="btn2" data-a="padfic">Choisir une image</button></div><input type="file" id="ficsig" accept="image/*" hidden><label>Nom sous la signature<input id="f-snom" autocomplete="name" value="${esc(s0?.nom||c.nom)}"></label>${E()}<button class="btn">Enregistrer la signature</button>${!soi&&s0?`<button type="button" class="lnk" data-a="sigsup" data-x="${esc(id)}">Retirer cette signature</button>`:''}${autres.length?`<h3>Autres trésoriers</h3><div>${autres.map(x=>`<div class="li"><button type="button" class="t" data-a="dlg" data-x="signature:${esc(x.id)}"><b>${esc(x.nom)}</b><span class="mu sm">Signe les reçus qu’il ou elle encaisse</span></button><span class="tag ${sigs[x.id]?'ok':'partiel'}">${sigs[x.id]?'Enregistrée':'À ajouter'}</span></div>`).join('')}</div>`:''}`,
  montrer(){const c=$('pad'),x=c.getContext('2d');x.clearRect(0,0,900,400);if(!img)return;const i=new Image();i.onload=()=>{const e=Math.min(800/i.width,340/i.height);x.drawImage(i,450-i.width*e/2,200-i.height*e/2,i.width*e,i.height*e)};i.src=img;$('padt').hidden=true},
  vider(){img='';dessin=false;$('pad').getContext('2d').clearRect(0,0,900,400);$('padt').hidden=false},
  async fichier(f){try{const s=await preparerSignature(f);if(!s)return erreur('Aucune signature lisible sur cette image. Prenez une photo nette, au stylo foncé sur papier blanc.');img=s;dessin=false;this.montrer()}catch{erreur('Cette image ne peut pas être lue.')}},
  init(){this.montrer();const c=$('pad'),x=c.getContext('2d');let p=null;const q=e=>{const b=c.getBoundingClientRect();return[(e.clientX-b.left)*900/b.width,(e.clientY-b.top)*400/b.height]};
    c.onpointerdown=e=>{e.preventDefault();if(!dessin){this.vider();dessin=true}$('padt').hidden=true;c.setPointerCapture(e.pointerId);p=q(e);x.lineWidth=7;x.lineCap=x.lineJoin='round';x.strokeStyle='#141e5a';x.beginPath();x.arc(p[0],p[1],3,0,7);x.fillStyle='#141e5a';x.fill()};
    c.onpointermove=e=>{if(!p)return;const n=q(e),m=[(p[0]+n[0])/2,(p[1]+n[1])/2];x.beginPath();x.moveTo(...(this.d||p));x.quadraticCurveTo(...p,...m);x.stroke();this.d=m;p=n};c.onpointerup=c.onpointercancel=()=>{p=null;this.d=null}},
  async ok(){const s=dessin?await preparerSignature($('pad')):img;if(!s)return erreur('Signez dans le cadre ou choisissez une image.');if(!val('snom'))return erreur('Indiquez le nom à écrire sous la signature.');return faire([soi&&chef()?{c:'reglages',id:'signature',data:{image:s,nom:val('snom')}}:{c:'signatures',id:soi?uid:id,data:{image:s,nom:val('snom')}}],'Signature enregistrée')}}},
relance(id){const m=X.mb[id];if(!m)return null;const r=retards(m);const c=act();return W.texte(r.length||reste(m,c)?'Relance':'Message',!r.length&&reste(m,c)?`Bonjour ${m.nom}, la cotisation de ${ml(c)} pour la caisse ${nomC()} est de ${fm(reste(m,c))}. Elle est à régler au plus tard le ${fd(limite(c))}. Merci.${payer()}`:r.length?`Bonjour ${m.nom}, petit rappel pour la caisse ${nomC()} : il reste ${fm(doit(m))} à régler (${listeMois(r)}). Tu peux payer en plusieurs fois si besoin. Merci.${payer()}`:`Bonjour ${m.nom}, tes cotisations à la caisse ${nomC()} sont à jour. Merci.`,m.tel)},
messages(){if(!moi||fam())return null;const l=triMsg();return{h:tete('Message du mois')+`<p>Tout le monde le verra en haut de l’accueil. Écrivez, enregistrez votre voix, ou faites les deux.</p><label>Votre message<textarea id="f-msg" rows="4" maxlength="1000" placeholder="Bonjour la famille…"></textarea></label><div id="zson"></div><input type="file" id="ficson" accept="audio/*,.opus,.ogg,.m4a,.mp3,.aac" hidden>${E()}<button class="btn">Publier</button>${peut?`<button type="button" class="lnk" data-a="dlg" data-x="recap:${act()}">Résumé des cotisations pour WhatsApp</button>`:''}${l.length?`<h3>${pl(l.length,'message publié','messages publiés')}</h3><div>${l.map(ligneMsg).join('')}</div>`:''}`,
  init(){peindreBrou()},
  async ok(){const texte=val('msg');if(micro)return erreur('Arrêtez d’abord l’enregistrement.');if(brou==='att')return erreur('Le son est en préparation. Attendez un instant.');if(!texte&&!brou)return erreur('Écrivez un message ou enregistrez votre voix.');if(moi.nom===TEMOIN)return erreur('Le compte témoin ne publie rien : la famille ne verra pas cet essai.');const id=nid(),b=brou;
    try{if(b)await ecrire([{c:'sons',id,data:{mp3:b.mp3}}]);await ecrire([{c:'messages',id,data:{texte,audio:!!b,duree:b?b.duree:0,ondes:b?b.ondes:'',date:auj(),cree:now()}}])}catch(e){return erreur(raison(e))}
    if(b)sons[id]=sons.brouillon;delete sons.brouillon;brou=null;taire();pref('msgvu',id);ouvert=null;pile=[];ouvrir('msgok');toast('Message publié','','',1);return false}}},
msgok(){return{v:1,h:tete('Message publié')+AVION+`<p>Il est en haut de l’accueil de tout le monde. L’application ne fait pas sonner les téléphones. Prévenez donc la famille dans le groupe WhatsApp.</p><a class="btn" target="_blank" rel="noopener" href="${wa(`Bonjour la famille. Il y a un nouveau message dans ${nomC()}. Ouvrez l’application pour le lire ou l’écouter :\n${SITE}`)}">Prévenir sur WhatsApp</a>`}},
tousmsg(){return{v:1,h:tete('Messages')+`<div>${triMsg().map(ligneMsg).join('')||'<p class="mu">Aucun message.</p>'}</div>`,init(){peindreSon()}}},
recap(i){i=+i;const l=tri(actifs(i)),s=moisStat(i),f=flux(i),non=l.filter(m=>reste(m,i));
  const txt=n=>`*${nomC()}, ${ml(i)}*\nCotisations : ${fm(s.ver)} sur ${fm(s.du)} (${pc(s.util,s.du)})\nÀ jour : ${s.ok} membres sur ${s.n}\n${l.filter(m=>!reste(m,i)).map(m=>'- '+m.nom).join('\n')}${n&&non.length?`\nEn attente :\n${non.map(m=>`- ${m.nom} (${fm(reste(m,i))})`).join('\n')}`:''}${non.length&&!depasse(i)?`\nDate limite : ${fd(limite(i))}`:''}\nDépenses du mois : ${fm(f.dep)}\nSolde de la caisse au ${fd(auj())} : ${fm(solde())}`.replace(/\n\n/g,'\n')+(non.length?payer():'');
  const w=W.texte('Message pour la famille',txt(false));w.h=w.h.replace('<!--opt-->','<label class="ck"><input type="checkbox" id="f-noms">Citer les membres en attente</label>');w.on=()=>{const t=txt($('f-noms').checked);$('txt').textContent=t;$('wa').href='https://wa.me/?text='+encodeURIComponent(t)};return w},
bilantxt(){const b=calcul(st.a);return W.texte('Résumé '+st.a,`*${nomC()}, bilan ${st.a}*\nSolde actuel : ${fm(solde())}\nCotisations échues : ${fm(b.aj.util)} sur ${fm(b.aj.du)} (${pc(b.aj.util,b.aj.du)})\nEn retard : ${fm(b.rt)}\nVersé d’avance : ${fm(b.av)}\nDépenses : ${fm(b.totDep)}${b.cats.map(c=>`\n- ${c.k} : ${fm(c.t)}`).join('')}\nArrêté au ${fd(auj())}`)},
texte(t,x,tel){let n=String(tel||'').replace(/\D/g,'').replace(/^00/,'');if(n.length===9)n='221'+n;return{v:1,h:tete(t)+`<pre id="txt">${esc(x)}</pre><!--opt--><div class="row"><button class="btn" data-a="copier">Copier</button><a class="btn2" id="wa" target="_blank" rel="noopener" href="https://wa.me/${n}?text=${encodeURIComponent(x)}">Ouvrir dans WhatsApp</a></div>`}},
cot(id){const c=D.cotisations.find(x=>x.id===id);if(!c)return null;const m=X.mb[c.membre];if(!peut||c.annule)return{v:1,h:tete('Cotisation')+`<p>${esc(m?.nom||'Ancien membre')}, ${ml(mi(c.mois))} : ${fm(c.montant)}, reçus le ${fd(c.date)} (${esc(c.mode)}).${c.note?' '+esc(c.note):''}</p>${trace(c)}${c.annule?`<p class="note">Annulée le ${fd(String(c.annule).slice(0,10))}.</p>${ed(`<button class="btn2" data-a="retablir" data-x="cotisations:${esc(id)}">Rétablir</button>`)}`:''}`};
  return{h:tete('Modifier la cotisation')+`<p>${esc(m?.nom||'Ancien membre')}, ${ml(mi(c.mois))}</p>${trace(c)}<div class="two">${mont(c.montant)}<label>Reçu le<input id="f-date" type="date" value="${esc(c.date)}"></label></div><label>Moyen${sel('f-mode',MODES,c.mode)}</label>${champRef(c.ref)}<label>Note<input id="f-note" value="${esc(c.note)}"></label>${E()}<button class="btn">Enregistrer</button><div class="row sp">${c.recu?`<button type="button" class="lnk" data-a="dlg" data-x="recu:${esc(c.recu)}">Reçu PDF</button>`:''}<button type="button" class="lnk" data-a="annuler" data-x="cotisations:${esc(id)}">Annuler ce versement</button></div>`,
  async ok(){const s=num(val('montant')),i=mi(c.mois),d=val('date');if(!s)return erreur('Indiquez le montant.');if(m&&s>c.montant&&s-c.montant>reste(m,i))return erreur('Ce montant dépasse la cotisation du mois. Enregistrez le reste comme un nouveau versement.');if(!dateOk(d)||d>auj())return erreur('Vérifiez la date.');return faire([{c:'cotisations',id,op:'upd',data:{montant:s,date:d,mode:val('mode'),ref:val('ref'),note:val('note'),maj:now()}}],'Cotisation modifiée')}}},
op(id){const o=D.operations.find(x=>x.id===id),s=o?.sens||id;if(!['sortie','entree','transfert'].includes(s))return null;const T={sortie:'dépense',entree:'autre entrée',transfert:'transfert'}[s];
  if(o&&(!peut||o.annule))return{v:1,h:tete(o.libelle||cap(T))+`<p>${fm(o.montant)}, le ${fd(o.date)}, ${esc([o.categorie,o.mode,o.beneficiaire,o.note].filter(Boolean).join(', '))}</p>${trace(o)}${o.annule?`<p class="note">Annulé le ${fd(String(o.annule).slice(0,10))}.</p>${ed(`<button class="btn2" data-a="retablir" data-x="operations:${esc(id)}">Rétablir</button>`)}`:''}`};
  const cats=s==='sortie'?[...new Set([...CATS,...X.ops.filter(x=>x.sens==='sortie').map(x=>x.categorie).filter(Boolean)])]:['Don','Solde de départ','Contribution exceptionnelle','Remboursement'];
  return{h:tete(o?'Modifier':s==='sortie'?'Nouvelle dépense':s==='entree'?'Autre entrée d’argent':'Transfert entre moyens')+(s==='transfert'?'<p class="mu">Par exemple un retrait Wave remis en espèces. Le solde total ne change pas.</p>':`<label>${s==='sortie'?'Motif de la dépense':'Origine de l’argent'}<input id="f-libelle" autocomplete="off" value="${esc(o?.libelle)}"></label>`)+`<div class="two">${mont(o?.montant)}<label>Date<input id="f-date" type="date" value="${esc(o?.date||auj())}"></label></div>
  ${s==='transfert'?`<div class="two"><label>De${sel('f-mode',MODES,o?.mode||'Wave')}</label><label>Vers${sel('f-vers',MODES,o?.vers||'Espèces')}</label></div>`:`<label>Catégorie<input id="f-categorie" autocomplete="off" placeholder="Choisir ou écrire" value="${esc(o?.categorie)}"></label><div class="chips">${cats.map(c=>`<button type="button" data-a="cat" data-x="${esc(c)}">${esc(c)}</button>`).join('')}</div><div class="two"><label>${s==='sortie'?'Bénéficiaire':'Donateur'}<input id="f-beneficiaire" autocomplete="off" placeholder="Facultatif" value="${esc(o?.beneficiaire)}"></label><label>Moyen${sel('f-mode',MODES,o?.mode||modeDef())}</label></div>`}
  ${champRef(o?.ref)}<label>Note (facultatif)<input id="f-note" autocomplete="off" value="${esc(o?.note)}"></label><div class="note" id="apercu" hidden></div>${E()}<button class="btn">Enregistrer</button>${o?`<div class="row sp">${s==='transfert'?'':`<button type="button" class="lnk" data-a="dlg" data-x="justif:${esc(id)}">${s==='sortie'?'Justificatif PDF':'Reçu PDF'}</button>`}<button type="button" class="lnk" data-a="annuler" data-x="operations:${esc(id)}">Annuler cette opération</button></div>`:''}`,
  on(){if(s!=='sortie')return;const r=solde()+(o?+o.montant:0)-num(val('montant'));$('apercu').hidden=!num(val('montant'));$('apercu').innerHTML=r<0?`<b>Attention : cette dépense dépasse le solde de ${fm(-r)}.</b>`:`Solde après cette dépense : ${fm(r)}.`},
  async ok(){const n=num(val('montant')),d=val('date'),b=s==='transfert';if(!b&&!val('libelle'))return erreur(s==='sortie'?'Indiquez le motif.':'Indiquez l’origine.');if(!n)return erreur('Indiquez le montant.');if(!dateOk(d)||d>auj())return erreur('Vérifiez la date.');if(s==='sortie'&&!val('categorie'))return erreur('Choisissez une catégorie : elle sert aux statistiques.');if(b&&val('mode')===val('vers'))return erreur('Choisissez deux moyens différents.');
    {const q=refPrise(val('ref'),id);if(q&&!q.recu)return erreur('Cette référence est déjà enregistrée, le '+fd(q.date)+' pour '+fm(q.montant)+'.')}const x={sens:s,libelle:b?'Transfert':val('libelle'),montant:n,date:d,categorie:b?'':val('categorie'),beneficiaire:b?'':val('beneficiaire'),mode:val('mode'),vers:b?val('vers'):'',ref:val('ref'),note:val('note')};return faire([o?{c:'operations',id,op:'upd',data:{...x,maj:now()}}:{c:'operations',id:nid(),data:{...x,cree:now()}}],cap(T)+(s==='transfert'?' enregistré':' enregistrée'))}}},
reglages(){const g=D.reglages;return{on(e){if(e.target.name==='coul')teinte(e.target.value);if(e.target.name==='ecran'){mode(e.target.value);rendre()}},h:tete('Réglages')+`<p>${esc(moi.nom)}, ${ROLES[moi.role].toLowerCase()}<br><span class="mu sm">${esc(versNom(moi.email))}</span></p><div class="row">${chef()?'<button type="button" class="btn2" data-a="dlg" data-x="comptes">Gérer les comptes</button>':''}${peut?`<button type="button" class="btn2" data-a="dlg" data-x="signature">${chef()?'Signatures':'Ma signature'}</button>`:''}<button type="button" class="btn2" data-a="dlg" data-x="mdp">Mot de passe</button><button type="button" class="btn2" data-a="sortir">Se déconnecter</button></div>`+(installee()?'':`<button type="button" class="btn inst3" data-a="installer">${pict('tel')}Installer l’application</button>`)+(simple()?'<button type="button" class="btn2" data-a="dlg" data-x="quisuisje">Choisir mon nom dans la liste</button>':'')+(simple()?'':`<div><p style="font-weight:600;font-size:15px;margin-bottom:6px">Affichage sur cet appareil</p>${seg('ecran',MODE,pref('ecran')||'')}</div>`)+(chef()?`<label>Nom de la caisse<input id="f-nomc" value="${esc(nomC())}"></label><div><p style="font-weight:600;font-size:15px;margin-bottom:6px">Couleur de l’application</p><div class="coul">${COUL.map(([k,t])=>`<label><input type="radio" name="coul" id="f-coul-${k}" value="${k}" ${k===(g.couleur||'bleu')?'checked':''}><span data-c="${k}">${t}</span></label>`).join('')}</div></div><label>Dernier jour pour payer chaque mois${sel('f-limite',[...[5,10,15,20,25].map(n=>[n,'Le '+n]),[31,'Fin du mois']],g.limite||10)}</label>
  <h3>Numéros pour recevoir les cotisations</h3><p class="mu sm">Ils sont ajoutés aux relances et au message du mois. L’argent arrive directement sur ces comptes ; il reste à l’enregistrer ici avec sa référence.</p><div class="two"><label>Wave<input id="f-wave" inputmode="tel" autocomplete="off" value="${esc(g.wave)}"></label><label>Orange Money<input id="f-om" inputmode="tel" autocomplete="off" value="${esc(g.om)}"></label></div><label>Nom du titulaire<input id="f-titulaire" autocomplete="off" value="${esc(g.titulaire)}"></label>
  <h3>Tarifs</h3>${X.tar.map((t,k)=>`<div class="row sp"><span>Depuis ${ml(mi(t.de))} : homme ${fm(t.H)}, femme ${fm(t.F)}</span>${k?`<button type="button" class="lnk" data-a="suptarif" data-x="${esc(t.de)}">Retirer</button>`:''}</div>`).join('')}
  <details><summary style="min-height:44px;font-weight:600;cursor:pointer">Changer le tarif à partir d’un mois</summary><div class="two" style="margin-top:8px"><label>Homme<input id="f-th" inputmode="numeric" placeholder="2 000"></label><label>Femme<input id="f-tf" inputmode="numeric" placeholder="1 000"></label></div><label style="margin-top:12px">À partir de${sel('f-tde',optMois(DEB,Math.max(36,cur()-DEB+24)),ms(Math.max(cur(),DEB)))}</label><p class="mu sm" style="margin-top:8px">Les mois précédents gardent leur ancien tarif.</p></details>${E()}<button class="btn">Enregistrer les réglages</button>`:(simple()?'':'<p class="note">Les tarifs, les numéros de paiement et les comptes sont gérés par le responsable.</p>'))+(!peut?'':`
  <h3>Sauvegarde</h3><p class="mu sm">Les données sont enregistrées en ligne à chaque action. La sauvegarde crée une copie complète dans un fichier.</p><div class="row"><button type="button" class="btn2" data-a="sauver">Télécharger une copie</button>${(x=>chef()?x:'')('<button type="button" class="btn2" data-a="choisir">Restaurer un fichier</button>')}</div><input type="file" id="fic" accept=".json" hidden>`),
  async ok(){const h=num(val('th')),f=num(val('tf')),de=val('tde');let t=X.tar.map(x=>({de:x.de,H:+x.H,F:+x.F}));if(h||f){if(!h||!f)return erreur('Indiquez les deux montants, homme et femme.');t=[...t.filter(x=>x.de!==de),{de,H:h,F:f}].sort((a,b)=>mi(a.de)-mi(b.de))}return faire([{c:'reglages',id:'general',data:{nom:val('nomc')||NOM,limite:+val('limite'),couleur:rad('coul')||'bleu',tarifs:t,wave:val('wave'),om:val('om'),titulaire:val('titulaire'),ziar:g.ziar||{date:'',lieu:''}}}],'Réglages enregistrés')}}},
comptes(){const f=st.ct==='famille',site=compteDe=>comptes.find(c=>c.id===compteDe),lies=new Set(acces.map(a=>a.uid).filter(Boolean));
  const lig=(x,t,s,e,k)=>`<div class="li"><button class="t" data-a="dlg" data-x="${x}"><b>${esc(t)}</b><span class="mu sm">${s}</span></button><span class="tag ${k}">${e}</span></div>`,et=c=>c.actif?['Inscrit','ok']:['Désactivé','retard'];
  const tab=`<div class="sg2 trois">${[['bureau','Bureau'],['famille','Famille'],['inscrits','Inscrits']].map(([k,t])=>`<button data-a="ctab" data-x="${k}" aria-pressed="${k===(st.ct||'bureau')}">${t}</button>`).join('')}</div>`;
  if(f){const l=acces.find(a=>a.type==='famille'&&a.actif),q=[...comptes].filter(c=>c.role==='famille').sort((a,b)=>a.nom.localeCompare(b.nom,'fr'));
    return{v:1,h:tete('Comptes')+tab+`<p>Partagez ce lien dans le groupe de la famille. Chacun crée son nom d’utilisateur et son mot de passe, puis voit les cotisations de tout le monde sans rien pouvoir modifier.</p>${l?`<p class="note lk" id="txt">${esc(url(l.id))}</p><div class="row"><a class="btn" target="_blank" rel="noopener" href="${wa(`Bonjour la famille. Voici le lien pour suivre les cotisations de ${nomC()} :\n${url(l.id)}\n\nMettez votre nom, votre numéro de téléphone et un mot de passe. Appuyez ensuite sur « Installer l’application » : elle restera sur votre téléphone.`)}">Partager sur WhatsApp</a><button class="btn2" data-a="copier">Copier</button></div><button class="lnk" data-a="dlg" data-x="chlien">Changer le lien</button>`:'<button class="btn" data-a="lienfam">Créer le lien de la famille</button>'}<h3>${q.length?pl(q.length,'visiteur'):'Personne n’est encore inscrit'}</h3><div>${q.map(c=>lig('compte:'+esc(c.id),c.nom,esc(versNom(c.email)),...et(c))).join('')}</div>`}}
  if(st.ct==='inscrits'){const rg={responsable:0,gestionnaire:1,lecteur:2,famille:3},tm=acces.find(temoin),tc=tm&&comptes.find(c=>c.id===tm.uid),q=comptes.filter(c=>c!==tc).sort((a,b)=>rg[a.role]-rg[b.role]||a.nom.localeCompare(b.nom,'fr')),on=q.filter(c=>c.actif),off=q.filter(c=>!c.actif);
    const l=c=>{const a=acces.find(a=>a.uid===c.id),p=a?.poste||(bur?.fixe||[]).find(f=>f.u===c.id)?.poste;return`<div class="li ins ${c.actif?'':'off'}"><button class="t" data-a="dlg" data-x="compte:${esc(c.id)}">${av({nom:c.nom,cat:'H'})}<i class="pt${c.actif?' on':''}"></i><span><b>${esc(c.nom)}</b><span class="mu sm">${esc(p||ROLES[c.role])}<br>${vuLe(c)}</span></span></button>${c.role==='responsable'?'':`<div class="row"><button class="btn2" data-a="mactif" data-x="${esc(c.id)}">${c.actif?'Désactiver':'Réactiver'}</button><button class="btn2 dang" data-a="mretirer" data-x="${esc(c.id)}">Supprimer</button></div>`}</div>`};
    return{v:1,h:tete('Comptes')+tab+`<p>Les personnes qui ont créé leur accès. Un compte désactivé ne peut plus ouvrir la caisse, et vous pouvez le réactiver.</p><h3>${pl(on.length,'compte actif','comptes actifs')}</h3><div>${on.map(l).join('')}</div>${off.length?`<h3>${pl(off.length,'compte désactivé','comptes désactivés')}</h3><div>${off.map(l).join('')}</div>`:''}<h3>Compte témoin</h3><p class="mu">Il vous montre l’application comme la voient les membres du bureau. Vous seul le voyez.</p>${tm?`<button class="btn2" data-a="dlg" data-x="acc:${esc(tm.id)}">Ouvrir le compte témoin</button>`:'<button class="btn2" data-a="temoin">Créer le compte témoin</button>'}`}}
  const b=acces.filter(a=>a.type==='bureau'&&!temoin(a)).sort((x,y)=>x.ordre-y.ordre),autres=comptes.filter(c=>c.role!=='famille'&&c.role!=='responsable'&&!lies.has(c.id)),ch=comptes.find(c=>c.role==='responsable');
  return{v:1,h:tete('Comptes')+tab+`<p>Chaque membre du bureau reçoit son propre lien et choisit son nom d’utilisateur et son mot de passe. Il consulte tout et peut publier le message du mois. Les trésoriers, eux, remplissent la caisse.</p><div class="row"><button class="btn" data-a="dlg" data-x="bureau">Ajouter une personne</button><button class="btn2" data-a="dlg" data-x="listeb">Coller le bureau</button></div><div>${ch?lig('compte:'+esc(ch.id),ch.nom,'Responsable de l’application','Inscrit','ok'):''}${b.map(a=>{const c=a.uid&&site(a.uid);return lig(c?'compte:'+esc(c.id):'acc:'+esc(a.id),a.nom,`${esc(a.poste)}<br>${ROLES[(c||a).role]}`,...(c?et(c):['Lien à envoyer','partiel']))}).join('')}${autres.map(c=>lig('compte:'+esc(c.id),c.nom,`${esc(versNom(c.email))}<br>${ROLES[c.role]}`,...et(c))).join('')}</div>`}},
chlien(){return W.confirmer('Changer le lien','L’ancien lien ne permettra plus de s’inscrire. Les visiteurs déjà inscrits gardent leur accès.','Changer le lien','lienfam','')},
bureau(){return{h:tete('Ajouter au bureau')+`<label>Nom<input id="f-nom" autocomplete="off"></label><label>Poste<input id="f-poste" autocomplete="off" placeholder="Trésorier adjoint" maxlength="80"></label>${seg('role',[['lecteur','Visualisation'],['gestionnaire','Gestionnaire']],'lecteur')}<p class="note" id="droit">${DROITS.lecteur}</p>${E()}<button class="btn">Créer son lien</button>`,
  on(e){if(e.target.id==='f-poste')document.querySelector(`#dlg [name=role][value=${roleDe(val('poste'))}]`).checked=true;$('droit').textContent=DROITS[rad('role')]},
  async ok(){const nom=val('nom'),poste=val('poste');if(!nom||!poste)return erreur('Indiquez le nom et le poste.');if(acces.some(a=>a.type==='bureau'&&norm(a.nom)===norm(nom)))return erreur('Cette personne est déjà dans le bureau.');try{const id=await creerAcces([{type:'bureau',nom,poste,role:rad('role'),ordre:suite()}]);setTimeout(()=>ouvrir('acc:'+id),400);return false}catch(e){return erreur(raison(e))}}}},
listeb(){const lit=()=>val('listeb').split('\n').map(x=>x.trim()).filter(Boolean).map(l=>{const k=l.indexOf(',');return k>0&&l.slice(k+1).trim()?{nom:l.slice(0,k).trim().slice(0,100),poste:l.slice(k+1).trim().slice(0,80)}:{ko:l}}),neuf=l=>l.filter(x=>!x.ko&&!acces.some(a=>a.type==='bureau'&&norm(a.nom)===norm(x.nom)));
  return{h:tete('Coller le bureau')+`<p>Une personne par ligne : le nom, une virgule, puis le poste. Les trésoriers deviennent gestionnaires, les autres ont la visualisation.</p><label>Membres du bureau<textarea id="f-listeb" rows="9" placeholder="Prénom Nom, Président"></textarea></label><div id="apercu" class="sm mu"></div>${E()}<button class="btn">Créer les liens</button>`,
  on(){const l=lit(),n=neuf(l),k=l.filter(x=>x.ko);$('apercu').textContent=l.length?`${pl(n.length,'personne')} à ajouter, dont ${pl(n.filter(x=>roleDe(x.poste)==='gestionnaire').length,'gestionnaire')}.${k.length?' Poste manquant : '+k.map(x=>x.ko).join(' | '):''}`:''},
  async ok(){const l=lit(),n=neuf(l),k=l.filter(x=>x.ko);if(k.length)return erreur('Poste manquant : '+k.map(x=>x.ko).join(' | '));if(!n.length)return erreur('Personne à ajouter.');try{const o=suite();await creerAcces(n.map((x,i)=>({type:'bureau',...x,role:roleDe(x.poste),ordre:o+i})));setTimeout(()=>{ouvrir('comptes');toast('Liens créés : '+n.length)},400);return false}catch(e){return erreur(raison(e))}}}},
temoin(a){const c=comptes.find(x=>x.id===a.uid),tel='http://localhost:5511/apercu.html'+(c?'':'?acces='+a.id);return{v:1,h:tete('Compte témoin')+(c?`<p>Nom d’utilisateur : <b>${esc(versNom(c.email))}</b></p><p>Il s’ouvre dans le téléphone à côté et se met à jour en même temps que votre compte. Il ne peut rien publier ni modifier.</p>`:'<p>Ouvrez-le dans le téléphone à côté, puis choisissez un nom d’utilisateur et un mot de passe. Vous le ferez une seule fois.</p>')+`<a class="btn" target="_blank" rel="noopener" href="${tel}">Ouvrir le téléphone à côté</a><p class="mu sm">Sur votre PC, lancez d’abord « Ouvrir_code_et_telephone ».</p>${c?`<button class="btn2" data-a="relien" data-x="${esc(c.id)}">Mot de passe oublié : refaire le compte</button><button class="lnk" data-a="mretirer" data-x="${esc(c.id)}">Supprimer ce compte</button>`:`<button class="lnk" data-a="asup" data-x="${esc(a.id)}">Annuler ce compte</button>`}`}},
acc(id){const a=acces.find(x=>x.id===id);if(!a)return null;if(temoin(a))return W.temoin(a);if(a.uid&&comptes.some(c=>c.id===a.uid))return W.compte(a.uid);
  return{v:1,h:tete(a.nom)+`<p>${esc(a.poste)}<br><b>${ROLES[a.role]}</b>. ${DROITS[a.role]}</p>${AVION}<p>Envoyez-lui ce lien. Il est personnel et ne sert qu’une fois.</p><p class="note lk" id="txt">${esc(url(id))}</p><div class="row"><a class="btn" target="_blank" rel="noopener" href="${wa(`Bonjour ${a.nom}, voici ton accès à la caisse ${nomC()} (${a.poste}).\n\nOuvre ce lien, puis mets ton numéro de téléphone et un mot de passe :\n${url(id)}\n\nAppuie ensuite sur « Installer l’application » : elle restera sur ton téléphone. Le lien est personnel, ne le partage pas.`)}">Envoyer sur WhatsApp</a><button class="btn2" data-a="copier">Copier</button></div><button class="btn2" data-a="arole" data-x="${esc(id)}">${a.role==='lecteur'?'Passer gestionnaire':'Passer en visualisation'}</button><button class="btn2" data-a="dlg" data-x="accmod:${esc(a.id)}">Corriger le nom ou le poste</button><button class="lnk" data-a="asup" data-x="${esc(id)}">Retirer du bureau</button>`}},
posteb(u){const c=comptes.find(x=>x.id===u);if(!c)return null;const f=(bur?.fixe||[]).find(x=>x.u===u);return{h:tete(c.nom)+`<label>Poste dans le bureau<input id="f-poste" value="${esc(f?.poste||'')}" autocomplete="off" maxlength="80"></label><p class="mu sm">Tout le monde le voit dans la rubrique Bureau. Laissez vide pour l’enlever.</p>${E()}<button class="btn">Enregistrer</button>`,
  async ok(){const p=val('poste'),fixe=[...(bur?.fixe||[]).filter(x=>x.u!==u),...(p?[{u,poste:p}]:[])];bur={...(bur||{}),fixe};ecritB='';await suivreBureau();toast(p?'Poste enregistré':'Poste retiré');return true}}},
accmod(id){const a=acces.find(x=>x.id===id);if(!a)return null;return{h:tete('Corriger')+`<label>Nom<input id="f-nom" value="${esc(a.nom)}" autocomplete="off" maxlength="100"></label><label>Poste<input id="f-poste" value="${esc(a.poste)}" autocomplete="off" maxlength="80"></label><p class="mu sm">Le lien déjà envoyé reste valable.</p>${E()}<button class="btn">Enregistrer</button>`,
  async ok(){const nom=val('nom'),poste=val('poste');if(!nom||!poste)return erreur('Indiquez le nom et le poste.');try{await modifierAcces(id,{nom,poste});if(a.uid&&comptes.some(c=>c.id===a.uid))await modifierCompte(a.uid,{nom});toast('Corrigé');return true}catch(e){return erreur(raison(e))}}}},
compte(id){const c=comptes.find(x=>x.id===id);if(!c)return null;const pb=`<button class="btn2" data-a="dlg" data-x="posteb:${esc(id)}">Poste dans le bureau</button>`;const a=acces.find(x=>x.uid===id),seul=parNomSeul(c.email);
  return{v:1,h:tete(c.nom)+`<p>${a?esc(a.poste)+'<br>':''}<span class="mu">${seul?'Nom d’utilisateur : ':''}${esc(versNom(c.email))}</span><br><b>${ROLES[c.role]}</b>. ${DROITS[c.role]}</p>${c.role==='responsable'?'<div class="row"><button class="btn2" data-a="dlg" data-x="monnom">Modifier mon nom</button>'+pb+'</div>':`<div class="row">${c.role==='famille'?'':`<button class="btn2" data-a="mrole" data-x="${esc(id)}">${c.role==='lecteur'?'Passer gestionnaire':'Passer en visualisation'}</button>`}<button class="btn2" data-a="mactif" data-x="${esc(id)}">${c.actif?'Désactiver':'Réactiver'}</button>${seul?'':`<button class="btn2" data-a="lien" data-x="${esc(id)}">Mail de mot de passe</button>`}</div>${a?`<p class="mu sm">Mot de passe oublié ? Créez un nouveau lien : la personne se réinscrit avec un autre nom d’utilisateur.</p><button class="btn2" data-a="relien" data-x="${esc(id)}">Nouveau lien</button><button class="btn2" data-a="dlg" data-x="accmod:${esc(a.id)}">Corriger le nom ou le poste</button>`:c.role==='famille'?'<p class="mu sm">Mot de passe oublié ? La personne se réinscrit avec le lien de la famille et un autre nom d’utilisateur, puis vous retirez ce compte.</p>':pb}<button class="lnk" data-a="mretirer" data-x="${esc(id)}">Supprimer ce compte</button>`}`}},
monnom(){return{h:tete('Mon nom')+`<p class="mu sm">Il apparaît à côté de ce que vous enregistrez.</p><label>Nom<input id="f-nom" value="${esc(moi.nom)}"></label>${E()}<button class="btn">Enregistrer</button>`,async ok(){if(!val('nom'))return erreur('Indiquez votre nom.');try{await modifierCompte(moi.uid,{nom:val('nom')});toast('Nom modifié');return true}catch(e){return erreur(raison(e))}}}},
mdp(){return{h:tete('Changer le mot de passe')+`<input type="text" autocomplete="username" value="${esc(moi.email)}" hidden><label>Mot de passe actuel<input id="f-actuel" type="password" autocomplete="current-password"></label><label>Nouveau mot de passe<input id="f-nouv" type="password" autocomplete="new-password"></label><label>Encore une fois<input id="f-enc" type="password" autocomplete="new-password"></label>${E()}<button class="btn">Changer</button>`,
  async ok(){const n=$('f-nouv').value,k=peut?8:6;if(n.length<k)return erreur(`Choisissez au moins ${k} caractères.`);if(n!==$('f-enc').value)return erreur('Les deux nouveaux mots de passe sont différents.');try{await changerMotDePasse($('f-actuel').value,n);toast('Mot de passe changé');return true}catch(e){return erreur(/credential|wrong/.test(e?.code)?'Le mot de passe actuel est incorrect.':raison(e))}}}},
ziar(){const g=D.reglages,z=g.ziar||{},j=joursZiar();return{h:tete(nomC())+`<div class="zi"><img src="icons/portrait.webp" alt="Portrait de notre grand-père" width="150" height="150"><p class="dev">${DEVISE}</p></div><p>Les cotisations de la famille sont dédiées aux journées de ziar organisées pour notre grand-père.</p>${j!=null?`<p class="note"><b>Prochain ziar</b> : ${fd(z.date)}${z.lieu?', '+esc(z.lieu):''}. ${j?`Encore ${pl(j,'jour')}.`:'C’est aujourd’hui.'}${fam()?'':` La caisse contient ${fm(solde())}.`}</p>`:chef()?'':'<p class="note">La date du prochain ziar n’est pas encore fixée.</p>'}${chef()?`<h3>Prochain ziar</h3><div class="two"><label>Date<input type="date" id="f-zdate" value="${esc(z.date||'')}"></label><label>Lieu<input id="f-zlieu" autocomplete="off" value="${esc(z.lieu||'')}"></label></div>${E()}<button class="btn">Enregistrer</button>`:''}`,
  async ok(){const d=val('zdate');if(d&&!dateOk(d))return erreur('Vérifiez la date.');const{id,...o}=g;return faire([{c:'reglages',id:'general',data:{nom:NOM,limite:10,couleur:'bleu',tarifs:X.tar.map(x=>({de:x.de,H:+x.H,F:+x.F})),wave:'',om:'',titulaire:'',...o,ziar:{date:d,lieu:val('zlieu')}}}],d?'Date du ziar enregistrée':'Date du ziar retirée')}}},
lien(id){const m=X.mb[id];if(!m)return null;const o=(k,t)=>`<button class="choix ch3" data-a="classe" data-x="${esc(id)}:${k}" aria-pressed="${m.lien===k}"><span class="rd" aria-hidden="true"></span><span><b>${LIEN[k][m.cat==='F'?1:0]}${k==='enfant'?'':' de notre grand-père'}</b><br><span class="mu sm">${t}</span></span></button>`;
  return{v:1,h:tete(m.nom)+`<p class="mu">Choisissez sa place dans la famille.</p><div>${o('petit','Cotise tous les mois')}${o('enfant','Encore trop jeune, ne cotise pas')}</div><button class="lnk" data-a="dlg" data-x="classer">Classer les autres</button>`}},
classer(){const l=()=>{const q=norm($('f-cq')?.value||'');return tri(D.membres).filter(m=>norm(m.nom).includes(q)).sort((x,y)=>!!rang(x)-!!rang(y))};
  const lig=m=>`<div class="cl" id="cl-${esc(m.id)}"><p>${av(m)}<b>${esc(m.nom)}</b></p><div class="cl3">${['petit','enfant'].map(k=>`<button type="button" data-a="classe" data-x="${esc(m.id)}:${k}" aria-pressed="${m.lien===k}">${LIEN[k][m.cat==='F'?1:0]}</button>`).join('')}</div></div>`;
  return{h:tete('Classer les membres')+`<p>Touchez la place de chacun. C’est enregistré tout de suite. Les juniors sont trop jeunes et ne cotisent pas.</p><p class="note" id="cln">${W.comptage()}</p><input id="f-cq" type="search" autocomplete="off" placeholder="Rechercher un nom" aria-label="Rechercher un nom"><div id="cls">${l().map(lig).join('')}</div>`,
  on(e){if(e.target.id==='f-cq')$('cls').innerHTML=l().map(lig).join('')},ok(){return false}}},
comptage(){const n=k=>D.membres.filter(m=>rang(m)===k).length;return`<b>${n('')} à classer</b> sur ${D.membres.length}. Petits-fils et petites-filles : ${n('petit')}. Juniors : ${n('enfant')}.`},
confirmer(t,x,b,act,arg){return{v:1,c:1,h:tete(t)+`<p>${esc(x)}</p><div class="row"><button class="btn" data-a="${act}" data-x="${esc(arg)}">${esc(b)}</button><button class="btn2" data-a="fermer">Garder</button></div>`}}
};
/* depuis l'aperçu local, les liens à envoyer gardent l'adresse publique */
const SITE=/^(localhost|127\.|\[|192\.168\.|10\.)/.test(location.hostname)?'https://layeuh99.github.io/caisse-familiale/':location.origin+location.pathname.replace(/index\.html$/,''),url=c=>SITE+'?acces='+c,wa=t=>'https://wa.me/?text='+encodeURIComponent(t),roleDe=p=>/tr[ée]sor/i.test(p)?'gestionnaire':'lecteur',suite=()=>1+Math.max(0,...acces.map(a=>a.ordre||0));
const vuLe=c=>{const d=c.derniereConnexion?.toDate?.();if(!d)return'Pas encore ouvert';const h=d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}),j=Math.round((new Date().setHours(0,0,0,0)-new Date(d).setHours(0,0,0,0))/864e5);return'Dernière ouverture : '+(j<=0?'aujourd’hui à '+h:j===1?'hier à '+h:'il y a '+j+' jours')};
const joursZiar=()=>{const d=D.reglages.ziar?.date;return d&&d>=auj()?Math.round((new Date(d+'T12:00')-new Date(auj()+'T12:00'))/864e5):null};
const carteZiar=()=>{const j=joursZiar(),z=D.reglages.ziar;return j==null?'':`<button class="zc" data-a="dlg" data-x="ziar"><img src="icons/portrait.webp" alt="" width="52" height="52"><span><b>Prochain ziar</b><br>${fd(z.date)}${z.lieu?', '+esc(z.lieu):''}</span><span class="r"><b class="gros">${j?fn(j):'Jour J'}</b>${j?`<br>${j>1?'jours':'jour'}`:''}</span></button>`};
const payer=()=>{const g=D.reglages,l=[g.wave&&`Wave : ${g.wave}`,g.om&&`Orange Money : ${g.om}`].filter(Boolean);return l.length?`\n\nPour payer :\n${l.join('\n')}${g.titulaire?`\nau nom de ${g.titulaire}`:''}\nEnvoie ensuite la référence ou la capture du paiement.`:''};
const COUL=[['bleu','Bleu'],['vert','Vert'],['terre','Terre'],['bissap','Bissap']];
const MODE=[['','Automatique'],['light','Clair'],['dark','Sombre']];
const auto=matchMedia('(prefers-color-scheme:dark)'),nuit=()=>document.documentElement.dataset.theme==='dark';
const LUNE='<path d="M20 14.500A8.500 8.500 0 019.500 4a8.500 8.500 0 1010.500 10.500z"/>',SOLEIL='<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/>';
function mode(k){if(k!==undefined)pref('ecran',k);document.documentElement.dataset.theme=pref('ecran')||(auto.matches?'dark':'light');const b=$('bmode');b.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${nuit()?SOLEIL:LUNE}</svg>`;b.setAttribute('aria-label',nuit()?'Passer en mode clair':'Passer en mode sombre');document.querySelector('meta[name=theme-color]').content=getComputedStyle(document.body).backgroundColor}
auto.addEventListener('change',()=>{mode();if(fini)rendre()});if(pref('oeil'))document.body.classList.add('cache');
function teinte(k){if(!COUL.some(c=>c[0]===k))k='bleu';document.documentElement.dataset.c=k;pref('couleur',k);document.querySelector('meta[name=theme-color]').content=getComputedStyle(document.body).backgroundColor}
/* au-delà de 4 lignes, les mois qui se suivent à l'identique tiennent sur une seule */
function grouper(l){const o=[];for(const x of l){const d=o.at(-1);if(l.length>4&&d&&d.b+1===x.i&&d.n===x.n&&d.e===x.e){d.b=x.i;d.k++}else o.push({...x,b:x.i,k:1})}return o.map(x=>[x.k>1?cap(Math.floor(x.i/12)===Math.floor(x.b/12)?M[x.i%12]:ml(x.i))+' à '+ml(x.b):cap(ml(x.i)),x.k>1?`${x.k} x ${fm(x.n)}`:fm(x.n),x.e])}
const numero=(d,k)=>String(d).replace(/-/g,'')+'-'+[...String(k)].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7).toString(36).toUpperCase().slice(-4).padStart(4,'0');
const nomC=()=>D.reglages.nom||NOM;
function lire(t){const ok=[],ko=[],vu=new Set(D.membres.map(m=>norm(m.nom)));for(const l of t.split('\n').map(x=>x.trim()).filter(Boolean)){const r=l.match(/^(.+?)[\s,;:\t-]+(homme|femme|h|f)\s*(?:[,;:\t ]+([+\d][\d .]{6,}))?$/i),n=r?.[1].trim();if(!r||vu.has(norm(n))){ko.push(l);continue}vu.add(norm(n));ok.push({nom:n,cat:r[2][0].toUpperCase(),tel:(r[3]||'').trim()})}return{ok,ko}}
/* Les fenêtres s'empilent : la croix, le fond et le bouton retour du téléphone reculent d'un cran. */
let pile=[],ferm=0;const fermerTout=()=>{pile=[];fermer()};
const TRANS=/^(demande|demform|bureau|listeb|accmod.*|payer.*|fiche(:[HF])?)$/; // formulaires terminés : on n'y revient pas
const saisie=()=>ouvert?.w.v?null:[...$('dlg').querySelectorAll('input[id],select[id],textarea[id]')].filter(e=>!/file|password/.test(e.type)).map(e=>[e.id,/radio|checkbox/.test(e.type)?e.checked:e.value]);
function ouvrir(x,vals){if(fini)indexer();const[k,...a]=x.split(':'),w=W[k]?.(...a);if(!w)return toast('Cet élément n’existe plus');montrer(w,x,vals)}
function montrer(w,x,vals,sens){arretMicro();const d=$('dlg'),vu=d.open&&ouvert;clearTimeout(ferm);d.classList.remove('part');if(!vu)pile=[];
  let haut=0;if(vu&&!sens){const p=pile.findIndex(o=>o.x===x);
    if(!w.c&&x===ouvert.x){sens='ici';haut=d.scrollTop}
    else if(!w.c&&p>=0){haut=pile[p].haut;pile.length=p;sens='recule'}
    else{sens='avance';if(!ouvert.w.c&&!TRANS.test(ouvert.x))pile.push({x:ouvert.x,haut:d.scrollTop,vals:saisie()})}}
  else if(sens==='recule')haut=vals?.haut||0;
  const v=sens==='recule'&&vals?.x?vals.vals:vals;ouvert={x:w.c?'':x,w};
  document.body.append(TE);const avant=sens==='ici'?places(d):null;d.innerHTML=w.v?`<div class="in">${w.h}</div>`:`<form novalidate>${w.h}</form>`;const c=d.firstElementChild;if(sens&&sens!=='ici')c.classList.add(sens);else if(!sens)c.classList.add('neuve');
  const f=c.querySelector('.dh button');if(f&&pile.length)f.setAttribute('aria-label','Revenir à la fenêtre précédente');
  if(!d.open)d.showModal();d.scrollTop=haut;if(!TE.hidden)d.append(TE);w.init?.();
  if(v){for(const[i,z]of v){const e=$(i);if(e&&e.type!=='file'){if(/radio|checkbox/.test(e.type))e.checked=z;else e.value=z}}(w.dire||w.on)?.({target:{}})}
  if(avant)bouger(d,avant)}
const fermer=()=>{const d=$('dlg');ouvert=null;pile=[];clearTimeout(ferm);if(!d.open)return;if(calme||!fini)return d.close();d.classList.add('part');ferm=setTimeout(()=>{d.classList.remove('part');d.close()},190)};
function reculer(){if(fini)indexer();while(pile.length){const p=pile.pop(),[k,...a]=p.x.split(':'),w=W[k]?.(...a);if(w)return montrer(w,p.x,p,'recule')}fermer()}
/* les lignes qui changent de place glissent au lieu de sauter */
const cle=e=>e.querySelector('[data-x]')?.dataset.x,places=z=>{if(calme)return null;const m=new Map;for(const e of z.querySelectorAll('.li')){const b=e.getBoundingClientRect(),k=cle(e);if(k&&b.bottom>0&&b.top<innerHeight&&!m.has(k))m.set(k,b.top)}return m};
function bouger(z,m){if(!m?.size)return;for(const e of z.querySelectorAll('.li')){const b=e.getBoundingClientRect();if(b.top>innerHeight||b.bottom<0)continue;const a=m.get(cle(e));if(a===undefined)e.animate([{opacity:0,transform:'translateY(14px) scale(.97)'},{}],{duration:320,easing:'cubic-bezier(.2,.8,.3,1)'});else if(Math.abs(a-b.top)>2)e.animate([{transform:`translateY(${a-b.top}px)`},{}],{duration:380,easing:'cubic-bezier(.2,.8,.3,1)'})}}
$('dlg').addEventListener('close',()=>{if($('dlg').open)return;arretMicro();if(lect.id==='brouillon')taire();ouvert=null;pile=[];if(fini)teinte(D.reglages.couleur||'bleu');document.body.append(TE)});
$('dlg').addEventListener('cancel',e=>{e.preventDefault();reculer()});
$('dlg').addEventListener('click',e=>{if(e.target===$('dlg'))reculer()});
$('dlg').addEventListener('input',e=>{if(/^f-(montant|th|tf)$/.test(e.target.id)&&e.target.selectionStart===e.target.value.length){const n=num(e.target.value);e.target.value=n?fn(n):''}if($('err'))$('err').hidden=true;ouvert?.w.on?.(e)});
$('dlg').addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button.btn:not([type=button])');if(!ouvert?.w.ok||b.disabled)return;const o=ouvert;b.disabled=true;b.style.opacity=.6;const r=await o.w.ok();b.disabled=false;b.style.opacity='';if(r&&ouvert===o)reculer()});

/* ---------- actions ---------- */
const csvl=l=>'\ufeff'+l.map(r=>r.map(c=>{let s=String(c??'');if(typeof c!=='number'&&/^[=+\-@\t]/.test(s))s="'"+s;return/[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(';')).join('\r\n');
const A={
async installer(){const p=window.invite;if(!p)return ouvrir('installer');window.invite=null;try{p.prompt();const c=await p.userChoice;if(c.outcome!=='accepted')window.invite=null}catch{ouvrir('installer')}},
pasinst(){pref('pasinst','1');rendre()},
bienvu(x){pref('bienvu',x);rendre()},corriger(){montrer(W.demform(),'demform','')},
async relier(x){const[id,m]=x.split(':'),n=X.mb[m]?.nom;if(n&&await faire([{c:'demandes',id,op:'upd',data:{etat:'ok',membre:m}}],'Relié à '+n)){fermerTout();rendre()}},
pasconnu(id){const d=dems.find(x=>x.id===id);if(d)montrer(W.confirmer('Demande de '+d.nom,'La personne lira que sa demande n’a pas pu être confirmée, et qu’elle peut la corriger ou vous parler.','Envoyer cette réponse','pasconnuok',id),'')},
async pasconnuok(id){if(await faire([{c:'demandes',id,op:'upd',data:{etat:'non'}}],'Réponse envoyée')){fermerTout();rendre()}},
cestmoi(x){if(x==='non'){pref('moi',x);rendre();return ouvrir('demande')}pref('moi',x);fermer();rendre();scrollTo(0,0)},
sfiltre(x){st.sf=st.sf===x?'':x;rendre()},
async jouer(id){const m=id==='brouillon'?brou:msgs.find(x=>x.id===id);if(!m)return;if(lect.id===id&&lect.a){lect.a.paused?lect.a.play().catch(()=>{}):lect.a.pause();return peindreSon()}
  lect.a?.pause();if(parle())speechSynthesis.cancel();const a=new Audio();lect={id,a,att:true};peindreSon();
  /* iPhone : la lecture doit partir de l'appui, même si le son arrive un peu après */
  if(!sons[id]){a.muted=true;a.src=MUET;a.play().catch(()=>{});try{const d=await lireDoc('sons/'+id);if(!d?.mp3)throw{code:'not-found'};sons[id]=adresse(d.mp3)}catch(e){if(lect.a===a)taire();return toast(raison(e))}if(lect.a!==a)return;a.pause();a.muted=false}
  a.src=sons[id];a.ontimeupdate=a.onplay=a.onpause=peindreSon;a.onended=()=>{a.currentTime=0;peindreSon()};lect.att=false;try{await a.play();vuMsg(id)}catch{toast('Touchez encore le bouton pour écouter')}peindreSon()},
liremsg(id){const m=msgs.find(x=>x.id===id);if(!m)return;const y=speechSynthesis;if(y.speaking||y.pending)return y.cancel();taire();const u=new SpeechSynthesisUtterance(m.texte);u.lang='fr-FR';u.rate=.9;const v=y.getVoices().find(z=>/^fr/i.test(z.lang));if(v)u.voice=v;y.speak(u);vuMsg(id)},
async micro(){if(micro)return;taire();$('err').hidden=true;micro={t:0};const dem=micro;try{const c=await ouvrirMicro(v=>{const z=document.querySelectorAll('.ondes.vif i');if(!z.length)return;for(let i=0;i<39;i++)z[i].style.setProperty('--h',z[i+1].style.getPropertyValue('--h'));z[39].style.setProperty('--h',(v*9).toFixed(1))});if(micro!==dem)return c.abandonner();const t0=Date.now();micro={c,h:setInterval(()=>{const s=(Date.now()-t0)/1000;if($('tmic'))$('tmic').textContent=mmss(s);if(s>=MAX)A.finmicro()},250)};peindreBrou()}
  catch(e){micro=null;peindreBrou();erreur(e?.name==='NotAllowedError'?'Le micro est refusé. Autorisez-le dans les réglages du téléphone, puis réessayez.':'Le micro ne répond pas. Vous pouvez choisir un audio déjà enregistré.')}},
async finmicro(){const m=micro;if(!m?.c)return;clearInterval(m.h);micro=null;brou='att';peindreBrou();preparer(await m.c.arreter())},
choixson(){$('ficson').click()},otson(){taire();brou=null;peindreBrou()},
async temoin(){if(acces.some(temoin))return;try{const id=await creerAcces([{type:'bureau',nom:TEMOIN,poste:'Compte témoin',role:'lecteur',ordre:suite()}]);setTimeout(()=>ouvrir('acc:'+id),400)}catch(e){toast(raison(e))}},
supmsg(id){montrer(W.confirmer('Supprimer le message','Plus personne ne pourra le lire ni l’écouter.','Supprimer','supmsgok',id),'')},
async supmsgok(id){const m=msgs.find(x=>x.id===id);if(lect.id===id)taire();if(await faire([{c:'messages',id,op:'del'},...(m?.audio?[{c:'sons',id,op:'del'}]:[])],'Message supprimé')){msgs=msgs.filter(x=>x.id!==id);reculer();rendre()}},
ecouter(){const y=speechSynthesis,b=()=>{const e=$('becoute');if(e)e.innerHTML=`<span>${pict(y.speaking||y.pending?'stop':'son')}</span>${y.speaking||y.pending?'Arrêter':'Écouter'}`};if(y.speaking||y.pending){y.cancel();return setTimeout(b,60)}const u=new SpeechSynthesisUtterance(phrase());u.lang='fr-FR';u.rate=.9;const v=y.getVoices().find(z=>/^fr/i.test(z.lang));if(v)u.voice=v;u.onstart=b;u.onend=u.onerror=()=>setTimeout(b,60);y.speak(u);b()},
versmois(x){const[id,i]=x.split(':');fermer();st.m=+i;st.f='tous';st.q=X.mb[id].nom;A.vue('cotisations')},toutvoir(){st.fo='tout';A.vue('depenses')},
vue(x){const o=VUES.map(v=>v[0]),d=Math.sign(o.indexOf(x)-o.indexOf(st.v));if(x!==st.v)history.pushState(null,'',location.pathname+'#'+x);$('app').style.setProperty('--dx',d*46+'px');st.v=x;st.plus=60;rendre();scrollTo(0,0);entree()},
allermois(x){st.m=+x;st.f='tous';A.vue('cotisations')},
mois(x){st.m=Math.max(DEB,st.m+ +x);rendre()},
filtre(x){glisse(()=>{st.f=x;rendre()})},filtreo(x){st.fo=x;st.plus=60;rendre()},plus(){st.plus+=100;rendre()},
an(x){st.a=+x;st.sel=st.sel2=st.gm=null;rendre()},tri(x){st.tri=x;rendre()},
sel(x){st.sel=+x;$('cap1').innerHTML=cap1();for(let k=0;k<12;k++)$('s1-'+k).setAttribute('aria-pressed',k===st.sel)},
sel2(x){st.sel2=+x;$('cap2').innerHTML=cap2();for(let k=0;k<12;k++)$('s2-'+k).setAttribute('aria-pressed',k===st.sel2)},
anm(x){st.a=Math.max(2027,st.a+ +x);rendre();ouvrir(ouvert.x)},
dlg(x){TE.hidden=true;ouvrir(x)},fermer:reculer,
nommer(x){ouvert?.w.nommer?.(x)},pdf(){ouvert?.w.pdf()},envoyer(){ouvert?.w.envoyer()},image(){ouvert?.w.image()},async sigsup(x){if(await faire([{c:'signatures',id:x,op:'del'}],'Signature retirée'))reculer()},padvide(){ouvert?.w.vider()},padfic(){$('ficsig').click()},encore(){A.enc=1;$('dlg').querySelector('form').requestSubmit()},
async classe(x){const[id,k]=x.split(':'),m=X.mb[id];if(!m)return;const avant=m.lien||'',b=[...document.querySelectorAll('#dlg [data-a=classe]')].filter(e=>e.dataset.x.startsWith(id+':')),peindre=v=>b.forEach(e=>e.setAttribute('aria-pressed',e.dataset.x===id+':'+v));if(avant===k)return;peindre(k);
  if(!await faire([{c:'membres',id,op:'upd',data:{lien:k}}],''))return peindre(avant);
  m.lien=k;indexer();if($('cln'))$('cln').innerHTML=W.comptage();
  if(k==='petit'&&avant&&act()>Math.max(DEB,mi(m.debut)))toast(`${m.nom} doit cotiser depuis ${ml(mi(m.debut))}`,'Changer',()=>ouvrir('fiche:'+id));else toast(`${m.nom} : ${lien(m).toLowerCase()}`)},
flien(x){glisse(()=>{st.fl=x;rendre()})},
carte(x){st.m=act();st.f=x;st.q='';A.vue('cotisations')},
bseg(x){st.bl=x;rendre()},
oeil(){const c=document.body.classList.toggle('cache');pref('oeil',c?1:'');$('boeil')?.setAttribute('aria-pressed',c)},
ecran(){const f=()=>{mode(nuit()?'light':'dark');if(fini)rendre()},b=$('bmode').getBoundingClientRect(),d=document.documentElement;if(calme||!document.startViewTransition)return f();d.style.setProperty('--vx',b.left+22+'px');d.style.setProperty('--vy',b.top+22+'px');document.startViewTransition(f)},
mur(x){st['mur'+x]=!st['mur'+x];rendre()},
gmode(x){st.g=x;rendre();const e=document.querySelector('.an');e.classList.add('entre2');setTimeout(()=>e.classList.remove('entre2'),1300)},
gsel(x){st.gm=+x;if($('gcap'))$('gcap').innerHTML=gcap();for(let k=0;k<12;k++)$('g-'+k).setAttribute('aria-pressed',k===st.gm)},
tuile(x){if(x==='avance'){st.fo='cot';return A.vue('depenses')}if(x==='dep'){st.fo='sortie';return A.vue('depenses')}st.m=act();st.f=x;st.q='';A.vue('cotisations')},
nbmois(n){const m=ouvert.w.qui();let i=mi(val('mois')),s=0,k=0;for(let t=0;t<120&&k<+n;t++,i++){const r=reste(m,i);if(r){s+=r;k++}}$('f-montant').value=fn(s);ouvert.w.dire()},
cat(x){$('f-categorie').value=x},
async vite(id){const m=X.mb[id],i=st.m,r=reste(m,i);if(!r||A.occ)return;A.occ=1;const k=nid(),mode=modeDef();await faire([{c:'cotisations',id:k,data:{membre:id,mois:ms(i),montant:r,date:auj(),mode,note:'',recu:k,cree:now()}}],`${fm(r)} reçus de ${m.nom} (${mode})`,'Reçu',()=>ouvrir('recu:'+k+':1'));A.occ=0},
async exempt(x){const[id,i]=x.split(':'),m=X.mb[id],k=ms(+i),e=m.exempt||[],o=e.includes(k);if(await faire([{c:'membres',id,op:'upd',data:{exempt:o?e.filter(y=>y!==k):[...e,k]}}],o?'Dispense retirée':'Dispense enregistrée'))setTimeout(()=>ouvrir('membre:'+id),50)},
async annuler(x){const[c,id]=x.split(':');if(await faire([{c,id,op:'upd',data:{annule:now()}}],'Annulé. La trace reste dans « Annulés ».','Rétablir',()=>A.retablir(x)))reculer()},
async retablir(x){const[c,id]=x.split(':');if(await faire([{c,id,op:'upd',data:{annule:''}}],'Rétabli'))reculer()},
supmembre(id){const m=X.mb[id];if(D.cotisations.some(c=>c.membre===id))return montrer(W.confirmer('Supprimer '+m.nom,'Ce membre a déjà des versements dans la caisse. Le supprimer fausserait les comptes. Désactivez-le plutôt : son nom quitte la liste, il n’y a plus de cotisation à payer, et son historique reste.','Désactiver','mbactifok',id),'');montrer(W.confirmer('Supprimer '+m.nom,'Sa fiche sera effacée définitivement.','Supprimer','supok',id),'')},
mbactif(id){const m=X.mb[id];if(parti(m))return A.mbactifok(id);montrer(W.confirmer('Désactiver '+m.nom,'Cette personne quitte la liste des membres et ne cotise plus. Ses versements restent, et vous pourrez la réactiver.','Désactiver','mbactifok',id),'')},
async mbactifok(id){const m=X.mb[id],c=act();let data,t;
  if(parti(m)){const d=m.inactif?mi(m.inactif):mi(m.fin)+1,e=new Set(m.exempt||[]);for(let i=d;i<c&&e.size<240;i++)e.add(ms(i));data={inactif:'',exempt:[...e]};if(m.fin&&mi(m.fin)<c)data.fin='';t=m.nom+' est de nouveau actif'}
  else{let i=c;for(const x of D.cotisations)if(x.membre===id&&!x.annule)i=Math.max(i,mi(x.mois)+1);data={inactif:ms(i)};t=m.nom+' est désactivé'}
  if(await faire([{c:'membres',id,op:'upd',data}],t))ouvert?.w.c?reculer():ouvrir('membre:'+id)},
async supok(id){if(await faire([{c:'membres',id,op:'del'}],'Membre supprimé'))reculer()},
async suptarif(de){if(await faire([{c:'reglages',id:'general',data:{...D.reglages,nom:nomC(),limite:D.reglages.limite||10,tarifs:X.tar.filter(t=>t.de!==de).map(t=>({de:t.de,H:+t.H,F:+t.F}))}}],'Tarif retiré'))setTimeout(()=>ouvrir('reglages'),50)},
copier(){copier($('txt').textContent)},
sauver(){telecharger(`caisse-familiale-${auj()}.json`,JSON.stringify({format:'caisse-familiale-1',date:now(),...D},null,1))},
choisir(){$('fic').click()},
csv(x){if(x==='mouv'){const l=[...D.cotisations,...D.operations].sort((a,b)=>String(a.date).localeCompare(String(b.date)));telecharger(`mouvements-${auj()}.csv`,csvl([['Date','Type','Libellé','Mois réglé','Catégorie','Bénéficiaire ou donateur','Moyen','Référence','Entrée','Sortie','Note','Enregistré par','État'],...l.map(o=>{const c=o.membre&&o.mois;return[fd(o.date),c?'Cotisation':{sortie:'Dépense',entree:'Autre entrée',transfert:'Transfert'}[o.sens],c?X.mb[o.membre]?.nom||'Ancien membre':o.libelle,c?ml(mi(o.mois)):'',o.categorie,o.beneficiaire,o.sens==='transfert'?o.mode+' vers '+o.vers:o.mode,o.ref,c||o.sens==='entree'?+o.montant:'',o.sens==='sortie'?+o.montant:'',o.note,o.parNom,o.annule?'Annulé':'Valide']})]))}
  else{const b=calcul(st.a);telecharger(`cotisations-${st.a}.csv`,csvl([['Membre','Catégorie',...M.map(cap),'Total versé','Total attendu','En retard'],...tri(D.membres).map(m=>[m.nom,m.cat==='H'?'Homme':'Femme',...b.lm.map(x=>verse(m,x.i)),S(b.lm,x=>verse(m,x.i)),S(b.lm,x=>du(m,x.i)),b.mb.find(x=>x.m===m)?.rt||0]),['Total','',...b.lm.map(x=>x.ver),b.verAn,b.duAn,b.rt]]))}},
async lien(id){const c=comptes.find(x=>x.id===id);try{await envoyerLien(c.email);toast('Mail envoyé à '+c.email)}catch(e){toast(raison(e))}},
async mcompte(id,champs,msg){try{await modifierCompte(id,champs);toast(msg);if(champs.supprime)setTimeout(()=>ouvrir('comptes'),200);else if(ouvert?.w.v&&!ouvert.w.c)setTimeout(()=>ouvert&&ouvrir(ouvert.x),200)}catch(e){toast(raison(e))}},
mrole(id){const c=comptes.find(x=>x.id===id),r=c.role==='lecteur'?'gestionnaire':'lecteur';A.mcompte(id,{role:r},c.nom+' : '+ROLES[r].toLowerCase())},
ctab(x){st.ct=x;ouvrir('comptes')},
async lienfam(){try{const v=acces.filter(a=>a.type==='famille'&&a.actif);await creerAcces([{type:'famille',nom:'',poste:'',role:'famille',ordre:0}]);for(const a of v)await modifierAcces(a.id,{actif:false});st.ct='famille';setTimeout(()=>{ouvrir('comptes');toast(v.length?'Nouveau lien créé':'Lien créé')},300)}catch(e){toast(raison(e))}},
async arole(id){const a=acces.find(x=>x.id===id);try{await modifierAcces(id,{role:a.role==='lecteur'?'gestionnaire':'lecteur'})}catch(e){toast(raison(e))}},
async asup(id){try{await supprimerAcces(id);ouvrir('comptes');toast('Retiré du bureau')}catch(e){toast(raison(e))}},
async relien(id){const a=acces.find(x=>x.uid===id),c=comptes.find(x=>x.id===id);try{const n=await creerAcces([{type:'bureau',nom:a.nom,poste:a.poste,role:c.role,ordre:a.ordre}]);await supprimerAcces(a.id);await modifierCompte(id,{actif:false,supprime:true});setTimeout(()=>{ouvrir('acc:'+n);toast('Ancien accès fermé, nouveau lien prêt')},400)}catch(e){toast(raison(e))}},
mactif(id){const c=comptes.find(x=>x.id===id);A.mcompte(id,{actif:!c.actif},c.actif?'Compte désactivé':'Compte réactivé')},
mretirer(id){const c=comptes.find(x=>x.id===id);montrer(W.confirmer('Supprimer '+c.nom,'Cette personne perd l’accès tout de suite'+(acces.some(a=>a.uid===id)?' et quitte la liste du bureau':'')+'. Ce qu’elle a enregistré reste dans la caisse, à son nom. Pour un arrêt provisoire, choisissez plutôt « Désactiver ».','Supprimer','mretok',id),'')},
async mretok(id){const a=acces.find(x=>x.uid===id);if(a)await supprimerAcces(a.id).catch(()=>{});if(dems.some(d=>d.id===id))await ecrire([{c:'demandes',id,op:'del'}]).catch(()=>{});A.mcompte(id,{actif:false,supprime:true},'Compte supprimé')},
sortir(){fermer();deconnecter()},
async restok(){const f=A.f;if(!f)return;const t=[];for(const c of['membres','cotisations','operations'])for(const{id,...data}of f[c])t.push({c,id,data});if(f.reglages&&Object.keys(f.reglages).length)t.push({c:'reglages',id:'general',data:{nom:f.reglages.nom||NOM,limite:f.reglages.limite||10,couleur:f.reglages.couleur||'bleu',tarifs:f.reglages.tarifs||[],wave:f.reglages.wave||'',om:f.reglages.om||'',titulaire:f.reglages.titulaire||'',ziar:f.reglages.ziar||{date:'',lieu:''}}});toast('Restauration en cours…');if(await faire(t,'Sauvegarde restaurée'))fermer()}
};
$('dlg').addEventListener('change',async e=>{if(e.target.id==='ficson'){const f=e.target.files[0];if(f){if(f.size>3e7)return erreur('Ce fichier est trop lourd.');preparer(f)}return}if(e.target.id==='ficsig'&&e.target.files[0])return ouvert.w.fichier(e.target.files[0]);if(e.target.id!=='fic')return;try{const f=JSON.parse(await e.target.files[0].text());if(f.format!=='caisse-familiale-1'||!['membres','cotisations','operations'].every(c=>Array.isArray(f[c])&&f[c].every(x=>/^[\w.~:@+-]+$/.test(x.id))))throw 0;A.f=f;montrer(W.confirmer('Restaurer la sauvegarde',`Le fichier contient ${pl(f.membres.length,'membre')}, ${pl(f.cotisations.length,'cotisation')} et ${pl(f.operations.length,'opération')}. Les éléments identiques seront remplacés, les autres seront conservés.`,'Restaurer','restok',''),'reglages')}catch{toast('Ce fichier n’est pas une sauvegarde de la caisse')}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b){A[b.dataset.a]?.(b.dataset.x)}});
$('app').addEventListener('input',e=>{if(e.target.id==='q'){st.q=e.target.value;rendre()}if(e.target.id==='qo'){st.qo=e.target.value;st.plus=60;rendre()}});

/* ---------- animations ---------- */
/* le solde défile de la valeur affichée vers la nouvelle */
let vuSolde=0,anim=0;
/* la pochette : bord creusé au milieu et couture, dessinés à la largeur réelle */
function coudre(){const e=$('poche');if(!e)return;const v=e.querySelector('.cuir'),w=v.clientWidth,h=v.clientHeight;if(!w)return;
  const f=o=>{const c=w/2,b=w-o,q=h-o,R=30-o/2,d=30;return`M${o} ${o+R}Q${o} ${o} ${o+R} ${o}H${c-74}C${c-46} ${o} ${c-44} ${o+d} ${c} ${o+d}S${c+46} ${o} ${c+74} ${o}H${b-R}Q${b} ${o} ${b} ${o+R}V${q-R}Q${b} ${q} ${b-R} ${q}H${o+R}Q${o} ${q} ${o} ${q-R}Z`};
  const[p,g,c]=v.querySelectorAll('path');p.setAttribute('d',f(0));g.setAttribute('d',f(0));c.setAttribute('d',f(8));const[a,z]=v.querySelectorAll('circle');a.setAttribute('cx',28);z.setAttribute('cx',w-28)}
addEventListener('resize',coudre);
const montre=()=>fam()?moisStat(act()).ver:solde();
function compter(){const but=montre();cancelAnimationFrame(anim);if($('hsolde'))$('hsolde').textContent=fm(but);
  if(calme||vuSolde===but||!couvert()&&document.hidden){vuSolde=but;if($('solde'))$('solde').innerHTML=sf(but);return}
  const de=vuSolde,t0=performance.now();const pas=t=>{if(couvert()){anim=requestAnimationFrame(u=>{compter()});return}const p=Math.max(0,Math.min(1,(t-t0)/900));vuSolde=p<1?Math.round(de+(but-de)*(1-(1-p)**4)):but;if($('solde'))$('solde').innerHTML=sf(vuSolde);if(p<1)anim=requestAnimationFrame(pas)};anim=requestAnimationFrame(pas)}
const couvert=()=>!!$('ouv')||!$('att').hidden;
/* la pastille du bas glisse jusqu'à la rubrique choisie */
let gx=0,gw=0,gr2=0;function glisser(saut){const n=$('nav');cancelAnimationFrame(gr2);const pas=()=>{const e=n.querySelector('[aria-current=page]');if(!e||!e.offsetWidth)return;const x=e.offsetLeft,w=e.offsetWidth,k=saut||calme||!gw?1:.22;gx+=(x-gx)*k;gw+=(w-gw)*k;n.style.setProperty('--gx',gx+'px');n.style.setProperty('--gw',gw+'px');if(Math.abs(x-gx)+Math.abs(w-gw)>.4||performance.now()<fin)gr2=requestAnimationFrame(pas)},fin=performance.now()+(saut?0:450);pas()}
addEventListener('resize',()=>glisser(1));
/* onde au toucher */
addEventListener('pointerdown',e=>{const b=!calme&&e.target.closest('.btn,.btn2,.ronds button,.duo button,.tuile,.moi,.poche .carte,.zc');if(!b||b.disabled)return;const c=b.getBoundingClientRect(),d=Math.max(c.width,c.height)*2,i=document.createElement('i');i.className='onde2';i.style.cssText=`width:${d}px;height:${d}px;left:${e.clientX-c.left-d/2}px;top:${e.clientY-c.top-d/2}px`;b.classList.add('ondoie');b.append(i);i.addEventListener('animationend',()=>i.remove());setTimeout(()=>i.remove(),900)},{passive:true});
let te;function entree(){const a=$('app');a.classList.remove('entre');void a.offsetWidth;a.classList.add('entre');const h=$('hero');h.classList.remove('entre');void h.offsetWidth;h.classList.add('entre');clearTimeout(te);te=setTimeout(()=>{a.classList.remove('entre');h.classList.remove('entre')},1900);nombres()}
function nombres(){if(calme)return;const l=[...document.querySelectorAll('#app [data-n]')].filter(e=>+e.dataset.n),t0=performance.now();if(!l.length)return;const pas=t=>{const p=Math.min(1,Math.max(0,(t-t0)/1000)),q=1-(1-p)**4;for(const e of l)if(e.isConnected){const v=Math.round(e.dataset.n*q);e.textContent=e.dataset.m==='%'?v+' %':e.dataset.m?fn(v):fm(v)}if(p<1)requestAnimationFrame(pas)};requestAnimationFrame(pas)}
/* petites cases dorées qui jaillissent après un paiement */
function pluie(e){if(calme||!e)return;const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+20;for(let k=0;k<22;k++){const i=document.createElement('i');i.className='conf';i.style.cssText=`left:${x}px;top:${y}px;background:${['var(--or)','var(--cot)','var(--p1)'][k%3]}`;$('dlg').append(i);const a=Math.PI*(1.08+.84*Math.random()),v=110+Math.random()*150,dx=Math.cos(a)*v,dy=Math.sin(a)*v;i.animate([{transform:'translate(0,0) scale(.3)',opacity:1},{transform:`translate(${dx}px,${dy}px) rotate(${Math.random()*360}deg)`,opacity:1,offset:.45,easing:'ease-in'},{transform:`translate(${dx*1.35}px,${dy+320}px) rotate(${Math.random()*900}deg)`,opacity:0}],{duration:1500+Math.random()*500,easing:'cubic-bezier(.1,.7,.4,1)'}).onfinish=()=>i.remove()}}
/* écran d'ouverture : il attend que la page soit prête, 6 secondes au plus */
let ouvMin=false,ouvPret=false;
function finOuv(force){const o=$('ouv');if(!o||o.classList.contains('fin')||!(force||ouvMin&&ouvPret))return;o.classList.add('fin');setTimeout(()=>{o.remove();if(!document.body.classList.contains('ferme')){entree()}},calme?0:480)}
mode();
const pretAVoir=()=>{ouvPret=true;finOuv()};
{let deja=false;try{deja=sessionStorage.getItem('caisse.ouv');sessionStorage.setItem('caisse.ouv','1')}catch{}
if(calme||deja){ouvMin=true;$('ouv').classList.add('court')}else setTimeout(()=>{ouvMin=true;finOuv()},1900);
setTimeout(()=>finOuv(true),6000);$('ouv').onclick=()=>finOuv(true)}
/* attente pendant la connexion */
function attendre(t){$('att').hidden=false;$('att').className='';$('attt').textContent=t}
function cacher(){const e=$('att');if(e.hidden)return;e.className='fin';setTimeout(()=>{e.hidden=true;if(!document.body.classList.contains('ferme'))entree()},calme?0:350)}
function bienvenue(){if($('att').hidden)return;const n=moi&&!moi.email.startsWith(moi.nom)?', '+moi.nom.split(' ')[0]:'';$('att').className='ok';$('attt').textContent='Bienvenue'+n;setTimeout(cacher,calme?300:1000)}
/* le solde reste visible en haut quand on descend */
addEventListener('scroll',()=>document.body.classList.toggle('bas',st.v==='accueil'&&scrollY>150),{passive:true});

/* ---------- rendu ---------- */
const glisse=f=>{const m=places($('app'));f();bouger($('app'),m)};
let ong='';
function rendre(){
  if(!fini)return;if(!visible(st.v))st.v='accueil';for(const v of VUES)$('n-'+v[0]).hidden=!visible(v[0]);indexer();if(!$('dlg').open||!/^reglages/.test(ouvert?.x||''))teinte(D.reglages.couleur||'bleu');
  $('nomc').textContent=nomC();$('salut').textContent=moi.email.startsWith(moi.nom)?'Bonjour':'Bonjour '+moi.nom.split(' ')[0];document.body.classList.toggle('acc',st.v==='accueil');document.body.classList.toggle('vb',st.v==='stats');document.body.classList.toggle('sim',simple());document.body.classList.toggle('lit',!peut);document.body.classList.toggle('bas',st.v==='accueil'&&scrollY>150);for(const v of VUES)$('n-'+v[0]).toggleAttribute('aria-current',0),v[0]===st.v?$('n-'+v[0]).setAttribute('aria-current','page'):$('n-'+v[0]).removeAttribute('aria-current');
  const f=document.activeElement,id=f?.id,p=f?.selectionStart,sc=[...document.querySelectorAll('#app .chips,#app .scroll')].map(x=>x.scrollLeft);
  if(st.v!=='accueil')$('hero').innerHTML='';if(parle()&&speechSynthesis.speaking)speechSynthesis.cancel();
  $('app').innerHTML=(panne?`<p class="err" style="margin-bottom:20px">${panne}</p>`:'')+V[st.v]();
  peindreSon();{const c=document.querySelector('.msg');if(c&&!c.querySelector('[data-son]'))setTimeout(()=>{if(document.contains(c)&&!document.hidden)vuMsg(c.dataset.msg)},8000)}
  if(ong!==st.v+simple()){ong=st.v+simple();glisser()}
  document.querySelectorAll('#app .chips,#app .scroll').forEach((x,k)=>{if(sc[k])x.scrollLeft=sc[k]});
  /* la fiche ouverte suit les données : elle se met à jour, ou se ferme si le membre n'existe plus */
  if(ouvert&&/^membre:/.test(ouvert.x)&&!$('dlg').contains(document.activeElement?.closest?.('input')))X.mb[ouvert.x.slice(7)]?ouvrir(ouvert.x):reculer();
  if(id&&$('app').contains($(id))&&!$('dlg').open){$(id).focus({preventScroll:true});try{if(p!=null)$(id).setSelectionRange(p,p)}catch{}}
}
let att=0;const bientot=()=>{if(!att){att=1;queueMicrotask(()=>{att=0;rendre()})}};

/* ---------- connexion ---------- */
const pmsg=t=>{$('fporte').innerHTML=`<p>${t}</p>`;if(!configure)pretAVoir()};
const mail0=()=>pref('mail')||'';
const mini=()=>lienA?.role==='gestionnaire'?8:6;
let lienA=null; // accès reçu par lien : {id, type, nom, poste, role}
function porte(mode='entrer',info=''){
  document.body.classList.add('ferme');pretAVoir();cacher();const n=mode==='inscrire',fa=lienA?.type==='famille';
  const T={entrer:['Bon retour','Se connecter'],oubli:['Mot de passe oublié','Recevoir le lien par mail'],installer:['Compte du responsable','Créer mon compte'],inscrire:[fa?'Rejoindre la famille':'Bienvenue '+(lienA?.nom||''),'Créer mon accès']}[mode];
  const ic=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`,CAD='<rect x="5" y="10" width="14" height="10" rx="3"/><path d="M8 10V8a4 4 0 018 0v2"/>',PER='<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>',ident=mode==='entrer'||n;
  $('fporte').dataset.mode=mode;
  $('fporte').innerHTML=`<h2>${esc(T[0])}</h2>${info?`<p class="note" id="pinfo">${esc(info)}</p>`:''}${{oubli:'<p class="mu sm">Pour les comptes avec une adresse mail : un lien valable une heure arrive par mail. Si vous avez un nom d’utilisateur, demandez un nouveau lien au responsable.</p>',installer:'<p class="mu sm">Réservé au propriétaire de la caisse. Un lien pour choisir le mot de passe arrive par mail.</p>',inscrire:`<p class="mu">${fa?'Créez votre accès pour voir les cotisations.':esc(lienA?.poste||'')+'. Choisissez comment vous connecter.'}</p>`,entrer:info?'':'<p class="mu">Connectez-vous pour ouvrir la caisse familiale.</p>'}[mode]}
  ${n&&fa?`<label class="ch-i">Votre prénom et nom${ic(PER)}<input id="p-nom" autocomplete="name" maxlength="100"></label>`:''}<label class="ch-i">${n?'Numéro de téléphone ou nom d’utilisateur':ident?'Téléphone, nom d’utilisateur ou mail':'Adresse mail'}${ic(PER)}<i class="okm" id="p-ok" hidden>✓</i><input id="p-mail" type="${ident?'text':'email'}" autocomplete="username" autocapitalize="none" spellcheck="false" value="${n?'':esc(mail0())}"></label>${ident?`<label class="mdp ch-i">Mot de passe${ic(CAD)}<input id="p-mdp" type="password" autocomplete="${n?'new-password':'current-password'}"><button type="button" id="p-voir">Afficher</button></label>`:''}${n?`<p class="mu sm">Le plus simple : votre numéro de téléphone, puis un mot de passe d’au moins ${mini()} chiffres ou lettres. Gardez-les bien.</p>`:''}<div class="err" id="perr" hidden></div><button class="btn">${T[1]}</button><button type="button" class="lnk" id="p-autre">${n?'J’ai déjà un compte':mode==='entrer'?'Mot de passe oublié':'Retour à la connexion'}</button>${mode==='entrer'&&lienA?'<button type="button" class="lnk" id="p-neuf">Créer mon accès</button>':''}${mode==='entrer'&&!installee()?`<button type="button" class="btn2 inst3" data-a="installer">${pict('tel')}Installer l’application</button>`:''}`;
  const vm=()=>$('p-ok').hidden=!(ident?versMail($('p-mail').value):/^\S+@\S+\.\S+$/.test($('p-mail').value.trim()));$('p-mail').oninput=vm;vm();
  $('p-autre').onclick=()=>porte(mode==='entrer'?'oubli':'entrer');if($('p-neuf'))$('p-neuf').onclick=()=>porte('inscrire');
  if($('p-voir'))$('p-voir').onclick=()=>{const c=$('p-mdp').type==='password';$('p-mdp').type=c?'text':'password';$('p-voir').textContent=c?'Masquer':'Afficher'};
}
const perr=t=>{$('perr').textContent=t;$('perr').hidden=false};
$('fporte').addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('.btn'),mode=e.target.dataset.mode,x0=$('p-mail').value.trim().toLowerCase(),ident=mode==='entrer'||mode==='inscrire',m=ident?versMail(x0):x0;if(!x0)return perr(ident?'Saisissez votre nom d’utilisateur.':'Saisissez votre adresse mail.');if(!m||(mode==='inscrire'&&x0.includes('@')))return perr('Mettez votre numéro de téléphone, ou un nom d’au moins 3 lettres ou chiffres, sans @.');if(mode==='inscrire'){if($('p-nom')&&!$('p-nom').value.trim())return perr('Indiquez votre prénom et votre nom.');if($('p-mdp').value.length<mini())return perr(`Choisissez un mot de passe d’au moins ${mini()} chiffres ou lettres.`)}b.disabled=true;$('perr').hidden=true;pref('mail',versNom(m));
  try{
    if(mode==='inscrire'){attendre('Création de votre accès');enInscription=true;const nom=$('p-nom')?.value.trim()||lienA.nom;
      try{const u=await inscrire(m,$('p-mdp').value,u=>rejoindre(u,nom,lienA));lienA=null;history.replaceState(null,'',location.pathname);vider();entrer(u)}catch(x){cacher();perr(x?.code==='auth/email-already-in-use'?'Ce numéro ou ce nom est déjà pris. Choisissez-en un autre.':x?.code==='permission-denied'?'Ce lien ne marche plus. Demandez-en un nouveau au responsable.':raison(x))}finally{enInscription=false}}
    else if(mode==='entrer'){attendre('Connexion en cours');await connecter(m,$('p-mdp').value)}
    else{if(mode==='installer')await creerCompte(m).catch(x=>{if(x?.code!=='auth/email-already-in-use')throw x});await envoyerLien(m);porte('entrer',`Si ${m} a un accès, un mail vient de partir. Ouvrez son lien, choisissez votre mot de passe, puis connectez-vous ici. Regardez aussi dans les indésirables.`)}
  }catch(x){cacher();perr(raison(x))}finally{b.disabled=false}});

/* ---------- données de la session ---------- */
let arrets=[],arretC=null,arretA=null,uid=null,enInscription=false;
function vider(){arrets.forEach(f=>f());arrets=[];arretC?.();arretC=null;arretA?.();arretA=null;acces=[];moi=null;uid=null;peut=false;fini=false;panne='';comptes=[];tousComptes=[];sgn=null;sigs={};dem=null;dems=[];priv=null;mbrut=[];msgs=[];brou=null;arretMicro();taire();for(const k in sons)delete sons[k];bur=null;ecritB='';pretB.a=pretB.c=0;for(const k in charge)delete charge[k];D.membres=[];D.cotisations=[];D.operations=[];D.reglages={};fermer();vuSolde=0;$('app').innerHTML='<div class="sk" aria-label="Chargement">'+'<i></i>'.repeat(7)+'</div>';$('hero').innerHTML=''}
function charger(){
  const pret=k=>{charge[k]=1;if(!fini&&['membres','cotisations','operations','reglages'].every(c=>charge[c])){fini=true;rendre();pretAVoir();bienvenue();ranger()}else bientot()};
  const ko=e=>{if(!uid)return;panne=e?.code==='permission-denied'?'Votre accès a changé. Rechargez la page.':'Une partie des données est inaccessible. Rechargez la page pour réessayer.';if(fini)rendre();else $('app').innerHTML=`<p class="err">${panne}</p>`;pretAVoir();cacher()};
  if(fam())charge.operations=1;
  for(const c of fam()?['membres','cotisations']:['membres','cotisations','operations'])arrets.push(suivreCollection(c,l=>{if(c==='membres'){mbrut=l;fusion()}else D[c]=l;pret(c);if(c==='membres')ranger()},ko));
  arrets.push(suivreCollection('messages',l=>{msgs=l;if(fini)bientot()},()=>{}));
  if(!fam())arrets.push(suivreCollection('prive',l=>{priv=Object.fromEntries(l.map(x=>[x.id,x]));fusion();if(fini)bientot();ranger()},()=>{}));
  if(peut)arrets.push(suivreCollection('demandes',l=>{const n=attente().length;dems=l;if(fini){bientot();if(st.dm!=null&&attente().length>n)toast('Nouveau membre à vérifier')}st.dm=1},()=>{}));else arrets.push(suivreDoc('demandes/'+uid,d=>{const a=dem?.etat;dem=d;if(!fini)return;bientot();if(a==='attente'&&d&&d.etat!==a&&ouvert?.x==='demande'){fermerTout()}},()=>{}));
  if(peut)arrets.push(suivreDoc('reglages/signature',d=>{sgn=d},()=>{}),suivreCollection('signatures',l=>{sigs=Object.fromEntries(l.map(x=>[x.id,x]));document.querySelectorAll('#dlg .li [data-x^="signature:"]').forEach(b=>{const o=!!sigs[b.dataset.x.slice(10)],t=b.nextElementSibling;t.className='tag '+(o?'ok':'partiel');t.textContent=o?'Enregistrée':'À ajouter'})},()=>{}));
  arrets.push(suivreDoc('reglages/bureau',d=>{bur=d||{};suivreBureau();if(fini&&st.v==='bureau')bientot()},()=>{}));
  arrets.push(suivreDoc('reglages/general',d=>{D.reglages=d||{};pret('reglages')},ko));
}
function entrer(user){
  uid=user.uid;pmsg('Ouverture de la caisse…');let essaye=false;
  arrets.push(suivreMoi(uid,async f=>{
    if(!f){
      if(essaye)return;essaye=true;
      try{await user.getIdToken(true);await devenirResponsable(user,pref('nom')||user.email.split('@')[0])}
      catch{await deconnecter();porte('entrer','Ce compte n’a pas accès à la caisse. Demandez au responsable de vous ajouter.')}
      return}
    if(!f.actif){await deconnecter();porte('entrer','Votre accès a été désactivé par le responsable.');return}
    if(moi&&(moi.role==='famille')!==(f.role==='famille')){location.reload();return}
    const premier=!moi;moi={...f,uid};peut=['responsable','gestionnaire'].includes(f.role);
    const maj=()=>{if(ouvert&&/^(comptes?|acc)(:|$)/.test(ouvert.x)&&ouvert.w.v)ouvrir(ouvert.x)};if(chef()&&!arretC){arretC=suivreComptes((l,t)=>{comptes=l;tousComptes=t;pretB.c=1;suivreBureau();maj()},()=>{});arretA=suivreAcces(l=>{acces=l;pretB.a=1;suivreBureau();maj()},()=>{})}
    if(premier){document.body.classList.remove('ferme');noterConnexion(uid).catch(()=>{});charger()}else bientot();
  },()=>{if(!uid)return;pretAVoir();cacher();pmsg('Connexion impossible pour le moment. Vérifiez le réseau, puis rechargez la page.')}));
}
addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(V[h]&&h!==st.v&&fini&&visible(h)){st.v=h;rendre();scrollTo(0,0);$('app').style.setProperty('--dx','-46px');entree()}});
{const h=location.hash.slice(1);if(V[h])st.v=h}
addEventListener('appinstalled',()=>{window.invite=null;pref('pasinst','1');if(fini)rendre();toast('Application installée')});
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
if(!configure)pmsg('L’application n’est pas encore reliée à sa base de données.');
else{
  const q=new URLSearchParams(location.search);let sansLien='',mode=q.has('installer')?'installer':'entrer',sortie=q.has('connexion')||q.has('installer');
  if(sortie)history.replaceState(null,'',location.pathname);
  const code=q.get('acces');if(code&&/^[A-Za-z0-9]{20}$/.test(code))try{lienA=await lireAcces(code);mode='inscrire'}catch{mode='entrer';sansLien='Ce lien a déjà servi ou ne marche plus. Connectez-vous, ou demandez un nouveau lien au responsable.'}
  suivreConnexion(async u=>{if(enInscription)return;
    if(u&&sortie){sortie=false;await deconnecter();return}
    sortie=false;
    if(u){vider();entrer(u)}else{const i=$('pinfo')?.textContent;vider();porte(mode,i||sansLien||(q.has('connexion')?'Connectez-vous avec votre nouveau mot de passe.':''));mode='entrer'}
  });
}
