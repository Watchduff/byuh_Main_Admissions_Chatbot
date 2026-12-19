'use client';

import { CHATBOTS } from '@/lib/chatbots';

// "Chatbot" picker for admin lists: '' means every chatbot, otherwise one
// chatbot id (src/lib/chatbots.ts). Outlined in red while a chatbot is chosen.
export default function ChatbotSelect({
  value,
  onChange,
  id = 'chatbot-filter',
}: {
  value: string;
  onChange: (value: string) => void;
  id?: string;
}) {
  return (
    <>
      <label htmlFor={id} className="sr-only">Chatbot</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border px-3 py-1.5 text-[13px] outline-none bg-white cursor-pointer"
        style={{ borderColor: value ? '#ba0c2f' : '#e6e6e6', color: '#141414' }}
      >
        <option value="">All chatbots</option>
        {CHATBOTS.map((c) => (
          <option key={c.id} value={c.id}>{c.label}</option>
        ))}
      </select>
    </>
  );
}
