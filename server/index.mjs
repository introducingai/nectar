const limitPerDay = 25;
const bodyLimit = 8192;
function reply(status, message, id) {
  return Response.json({message, ...(id ? {id} : {})}, {status, headers:{'Cache-Control':'no-store'}});
}

export async function readSubmission(request) {
  const reader = request.body?.getReader();
  if (!reader) throw Error('Missing request');
  let size=0;
  const chunks=[];
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > bodyLimit) {
        await reader.cancel();
        throw Error('Request too large');
      }
      chunks.push(value);
    }
    return JSON.parse(await new Blob(chunks).text());
  } finally {
    reader.releaseLock();
  }
}

export async function handleIntake(request, db, now = new Date()) {
  if (request.method !== 'POST') return reply(405,'Use the integration request form.');
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply(403,'Open the form on the Nectar Board.');
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return reply(415,'Use a JSON form submission.');
  let body;
  try {
    body = await readSubmission(request);
  } catch {
    return reply(400,'The request must contain a short JSON form.');
  }
  if (!body || typeof body !== 'object' || body.website ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(body.id ?? '')) return reply(400,'Refresh the form and try again.');
  const values=[];
  for (const [field, max] of [['project',100],['program',150],['contact',200],['question',800]]) {
    const value=body[field];
    if (typeof value !== 'string' || !value.trim() || value.trim().length > max) return reply(400,'Check the '+field+' field.');
    values.push(value.trim());
  }
  const at=now.toISOString(), day=at.slice(0,10);
  // One atomic, bounded insert. A retry with the same id cannot create a second lead.
  try {
    const result=await db.prepare(
      'INSERT INTO integration_requests(request_id,received_day,created_at,project,program,contact,question) '+
      'SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM integration_requests WHERE received_day=?) < ? '+
      'ON CONFLICT(request_id) DO NOTHING'
    ).bind(body.id,day,at,...values,day,limitPerDay).run();
    if (result.meta.changes === 1) return reply(201,'Request received.',body.id);
    const existing=await db.prepare(
      'SELECT project,program,contact,question FROM integration_requests WHERE request_id=?'
    ).bind(body.id).first();
    if (existing && values.every((value,i)=>value===existing[['project','program','contact','question'][i]])) {
      return reply(200,'Request already received.',body.id);
    }
    if (existing) return reply(409,'This request ID was already used. Reload to create a new request.');
    return reply(429,'The pilot inbox has reached its daily limit. Please try again tomorrow UTC.');
  } catch {
    return reply(503,'The pilot inbox is unavailable. Your form is still here to retry.');
  }
}
