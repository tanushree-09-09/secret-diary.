
const $=id=>document.getElementById(id), ed=$('editor');
let key=null,name='',pages=[],cur=-1,range=null,pending=null,img=null,timer,chain=Promise.resolve(),store=null,root='',unsub=null,pics={};
const say=t=>$('msg').textContent=t;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const dirty=()=>pages.some(p=>p.dirty);
const fb=window.FIREBASE_CONFIG&&window.firebase?(firebase.initializeApp(window.FIREBASE_CONFIG),{auth:firebase.auth(),db:firebase.firestore()}):null;
function idb(mode,fn){return new Promise((ok,no)=>{const r=indexedDB.open('secretdiary',1);r.onupgradeneeded=()=>r.result.createObjectStore('d');r.onerror=()=>no(r.error);r.onsuccess=()=>{const t=r.result.transaction('d',mode),q=fn(t.objectStore('d'));t.oncomplete=()=>{r.result.close();ok(q.result)};t.onabort=t.onerror=()=>no(t.error)}})}
const snap=(id,v)=>({id,exists:v!==undefined,data:()=>v,metadata:{fromCache:false}});
const ldoc=p=>({get:async()=>snap(p,await idb('readonly',o=>o.get(p))),set:v=>idb('readwrite',o=>o.put(v,p)),delete:()=>idb('readwrite',o=>o.delete(p))});
const localStore={doc:ldoc,collection:c=>({doc:id=>ldoc(c+'/'+id),onSnapshot:cb=>{const r=IDBKeyRange.bound(c+'/',c+'/\uffff');Promise.all([idb('readonly',o=>o.getAllKeys(r)),idb('readonly',o=>o.getAll(r))]).then(([k,v])=>cb({docs:k.map((x,i)=>snap(x.slice(c.length+1),v[i])),metadata:{fromCache:false}}));return()=>{}}})};
if(window.FIREBASE_CONFIG&&!fb)say('Couldn’t reach online saving. Check your internet and reload.');
async function connect(n,pw,create){if(window.FIREBASE_CONFIG&&!fb)throw{code:'offline'};if(!fb){store=localStore;root='diary';return}
store=fb.db;const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode('auth:'+n),iterations:250000,hash:'SHA-256'},await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']),256);
await fb.auth.setPersistence('none');const c=await fb.auth[create?'createUserWithEmailAndPassword':'signInWithEmailAndPassword'](n+'@secretdiary.app',b64(bits));root='users/'+c.user.uid+'/d'}
$('mode').textContent=window.FIREBASE_CONFIG?'Locked with your password and synced to all your devices.':'Saved on this device only. See README to sync your phone and laptop.';
const b64=a=>{let t='';new Uint8Array(a).forEach(c=>t+=String.fromCharCode(c));return btoa(t)};
const un64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
async function seal(o,k=key){const iv=crypto.getRandomValues(new Uint8Array(12));return{iv:b64(iv),data:b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(o))))}}
async function unseal(r,k=key){return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(r.iv)},k,un64(r.data))))}
async function derive(pw,s){const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt:s,iterations:250000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
function local(n){return new Promise(ok=>{try{const r=indexedDB.open('fairydiary',1);r.onupgradeneeded=()=>r.result.createObjectStore('u');r.onsuccess=()=>{const q=r.result.transaction('u').objectStore('u').get(n);q.onsuccess=()=>ok(q.result);q.onerror=()=>ok()};r.onerror=()=>ok()}catch{ok()}})}
const col=(n,c)=>store.collection(root+'/'+n+'/'+c);
const pageBody=p=>({date:p.date,title:p.title,html:p.html,order:p.order,pics:p.pics||[]});

function keep(){if(cur<0)return;const p=pages[cur],c=ed.cloneNode(true);c.querySelectorAll('.sel').forEach(i=>i.classList.remove('sel'));c.querySelectorAll('.fx').forEach(i=>i.remove());p.html=c.innerHTML;p.title=$('title').value;p.date=$('date').value}
async function writePage(p){const ref=col(name,'pages').doc(p.id),old=p.rev;p.dirty=false;
try{const body=pageBody(p);if(old){const now=await ref.get();if(!now.exists&&now.metadata&&now.metadata.fromCache)throw 0;
if(!now.exists||now.data().rev!==old){const copy={...p,id:uid(),rev:null,title:(p.title||'Untitled day')+' (copy)',dirty:true};pages[pages.indexOf(p)]=copy;if(pages[cur]===copy)$('title').value=copy.title;say('This page changed on another device, so your version was kept as a copy.');return writePage(copy)}}
p.rev=uid();await ref.set({rev:p.rev,...await seal(body)})}catch(e){p.rev=old;p.dirty=true;throw e}}
function save(){clearTimeout(timer);keep();chain=chain.then(async()=>{if(!key)return;say('Saving…');for(const p of pages.filter(p=>p.dirty))await writePage(p);if(!dirty())say('Saved ✨')}).catch(()=>{say('Not saved yet. Check your internet and keep this page open.');timer=setTimeout(save,6000)});return chain}
function changed(){if(cur<0)return;pages[cur].dirty=true;say('');clearTimeout(timer);timer=setTimeout(save,1200)}

async function sync(q){const k=key;if(!k)return;const open=pages[cur],was=open&&open.rev,seen=new Set();
for(const d of q.docs){seen.add(d.id);const r=d.data(),i=pages.findIndex(p=>p.id===d.id);if(i>=0&&(pages[i].dirty||pages[i].rev===r.rev))continue;if(q.metadata&&q.metadata.fromCache&&i>=0)continue;
const p={...await unseal(r,k),id:d.id,rev:r.rev};if(key!==k)return;const j=pages.findIndex(x=>x.id===d.id);if(j<0)pages.push(p);else if(!pages[j].dirty)pages[j]=p}
if(!(q.metadata&&q.metadata.fromCache))pages=pages.filter(p=>p.dirty||!p.rev||seen.has(p.id));
pages.sort((a,b)=>a.order-b.order);
if(!open){if(!$('contents').hidden)contents();return}
const n=pages.findIndex(p=>p.id===open.id);if(n<0){cur=-1;contents();return}cur=n;$('num').textContent='Page '+(n+1);if(pages[n].rev!==was){cur=-1;show(n)}}

async function enter(create){
const n=$('user').value.trim().toLowerCase(),pw=$('pass').value;
if(!/^[a-z0-9_-]{2,30}$/.test(n)||pw.length<6)return say('Use a username of 2–30 letters or numbers (no spaces) and a password of 6 or more characters.');
say('Turning the key…');
try{await connect(n,pw,create);const ref=store.doc(root+'/'+n),snap=await ref.get();
if(!snap.exists&&snap.metadata&&snap.metadata.fromCache)return say('Can’t reach your diary. Check your internet and try again.');
if(snap.exists){if(create)return say('That diary already exists. Press Unlock.');const a=snap.data(),k=await derive(pw,un64(a.salt));try{await unseal(a,k)}catch{return say('Wrong password. Try again.')}key=k}
else{const old=null;if(!create&&!fb)return say('No diary with that username. Choose Create account.');
let moved=[];if(old){const k=await derive(pw,old.salt);try{moved=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:old.iv},k,old.data)))}catch{return say('This device has an older diary with that name. Enter its password.')}}
const salt=crypto.getRandomValues(new Uint8Array(16));key=await derive(pw,salt);
let order=Date.now();for(const p of moved){const box=document.createElement('template');box.innerHTML=p.html;for(const im of box.content.querySelectorAll('img')){const small=await shrink(im.getAttribute('src'));im.dataset.pic=uid();await col(n,'pics').doc(im.dataset.pic).set(await seal(small));im.removeAttribute('src')}
await col(n,'pages').doc(uid()).set({rev:uid(),...await seal({...p,html:box.innerHTML,order:order++})})}
await ref.set({salt:b64(salt),...await seal('ok')})}
name=n;pages=[];cur=-1;$('pass').value='';$('gate').hidden=true;$('diary').hidden=false;say('');contents();
unsub=col(n,'pages').onSnapshot(q=>{chain=chain.then(()=>sync(q)).catch(()=>say('Couldn’t refresh. Lock and unlock to try again.'))})}
catch(e){key=null;const c=e&&e.code||'';say(c.includes('already')?'That username is taken. Press Unlock if it’s yours.':c.includes('credential')||c.includes('password')||c.includes('not-found')?'Wrong username or password.':'Couldn’t reach your diary. Check your internet and setup, then try again.')}}

