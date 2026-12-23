import http from 'node:http'
import {readFile,readdir,appendFile} from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
process.chdir(import.meta.dirname)
const photos=new Map((await readdir('webfotos')).filter(f=>/^IMG_\d{4}\.jpg$/i.test(f)).map(f=>[f.slice(4,8),f]))
const albums={party:[...photos.keys()].filter(id=>/^6/.test(id)),lide:['0149','7249','7301','7418','4826']}
const sessions=new Map(), attempts=new Map()
setInterval(()=>{attempts.clear();for(const [k,v] of sessions)if(v.until<Date.now())sessions.delete(k)},60000).unref()
http.createServer(async(req,res)=>{
 const send=(status,data='',type='text/plain')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});res.end(data)}
 try{
 const path=req.url.split('?')[0]
 if(path==='/'||path==='/index.html')return send(200,await readFile('index.html'),'text/html; charset=utf-8')
 if(/^\/public\/fonts\/(manrope|fraunces)(-ext)?\.woff2$/.test(path)){
   const font=await readFile('.'+path)
   res.writeHead(200,{'Content-Type':'font/woff2','Cache-Control':'public, max-age=604800'})
   return res.end(font)
 }
 if(/^\/public\/fonts\/(manrope|fraunces)-LICENSE\.txt$/.test(path))return send(200,await readFile('.'+path))
 if(/^\/public\/\d{4}\.jpg$/.test(path))return send(200,await readFile('.'+path),'image/jpeg')
 const token=req.headers.authorization?.slice(7),session=sessions.get(token)
 if(path==='/logout'){sessions.delete(token);return send(204)}
 if(path.startsWith('/private/')){
 const id=path.slice(9)
 if(!session||session.until<Date.now()||!session.ids.includes(id))return send(403)
 return send(200,await readFile('webfotos/'+photos.get(id)),'image/jpeg')
 }
 if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send(404)
 const ip=req.socket.remoteAddress,n=attempts.get(ip)||0
 if(n>=10)return send(429)
 attempts.set(ip,n+1)
 let body=''
 req.setEncoding('utf8')
 for await(const part of req){body+=part;if(body.length>8000)return send(413)}
 const {password,email,message}=JSON.parse(body)
 if(path==='/login'){
 for(const [key,ids] of Object.entries(albums)){
 const secret=process.env['HESLO_'+key.toUpperCase()]
 if(secret&&secret===password){
 const t=randomBytes(32).toString('hex')
 sessions.set(t,{ids,until:Date.now()+3600000})
 return send(200,JSON.stringify({token:t,ids}),'application/json')
 }}
 return send(403)
 }
 if(path==='/contact'&&typeof email==='string'&&/^\S+@\S+\.\S+$/.test(email)&&typeof message==='string'&&message.trim()){
 await appendFile('poptavky.jsonl',JSON.stringify({date:new Date(),email,message})+'\n',{mode:0o600})
 return send(204)
 }
 send(400)
 }catch{send(400)}
}).listen(Number(process.env.PORT||3000),'127.0.0.1')
