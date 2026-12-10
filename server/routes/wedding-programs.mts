import { accessFor, errorResponse } from '../lib/finance.mjs';
import { getDatabase } from '../platform/database.mjs';

export default async (req: Request) => {
  let workspace: string;
  try { ({ workspace } = await accessFor(req)); } catch (e) { return errorResponse(e); }
  const headers = {'Cache-Control':'no-store'};
  try {
    const pool = getDatabase().pool;
    if (req.method === 'GET') {
      const rows = await pool.query('SELECT wedding_id AS "weddingId", days FROM wedding_programs WHERE workspace=$1',[workspace]);
      return Response.json(rows.rows,{headers});
    }
    if (req.method !== 'PUT' && req.method !== 'DELETE') return new Response('Method not allowed',{status:405});
    const {weddingId,days} = await req.json();
    if (typeof weddingId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(weddingId)) return new Response('Invalid wedding',{status:400});
    if (req.method === 'DELETE') {
      await pool.query('DELETE FROM wedding_programs WHERE workspace=$1 AND wedding_id=$2',[workspace,weddingId]);
    } else {
      if (!Array.isArray(days) || days.length > 100 || days.some(d => !d || typeof d.id !== 'string' || d.id.length>100 || typeof d.title !== 'string' || !d.title.trim() || d.title.length>120 || typeof d.venue !== 'string' || d.venue.length>300 || typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date) || !Number.isFinite(Date.parse(d.date)) || new Date(d.date).toISOString().slice(0,10)!==d.date)) return new Response('Invalid days',{status:400});
      const clean = days.map(({id,title,date,venue})=>({id,title,date,venue}));
      await pool.query('INSERT INTO wedding_programs(workspace,wedding_id,days) VALUES($1,$2,$3::jsonb) ON CONFLICT(workspace,wedding_id) DO UPDATE SET days=EXCLUDED.days',[workspace,weddingId,JSON.stringify(clean)]);
    }
    return Response.json({ok:true},{headers});
  } catch (error) {
    console.error('GET/PUT/DELETE /api/wedding-programs failed:', error instanceof Error ? error.message : error);
    return Response.json({error:'Programme indisponible. Réessayez.'},{status:503,headers});
  }
};
