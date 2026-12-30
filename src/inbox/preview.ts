export interface InboxPreview {
  sender: string;
  subject: string;
  preheader: string;
  truncated: string[];
}

function clip(value: string, limit: number, label: string, truncated: string[]): string {
  if (value.length <= limit) return value;
  truncated.push(`${label} is ${value.length} characters and is shown truncated at ${limit}.`);
  return `${value.slice(0, limit - 1)}…`;
}

export function previewInbox(input: { sender?: string; subject?: string; preheader?: string }): InboxPreview {
  const truncated: string[] = [];
  return {
    sender: clip(input.sender ?? "", 32, "Sender", truncated),
    subject: clip(input.subject ?? "", 60, "Subject", truncated),
    preheader: clip(input.preheader ?? "", 90, "Preheader", truncated),
    truncated,
  };
}

export function formatInboxPreview(preview: InboxPreview): string {
  return [
    "Inbox preview approximation. Clients truncate differently.",
    `From: ${preview.sender || "(missing)"}`,
    `Subject: ${preview.subject || "(missing)"}`,
    `Preheader: ${preview.preheader || "(missing)"}`,
    ...preview.truncated,
  ].join("\n") + "\n";
}
