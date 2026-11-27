// WhatsApp contact for TicketStart.
//
// TODO: set the business number (international format, digits only, e.g.
// '5493511234567'). While it is empty, wa.me opens WhatsApp with the message
// ready and lets the user pick the contact.
export const WHATSAPP_NUMBER = ''

export const CREATE_EVENT_MESSAGE =
  'Hola, quisiera tener más información sobre cómo puedo publicar mi evento en TicketStart'

/** Builds a wa.me link that opens a chat with `message` prefilled. */
export function buildWhatsAppUrl(message, number = WHATSAPP_NUMBER) {
  const digits = String(number).replace(/\D/g, '')
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}
