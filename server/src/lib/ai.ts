import { anthropic } from "@ai-sdk/anthropic";
import { generateText } from "ai";

// Reads ANTHROPIC_API_KEY from the environment.
const model = anthropic("claude-haiku-5-5");

const polishInstructions = `You edit replies that support agents write to customers.
Improve the draft's grammar, spelling, clarity and tone so it reads as friendly and professional.
Keep the agent's meaning, facts, promises and language. Don't add information, steps or offers the draft doesn't contain.
Keep it about the same length. Plain text only: no Markdown, no subject line, no placeholders.
Leave out any greeting, closing or signature, even if the draft has them: the app adds them.
Don't use the customer's name in the opening sentence: the greeting already addresses them.
Return only the improved reply, with no preamble or commentary.`;

interface PolishReplyContext {
  /** The draft the agent wrote. */
  draft: string;
  /** The ticket's subject, so the model knows what the reply is about. */
  subject: string;
  /** Who the reply goes to. */
  customerName: string;
  /** The agent who signs the reply. */
  agentName: string;
}

export async function polishReply({ draft, subject, customerName, agentName }: PolishReplyContext) {
  const { text } = await generateText({
    model,
    instructions: polishInstructions,
    prompt: `Ticket subject: ${subject}\nCustomer: ${customerName}\n\nDraft reply:\n${draft}`,
  });
  const body = text.trim();
  if (!body) return "";
  // Added here, not by the model, so every polished reply opens and is signed the same way.
  // First name only: "Hi Alice," rather than "Hi Alice Smith,".
  const firstName = customerName.trim().split(/\s+/)[0] || customerName;
  return `Hi ${firstName},\n\n${body}\n\nBest regards,\n${agentName}\nHelpdesk Team`;
}
