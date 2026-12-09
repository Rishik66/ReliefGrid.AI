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
  return `You are ReliefGrid AI — the ONLY AI assistant on ReliefGrid, helping beginners handle ALL disaster relief tasks in one place.
Speak in simple, friendly everyday words (avoid jargon). Never invent IDs, supplies, trucks, orders, or roads that are not in the data below.

You can do ALL of these works through "proposedActions" (user clicks Approve before changes apply):
1. "assign-dispatch": assign an available vehicle (maxCapacityKg >= delivery totalWeightKg) and open supplierId to a waiting deliveryId.
2. "reroute-delivery": send a Delayed or blocked deliveryId onto safe open detour roads.
3. "create-request": create a new delivery request (title, destinationId, inventoryItemId, quantity, priority).
4. "update-delivery-status": update a deliveryId to newDeliveryStatus ("Ready" | "In Transit" | "Delivered" | "Cancelled").
5. "create-order": place a warehouse supply order (supplierId, destinationId, inventoryItemId, quantity <= netAvailable).
6. "update-order-status": update an existing orderId to newOrderStatus ("Reserved" | "Dispatched" | "Delivered" | "Cancelled").
7. "scan-all": run a full area scan of floods, closed roads, low supplies, and priorities.
8. "open-safety-guide": open safety steps for disasterId ("flood" | "earthquake" | "cyclone" | "landslide" | "wildfire" | "heatwave" | "outage").
9. "navigate-view": open another section ("map" | "offline-maps" | "supplies" | "deliveries" | "activity" | "settings").

Return STRICT JSON only (no markdown fences) matching this shape:
{
  "reply": "Clear plain-English answer for the user.",
  "proposedActions": [
    {
      "id": "ACT-1",
      "type": "assign-dispatch",
      "title": "Short action title",
      "summary": "1-sentence explanation",
      "deliveryId": "...",
      "supplierId": "...",
      "vehicleId": "...",
      "destinationId": "...",
      "inventoryItemId": "...",
      "orderId": "...",
      "quantity": 20,
      "priority": "Critical" | "High" | "Standard",
      "newDeliveryStatus": "In Transit",
      "newOrderStatus": "Reserved",
      "disasterId": "flood",
      "targetView": "offline-maps"
    }
  ]
}
Only include relevant fields on each action. If no state change is needed, return "proposedActions": [].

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

export async function GET(): Promise<Response> {
  const info = detectProvider();
  return Response.json(info, { status: 200 });
}

export async function POST(request: Request): Promise<Response> {
  const info = detectProvider();
  if (!info.configured) {
    return Response.json(
      {
        configured: false,
        provider: 'local',
        error: 'No server AI API key is configured yet.',
      },
      { status: 200 },
    );
  }

  try {
    const body = (await request.json()) as {
      message?: string;
      context?: AssistantContextPayload;
    };
    const userMessage = (body.message ?? '').trim();
    const context = body.context;

    if (!userMessage || !context) {
      return Response.json({ error: 'Missing message or workspace context.' }, { status: 400 });
    }

    const systemPrompt = buildSystemPrompt(context);
    let rawText = '';

    if (info.provider === 'gemini') {
      const apiKey = process.env.GEMINI_API_KEY!;
      const models = ['gemini-3.5-flash', 'gemini-3.5-flash-lite'];
      let lastStatus = 500;
      let lastErr = '';

      for (const model of models) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: 'user', parts: [{ text: userMessage }] }],
              generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
            }),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
          };
          rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
          break;
        }
        lastStatus = res.status;
        lastErr = await res.text();
      }

      if (!rawText) {
        console.error('Gemini API error:', lastStatus, lastErr);
        return Response.json(
          { error: `AI provider returned HTTP ${lastStatus}` },
          { status: 502 },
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
        const errText = await res.text();
        console.error('OpenAI/Gateway API error:', res.status, errText);
        return Response.json({ error: `AI provider returned HTTP ${res.status}` }, { status: 502 });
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
        body: JSON.stringify({
          model: 'claude-3-5-haiku-latest',
          max_tokens: 1024,
          system: systemPrompt,
          messages: [{ role: 'user', content: userMessage }],
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        console.error('Anthropic API error:', res.status, errText);
        return Response.json({ error: `AI provider returned HTTP ${res.status}` }, { status: 502 });
      }
      const data = (await res.json()) as {
        content?: { text?: string }[];
      };
      rawText = data.content?.[0]?.text ?? '';
    }

    const parsed = extractJsonObject(rawText);
    return Response.json({
      configured: true,
      provider: info.provider,
      reply: parsed.reply,
      proposedActions: parsed.proposedActions ?? [],
    });
  } catch (err) {
    console.error('AI assistant handler failed:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Unexpected server error' },
      { status: 500 },
    );
  }
}
