// Meta Marketing API client. Docs: https://developers.facebook.com/docs/marketing-api
// Campaigns are created with status PAUSED unless settings explicitly allow ACTIVE.
import { integrations } from "../config";
import type { AdMetrics, CampaignPlan } from "../schemas";

async function graph<T = any>(path: string, init: { method?: "GET" | "POST"; params?: Record<string, string> } = {}): Promise<T> {
  const cfg = integrations.meta();
  if (!cfg.accessToken || !cfg.adAccountId) throw new Error("Meta Ads is not configured.");
  const url = new URL(`https://graph.facebook.com/${cfg.apiVersion}/${path}`);
  const params = new URLSearchParams({ ...(init.params ?? {}), access_token: cfg.accessToken });
  let res: Response;
  if ((init.method ?? "GET") === "GET") {
    params.forEach((v, k) => url.searchParams.set(k, v));
    res = await fetch(url);
  } else {
    res = await fetch(url, { method: "POST", body: params });
  }
  const body = (await res.json()) as any;
  if (!res.ok || body.error) throw new Error(`Meta API: ${body?.error?.message ?? res.status}`);
  return body as T;
}

const actId = () => {
  const id = integrations.meta().adAccountId!;
  return id.startsWith("act_") ? id : `act_${id}`;
};

export async function metaPing() {
  const d = await graph<{ name: string; account_status: number }>(actId(), { params: { fields: "name,account_status" } });
  return { ok: true, account: d.name, accountStatus: d.account_status };
}

/**
 * Creates a campaign with campaign-level daily budget (Advantage campaign budget) and, when a
 * pixel is configured, one ad set per audience. Ad creatives need uploaded media and a Page,
 * so ads are attached in a later step.
 */
export async function metaCreateCampaign(plan: CampaignPlan, status: "PAUSED" | "ACTIVE") {
  const campaign = await graph<{ id: string }>(`${actId()}/campaigns`, {
    method: "POST",
    params: {
      name: plan.name,
      objective: plan.objective,
      status,
      special_ad_categories: "[]",
      daily_budget: String(Math.round(plan.dailyBudgetUsd * 100)), // minor units
      bid_strategy: "LOWEST_COST_WITHOUT_CAP",
    },
  });
  const pixelId = process.env.META_PIXEL_ID;
  const adSetIds: string[] = [];
  if (pixelId) {
    for (const a of plan.audiences) {
      const adset = await graph<{ id: string }>(`${actId()}/adsets`, {
        method: "POST",
        params: {
          name: `${plan.name} — ${a.name}`,
          campaign_id: campaign.id,
          status,
          billing_event: "IMPRESSIONS",
          optimization_goal: "OFFSITE_CONVERSIONS",
          promoted_object: JSON.stringify({ pixel_id: pixelId, custom_event_type: "PURCHASE" }),
          targeting: JSON.stringify({ age_min: a.ageMin, age_max: a.ageMax, geo_locations: { countries: a.countries } }),
        },
      });
      adSetIds.push(adset.id);
    }
  }
  return { campaignId: campaign.id, adSetIds, status, adsPending: true };
}

export async function metaCampaignInsights(campaignId: string): Promise<AdMetrics> {
  const [ins, camp] = await Promise.all([
    graph<{ data: any[] }>(`${campaignId}/insights`, {
      params: { fields: "spend,impressions,clicks,actions,action_values", date_preset: "last_7d" },
    }),
    graph<{ daily_budget?: string }>(campaignId, { params: { fields: "daily_budget" } }),
  ]);
  const row = ins.data[0] ?? {};
  const find = (arr: any[] | undefined, type: string) => Number(arr?.find((a) => a.action_type === type)?.value ?? 0);
  return {
    campaignId,
    spend: Number(row.spend ?? 0),
    impressions: Number(row.impressions ?? 0),
    clicks: Number(row.clicks ?? 0),
    purchases: find(row.actions, "purchase"),
    purchaseValue: find(row.action_values, "purchase"),
    dailyBudget: Number(camp.daily_budget ?? 0) / 100,
  };
}

export async function metaUpdateCampaign(campaignId: string, patch: { status?: "PAUSED" | "ACTIVE"; dailyBudgetUsd?: number }) {
  const params: Record<string, string> = {};
  if (patch.status) params.status = patch.status;
  if (patch.dailyBudgetUsd !== undefined) params.daily_budget = String(Math.round(patch.dailyBudgetUsd * 100));
  return graph(campaignId, { method: "POST", params });
}

// ---------------- Meta Ad Library (ads_archive) ----------------
// Docs: https://www.facebook.com/ads/library/api — requires an identity-confirmed account.
// Coverage limits (per Meta): commercial ads are only returned when delivered in the EU/UK
// (DSA transparency); elsewhere only ads about social issues, elections or politics.
// So an empty result for, e.g., US is NOT evidence that competitors don't advertise.

export interface AdLibraryAd {
  id: string;
  pageName: string;
  body: string | null;
  startDate: string | null;
  snapshotUrl: string | null;
  platforms: string[];
}

export function parseAdLibraryResponse(body: any): AdLibraryAd[] {
  return (Array.isArray(body?.data) ? body.data : []).map((a: any) => ({
    id: String(a.id),
    pageName: String(a.page_name ?? "unknown"),
    body: Array.isArray(a.ad_creative_bodies) && a.ad_creative_bodies.length ? String(a.ad_creative_bodies[0]).slice(0, 500) : null,
    startDate: a.ad_delivery_start_time ?? null,
    snapshotUrl: a.ad_snapshot_url ?? null,
    platforms: Array.isArray(a.publisher_platforms) ? a.publisher_platforms : [],
  }));
}

export async function metaAdLibrarySearch(searchTerms: string, countries: string[], limit = 25): Promise<AdLibraryAd[]> {
  const body = await graph("ads_archive", {
    params: {
      search_terms: searchTerms,
      ad_reached_countries: JSON.stringify(countries),
      ad_active_status: "ACTIVE",
      ad_type: "ALL",
      fields: "id,page_name,ad_creative_bodies,ad_delivery_start_time,ad_snapshot_url,publisher_platforms",
      limit: String(limit),
    },
  });
  return parseAdLibraryResponse(body);
}

/** Summarize ads per advertiser page (real data only; no extrapolation). */
export function summarizeAdLibrary(ads: AdLibraryAd[]) {
  const byPage = new Map<string, number>();
  for (const a of ads) byPage.set(a.pageName, (byPage.get(a.pageName) ?? 0) + 1);
  return {
    totalAdsFound: ads.length,
    advertisers: [...byPage.entries()].sort((a, b) => b[1] - a[1]).map(([pageName, activeAds]) => ({ pageName, activeAds })),
    samples: ads.slice(0, 5),
  };
}
