import { anthropic } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import { senderTypeLabel, type SenderType } from "core/constants/sender-type.ts";
import { categoryLabel, ticketCategories } from "core/constants/ticket-category.ts";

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

const summaryInstructions = `You summarize support tickets for the agents who handle them.
Read the customer's original message and the replies that follow, oldest first.
Write a brief summary in 2 or 3 sentences, under 60 words: what the customer needs, what has been done or promised, and what is still open.
Leave out details such as version numbers, log lines and menu paths unless the summary makes no sense without them.
Only state what the messages say. Don't guess, suggest a solution or address the customer.
Refer to people by name or as "they": never assume anyone's gender.
Plain text only: no Markdown, no headings, no lists.
Return only the summary, with no preamble or commentary.`;

export interface ConversationMessage {
  /** Who wrote it: the customer's or the agent's name. */
  author: string;
  senderType: SenderType;
  body: string;
}

interface SummarizeTicketContext {
  subject: string;
  /** The original email first, then the replies, oldest first. */
  messages: ConversationMessage[];
}

export async function summarizeTicket({ subject, messages }: SummarizeTicketContext) {
  const conversation = messages
    .map(({ author, senderType, body }) => `${senderTypeLabel[senderType]} (${author}):\n${body.trim()}`)
    .join("\n\n---\n\n");
  const { text } = await generateText({
    model,
    instructions: summaryInstructions,
    prompt: `Ticket subject: ${subject}\n\nConversation:\n\n${conversation}`,
  });
  return text.trim();
}

const classifyInstructions = `You classify support tickets by what the customer is asking for.
Pick exactly one category:
${ticketCategories.map((category) => `- ${category}: ${categoryLabel[category]}`).join("\n")}
Use refund_request when the customer wants their money back, even if they also describe a problem.
Use technical_question for problems with or how-to questions about using the product.
Use general_question for anything else, such as billing, account or policy questions.`;

interface ClassifyTicketContext {
  subject: string;
  body: string;
}

/** Returns the ticket's category. Throws if the model doesn't answer with one of them. */
export async function classifyTicket({ subject, body }: ClassifyTicketContext) {
  const { output } = await generateText({
    model,
    instructions: classifyInstructions,
    output: Output.choice({ options: [...ticketCategories] }),
    prompt: `Subject: ${subject}\n\n${body.trim()}`,
  });
  return output;
}
