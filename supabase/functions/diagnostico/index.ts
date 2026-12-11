// Edge Function: diagnostico
// Body: { analisis_id: string }
import { createClient } from "npm:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function riesgoDe(cambio: number | null): string {
  if (cambio === null) return "verde";
  const caida = -cambio; // cambio negativo = frecuencia bajó
  if (caida > 15) return "rojo";
  if (caida >= 5) return "amarillo";
  return "verde";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { analisis_id } = await req.json();
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: a, error } = await sb.from("analisis").select("*, edificios(*)").eq("id", analisis_id).single();
    if (error || !a) return json({ error: error?.message ?? "no encontrado" }, 404);

    const ed = a.edificios;
    let base: number | null = ed?.frecuencia_base ?? null;
    let esBase = false;
    if (ed && (a.es_base || base === null)) {
      await sb.from("edificios").update({ frecuencia_base: a.frecuencia }).eq("id", ed.id);
      base = a.frecuencia;
      esBase = true;
    }
    const cambio = base && !esBase ? ((a.frecuencia - base) / base) * 100 : null;
    const riesgo = riesgoDe(cambio);

    // Diagnóstico por reglas (si hay Claude, lo reemplaza)
    const f = a.frecuencia.toFixed(2);
    let diagnostico: string;
    if (esBase) {
      diagnostico = `Línea base registrada: ${f} Hz. Es la "huella" de rigidez del edificio sano; cada medición futura se compara contra este valor para detectar pérdida de rigidez.`;
    } else if (cambio === null) {
      diagnostico = `Frecuencia natural medida: ${f} Hz. Aún no hay línea base para comparar; esta medición queda como referencia. Repite la medición tras un sismo para detectar cambios.`;
    } else {
      const caida = (-cambio).toFixed(1), b = base!.toFixed(2);
      if (riesgo === "rojo") {
        diagnostico = `La frecuencia natural cayó ${caida}% (de ${b} a ${f} Hz): pérdida de rigidez significativa, compatible con daño estructural. PRIORIDAD ALTA: inspección presencial por un ingeniero estructural en las próximas horas y restringir el acceso de forma preventiva.`;
      } else if (riesgo === "amarillo") {
        diagnostico = `La frecuencia natural bajó ${caida}% (de ${b} a ${f} Hz): posible daño leve o en elementos no estructurales (muros, acabados). PRIORIDAD MEDIA: programar inspección en 24–72 h y repetir la medición.`;
      } else {
        diagnostico = `Variación de ${cambio.toFixed(1)}% respecto a la línea base (${b} → ${f} Hz), dentro del rango normal. PRIORIDAD BAJA: sin evidencia de pérdida de rigidez; mantener monitoreo. Esto no certifica que el edificio sea seguro.`;
      }
    }
    let fuente = "reglas";

    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (key) {
      try {
        const client = new Anthropic({ apiKey: key });
        const msg = await client.messages.create({
          model: Deno.env.get("CLAUDE_MODEL") ?? "claude-opus-5-5",
          max_tokens: 1024,
          output_config: { effort: "low" },
          system:
            "Eres un asistente de tamizaje estructural post-sismo para CDMX. Recibes la frecuencia natural medida por video de un edificio. " +
            "Responde en español, máximo 3 frases cortas: qué significa el cambio, prioridad de inspección y una recomendación. " +
            "Es solo tamizaje para priorizar inspecciones: NUNCA afirmes que un edificio es seguro ni certifiques nada.",
          messages: [{
            role: "user",
            content: JSON.stringify({
              edificio: ed?.nombre ?? "objeto del público",
              frecuencia_hz: a.frecuencia,
              frecuencia_base_hz: base,
              es_linea_base: esBase,
              cambio_pct: cambio,
              riesgo_por_reglas: riesgo,
              fps: a.fps,
            }),
          }],
        } as any);
        if (msg.stop_reason !== "refusal") {
          const t = msg.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join(" ").trim();
          if (t) { diagnostico = t; fuente = "claude"; }
        }
      } catch (e) {
        console.error("Claude error", e);
      }
    }

    const { error: upErr } = await sb.from("analisis")
      .update({ riesgo, diagnostico, cambio_pct: cambio, es_base: esBase })
      .eq("id", analisis_id);
    if (upErr) return json({ error: upErr.message }, 500);

    return json({ riesgo, diagnostico, cambio_pct: cambio, es_base: esBase, frecuencia_base: base, fuente });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
