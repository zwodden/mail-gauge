export interface ConnectorEmail {
  id: string;
  name: string;
  html: string;
}

export interface ConnectorOptions {
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}

async function readJson(response: Response, label: string): Promise<unknown> {
  if (!response.ok) {
    throw new Error(`${label} returned HTTP ${response.status}.`);
  }
  return response.json();
}

export async function auditMarketo(folderId: string, options: ConnectorOptions = {}): Promise<ConnectorEmail[]> {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const base = env.MARKETO_BASE_URL;
  const id = env.MARKETO_CLIENT_ID;
  const secret = env.MARKETO_CLIENT_SECRET;
  if (!base || !id || !secret) {
    throw new Error("Marketo audit needs MARKETO_BASE_URL, MARKETO_CLIENT_ID, and MARKETO_CLIENT_SECRET.");
  }
  const tokenUrl = `${base.replace(/\/$/, "")}/identity/oauth/token?grant_type=client_credentials&client_id=${encodeURIComponent(id)}&client_secret=${encodeURIComponent(secret)}`;
  const tokenBody = (await readJson(await fetchImpl(tokenUrl), "Marketo identity")) as { access_token?: string };
  if (!tokenBody.access_token) {
    throw new Error("Marketo identity response did not include an access token.");
  }
  const headers = { authorization: `Bearer ${tokenBody.access_token}` };
  const listUrl = `${base.replace(/\/$/, "")}/rest/asset/v1/folder/${encodeURIComponent(folderId)}/content.json?type=Email`;
  const list = (await readJson(await fetchImpl(listUrl, { headers }), "Marketo folder")) as {
    result?: Array<{ id: number; name: string }>;
  };
  const emails: ConnectorEmail[] = [];
  for (const item of list.result ?? []) {
    const contentUrl = `${base.replace(/\/$/, "")}/rest/asset/v1/email/${item.id}/content.json`;
    const content = (await readJson(await fetchImpl(contentUrl, { headers }), "Marketo email content")) as {
      result?: Array<{ content?: string; htmlId?: string }>;
    };
    const html = content.result?.map((part) => part.content ?? "").join("\n") ?? "";
    emails.push({ id: String(item.id), name: item.name, html });
  }
  return emails;
}

export async function auditKlaviyo(options: ConnectorOptions = {}): Promise<ConnectorEmail[]> {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const key = env.KLAVIYO_API_KEY;
  if (!key) {
    throw new Error("Klaviyo audit needs KLAVIYO_API_KEY.");
  }
  const headers = {
    authorization: `Klaviyo-API-Key ${key}`,
    revision: "2024-10-15",
    accept: "application/json",
  };
  const list = (await readJson(await fetchImpl("https://a.klaviyo.com/api/templates", { headers }), "Klaviyo templates")) as {
    data?: Array<{ id: string; attributes?: { name?: string; html?: string } }>;
  };
  return (list.data ?? []).map((item) => ({
    id: item.id,
    name: item.attributes?.name ?? item.id,
    html: item.attributes?.html ?? "",
  }));
}

export async function auditHubspot(options: ConnectorOptions = {}): Promise<ConnectorEmail[]> {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const token = env.HUBSPOT_TOKEN;
  if (!token) {
    throw new Error("HubSpot audit needs HUBSPOT_TOKEN.");
  }
  const headers = { authorization: `Bearer ${token}` };
  const list = (await readJson(
    await fetchImpl("https://api.hubapi.com/marketing/v3/emails?limit=20", { headers }),
    "HubSpot emails",
  )) as { results?: Array<{ id: string; name?: string }> };
  const emails: ConnectorEmail[] = [];
  for (const item of list.results ?? []) {
    const detail = (await readJson(
      await fetchImpl(`https://api.hubapi.com/marketing/v3/emails/${encodeURIComponent(item.id)}`, { headers }),
      "HubSpot email",
    )) as { id: string; name?: string; content?: { html?: string } };
    emails.push({ id: detail.id, name: detail.name ?? detail.id, html: detail.content?.html ?? "" });
  }
  return emails;
}
