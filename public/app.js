const $=id=>document.getElementById(id);
const form=$('orderForm');
const fields=form.elements;
const stage=document.querySelector('#order .atelier');
const choices=[...stage.querySelectorAll('.order-choice')];
const panels=[null,$('detailsStep'),$('contactStep')];
const titles=['اختار ستارتك بطريقتك.','تفاصيل الستارة.','نتواصل معاك إزاي؟'];
const hints=['اختار تفصيل على مقاسك أو اسأل عن ستارة جاهزة، والمحل هيتابع معاك بالسعر.','ضيف التفاصيل اللي تساعد المحل يجهّز عرض السعر.','سيب بياناتك عشان المحل يراجع الطلب معاك ويأكد السعر.'];
let step=0;

function showUpload(){
 const file=fields.image.files[0];
 const allowed=file&&file.size<=5*1024*1024&&['image/jpeg','image/png'].includes(file.type);
 fields.image.setCustomValidity(file&&!allowed?'اختار صورة JPG أو PNG حتى ٥ ميجابايت':'');
 $('fileLabel').textContent=file?file.name:'＋ أضف صورة توضح طلبك';
 $('clearUpload').hidden=!file;
}

$('clearUpload').onclick=()=>{
 fields.image.value='';
 showUpload();
};

function toggle(){
 const custom=fields.type.value==='تفصيل';
 const known=custom&&fields.measure.value==='معروف';
 $('custom').hidden=!custom;
 $('ready').hidden=custom;
 $('dimensions').hidden=!known;
 fields.image.disabled=!custom;
 fields.measure.disabled=!custom;
 fields.width.disabled=!known;
 fields.height.disabled=!known;
 fields.width.required=known;
 fields.height.required=known;
 fields.product.disabled=custom;
 fields.product.required=!custom;
 document.querySelectorAll('[data-measure]').forEach(button=>{
  button.setAttribute('aria-pressed',String(button.dataset.measure===fields.measure.value));
 });
}

for(const button of document.querySelectorAll('[data-measure]')){
 button.onclick=()=>{
  fields.measure.value=button.dataset.measure;
  toggle();
 };
}

function showStep(index,focus=true){
 step=index;
 panels.forEach((panel,i)=>{if(panel)panel.hidden=i!==index});
 stage.classList.toggle('is-ordering',index!==0);
 choices.forEach(button=>button.disabled=index!==0);
 [...document.querySelectorAll('.step-track span')].forEach((label,i)=>{
  label.classList.toggle('done',i<index);
  if(i===index)label.setAttribute('aria-current','step');
  else label.removeAttribute('aria-current');
 });
 $('atelierTitle').textContent=titles[index];
 $('stepHint').textContent=hints[index];
 $('advance').hidden=index!==1;
 $('advance').textContent='كمّل لبيانات التواصل ←';
 $('backStep').hidden=index===0;
 $('send').hidden=index!==2;
 if(focus)$('atelierTitle').focus();
}

choices.forEach(button=>{
 button.onclick=()=>{
  fields.type.value=button.dataset.choice;
  toggle();
  showStep(1);
 };
});

document.querySelectorAll('.product-category').forEach(section=>{
 const hero=section.querySelector('.showroom-photo');
  const stage=section.querySelector('.showroom-stage');
  const setBackdrop=image=>stage.style.setProperty('--showroom-backdrop','url(' + JSON.stringify(image) + ')');
  setBackdrop(hero.getAttribute('src'));
 const name=section.querySelector('.showroom-name');
 const inquiry=section.querySelector('.product-inquiry');
 const thumbnails=[...section.querySelectorAll('.showroom-thumb')];
 const show=button=>{
  hero.src=button.dataset.image;
  setBackdrop(button.dataset.image);
  hero.alt=button.dataset.alt;
  name.textContent=button.dataset.product;
  inquiry.dataset.product=button.dataset.product;
  thumbnails.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
  hero.classList.remove('product-image-arriving');
  void hero.offsetWidth;
  hero.classList.add('product-image-arriving');
 };
 thumbnails.forEach(button=>{
  button.addEventListener('pointerenter',event=>{
   if(event.pointerType==='mouse')show(button);
  });
  button.addEventListener('focus',()=>show(button));
  button.addEventListener('click',()=>show(button));
 });
});
document.querySelectorAll('.product-inquiry').forEach(button=>{
 button.onclick=()=>{
  fields.type.value='جاهز';
  fields.product.value=button.dataset.product;
  toggle();
  location.hash='order';
  showStep(1);
 };
});
function validPanel(){
 for(const input of panels[step].querySelectorAll('input,select,textarea')){
  if(!input.disabled&&!input.reportValidity())return false;
 }
 return true;
}

