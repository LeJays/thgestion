import { readdir, readFile, rmdir, unlink } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { getDatabase } from './database.mjs';

const dataRoot=()=>resolve(process.env.LOCAL_DATA_DIR||'local-data','blobs');

function asArrayBuffer(data){return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)}
export function getStore(options){
  const name=typeof options==='string'?options:options.name;
  if(!/^[a-z0-9-]+$/i.test(name))throw new Error('Invalid blob store name');
  return {
    async set(key,value){await getDatabase().pool.query('INSERT INTO app_blobs(store_name,blob_key,data) VALUES($1,$2,$3) ON CONFLICT(store_name,blob_key) DO UPDATE SET data=EXCLUDED.data',[name,String(key),Buffer.from(value)])},
    async setJSON(key,value){return this.set(key,Buffer.from(JSON.stringify(value)))},
    async get(key,options={}){
      const result=await getDatabase().pool.query('SELECT data FROM app_blobs WHERE store_name=$1 AND blob_key=$2',[name,String(key)]);
      if(!result.rows.length)return null;
      const data=result.rows[0].data;
      if(options.type==='arrayBuffer')return asArrayBuffer(data);
      if(options.type==='json')return JSON.parse(data.toString());
      return data;
    },
    async getJSON(key){return this.get(key,{type:'json'})},
  };
}

// One-time move of attachments created by the previous local file adapter.
export async function migrateLegacyLocalBlobs(){
  const base=dataRoot();
  try{await readdir(base,{withFileTypes:true})}catch(error){if(error.code==='ENOENT')return 0;throw error}
  const pool=getDatabase().pool;let moved=0;
  async function visit(dir){
    for(const entry of await readdir(dir,{withFileTypes:true})){
      if(entry.name.startsWith('.'))continue;
      const path=resolve(dir,entry.name);
      if(entry.isDirectory()){await visit(path);await rmdir(path).catch(()=>{});continue}
      if(!entry.isFile())continue;
      const parts=relative(base,path).split(sep),store=parts.shift(),key=parts.join('/');
      if(!/^[a-z0-9-]+$/i.test(store)||!key)continue;
      const data=await readFile(path);
      await pool.query('INSERT INTO app_blobs(store_name,blob_key,data) VALUES($1,$2,$3) ON CONFLICT(store_name,blob_key) DO NOTHING',[store,key,data]);
      const saved=await pool.query('SELECT data FROM app_blobs WHERE store_name=$1 AND blob_key=$2',[store,key]);
      if(!saved.rows.length||!Buffer.from(saved.rows[0].data).equals(data))throw new Error(`Vérification impossible pour un ancien fichier (${store}).`);
      await unlink(path);moved++;
    }
  }
  await visit(base);
  if(moved)console.log(`${moved} ancien(s) fichier(s) déplacé(s) dans Neon.`);
  return moved;
}