function shrink(src){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>{let side=1000,out;do{const k=Math.min(1,side/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);out=c.toDataURL('image/jpeg',.75);side*=.8}while(out.length>90000);ok(out)};im.onerror=no;im.src=src})}
async function hydrate(im){const id=im.dataset.pic,n=name,k=key;try{if(!pics[id]){const d=await col(n,'pics').doc(id).get();pics[id]=await unseal(d.data(),k)}im.src=pics[id]}catch{im.alt='Picture couldn’t load. Reopen this page to retry.'}}

function contents(){keep();cur=-1;$('page').hidden=$('bloom').hidden=$('backview').hidden=true;$('contents').hidden=false;$('list').textContent='';
if(!pages.length)$('list').textContent='Your story starts with the first page.';
pages.forEach((p,i)=>{const b=document.createElement('button');[['span',i+1+'.'],['b',p.title||'Untitled day'],['span',p.date]].forEach(([t,v])=>{const e=document.createElement(t);e.textContent=v;b.append(e)});b.onclick=()=>show(i);$('list').append(b);if(i%10===9){const q=document.createElement('button');q.textContent='✿ A little note for you';q.onclick=()=>{cur=i;bloom(i)};$('list').append(q)}})}
function show(i){keep();cur=i;const p=pages[i];$('contents').hidden=true;$('page').hidden=false;ed.innerHTML=p.html;$('bloom').hidden=$('backview').hidden=true;p.pics=p.pics||[];$('title').value=p.title;$('date').value=p.date;$('num').textContent='Page '+(i+1);pick(null);range=null;pending=null;ed.classList.remove('placing');ed.querySelectorAll('img[data-pic]').forEach(i=>{p.pics.push({id:i.dataset.pic,side:i.classList.contains('left')?'left':i.classList.contains('center')?'center':'right',y:Math.floor(i.offsetTop/32),w:parseInt(i.style.width)||40,r:.75});i.remove()});layout();$('prev').disabled=!i;$('next').textContent=i===pages.length-1?'New page ›':'Next ›'}
function add(){keep();const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());pages.push({id:uid(),rev:null,order:Date.now(),date:d.toISOString().slice(0,10),title:'',html:'',pics:[]});show(pages.length-1);changed()}

