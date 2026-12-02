const $=id=>document.getElementById(id);
let key='';
async function api(path,method='GET',body){
 const res=await fetch('/api/admin/'+path,{method,body,headers:{Authorization:'Bearer '+key}});
 if(!res.ok)throw Error((await res.json()).error);return res;
}
function node(tag,value){const el=document.createElement(tag);el.textContent=value;return el}
function card(order){
 const box=node('article','');box.className='card';
 const d=order.details;box.append(node('h2',order.id+' · '+d.type),node('p',new Date(order.created).toLocaleString('ar-EG')));
 const rows=[['العميل',d.name],['الموبايل',d.phone],['رقم بديل',d.second],['العنوان',[d.city,d.area,d.address].filter(Boolean).join('، ')],['الستارة المطلوبة',d.product],['المقاسات',d.measure==='زيارة'?'مطلوب زيارة لأخذ المقاسات':d.width?d.width+' × '+d.height+' سم':''],['ملاحظات',d.notes],['إشعار تيليجرام',order.notice]];
 for(const [label,value] of rows)if(value)box.append(node('p',label+' — '+value));
 if(d.reference){const ref=node('a','عرض العمل المرجعي رقم '+d.reference);ref.href='/products/classic/'+String(d.reference).padStart(2,'0')+'.jpg';ref.target='_blank';box.append(ref)}
 if(order.hasPhoto){
 const button=node('button','عرض صورة العميل');box.append(button);
 button.onclick=async()=>{try{const img=node('img','');img.alt='صورة العميل';img.src=URL.createObjectURL(await (await api('image/'+order.id)).blob());img.onload=()=>URL.revokeObjectURL(img.src);button.replaceWith(img)}catch(err){$('msg').textContent=err.message}};
 }
 const label=node('label','حالة الطلب'),select=node('select','');
 for(const state of ['جديد','تم التواصل','قيد التنفيذ','مكتمل','ملغي'])select.add(new Option(state,state));select.value=order.status;label.append(select);box.append(label);
 select.onchange=async()=>{select.disabled=true;try{await api('status/'+order.id,'POST',select.value);order.status=select.value;$('msg').textContent='تم حفظ الحالة'}catch(err){select.value=order.status;$('msg').textContent=err.message}finally{select.disabled=false}};
 return box;
}
async function refresh(){try{const orders=await (await api('orders')).json();$('login').hidden=true;$('actions').hidden=false;$('list').replaceChildren(...orders.map(card));$('msg').textContent=orders.length?'عدد الطلبات — '+orders.length:'لسه مفيش طلبات.'}catch(err){$('msg').textContent=err.message}}
$('login').onsubmit=e=>{e.preventDefault();key=$('key').value.trim();$('key').value='';refresh()};$('refresh').onclick=refresh;$('logout').onclick=()=>location.reload();