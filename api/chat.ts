import { GoogleGenAI } from '@google/genai';

interface AssistantContextPayload {
  incidentName: string;
  region: string;
  summary: string;
  hazards?: { name: string; severity: string; advisory: string }[];
  closedRoads: { name: string; reason?: string }[];
  suppliers: { id: string; name: string; status: string }[];
  inventory: {
    id: string;
    supplierId: string;
    name: string;
    category: string;
    netAvailable: number;
    unit: string;
  }[];
  orders?: {
    id: string;
    supplierId: string;
    destinationId: string;
    status: string;
    totalWeightKg: number;
    notes: string;
  }[];
  vehicles: {
    id: string;
    callsign: string;
    status: string;
    maxCapacityKg: number;
  }[];
  deliveries: {
    id: string;
    title: string;
    destinationName: string;
    priority: string;
    status: string;
    totalWeightKg: number;
    routeRisk: string;
    vehicleId?: string;
    supplierName?: string;
  }[];
  locations: { id: string; name: string; kind: string }[];
}

export interface AssistantActionProposal {
  id: string;
  type:
    | 'assign-dispatch'
    | 'reroute-delivery'
    | 'create-request'
    | 'update-delivery-status'
    | 'create-order'
    | 'update-order-status'
    | 'scan-all'
    | 'open-safety-guide'
    | 'navigate-view';
  title: string;
  summary: string;
  deliveryId?: string;
  supplierId?: string;
  vehicleId?: string;
  destinationId?: string;
  inventoryItemId?: string;
  orderId?: string;
  quantity?: number;
  priority?: 'Critical' | 'High' | 'Standard';
  newDeliveryStatus?: 'Planned' | 'Ready' | 'In Transit' | 'Delivered' | 'Cancelled';
  newOrderStatus?: 'Awaiting Approval' | 'Reserved' | 'Dispatched' | 'Delivered' | 'Cancelled';
  disasterId?: 'flood' | 'earthquake' | 'cyclone' | 'landslide' | 'wildfire' | 'heatwave' | 'outage';
  targetView?: 'overview' | 'map' | 'offline-maps' | 'safety-guide' | 'supplies' | 'deliveries' | 'activity' | 'settings';
}

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const recent = (rateBuckets.get(clientKey) ?? []).filter(
    (ts) => now - ts < RATE_WINDOW_MS,
  );
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(clientKey, recent);
    return true;
  }
  recent.push(now);
  rateBuckets.set(clientKey, recent);
  return false;
}

function stripControlChars(str: string): string {
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    out += code < 32 || code === 127 ? ' ' : str[i];
  }
  return out;
}

function sanitizePrompt(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return stripControlChars(
    raw
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1000);
}

function isValidContext(ctx: unknown): ctx is AssistantContextPayload {
  if (!ctx || typeof ctx !== 'object') return false;
  const candidate = ctx as Partial<AssistantContextPayload>;
  return (
    typeof candidate.incidentName === 'string' &&
    Array.isArray(candidate.closedRoads) &&
    Array.isArray(candidate.suppliers) &&
    Array.isArray(candidate.inventory) &&
    Array.isArray(candidate.vehicles) &&
    Array.isArray(candidate.deliveries) &&
    Array.isArray(candidate.locations)
  );
}

function detectProvider(): {
  configured: boolean;
  provider: 'vercel-ai-gateway' | 'gemini' | 'openai' | 'anthropic' | 'local';
} {
  if (process.env.AI_GATEWAY_API_KEY) {
    return { configured: true, provider: 'vercel-ai-gateway' };
  }
  if (process.env.GEMINI_API_KEY) {
    return { configured: true, provider: 'gemini' };
  }
  if (process.env.OPENAI_API_KEY) {
    return { configured: true, provider: 'openai' };
  }
  if (process.env.ANTHROPIC_API_KEY) {
    return { configured: true, provider: 'anthropic' };
  }
  return { configured: false, provider: 'local' };
}

function buildSystemPrompt(context: AssistantContextPayload): string {
  return `You are ReliefGrid AI — the single AI assistant on ReliefGrid helping users coordinate disaster relief supplies cleanly.
Speak in clear everyday English. Never invent IDs, supplies, trucks, orders, or roads not listed below.

You can propose these actions (all human-approved before execution):
1. "assign-dispatch": assign an available vehicle (maxCapacityKg >= delivery totalWeightKg) and open supplierId to a waiting deliveryId.
2. "reroute-delivery": send a Delayed or blocked deliveryId onto safe open detour roads.
3. "create-request": create a new delivery request (title, destinationId, inventoryItemId, quantity, priority).
4. "update-delivery-status": update a deliveryId to newDeliveryStatus ("Ready" | "In Transit" | "Delivered" | "Cancelled").
5. "create-order": place a warehouse supply order (supplierId, destinationId, inventoryItemId, quantity <= netAvailable).
6. "update-order-status": update an existing orderId to newOrderStatus ("Reserved" | "Dispatched" | "Delivered" | "Cancelled").
7. "scan-all": run a full area scan of floods, closed roads, low supplies, and priorities.
8. "open-safety-guide": open safety steps for disasterId ("flood" | "earthquake" | "cyclone" | "landslide" | "wildfire" | "heatwave" | "outage").
9. "navigate-view": open another section ("map" | "offline-maps" | "supplies" | "deliveries" | "activity" | "settings").

Return STRICT JSON only (no markdown fences) matching:
{
  "reply": "Clear plain-English answer for the user.",
  "proposedActions": []
}

Current Workspace Data:
${JSON.stringify(context)}`;
}