document.addEventListener('selectionchange',()=>{const s=getSelection();if(s.rangeCount&&ed.contains(s.anchorNode))range=s.getRangeAt(0).cloneRange()});
function back(){ed.focus();if(range){const s=getSelection();s.removeAllRanges();s.addRange(range)}}
function cmd(c,v){if(cur<0)return say('Open a page first.');back();document.execCommand(c,false,v);changed()}
$('tools').onmousedown=e=>{if(e.target.closest('button'))e.preventDefault()};
document.querySelectorAll('[data-cmd]').forEach(b=>b.onclick=()=>cmd(b.dataset.cmd));
$('font').onchange=e=>cmd('fontName',e.target.value);
$('size').onchange=e=>cmd('fontSize',e.target.value);
$('pick').onchange=e=>cmd('foreColor',e.target.value);
['#5a2340','#d6246e','#8e44ad','#2f6fb0','#2e8b6a','#b8893f','#c0392b'].forEach(c=>{const b=document.createElement('button');b.className='dot';b.style.background=c;b.title='Ink '+c;b.onclick=()=>cmd('foreColor',c);$('colors').append(b,' ')});
const range_=(a,b)=>{const o=[];for(let c=a;c<=b;c++){const t=String.fromCodePoint(c);if(/\p{Emoji_Presentation}/u.test(t)&&!(c>=0x1F3FB&&c<=0x1F3FF))o.push(t)}return o};
const flags=()=>{const o=[],n=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'}),A='ABCDEFGHIJKLMNOPQRSTUVWXYZ';for(const a of A)for(const b of A)if(n.of(a+b))o.push(String.fromCodePoint(0x1F1E6+A.indexOf(a),0x1F1E6+A.indexOf(b)));return o};
const sets={Feelings:()=>[...range_(0x1F600,0x1F64F),...range_(0x1F910,0x1F92F),...range_(0x1F970,0x1F97A),...range_(0x1FAE0,0x1FAE9)],Hearts:()=>'❤️ 🩷 🧡 💛 💚 💙 🩵 💜 🤎 🖤 🤍 💔 ❤️‍🔥 ❤️‍🩹 💕 💞 💓 💗 💖 💘 💝 💟 💌 💋'.split(' '),'People':()=>[...range_(0x1F440,0x1F4AA),...range_(0x1F930,0x1F93A),...range_(0x1F9B0,0x1F9DF),...range_(0x1FAF0,0x1FAF8)],'Nature':()=>[...range_(0x1F300,0x1F344),...range_(0x1F400,0x1F43F),...range_(0x1F980,0x1F9AF),...range_(0x1FAB0,0x1FABF)],Food:()=>[...range_(0x1F345,0x1F37F),...range_(0x1F950,0x1F96F),...range_(0x1FAD0,0x1FADB)],Fun:()=>[...range_(0x1F380,0x1F3FA),...range_(0x1F93C,0x1F94F)],Travel:()=>range_(0x1F680,0x1F6FF),Things:()=>[...range_(0x1F4AB,0x1F5FF),...range_(0x1FA70,0x1FAAF),...range_(0x2600,0x27BF)],Flags:flags};
const tabs=document.createElement('div'),grid=document.createElement('div');$('emojis').append(tabs,grid);
function emo(k){grid.textContent='';sets[k]().forEach(x=>{const b=document.createElement('button');b.textContent=x;b.onclick=()=>cmd('insertText',x);grid.append(b)})}
Object.keys(sets).forEach(k=>{const b=document.createElement('button');b.className='tab';b.textContent=k;b.onclick=()=>emo(k);tabs.append(b)});emo('Feelings');
$('emo').onclick=()=>$('emojis').hidden=!$('emojis').hidden;

const LINE=32;
function layout(){if(cur<0)return;ed.querySelectorAll('.fx').forEach(e=>e.remove());const W=ed.clientWidth,end={left:0,right:0},items=[];
for(const q of [...pages[cur].pics].sort((a,b)=>a.y-b.y)){const side=q.side==='center'?'left':q.side,full=q.side==='center';
const top=Math.max(q.y*LINE,full?Math.max(end.left,end.right):end[side]),w=full?W:W*q.w/100,h=(full?W*q.w/100:w-16)*q.r+8;
const gap=document.createElement('div');gap.className='fx';gap.style.cssText=`float:${side};clear:${side};width:0;height:${top-end[side]}px`;items.push([end[side],gap]);
const f=document.createElement('div');f.className='fx fig'+(img===q?' sel':'');f.dataset.id=q.id;f.style.cssText=`float:${side};clear:${side};width:${full?100:q.w}%;padding:0 ${full?0:side==='left'?'16px 0 0':'0 0 16px'}`;
const im=document.createElement('img');im.alt='';if(full)im.style.width=q.w+'%';if(pics[q.id])im.src=pics[q.id];else{im.dataset.pic=q.id;hydrate(im)}f.append(im);items.push([top+.1,f]);
end[side]=top+h+8;if(full)end.right=end.left}
ed.prepend(...items.sort((a,b)=>a[0]-b[0]).map(x=>x[1]));if(!ed.lastChild||ed.lastChild.className?.includes?.('fx'))ed.append(document.createElement('br'))}
function pick(q){img=q;$('imgbar').hidden=!q;if(q)$('width').value=q.w;ed.querySelectorAll('.fig').forEach(f=>f.classList.toggle('sel',!!q&&f.dataset.id===q.id))}
const spot=e=>{const b=ed.getBoundingClientRect(),x=(e.clientX-b.left)/b.width;return{side:x<.35?'left':x>.65?'right':'center',y:Math.max(0,Math.floor((e.clientY-b.top)/LINE))}};
async function addPic(src,at){const id=uid(),page=pages[cur];say('Adding your picture…');const r=await new Promise(ok=>{const i=new Image();i.onload=()=>ok(i.height/i.width);i.src=src});
try{await col(name,'pics').doc(id).set(await seal(src))}catch{return say('Picture not saved. Please add it again.')}if(pages[cur]!==page)return;pics[id]=src;const q={id,r,w:at.side==='center'?70:48,...at};page.pics.push(q);img=q;layout();pick(q);changed()}
$('pic').onclick=()=>$('file').click();
async function take(f,at){const u=URL.createObjectURL(f);try{const src=await shrink(u);if(at)await addPic(src,at);else{pending=src;ed.classList.add('placing');say('Now tap the line where you want it: left, middle or right.')}}catch{say('That picture couldn’t be read. Try a JPG or PNG.')}URL.revokeObjectURL(u)}
$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)take(f)};
ed.onclick=e=>{if(pending){const s=pending;pending=null;ed.classList.remove('placing');addPic(s,spot(e))}else if(!e.target.closest('.fig'))pick(null)};
ed.onpointerdown=e=>{const f=e.target.closest('.fig');if(!f||pending)return;e.preventDefault();const q=pages[cur].pics.find(x=>x.id===f.dataset.id),x0=e.clientX,y0=e.clientY,start=q.y;pick(q);
const move=m=>{if(Math.hypot(m.clientX-x0,m.clientY-y0)<10)return;q.side=spot(m).side;q.y=Math.max(0,start+Math.round((m.clientY-y0)/LINE));layout();changed()};
const up=()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up)};addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',up)};
$('width').oninput=e=>{if(img){img.w=+e.target.value;layout();changed()}};
document.querySelectorAll('[data-side]').forEach(b=>b.onclick=()=>{if(img){img.side=b.dataset.side;layout();changed()}});
$('rm').onclick=()=>{pages[cur].pics=pages[cur].pics.filter(q=>q!==img);pick(null);layout();changed()};
ed.onpaste=e=>{e.preventDefault();const f=[...e.clipboardData.files].find(x=>x.type.startsWith('image/'));if(f){const s=getSelection(),b=ed.getBoundingClientRect();let t=b.top;if(s.rangeCount){const r=s.getRangeAt(0).getBoundingClientRect();if(r.height)t=r.top}take(f,{side:'right',y:Math.max(0,Math.floor((t-b.top)/LINE))})}else document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))};
addEventListener('resize',layout);
ed.ondrop=e=>e.preventDefault();
ed.oninput=()=>{if(cur>=0&&ed.querySelectorAll('.fig').length!==pages[cur].pics.length)layout();changed()};$('title').oninput=$('date').oninput=changed;

