import 'server-only';
import type { Deal, Pipeline } from './xero-parse';

const API = 'https://api.hubapi.com';

async function hs(path: string, token: string, body?: unknown): Promise<any> {
  const res = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store'
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HubSpot ${path.split('?')[0]} failed (${res.status}) ${text.slice(0, 160)}`);
  }
  return res.json();
}

async function searchDeals(token: string, filters: object[]): Promise<any[]> {
  const out: any[] = [];
  let after: string | undefined;
  for (let i = 0; i < 20; i++) {
    const json = await hs('/crm/v3/objects/deals/search', token, {
      filterGroups: [{ filters }],
      properties: ['dealname', 'amount', 'dealstage', 'closedate', 'hs_deal_stage_probability', 'hs_is_closed_won', 'pipeline'],
      limit: 100,
      ...(after ? { after } : {})
    });
    out.push(...(json.results || []));
    after = json.paging?.next?.after;
    if (!after) break;
  }
  return out;
}

/** Open deals weighted by stage probability, plus deals won since January 1. Returns null when HubSpot isn't set up. */
export async function fetchPipeline(year: string): Promise<Pipeline | null> {
  const token = process.env.HUBSPOT_TOKEN;
  if (!token) return null;

  const pipelines = await hs('/crm/v3/pipelines/deals', token);
  const stageLabel = new Map<string, { label: string; order: number; prob: number }>();
  const stageOrder: string[] = [];
  for (const p of pipelines.results || []) {
    for (const st of (p.stages || []).sort((a: any, b: any) => a.displayOrder - b.displayOrder)) {
      const prob = Number(st.metadata?.probability);
      stageLabel.set(st.id, { label: st.label, order: st.displayOrder, prob: Number.isFinite(prob) ? prob : 0 });
      if (!stageOrder.includes(st.label) && st.metadata?.isClosed !== 'true') stageOrder.push(st.label);
    }
  }

  const open = await searchDeals(token, [{ propertyName: 'hs_is_closed', operator: 'EQ', value: 'false' }]);
  const since = Date.UTC(Number(year), 0, 1);
  const won = await searchDeals(token, [
    { propertyName: 'hs_is_closed_won', operator: 'EQ', value: 'true' },
    { propertyName: 'closedate', operator: 'GTE', value: String(since) }
  ]);

  const deals: Deal[] = open.map((d) => {
    const p = d.properties || {};
    const st = stageLabel.get(p.dealstage);
    const prob = Number(p.hs_deal_stage_probability);
    return {
      name: p.dealname || 'Untitled deal',
      amount: Math.round((Number(p.amount) || 0) * 100) / 100,
      probability: Number.isFinite(prob) ? prob : st?.prob ?? 0,
      stage: st?.label || p.dealstage || 'Unknown stage',
      closeDate: p.closedate ? String(p.closedate).slice(0, 10) : null
    };
  });

  return {
    open: deals,
    wonYtd: Math.round(won.reduce((a, d) => a + (Number(d.properties?.amount) || 0), 0) * 100) / 100,
    wonYtdCount: won.length,
    stageOrder
  };
}