function extractJsonObject(raw: string): {
  reply: string;
  proposedActions?: AssistantActionProposal[];
} {
  const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  try {
    const parsed = JSON.parse(cleaned) as {
      reply?: string;
      proposedActions?: AssistantActionProposal[];
    };
    return {
      reply: parsed.reply || cleaned,
      proposedActions: Array.isArray(parsed.proposedActions)
        ? parsed.proposedActions
        : [],
    };
  } catch {
    return { reply: raw, proposedActions: [] };
  }
}

function jsonWithHeaders(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: SECURITY_HEADERS });
}

export async function GET(): Promise<Response> {
  return jsonWithHeaders(detectProvider(), 200);
}

export async function POST(request: Request): Promise<Response> {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anonymous';
  if (isRateLimited(clientIp)) {
    return jsonWithHeaders(
      { error: 'Too many requests. Please wait a moment and try again.' },
      429,
    );
  }

  const info = detectProvider();
  if (!info.configured) {
    return jsonWithHeaders(
      {
        configured: false,
        provider: 'local',
        error: 'No server AI API key is configured yet.',
      },
      200,
    );
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), 15000);

  try {
    const body = (await request.json()) as {
      message?: unknown;
      context?: unknown;
    };
    const userMessage = sanitizePrompt(body?.message);
    if (!userMessage || !isValidContext(body?.context)) {
      return jsonWithHeaders(
        { error: 'Invalid or missing prompt or workspace context.' },
        400,
      );
    }

    const systemPrompt = buildSystemPrompt(body.context);
    let rawText = '';

    if (info.provider === 'gemini') {
      const apiKey = process.env.GEMINI_API_KEY!;
      const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
      const models = ['gemini-3.5-flash', 'gemini-3.5-flash-lite'];
      let lastErr = '';

      for (const model of models) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: userMessage,
            config: {
              systemInstruction: systemPrompt,
              responseMimeType: 'application/json',
              temperature: 0.2,
              abortSignal: controller.signal,
            },
          });
          if (response.text) {
            rawText = response.text;
            break;
          }
        } catch (modelErr) {
          lastErr =
            modelErr instanceof Error ? modelErr.message : String(modelErr);
        }
      }

      if (!rawText) {
        console.error('Gemini SDK error:', lastErr);
        return jsonWithHeaders(
          { error: 'Gemini provider request failed', detail: lastErr.slice(0, 160) },
          502,
        );
      }
    } else if (info.provider === 'openai' || info.provider === 'vercel-ai-gateway') {
      const isGateway = info.provider === 'vercel-ai-gateway';
      const apiKey = isGateway
        ? process.env.AI_GATEWAY_API_KEY!
        : process.env.OPENAI_API_KEY!;
      const endpoint = isGateway
        ? 'https://ai-gateway.vercel.sh/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
      const model = isGateway ? 'openai/gpt-4o-mini' : 'gpt-4o-mini';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userMessage },
          ],
        }),
      });
      if (!res.ok) {
        console.error('OpenAI/Gateway API error:', res.status);
        return jsonWithHeaders(
          { error: `AI provider returned HTTP ${res.status}` },
          502,
        );
      }
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      rawText = data.choices?.[0]?.message?.content ?? '';
    } else if (info.provider === 'anthropic') {
      const apiKey = process.env.ANTHROPIC_API_KEY!;
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: 'claude-3-5-haiku-latest',
          max_tokens: 1024,
          system: systemPrompt,
          messages: [{ role: 'user', content: userMessage }],
        }),
      });
      if (!res.ok) {
        console.error('Anthropic API error:', res.status);
        return jsonWithHeaders(
          { error: `AI provider returned HTTP ${res.status}` },
          502,
        );
      }
      const data = (await res.json()) as {
        content?: { text?: string }[];
      };
      rawText = data.content?.[0]?.text ?? '';
    }

    const parsed = extractJsonObject(rawText);
    return jsonWithHeaders({
      configured: true,
      provider: info.provider,
      reply: parsed.reply,
      proposedActions: parsed.proposedActions ?? [],
    });
  } catch (err) {
    console.error('Chat API handler failed:', err);
    return jsonWithHeaders(
      { error: err instanceof Error ? err.message : 'Unexpected server error' },
      500,
    );
  } finally {
    clearTimeout(timeoutHandle);
  }
}