$('cover').onclick=()=>{$('cover').hidden=true;$('gate').hidden=false;$('user').focus()};
$('shut').onclick=()=>{$('gate').hidden=true;$('cover').hidden=false;say('')};
$('login').onclick=()=>enter(false);$('signup').onclick=()=>enter(true);
$('pass').onkeydown=e=>{if(e.key==='Enter')enter(false)};
$('toc').onclick=contents;$('add').onclick=add;$('save').onclick=save;
$('prev').onclick=()=>show(cur-1);const NOTES=['You don’t have to bloom all at once. One petal is enough for today.','Speak to yourself the way you would speak to someone you love.','Rest is part of the story, not a pause from it.','Small brave steps still take you somewhere new.','Keep what makes you feel like yourself.','A hard chapter is not the whole book.','Drink some water, open a window, and begin again gently.','Your dreams are allowed to be big and your pace is allowed to be slow.','Notice one lovely thing today and write it down.','Ask for help when the page feels too heavy to turn alone.'];
function bloom(i){keep();$('page').hidden=$('contents').hidden=true;$('bloom').hidden=false;$('quote').textContent=NOTES[((i+1)/10-1)%NOTES.length]}
const forward=()=>cur<pages.length-1?show(cur+1):add();
$('next').onclick=()=>cur%10===9?bloom(cur):forward();
$('onward').onclick=()=>{$('bloom').hidden=true;forward()};
$('showback').onclick=()=>{$('contents').hidden=true;$('backview').hidden=false};$('reopen').onclick=contents;
let sure=0;$('del').onclick=()=>{if(Date.now()-sure>4000){sure=Date.now();return say('Click Delete page again to remove it forever.')}const gone=pages.splice(cur,1)[0],n=name;cur=-1;contents();chain=chain.then(()=>col(n,'pages').doc(gone.id).delete()).catch(()=>say('Couldn’t delete. Please try again.'))};
$('lockit').onclick=async()=>{await save();if(dirty())return;unsub&&unsub();unsub=null;pics={};key=null;fb&&fb.auth.signOut();$('bloom').hidden=$('backview').hidden=true;pages=[];cur=-1;name='';range=pending=null;pick(null);ed.innerHTML='';$('title').value='';$('list').textContent='';$('diary').hidden=true;$('cover').hidden=false;say('Locked 🔒')};
let idle;['keydown','pointerdown'].forEach(t=>addEventListener(t,()=>{clearTimeout(idle);idle=setTimeout(()=>key&&$('lockit').click(),600000)}));
addEventListener('beforeunload',e=>{if(dirty()){save();e.preventDefault()}});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
