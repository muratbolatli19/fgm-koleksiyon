'use strict';
const $=id=>document.getElementById(id);
const DRAFT='fgm_catalog_draft_v2', LEGACY='fgm_catalog_draft_v1';
const LIVE='https://raw.githubusercontent.com/muratbolatli19/fgm-koleksiyon/main/catalog.json';
const UPLOAD='https://github.com/muratbolatli19/fgm-koleksiyon/upload/main';
let catalog=null,liveCatalog=null,base=null,editing=null,discardedPhotos=new Set(),coverId=null,dirty=false,conflict=false,memoryOnly=false,readyAt=0,previewUrls=[];
const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const status=t=>{$('status').textContent=t};
const formStatus=t=>{$('formStatus').textContent=t};
const safePhoto=s=>typeof s==='string'&&(/^https:\/\/[^\s]+$/i.test(s)||/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(s));
const valid=c=>Boolean(c&&Array.isArray(c.products)&&Array.isArray(c.gallery)&&c.settings&&typeof c.settings.phone==='string'&&c.products.every(p=>p&&typeof p.id==='string'&&typeof p.name==='string')&&c.gallery.every(g=>g&&typeof g.id==='string'&&typeof g.product_id==='string'));
const canonical=c=>JSON.stringify(c);
function signature(c){const s=canonical(c);let a=2166136261,b=0x9e3779b9;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b+s.charCodeAt(i),1597334677)}return s.length+':'+(a>>>0).toString(16)+':'+(b>>>0).toString(16)}
const dump=()=>JSON.stringify(catalog,null,2)+'\n';
const currentLive=()=>liveCatalog&&signature(liveCatalog)===base;
function syncState(){
  const badge=$('draftBadge');
  badge.className='draft-bar'+(conflict?' error':dirty?' pending':'');
  badge.textContent=conflict?'Canlı katalog değişmiş veya eski taslak bulunmuş. Ürün kaybını önlemek için yayın bekletildi.':dirty?(memoryOnly?'Yayımlanmamış taslak bellekte. Sayfayı kapatmadan yedek indirin.':'Bu cihazda kayıtlı, yayımlanmamış taslak var.'):'Güncel katalog yüklendi • '+catalog.products.length+' ürün';
  const ready=dirty&&!conflict&&readyAt>0;
  $('exportAndOpen').disabled=!ready;
  $('copyCatalog').disabled=!ready;
  $('publishState').textContent=conflict?'Yayımlanmamış taslağı yedekleyin. Son canlı katalogla yeniden başlatıp düzenlemeleri güncel ürünler üzerinde uygulayın.':!dirty?'Tüm ürünler güncel katalogdan gösteriliyor. Yeni bir değişiklik yok.':ready?'Taslak yayına hazır. Yetkili GitHub hesabıyla dosyayı kaydedin.':'Taslak hazır; önce güncel kaynakla çakışma kontrolü yapın.';
}
function persist(){
  dirty=true;readyAt=0;
  try{localStorage.setItem(DRAFT,JSON.stringify({base,catalog}));memoryOnly=false;}catch{memoryOnly=true;}
  syncState();
}
function notify(){persist();status(memoryOnly?'Taslak bellekte hazır. Önce yedek indirin ve GitHub’da yayınlayın.':'Taslak kaydedildi. Mağaza henüz değişmedi; yayın adımını tamamlayın.')}
function clearDraft(){try{localStorage.removeItem(DRAFT);localStorage.removeItem(LEGACY)}catch{}}
async function fetchLive(){
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),18000);
  try{const r=await fetch(LIVE+'?t='+Date.now(),{cache:'no-store',signal:abort.signal});
    if(!r.ok)throw Error('Canlı katalog yüklenemedi (HTTP '+r.status+').');
    const live=await r.json();if(!valid(live))throw Error('Katalog biçimi geçersiz.');
    return live;
  }finally{clearTimeout(timer)}
}
function render(){
 const products=catalog.products;
 $('productCount').textContent=products.length+' ürün';$('phone').value=catalog.settings.phone||'';
 $('items').innerHTML=products.length?products.map(p=>{
   const pics=catalog.gallery.filter(g=>g.product_id===p.id).sort((a,b)=>(a.position||0)-(b.position||0));
   const photo=safePhoto(p.image_url)?p.image_url:pics.find(g=>safePhoto(g.image_url))?.image_url;
   return '<div class="row">'+(safePhoto(photo)?'<img class="thumb" loading="lazy" alt="Ürün görseli" src="'+escapeHtml(photo)+'">':'<div class="thumb" aria-label="Fotoğraf yok"></div>')+'<div class="product-meta"><strong>'+escapeHtml(p.name)+'</strong><small>'+escapeHtml(p.category)+' • '+pics.length+' fotoğraf • '+(p.active===false?'Pasif':'Yayında')+'</small></div><button type="button" data-edit="'+escapeHtml(p.id)+'">Düzenle</button><button type="button" data-delete="'+escapeHtml(p.id)+'">Sil</button></div>';
 }).join(''):'<p class="empty">Henüz ürün yok. İlk ürünü ekleyin.</p>';
 const extra=[...new Set(products.map(p=>p.category).filter(Boolean))];const opts=Array.from($('categoryOptions').options).map(o=>o.value);
 for(const cat of extra)if(!opts.includes(cat))$('categoryOptions').appendChild(new Option(cat,cat));
 syncState();
}
async function load({reset=false}={}){
 const live=await fetchLive();liveCatalog=live;catalog=live;base=signature(live);dirty=false;conflict=false;readyAt=0;memoryOnly=false;
 if(reset)clearDraft();
 else {try{
   let saved=JSON.parse(localStorage.getItem(DRAFT)||'null');
   if(!saved){const legacy=JSON.parse(localStorage.getItem(LEGACY)||'null');if(valid(legacy))saved={catalog:legacy,base:null};}
   if(saved&&valid(saved.catalog)){
     if(canonical(saved.catalog)===canonical(live)){clearDraft();}
     else{catalog=saved.catalog;base=saved.base||null;dirty=true;conflict=!currentLive();}
   }
 }catch{}}
 render();
}
async function verifyLive(){
 readyAt=0;syncState();
 const live=await fetchLive();liveCatalog=live;
 if(dirty&&canonical(live)===canonical(catalog)){
   catalog=live;base=signature(live);dirty=false;conflict=false;memoryOnly=false;clearDraft();render();
   status('Yayın doğrulandı: '+catalog.products.length+' ürün güncel kaynakta bulunuyor.');return true;
 }
 if(!dirty){catalog=live;base=signature(live);conflict=false;render();status('Güncel katalog doğrulandı.');return true;}
 if(!currentLive()){
    conflict=true;syncState();status('Canlı katalog taslaktan sonra değişti. Eski taslakla üzerine yazmayın; yedekleyip güncel katalogdan başlayın.');return false;
 }
 conflict=false;readyAt=Date.now();syncState();
 status('Kaynak kontrol edildi. Taslak hazır; GitHub’da kaydettiğinizde tekrar kontrol edin.');return false;
}
function photos(){
 const list=catalog.gallery.filter(g=>g.product_id===editing&&!discardedPhotos.has(g.id)).sort((a,b)=>(a.position||0)-(b.position||0));
 if(!list.length&&editing){
   const p=catalog.products.find(x=>x.id===editing);
   if(p&&safePhoto(p.image_url)&&!catalog.gallery.some(g=>g.product_id===editing)&&!discardedPhotos.has('cover-'+editing))
     list.push({id:'cover-'+editing,product_id:editing,image_url:p.image_url,position:0});
 }
 if(coverId){const pos=list.findIndex(g=>g.id===coverId);if(pos>0)list.unshift(list.splice(pos,1)[0])}
 return list;
}
function showPhotos(){
 const list=photos();$('existingPhotos').innerHTML=list.length?'<p><b>Mevcut fotoğraflar</b></p>'+list.map((g,i)=>'<div class="photo-row">'+(safePhoto(g.image_url)?'<img class="thumb" alt="Ürün fotoğrafı" src="'+escapeHtml(g.image_url)+'">':'')+'<div class="photo-buttons">'+(i===0?'<small>Kapak fotoğrafı</small>':'<button class="subtle" type="button" data-cover="'+escapeHtml(g.id)+'">Kapak yap</button>')+'<button class="subtle" type="button" data-remove-photo="'+escapeHtml(g.id)+'">Kaldır</button></div></div>').join(''):'';
}
function clearPreview(){previewUrls.forEach(u=>URL.revokeObjectURL(u));previewUrls=[];$('photoPreviews').innerHTML=''}
function showPreview(){
 clearPreview();const files=[...$('photos').files];
 if(files.length>10){formStatus('Bir ürün en fazla 10 fotoğraf içerebilir.');return}
 for(const f of files){if(!/^image\/(jpeg|png|webp)$/.test(f.type))continue;const u=URL.createObjectURL(f);previewUrls.push(u);const img=document.createElement('img');img.alt='Yeni fotoğraf önizlemesi';img.src=u;$('photoPreviews').appendChild(img)}
}
function edit(p){
 editing=p?.id||null;discardedPhotos=new Set();coverId=null;clearPreview();
 $('form').classList.remove('hidden');$('formTitle').textContent=p?'Ürünü Düzenle':'Yeni Ürün Ekle';
 $('name').value=p?.name||'';$('category').value=p?.category||'';$('description').value=p?.description||'';$('photos').value='';$('photoUrls').value='';$('active').checked=p?.active??true;
 formStatus('');showPhotos();$('form').scrollIntoView({behavior:'smooth',block:'start'});
}
function closeForm(){clearPreview();$('form').classList.add('hidden');editing=null;discardedPhotos=new Set();coverId=null;formStatus('')}
function photoData(f){return new Promise((resolve,reject)=>{
 if(f.size>4194304||!/^image\/(jpeg|png|webp)$/.test(f.type))return reject(Error('Fotoğraf JPEG, PNG veya WebP biçiminde ve 4 MB altında olmalı.'));
 const image=new Image(),objectURL=URL.createObjectURL(f);image.onload=()=>{try{
 const scale=Math.min(1,1200/Math.max(image.naturalWidth,image.naturalHeight));const c=document.createElement('canvas');c.width=Math.round(image.naturalWidth*scale);c.height=Math.round(image.naturalHeight*scale);
 const ctx=c.getContext('2d');ctx.drawImage(image,0,0,c.width,c.height);
 let data=c.toDataURL('image/webp',.80);if(!safePhoto(data))throw Error('Fotoğraf dönüştürülemedi.');resolve(data);
 }catch(e){reject(e)}finally{URL.revokeObjectURL(objectURL)}};
 image.onerror=()=>{URL.revokeObjectURL(objectURL);reject(Error('Fotoğraf açılamadı.'))};image.src=objectURL;
})}
$('signIn').onclick=async()=>{
 const b=$('signIn');b.disabled=true;$('message').textContent='Güncel katalog açılıyor…';
 try{await load();$('login').classList.add('hidden');$('panel').classList.remove('hidden');$('settingsToggle').classList.remove('hidden');status(dirty?'Kayıtlı taslak açıldı.':'Güncel ürünler açıldı.');$('message').textContent='';}
 catch(e){$('message').textContent='Güncel kaynak alınamadı. Eski katalog üzerinde değişiklik yapılmadı; tekrar deneyin. '+(e.message||'')}
 finally{b.disabled=false}
};
$('logout').onclick=()=>{closeForm();$('panel').classList.add('hidden');$('settingsToggle').classList.add('hidden');$('login').classList.remove('hidden')};
$('new').onclick=$('quickNew').onclick=()=>edit(null);
$('quickPublish').onclick=()=>$('publishPanel').scrollIntoView({behavior:'smooth',block:'start'});
$('cancelEdit').onclick=()=>{if(confirm('Kaydedilmemiş ürün değişiklikleri bırakılsın mı?'))closeForm()};
$('photos').onchange=()=>{formStatus('');showPreview()};
$('settingsToggle').onclick=()=>{const p=$('settingsPanel');p.classList.toggle('hidden');$('settingsToggle').setAttribute('aria-expanded',String(!p.classList.contains('hidden')))};
$('savePhone').onclick=()=>{let phone=$('phone').value.replace(/\D/g,'');if(phone.length===10)phone='90'+phone;if(/^0\d{10}$/.test(phone))phone='9'+phone;if(!/^90\d{10}$/.test(phone)){status('WhatsApp numarası 90 ile başlayan 12 haneli bir numara olmalı.');return}catalog.settings.phone=phone;notify()};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||!catalog)return;const d=b.dataset;
 if(d.edit){const p=catalog.products.find(p=>p.id===d.edit);if(p)edit(p)}
 if(d.delete&&confirm('Ürün bu taslaktan silinsin mi? Henüz canlı sitede değişiklik olmaz.')){
   catalog.products=catalog.products.filter(p=>p.id!==d.delete);catalog.gallery=catalog.gallery.filter(g=>g.product_id!==d.delete);closeForm();render();notify();
 }
 if(d.removePhoto){discardedPhotos.add(d.removePhoto);if(coverId===d.removePhoto)coverId=null;showPhotos()}
 if(d.cover){coverId=d.cover;showPhotos()}
});
$('form').onsubmit=async e=>{
 e.preventDefault();const save=$('saveProduct');save.disabled=true;formStatus('Taslak hazırlanıyor…');
 try{
 const name=$('name').value.trim(),category=$('category').value.trim(),description=$('description').value.trim();
 if(!name||name.length>100||!category||category.length>60)throw Error('Ürün adı en fazla 100, kategori en fazla 60 karakter olmalı.');
 const current=photos(),files=[...$('photos').files],urls=$('photoUrls').value.split(/\n/).map(x=>x.trim()).filter(Boolean);
 if(urls.some(u=>!/^https:\/\/[^\s]+$/i.test(u)))throw Error('Fotoğraf bağlantıları HTTPS olmalı.');
 if(current.length+files.length+urls.length>10)throw Error('Bir ürün en fazla 10 fotoğraf içerebilir.');
 if(!current.length&&!files.length&&!urls.length)throw Error('Lütfen en az bir ürün fotoğrafı ekleyin.');
 const added=await Promise.all(files.map(photoData)),id=editing||crypto.randomUUID(),old=catalog.products.find(p=>p.id===id);
 const pics=[...current,...[...added,...urls].map(image_url=>({id:crypto.randomUUID(),product_id:id,image_url}))].map((g,i)=>({...g,position:i}));
 const item={...old,id,name,category,description,active:$('active').checked,created_at:old?.created_at||new Date().toISOString(),image_url:pics[0]?.image_url||''};
 const next={...catalog,products:old?catalog.products.map(p=>p.id===id?item:p):[item,...catalog.products],gallery:[...catalog.gallery.filter(g=>g.product_id!==id),...pics]};
 if(new Blob([JSON.stringify(next)]).size>8*1024*1024)throw Error('Katalog 8 MB sınırını aşıyor. Fotoğrafları ayrı depoya yükleyip bağlantı ekleyin.');
 catalog=next;closeForm();render();notify();
 }catch(err){formStatus(err.message);status('Taslak kaydedilemedi: '+err.message)}finally{save.disabled=false}
};
function downloadDraft(){
 const a=document.createElement('a');a.download='catalog.json';a.href=URL.createObjectURL(new Blob([dump()],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
function canPublish(){return dirty&&!conflict&&readyAt>0&&Date.now()-readyAt<120000}
async function checkWithStatus(){const buttons=[$('preparePublish'),$('publishCheck')];buttons.forEach(b=>b.disabled=true);status('Güncel kaynak kontrol ediliyor…');try{await verifyLive()}catch(e){readyAt=0;syncState();status('Güncel kaynak doğrulanamadı. Taslak korundu; yayın adımı kapalı. Tekrar deneyin.')}finally{buttons.forEach(b=>b.disabled=false)}}
$('preparePublish').onclick=$('publishCheck').onclick=checkWithStatus;
$('export').onclick=()=>{downloadDraft();status('Taslak yedeği indirildi. Bu işlem canlı mağazayı değiştirmez.')};
$('exportAndOpen').onclick=()=>{
 if(!canPublish()){readyAt=0;syncState();status('Önce güncel kaynağı tekrar kontrol edin.');return}
 downloadDraft();window.open(UPLOAD,'_blank','noopener,noreferrer');
 status('catalog.json indirildi. GitHub yükleme sayfasında bu dosyayı yükleyip Commit changes düğmesine basın. Sonra yayın kontrolü yapın.');
};
$('copyCatalog').onclick=async()=>{
 if(!canPublish()){readyAt=0;syncState();status('Önce güncel kaynağı tekrar kontrol edin.');return}
 try{await navigator.clipboard.writeText(dump());status('Katalog kopyalandı. GitHub düzenleme bağlantısını açın, tüm metni değiştirip Commit changes düğmesine basın.')}
 catch{status('Kopyalanamadı. Kataloğu indir ve GitHub’ı aç düğmesini kullanın.')}
};
$('resetDraft').onclick=async()=>{if(!confirm('Yayımlanmamış taslağı bırakıp güncel katalogdan başlanacak. Devam edilsin mi?'))return;try{await load({reset:true});closeForm();status('Canlı katalog yüklendi.')}catch(e){status('Güncel kaynak alınamadı. Taslak korunuyor.')}};
window.addEventListener('beforeunload',e=>{if(memoryOnly){e.preventDefault();e.returnValue=''}});
