const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, content-type, x-client-info, authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json'
};
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, {status:204, headers:cors});
  if (req.method !== 'POST') return response({},405);
  if (!req.headers.get('content-type')?.includes('application/json')) return response({},415);
  if (Number(req.headers.get('content-length')) > 524288) return response({},413);
  const input = await req.json().catch(() => null);
  if (!input || typeof input.credential !== 'string') return response({},400);
  const {action,credential,payload} = input;
  if (!['login','logout','check','football_players','football_matches'].includes(action)) return response({},400);
  if (action === 'login' ? !/^[0-9]{4}$/.test(credential) : !/^[a-f0-9]{64}$/.test(credential)) return response({},401);
  try {
    // The RPC validates the PIN or time-limited session before any write.
    const url = Deno.env.get('SUPABASE_URL');
    const key = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) return response({},503);
    const headers: Record<string,string> = {apikey:key,'Content-Type':'application/json'};
    if (!key.startsWith('sb_secret_')) headers.Authorization='Bearer '+key;
    const r=await fetch(url+'/rest/v1/rpc/football_pin_gateway',{
      method:'POST',headers,body:JSON.stringify({action,credential,payload:payload??null})
    });
    if(!r.ok) return response({},r.status===400?400:502);
    const data=await r.json();
    if(data.error) return response({},data.error==='limited'?429:data.error==='conflict'?409:data.error==='inactive'?503:401);
    return response(data);
  } catch {return response({},503)}
});
