export const json = (body: unknown, status = 200) => Response.json(body, { status });

export const fail = (message: string, status = 400) => json({ error: message }, status);

export function requireEnv(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Missing secret ${name}. Set it with: npx supabase secrets set ${name}=...`);
  return v;
}
