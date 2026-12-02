import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=dirname(fileURLToPath(import.meta.url));
const privateDir=process.env.RH_DATA || join(root,'private');
mkdirSync(privateDir,{recursive:true});
const keyFile=join(privateDir,'admin-key.txt');
if(!existsSync(keyFile)) writeFileSync(keyFile,randomBytes(24).toString('base64url'),{flag:'wx'});
const key=readFileSync(keyFile,'utf8').trim();
const db=new DatabaseSync(join(privateDir,'orders.sqlite'));
db.exec("CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, created TEXT, details TEXT, picture BLOB, mime TEXT, status TEXT, notice TEXT)");
const settings=()=>JSON.parse(readFileSync(join(root,'store.json'),'utf8'));
const json=(res,data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
function fail(message,status=400){throw Object.assign(new Error(message),{status})}
async function body(req,max){
 const chunks=[]; let size=0;
 for await(const chunk of req){size+=chunk.length;if(size>max) fail('حجم الملف أكبر من المسموح',413);chunks.push(chunk)}
 return Buffer.concat(chunks);
}
const states=['جديد','تم التواصل','قيد التنفيذ','مكتمل','ملغي'];
async function notify(id,type){
 const {TELEGRAM_BOT_TOKEN:token,TELEGRAM_CHAT_ID:chat}=process.env;
 if(!token||!chat)return;
 let notice='تعذّر الإرسال';
 try{
 const r=await fetch('https://api.telegram.org/bot'+token+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chat,text:'طلب '+type+' جديد في ROYAL HOUSE — '+id}),signal:AbortSignal.timeout(10000)});
 if(r.ok && (await r.json()).ok)notice='تم الإرسال';
 }catch{}
 db.prepare('UPDATE orders SET notice=? WHERE id=?').run(notice,id);
}
async function place(req,res){
 if(!req.headers['content-type']?.startsWith('multipart/form-data'))fail('صيغة الطلب غير صحيحة');
 const data=await new Response(await body(req,6*1024*1024),{headers:{'Content-Type':req.headers['content-type']}}).formData();
 const d={};
 for(const field of ['type','name','phone','second','city','area','address','measure','width','height','notes','reference','product']){
 const value=data.get(field)??'';if(typeof value!=='string'||value.length>1800)fail('راجع بيانات الطلب');d[field]=value.trim();
 }
 if(d.type==='استفسار'){
  if(!d.name||!d.notes)fail('اكتب الاسم والرسالة');
 }else if(!['جاهز','تفصيل'].includes(d.type)||['name','phone','city','area','address'].some(f=>!d[f]))fail('كمّل بيانات التواصل والعنوان');
 const phoneOK=v=>/^[+0-9٠-٩ ()-]{7,25}$/.test(v)&&v.replace(/[^0-9٠-٩]/g,'').length>=7;
 if(!phoneOK(d.phone)||(d.second&&!phoneOK(d.second)))fail('راجع رقم الموبايل');
 if(d.reference&&!/^(?:[1-9]|1[0-3])$/.test(d.reference))fail('مرجع غير صحيح');
 if(d.type==='جاهز'&&!d.product)fail('اكتب وصف الستارة المطلوبة');
 if(d.type==='تفصيل'&&!['زيارة','معروف'].includes(d.measure))fail('اختار طريقة القياس');
 if(d.type==='تفصيل'&&d.measure==='معروف'&&![d.width,d.height].every(v=>Number.isFinite(+v)&&+v>0))fail('راجع المقاس بالسنتيمتر');
 let picture=null,mime='';
 const file=data.get('image');
 if(file?.size){
 if(file.size>5*1024*1024)fail('الحد الأقصى للصورة ٥ ميجابايت');
 picture=Buffer.from(await file.arrayBuffer());
 if(picture.subarray(0,3).equals(Buffer.from([255,216,255])))mime='image/jpeg';
 else if(picture.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))mime='image/png';
 else fail('اختر صورة JPG أو PNG');
 }
 const id='RH-'+randomUUID().slice(0,8).toUpperCase();
 db.prepare('INSERT INTO orders VALUES(?,?,?,?,?,?,?)').run(id,new Date().toISOString(),JSON.stringify(d),picture,mime,'جديد',process.env.TELEGRAM_BOT_TOKEN&&process.env.TELEGRAM_CHAT_ID?'قيد الإرسال':'غير مفعّل');
 json(res,{id},201);void notify(id,d.type);
}
const assets={'/':'index.html','/admin':'admin.html','/app.js':'app.js','/admin.js':'admin.js','/style.css':'style.css','/logo.svg':'logo.svg'};
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',jpeg:'image/jpeg',jpg:'image/jpeg',svg:'image/svg+xml; charset=utf-8'};
const port=Number(process.env.PORT||4173);
http.createServer(async(req,res)=>{
 try{
 res.setHeader('X-Content-Type-Options','nosniff');
 const path=new URL(req.url,'http://localhost').pathname;
 if(!['127.0.0.1','localhost'].includes((req.headers.host||'').split(':')[0]))fail('عنوان غير صالح',403);
 if(req.method!=='GET'&&req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)fail('طلب غير مسموح',403);
 if(path==='/api/orders'&&req.method==='POST')return await place(req,res);
 if(path==='/api/store'&&req.method==='GET')return json(res,settings());
 if(path.startsWith('/api/admin/')){
 if(req.headers.authorization!=='Bearer '+key)fail('مفتاح الدخول غير صحيح',401);
 const [, , ,action,id]=path.split('/');
 if(action==='orders'&&req.method==='GET')return json(res,db.prepare('SELECT id,created,details,status,notice,picture IS NOT NULL AS hasPhoto FROM orders ORDER BY created DESC').all().map(o=>({...o,details:JSON.parse(o.details)})));
 if(action==='image'&&req.method==='GET'){const row=db.prepare('SELECT mime,picture FROM orders WHERE id=?').get(id);if(!row?.picture)fail('الصورة غير متاحة',404);res.writeHead(200,{'Content-Type':row.mime,'Cache-Control':'no-store'});return res.end(row.picture)}
 if(action==='status'&&req.method==='POST'){const s=(await body(req,100)).toString();if(!states.includes(s))fail('حالة غير صالحة');if(!db.prepare('UPDATE orders SET status=? WHERE id=?').run(s,id).changes)fail('الطلب غير موجود',404);return json(res,{ok:true})}
 }
 const photo=/^\/photo\/(?:logo|[1-9]|1[0-3])\.jpeg$/.test(path);
 const product=/^\/products\/(?:classic|modern|accessories|blackout-linen|roller-black-zebra)\/\d{2}\.jpg$/.test(path);
 if(req.method!=='GET'||(!Object.hasOwn(assets,path)&&!photo&&!product))fail('الصفحة غير موجودة',404);
 const file=photo?join(root,path.slice(1)):join(root,'public',product?path.slice(1):assets[path]);const bytes=readFileSync(file);
 res.writeHead(200,{'Content-Type':types[file.split('.').pop()]});res.end(bytes);
 }catch(e){json(res,{error:e.status?e.message:'تعذّر تنفيذ الطلب'},e.status||500)}
}).listen(port,'127.0.0.1',()=>console.log('ROYAL HOUSE http://127.0.0.1:'+port));
