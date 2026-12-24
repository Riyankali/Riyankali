import { MessageCircle } from 'lucide-react';

export function WhatsAppFloat({ phone, message }: { phone: string; message: string }) {
  const href = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      className="group fixed bottom-6 right-6 z-40 flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3.5 text-sm font-bold text-black shadow-[0_10px_30px_-8px_rgba(37,211,102,0.7)] transition hover:-translate-y-1 hover:shadow-[0_16px_40px_-8px_rgba(37,211,102,0.9)]"
    >
      <MessageCircle className="h-5 w-5" />
      <span className="hidden sm:inline">WhatsApp Us</span>
    </a>
  );
}
