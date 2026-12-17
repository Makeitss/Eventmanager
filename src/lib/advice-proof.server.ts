// Firma de lo que Respi investigó en internet. El navegador lo devuelve en la siguiente pregunta:
// sin una firma válida no cuenta como dato, así nadie puede hacer pasar un texto propio por información del negocio.
interface Researched { advice: string; sources: { url: string }[] }

export async function adviceProof(conversationId: string, a: Researched) {
  const secret = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!secret) return ''; // Sin clave no se firma nada: lo investigado deja de contar como dato.
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify(['respi-advice', conversationId, a.advice, a.sources.map((s) => s.url)]))));
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
}
