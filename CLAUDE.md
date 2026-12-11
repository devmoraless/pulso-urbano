# CLAUDE.md — Pulso Urbano (Supabase x Claude Community Build Day CDMX)

## Contexto del evento
- **Evento:** Supabase x Claude Community Build Day, CDMX, parte del International Builder Day de Supabase (14 ciudades).
- **Cuándo / dónde:** jueves 10 dic 2026, 6–9 pm, Utel Hub (Barranca del Muerto 261, CDMX).
- **Formato:** 90 min de reloj para construir, luego se entrega. Gana por votos de asistentes.
- **Filosofía:** "que funcione vale más que que esté perfecto".

### Reglas
- Empezar desde cero, repo nuevo y PÚBLICO.
- Commit + push seguido (cada ~10–15 min).
- Desplegar y enviar repo + link de app antes del min 90. Meta: primer deploy ~min 45.
- Votos desde el min 1 → la app debe ser usable desde el cel (QR) temprano.
- **Para Claude:** prioriza que la demo funcione de punta a punta. Nada de refactors ni extras. Cambios pequeños y verificables.

## Pulso Urbano
Mide la salud estructural de edificios solo con video; tras un sismo dice cuáles revisar primero.
Principio: si una estructura se daña pierde rigidez y su frecuencia natural baja ("cuerda de guitarra floja suena más grave").
**Es tamizaje para priorizar inspecciones. NUNCA decir que certifica que un edificio es seguro.**

## Arquitectura
```
Video → navegador: template matching de un punto + FFT → frecuencia dominante
  → Supabase: insert en `analisis`, video a Storage bucket `videos`
  → Edge Function `diagnostico` → Claude API → riesgo + diagnóstico
  → mapa.html (Leaflet + Realtime) se actualiza solo
```
- `web/index.html`, `web/mapa.html`, `web/config.js`, `web/style.css`
- `supabase/schema.sql` — `edificios`, `analisis`, RLS abierta, realtime, bucket `videos`, 4 edificios simulados.
- `supabase/functions/diagnostico/index.ts` — compara contra `frecuencia_base`; sin base → la guarda; llama a Claude; actualiza `riesgo`, `diagnostico`, `cambio_pct`. Secrets: `ANTHROPIC_API_KEY`, opcional `CLAUDE_MODEL`.

Riesgo: caída >15% rojo; 5–15% amarillo; <5% o sin base verde.

## Supabase
Proyecto `pulso-urbano`. Aplicar schema, poner URL + anon key en `web/config.js`, desplegar `diagnostico` con `--no-verify-jwt`. El usuario pone `ANTHROPIC_API_KEY` (`supabase secrets set` o dashboard). Verificar 4 edificios, realtime en `analisis`, bucket `videos` público.

## Deploy
`cd web && npx vercel --prod`. Cámara del cel requiere HTTPS. QR del link.

## Demo (2 min)
1. Gancho 19S. 2. Clip sano → línea base → verde. 3. Clip dañado → frecuencia baja → rojo + diagnóstico. 4. Público graba con QR → aparece en el mapa. 5. Visión: cámaras C5.

## Notas técnicas
- Cel quieto; punto con contraste; frecuencia ≈ fps/2 = aliasing.
- `requestVideoFrameCallback` requiere Chrome/Safari reciente.

## Estilo con el usuario (Saus)
Español, directo, conciso. Un paso, verificar, siguiente. Él decide; recomendación breve con el porqué.
