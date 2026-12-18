import { chatbotLabel } from '@/lib/chatbots';

// Small grey label naming the chatbot a conversation came from.
export default function ChatbotBadge({ chatbot }: { chatbot: string }) {
  return (
    <span
      className="inline-flex items-center shrink-0 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full"
      style={{ background: '#f0f0f2', color: '#555' }}
    >
      {chatbotLabel(chatbot)}
    </span>
  );
}
