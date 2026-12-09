import { accessFor, errorResponse } from '../lib/finance.mjs';
import { getDatabase } from '@netlify/database';
import { drizzle } from 'drizzle-orm/netlify-db';
import { eq, and } from 'drizzle-orm';
import { weddingPrograms } from '../../db/schema.js';

export default async (req: Request) => {
  let workspace: string;
  try { ({ workspace } = await accessFor(req)); } catch (e) { return errorResponse(e); }
  const headers = {'Cache-Control':'no-store'};
  try {
    const db = drizzle({client:getDatabase()});
    if (req.method === 'GET') {
      const rows = await db.select({weddingId:weddingPrograms.weddingId,days:weddingPrograms.days})
        .from(weddingPrograms).where(eq(weddingPrograms.workspace,workspace));
      return Response.json(rows,{headers});
    }
    if (req.method !== 'PUT' && req.method !== 'DELETE') return new Response('Method not allowed',{status:405});
    const {weddingId,days} = await req.json();
    if (typeof weddingId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(weddingId)) return new Response('Invalid wedding',{status:400});
    if (req.method === 'DELETE') {
      await db.delete(weddingPrograms).where(and(eq(weddingPrograms.workspace,workspace),eq(weddingPrograms.weddingId,weddingId)));
    } else {
      if (!Array.isArray(days) || days.length > 100 || days.some(d => !d || typeof d.id !== 'string' || d.id.length>100 || typeof d.title !== 'string' || !d.title.trim() || d.title.length>120 || typeof d.venue !== 'string' || d.venue.length>300 || typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date) || !Number.isFinite(Date.parse(d.date)) || new Date(d.date).toISOString().slice(0,10)!==d.date)) return new Response('Invalid days',{status:400});
      const clean = days.map(({id,title,date,venue})=>({id,title,date,venue}));
      await db.insert(weddingPrograms).values({workspace,weddingId,days:clean}).onConflictDoUpdate({target:[weddingPrograms.workspace,weddingPrograms.weddingId],set:{days:clean}});
    }
    return Response.json({ok:true},{headers});
  } catch {
    return Response.json({error:'Programme indisponible. Réessayez.'},{status:503,headers});
  }
};
