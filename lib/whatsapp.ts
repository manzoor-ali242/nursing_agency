export function careWhatsAppUrl(reference?: string) {
  const message = reference
    ? `Hello Health Care Station. I’m following up on care request ${reference}.`
    : "Hello Health Care Station. I’d like to ask about home care services.";
  return `https://wa.me/923092505351?text=${encodeURIComponent(message)}`;
}
