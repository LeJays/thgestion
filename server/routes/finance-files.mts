import {getStore} from '../platform/blobs.mjs';
import {randomUUID} from 'node:crypto';
import {accessFor,withActor,errorResponse} from '../lib/finance.mjs';
export default withActor(async(req:Request)=>{
 try{
  const {workspace}=await accessFor(req),store=getStore({name:'finance-files',consistency:'strong'});
  if(req.method==='POST'){
   const type=req.headers.get('Content-Type')||'';
   if(!['application/pdf','image/jpeg','image/png','image/webp'].includes(type))throw Error('400:Formats autorisés : PDF, JPEG, PNG et WebP.');
   const buffer=await req.arrayBuffer();
   if(buffer.byteLength>3*1024*1024||!buffer.byteLength)throw Error('400:La taille maximale est de 3 Mo.');
   const bytes=new Uint8Array(buffer),valid=type==='application/pdf'?Buffer.from(bytes.subarray(0,5)).toString()==='%PDF-':type==='image/jpeg'?bytes[0]===255&&bytes[1]===216:type==='image/png'?Buffer.from(bytes.subarray(0,8)).equals(Buffer.from([137,80,78,71,13,10,26,10])):Buffer.from(bytes.subarray(0,4)).toString()==='RIFF'&&Buffer.from(bytes.subarray(8,12)).toString()==='WEBP';
   if(!valid)throw Error('400:Le contenu du fichier ne correspond pas à son format.');
   const key=workspace+'/'+randomUUID();await store.set(key,buffer);return Response.json({key},{headers:{'Cache-Control':'no-store'}});
  }
  if(req.method==='GET'){
   const key=new URL(req.url).searchParams.get('key')||'';
   if(!new RegExp('^'+workspace+'/[a-zA-Z0-9_-]+$').test(key))throw Error('403:Fichier inaccessible.');
   const file=await store.get(key,{type:'arrayBuffer'});if(!file)return new Response('Not found',{status:404});
   return new Response(file as ArrayBuffer,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="justificatif"','X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=31536000, immutable'}});
  }
  return new Response('Method not allowed',{status:405});
 }catch(e){return errorResponse(e)}
});
