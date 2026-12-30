export interface ProviderScreenshot {
  client: string;
  url: string;
}

export async function requestLitmus(
  html: string,
  options: { apiKey?: string; fetchImpl?: typeof fetch } = {},
): Promise<ProviderScreenshot[]> {
  const apiKey = options.apiKey ?? process.env.LITMUS_API_KEY;
  if (!apiKey) throw new Error("Litmus rendering needs LITMUS_API_KEY.");
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl("https://instant-api.litmus.com/v1/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      authorization: `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ html_text: html }),
  });
  if (!response.ok) throw new Error(`Litmus returned HTTP ${response.status}.`);
  const payload = (await response.json()) as { screenshots?: Array<{ client?: string; url?: string }> };
  return (payload.screenshots ?? []).map((item) => ({ client: item.client ?? "litmus", url: item.url ?? "" }));
}

export async function requestEmailOnAcid(
  html: string,
  options: { apiKey?: string; fetchImpl?: typeof fetch } = {},
): Promise<ProviderScreenshot[]> {
  const apiKey = options.apiKey ?? process.env.EMAIL_ON_ACID_API_KEY;
  if (!apiKey) throw new Error("Email on Acid rendering needs EMAIL_ON_ACID_API_KEY.");
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl("https://api.emailonacid.com/v5/email/tests", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      authorization: `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ subject: "PreMailCheck render", html }),
  });
  if (!response.ok) throw new Error(`Email on Acid returned HTTP ${response.status}.`);
  const payload = (await response.json()) as { id?: string };
  return [{ client: "email-on-acid", url: payload.id ?? "" }];
}