form.addEventListener('change',event=>{
 if(event.target.name==='image')showUpload();
 if(event.target.name==='measure')toggle();
});

$('advance').onclick=()=>{if(validPanel())showStep(step+1)};
$('backStep').onclick=()=>showStep(step-1);
toggle();
showUpload();
showStep(0,false);

form.onsubmit=async event=>{
 event.preventDefault();
 if(step<2){$('advance').click();return}
 if(!validPanel()||$('send').disabled)return;
 $('send').disabled=true;
 $('backStep').disabled=true;
 $('feedback').textContent='جاري حفظ الطلب…';
 try{
  const response=await fetch('/api/orders',{method:'POST',body:new FormData(form)});
  const data=await response.json();
  if(!response.ok)throw Error(data.error);
  form.reset();
  showUpload();
  toggle();
  showStep(0,false);
  $('feedback').textContent='تم تسجيل طلبك برقم '+data.id+'، والمحل هيتواصل معاك.';
 }catch(error){
  $('feedback').textContent=error.message||'تعذّر إرسال الطلب، حاول تاني.';
 }finally{
  $('send').disabled=false;
  $('backStep').disabled=false;
 }
};

const store=await (await fetch('/api/store')).json();
for(const item of store.readyProducts)$('stock').append(new Option(item,item));
if(store.phone){
 const link=document.createElement('a');
 link.href='tel:'+String(store.phone).replace(/[^+0-9٠-٩]/g,'');
 link.textContent=store.phone;
 $('contactPhone').replaceChildren(link);
}
if(store.wallet)$('contactWallet').textContent=store.wallet;
if(store.instapay)$('contactInsta').textContent=store.instapay;

const messageForm=$('messageForm');
messageForm.onsubmit=async event=>{
 event.preventDefault();
 const button=messageForm.querySelector('button');
 if(button.disabled)return;
 button.disabled=true;
 $('messageStatus').textContent='جاري إرسال الرسالة…';
 try{
  const data=new FormData(messageForm);
  data.set('type','استفسار');
  const response=await fetch('/api/orders',{method:'POST',body:data});
  const result=await response.json();
  if(!response.ok)throw Error(result.error);
  messageForm.reset();
  $('messageStatus').textContent='وصلت رسالتك للمحل. رقم المتابعة '+result.id;
 }catch(error){
  $('messageStatus').textContent=error.message||'تعذّر إرسال الرسالة. حاول تاني.';
 }finally{
  button.disabled=false;
 }
};

const pageTravelArrow=document.querySelector('.back-to-top');
function updatePageTravelArrow(){
 const pointsDown=window.scrollY<=110;
 const target=pointsDown?'#footer':'#top';
 const label=pointsDown?'النزول لآخر الصفحة':'الرجوع إلى أعلى الصفحة';
 pageTravelArrow.href=target;
 pageTravelArrow.dataset.direction=pointsDown?'down':'up';
 pageTravelArrow.setAttribute('aria-label',label);
 pageTravelArrow.title=label;
}
window.addEventListener('scroll',updatePageTravelArrow,{passive:true});
window.addEventListener('resize',updatePageTravelArrow);
updatePageTravelArrow();
