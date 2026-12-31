import { runtimeEnv } from "#hcs-runtime";
import { db } from "@/lib/agency-server";

const config = runtimeEnv as {
  HCS_WHATSAPP_API_VERSION?: string;
  HCS_WHATSAPP_PHONE_ID?: string;
  HCS_WHATSAPP_TOKEN?: string;
  HCS_WHATSAPP_NOTIFY_TO?: string;
  HCS_WHATSAPP_TEMPLATE?: string;
  HCS_WHATSAPP_LANGUAGE?: string;
};

export async function notifyCareRequest(id: string) {
  const {
    HCS_WHATSAPP_API_VERSION: version,
    HCS_WHATSAPP_PHONE_ID: sender,
    HCS_WHATSAPP_TOKEN: token,
    HCS_WHATSAPP_NOTIFY_TO: recipient,
    HCS_WHATSAPP_TEMPLATE: template,
    HCS_WHATSAPP_LANGUAGE: language = "en_US",
  } = config;
  if (!token || !template || !/^v\d+\.\d+$/.test(version ?? "") ||
      !/^\d+$/.test(sender ?? "") || !/^[1-9]\d{6,14}$/.test(recipient ?? "")) return "Unavailable";

  const claimed = await db.prepare(`
    UPDATE care_requests SET whatsapp_status='Sending',whatsapp_attempt_at=CURRENT_TIMESTAMP
    WHERE id=? AND billing_only=0 AND whatsapp_status IN ('Unavailable','Rejected')
  `).bind(id).run();
  if (!claimed.meta.changes) return null;

  let status = "Unconfirmed";
  let messageId: string | null = null;
  try {
    const response = await fetch(`https://graph.facebook.com/${version}/${sender}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify({
        messaging_product: "whatsapp", to: recipient, type: "template",
        template: {
          name: template, language: { code: language },
          components: [{ type: "body", parameters: [{ type: "text", text: id.slice(0,8).toUpperCase() }] }],
        },
      }),
    });
    if (response.ok) {
      const data = await response.json() as { messages?: { id: string }[] };
      messageId = data.messages?.[0]?.id ?? null;
      if (messageId) status = "Accepted";
    } else if (response.status >= 400 && response.status < 500 && response.status !== 408) {
      status = "Rejected";
    }
  } catch {
    console.warn("WhatsApp request acceptance could not be confirmed.");
  }
  await db.prepare(`
    UPDATE care_requests SET whatsapp_status=?,whatsapp_message_id=? WHERE id=? AND whatsapp_status='Sending'
  `).bind(status,messageId,id).run();
  return status;
}
