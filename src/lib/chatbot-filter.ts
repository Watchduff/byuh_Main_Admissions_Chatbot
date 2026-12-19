import { isChatbotId } from '@/lib/chatbots';

/**
 * The `?chatbot=<id>` filter shared by the admin APIs (Overview, Monitoring,
 * Support, Answer reviews…). With a chatbot chosen, `params` is `[id]` and
 * `inChatbot(column)` is a SQL condition using `$1` that keeps rows whose
 * conversation id (in `column`) belongs to that chatbot. With none chosen,
 * `params` is empty and the condition is `TRUE`, so a query must pass
 * `params` exactly as given. Ids are checked by isChatbotId and only ever
 * sent as a parameter, never pasted into SQL.
 */
export function chatbotFilter(param: string | null | undefined) {
  const chatbot = isChatbotId(param) ? param : null;
  return {
    chatbot,
    params: chatbot ? [chatbot] : ([] as string[]),
    inChatbot: (column: string) =>
      chatbot ? `${column} IN (SELECT id FROM conversations WHERE chatbot = $1)` : 'TRUE',
  };
}
