/**
 * Kripyansh Cyber Hub & Stationary — Official WhatsApp Click-to-Chat Module
 * Official WhatsApp Number: 8178054916
 */

export const OFFICIAL_WHATSAPP_NUMBER = '918178054916';
export const DEFAULT_HINDI_WA_MSG =
  'नमस्ते, मुझे Kripyansh Cyber Hub & Stationary से ऑनलाइन सेवा के संबंध में जानकारी चाहिए।';

export function buildWhatsappUrl(message = DEFAULT_HINDI_WA_MSG) {
  return `https://wa.me/${OFFICIAL_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function buildServiceWhatsappUrl(serviceTitle, lang = 'en') {
  const msg =
    lang === 'hi'
      ? `नमस्ते, मुझे Kripyansh Cyber Hub & Stationary से "${serviceTitle}" सेवा के संबंध में जानकारी और आवश्यक दस्तावेजों की सूची चाहिए।`
      : `Hello Kripyansh Cyber Hub & Stationary, I need information and required documents details for "${serviceTitle}".`;
  return buildWhatsappUrl(msg);
}

export function mountFloatingWhatsapp(lang = 'en') {
  let existing = document.getElementById('kch-floating-whatsapp');
  if (!existing) {
    existing = document.createElement('a');
    existing.id = 'kch-floating-whatsapp';
    existing.className = 'floating-whatsapp';
    existing.target = '_blank';
    existing.rel = 'noopener noreferrer';
    document.body.appendChild(existing);
  }
  existing.href = buildWhatsappUrl(DEFAULT_HINDI_WA_MSG);
  const label = lang === 'hi' ? 'व्हाट्सऐप सहायता' : 'WhatsApp Help';
  existing.setAttribute('aria-label', `${label} — 8178054916`);
  existing.innerHTML = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.03 2a9.94 9.94 0 0 0-8.48 15.17L2 22l4.98-1.49A9.95 9.95 0 1 0 12.03 2Zm5.78 14.12c-.24.68-1.39 1.3-1.92 1.38-.49.08-1.12.11-1.8-.11-.42-.14-.96-.32-1.66-.62-2.92-1.26-4.82-4.2-4.96-4.39-.14-.19-1.18-1.57-1.18-3s.75-2.13 1.02-2.42c.27-.29.59-.36.79-.36h.57c.18 0 .43-.07.67.51.24.59.82 2.04.9 2.19.07.15.12.33.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.18.29.78 1.29 1.67 2.09 1.15 1.02 2.12 1.34 2.41 1.49.3.15.47.12.64-.07.18-.2.74-.86.94-1.15.2-.29.4-.24.67-.15.27.1 1.72.81 2.01.96.3.15.49.22.56.34.08.13.08.73-.16 1.41Z"/>
    </svg>
    <span>${label}</span>
  `;
}
