// Marks sample tickets from seed-tickets.ts as resolved by the AI, to give the
// dashboard's AI stats something to show: each one is assigned to the AI
// agent, gets the AI's answer as its only reply, and was resolved minutes after
// it came in. Every other ticket is left alone. Needs the AI agent from
// seed.ts. Run from server/ (seed-tickets.ts also runs it):
//   bun prisma/seed-resolutions.ts
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { AI_AGENT_ID } from "core/constants/ai-agent.ts";

interface AiResolution {
  // Tickets are found by sender and subject: their ids change on every reseed.
  senderEmail: string;
  subject: string;
  minutesToResolve: number;
  reply: string;
}

const signOff = "If you have any other questions, feel free to reach out.\n\nBest regards,\nCode with Mosh Support";

// Simple how-to questions, the kind the knowledge base answers. None of them
// has a thread in seed-replies.ts.
const resolutions: AiResolution[] = [
  {
    senderEmail: "sofia.rodriguez@example.com",
    subject: "How do I add my company logo to invoices?",
    minutesToResolve: 2,
    reply: `Hi Sofia,\n\nYou can add your logo under Settings → Billing → Invoice details. Upload a PNG or SVG, and it will appear on every invoice from then on.\n\n${signOff}`,
  },
  {
    senderEmail: "isabella.rossi@example.org",
    subject: "Where do I find my invoices?",
    minutesToResolve: 1,
    reply: `Hi Isabella,\n\nAll your invoices are under Settings → Billing → Invoices. Each one has a Download PDF button, so you can send them straight to your accountant.\n\n${signOff}`,
  },
  {
    senderEmail: "ella.turner@example.com",
    subject: "Can I transfer ownership of my workspace?",
    minutesToResolve: 3,
    reply: `Hi Ella,\n\nYes. Go to Settings → Members, open the menu next to the person who should take over, and choose Make owner. They'll get an email to accept, and you'll become an admin.\n\n${signOff}`,
  },
  {
    senderEmail: "victor.petrov@example.com",
    subject: "Hello",
    minutesToResolve: 1,
    reply: `Hi Victor,\n\nThe settings page is behind your avatar in the top-right corner: click it and choose Settings.\n\n${signOff}`,
  },
  {
    senderEmail: "harper.young@example.com",
    subject: "Is there a limit on file storage?",
    minutesToResolve: 2,
    reply: `Hi Harper,\n\nThe Pro plan includes 100 GB of storage per workspace. You can see how much you're using under Settings → Usage, and add more storage there if you need it.\n\n${signOff}`,
  },
  {
    senderEmail: "ava.martin@example.net",
    subject: "How do I set up single sign-on?",
    minutesToResolve: 4,
    reply: `Hi Ava,\n\nSingle sign-on with Okta is available on the Business plan. Go to Settings → Security → Single sign-on and follow the steps there: you'll paste your Okta metadata URL and choose which domains use SSO.\n\n${signOff}`,
  },
  {
    senderEmail: "henry.moore@example.com",
    subject: "Do you have a status page?",
    minutesToResolve: 1,
    reply: `Hi Henry,\n\nYes, you can check the current status and past incidents on our status page, and subscribe there to get an email when something goes down.\n\n${signOff}`,
  },
  {
    senderEmail: "olivia.brooks@example.net",
    subject: "Can guests comment without an account?",
    minutesToResolve: 3,
    reply: `Hi Olivia,\n\nYes. When you share a document, turn on Allow guest comments. Anyone with the link can then leave comments by entering their name, without signing up.\n\n${signOff}`,
  },
  {
    senderEmail: "laura.martinez@example.org",
    subject: "Email verification link has expired",
    minutesToResolve: 2,
    reply: `Hi Laura,\n\nVerification links expire after 24 hours. Sign in, and you'll see a Resend verification email button at the top of the page. The new link will work right away.\n\n${signOff}`,
  },
  {
    senderEmail: "mia.anderson@example.net",
    subject: "How do I delete my account?",
    minutesToResolve: 2,
    reply: `Hi Mia,\n\nGo to Settings → Account and click Delete account at the bottom of the page. You'll be asked to confirm, and all your data is removed permanently within 30 days.\n\n${signOff}`,
  },
  {
    senderEmail: "lucas.silva@example.org",
    subject: "Two-factor app shows invalid code",
    minutesToResolve: 5,
    reply: `Hi Lucas,\n\nCodes are usually rejected when your phone's clock is a little off. Turn on automatic date and time in your phone's settings, then try a fresh code.\n\n${signOff}`,
  },
  {
    senderEmail: "amelia.taylor@example.com",
    subject: "Thanks!",
    minutesToResolve: 1,
    reply: `Hi Amelia,\n\nThank you for letting us know, we're glad everything is working again!\n\n${signOff}`,
  },
];

export async function seedResolutions(prisma: PrismaClient) {
  const aiAgent = await prisma.user.findUnique({ where: { id: AI_AGENT_ID } });
  if (!aiAgent) throw new Error("No AI agent user: run bun prisma/seed.ts first.");

  let count = 0;
  for (const { senderEmail, subject, minutesToResolve, reply } of resolutions) {
    const ticket = await prisma.ticket.findFirst({ where: { senderEmail, subject } });
    if (!ticket) {
      console.warn(`Skipped "${subject}": ticket not found. Run bun prisma/seed-tickets.ts.`);
      continue;
    }

    const resolvedAt = new Date(ticket.createdAt.getTime() + minutesToResolve * 60 * 1000);
    await prisma.$transaction([
      prisma.reply.deleteMany({ where: { ticketId: ticket.id } }),
      // The AI's replies have no user, as in auto-resolve-ticket.ts.
      prisma.reply.create({
        data: { ticketId: ticket.id, body: reply, senderType: "agent", userId: null, createdAt: resolvedAt },
      }),
      prisma.ticket.update({
        where: { id: ticket.id },
        data: { status: "resolved", assignedToId: AI_AGENT_ID, updatedAt: resolvedAt, resolvedAt },
      }),
    ]);
    count++;
  }

  console.log(`Marked ${count} tickets as resolved by the AI.`);
}

if (import.meta.main) {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });
  seedResolutions(prisma)
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
