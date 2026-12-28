// Adds sample conversations to sample tickets from seed-tickets.ts, to show
// the reply thread: short threads, a long one that collapses, and long
// messages that get cut short. Replaces the replies on those tickets only;
// every other ticket keeps its replies. Needs the users from seed.ts.
// Run from server/ (seed-tickets.ts also runs it):
//   bun prisma/seed-replies.ts
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type SenderType } from "../src/generated/prisma/client";

// Who wrote the reply: the customer, or one of the seeded staff users.
type Author = "customer" | "admin" | "agent";

interface Thread {
  // Tickets are found by sender and subject: their ids change on every reseed.
  senderEmail: string;
  subject: string;
  // Minutes after the ticket was opened, author, body.
  replies: [minutesLater: number, author: Author, body: string][];
}

// All on the newest tickets, so they're on the first page of the ticket list
// in its default sort (newest first), top to bottom.
const threads: Thread[] = [
  // Long thread: collapses to the latest three, and has a long log paste.
  {
    senderEmail: "alice.johnson@example.com",
    subject: "App crashes when uploading files over 50 MB",
    replies: [
      [18, "agent", "Hi Alice, sorry about that. Which version of the app are you on? It's under Help → About."],
      [31, "customer", "It's 5.12.0 on macOS 17.2, on a MacBook Pro with 16 GB of memory."],
      [44, "agent", "Thanks. Does it also happen when you upload the same file through the website instead of the app?"],
      [62, "customer", "No, the website works. I just uploaded a 200 MB video there without any problem."],
      [75, "agent", "That narrows it down to the app. Could you send us the crash log? In the app, go to Help → Troubleshooting → Copy diagnostics, and paste it here."],
      [96, "customer", [
        "Here it is:",
        "",
        "5.12.0 (5120) macOS 17.2 arm64",
        "09:14:02.118 upload: start video-review.mov size=73.4MB",
        "09:14:02.120 upload: chunking enabled=false",
        "09:14:02.131 upload: reading file into memory",
        "09:14:04.902 memory: resident=3.81GB warning",
        "09:14:05.377 memory: resident=4.02GB critical",
        "09:14:05.378 upload: progress 12%",
        "09:14:05.990 renderer: unresponsive for 600ms",
        "09:14:06.412 FATAL: EXC_RESOURCE RESOURCE_TYPE_MEMORY (limit=4096MB)",
        "09:14:06.413 crash report written to ~/Library/Logs/App/crash-0914.ips",
        "",
        "Hope that helps.",
        "",
        "On Mon, Dec 28, 2026 at 09:57 UTC, Support wrote:",
        "> That narrows it down to the app. Could you send us the crash log?",
        "> In the app, go to Help → Troubleshooting → Copy diagnostics.",
      ].join("\n")],
      [118, "admin", "Thanks, that log shows the problem: the app reads the whole file into memory because chunked uploads are turned off. That's a setting that was meant to be on by default. You can turn it on now under Settings → Advanced → Upload in chunks, and 5.12.1 will turn it on for everyone."],
      [139, "customer", "Turned it on and the 73 MB video uploaded fine. Thank you both!"],
    ],
  },
  {
    senderEmail: "marcus.chen@example.net",
    subject: "Charged twice for my December subscription",
    replies: [
      [40, "agent", "Hi Marcus, I can see both charges. The second one was caused by a payment retry after a timeout. I've refunded $49.00, and it should appear on your statement within 5–10 business days."],
      [95, "customer", "Great, thanks for the quick help."],
    ],
  },
  {
    senderEmail: "priya.patel@example.org",
    subject: "Quick question",
    replies: [
      [25, "agent", "Hi Priya, sorry you haven't heard back. I couldn't find an earlier message from this address. Could you tell me what it was about?"],
      [70, "customer", "It was about adding a second admin to our workspace. My colleague needs to manage billing while I'm away."],
      [85, "agent", "You can do that under Settings → Members: open your colleague's profile and change their role to Admin. Admins can see and change billing."],
    ],
  },
  // Exactly four replies: too few to collapse.
  {
    senderEmail: "grace.lee@example.com",
    subject: "Can't connect my Slack workspace",
    replies: [
      [30, "agent", "Hi Grace, 'invalid_team' usually means the Slack app was installed in a different workspace than the one you're signed in to. Which workspace URL are you connecting?"],
      [52, "customer", "It's acme-design.slack.com. I'm signed in to that one in my browser."],
      [70, "agent", "I've reset the connection on our side. Could you try again from Settings → Integrations → Slack, and pick acme-design on Slack's consent screen?"],
      [88, "customer", "It worked this time. Thank you!"],
    ],
  },
  // One long paragraph with no line breaks: cut short on narrow screens.
  {
    senderEmail: "sofia.rodriguez@example.com",
    subject: "How do I export my data to CSV?",
    replies: [
      [35, "agent", "Hi Sofia, you can export projects from the Projects page: select the ones you need, then choose Export → CSV from the toolbar."],
      [80, "customer", "Thanks, I found the button, but the export isn't quite what our finance team needs and I'm hoping you can help me get closer. When I select last quarter's projects and export them, the file only has the project name, owner, status and created date, while finance needs the budget, the hours logged against each project, the client it's billed to and the date it was closed. I tried adding those columns to the table view first, hoping the export would follow the view, but it still only includes the same four columns. I also tried exporting from the Reports page instead, which does include hours, but there it's one row per time entry rather than one per project, so it's thousands of rows and our finance team would have to add them up themselves in a spreadsheet. Is there a way to choose which columns go into the CSV, or to get one row per project with the totals already added up?"],
      [110, "agent", "Good news: the export does follow the table view, but only for saved views. Save your view with those columns added (View → Save as new view), select the projects again, and Export → CSV will include every column in it, one row per project, with hours as totals."],
    ],
  },
  {
    senderEmail: "daniel.kim@example.net",
    subject: "Two-factor codes not arriving by SMS",
    replies: [
      [20, "admin", "Hi Daniel, which country is your phone number registered in? Some carriers block messages from short codes."],
      [45, "customer", "It's a German number, on Telekom.\n\nOther services' codes arrive fine."],
      [60, "admin", "Thanks. Telekom started filtering our sender ID last week, and we've switched German numbers to a different provider. Could you request a new code now? If it still doesn't arrive, you can switch to an authenticator app under Settings → Security."],
    ],
  },
];

async function findStaffId(prisma: PrismaClient, envVar: string) {
  const email = process.env[envVar];
  const user = email && (await prisma.user.findUnique({ where: { email } }));
  if (!user) throw new Error(`No user for ${envVar}: run bun prisma/seed.ts first.`);
  return user.id;
}

export async function seedReplies(prisma: PrismaClient) {
  const staff = {
    admin: await findStaffId(prisma, "SEED_ADMIN_EMAIL"),
    agent: await findStaffId(prisma, "SEED_AGENT_EMAIL"),
  };

  let count = 0;
  for (const { senderEmail, subject, replies } of threads) {
    const ticket = await prisma.ticket.findFirst({ where: { senderEmail, subject } });
    if (!ticket) {
      console.warn(`Skipped "${subject}": ticket not found. Run bun prisma/seed-tickets.ts.`);
      continue;
    }

    await prisma.reply.deleteMany({ where: { ticketId: ticket.id } });
    const { count: created } = await prisma.reply.createMany({
      data: replies.map(([minutesLater, author, body]) => ({
        ticketId: ticket.id,
        body,
        senderType: (author === "customer" ? "customer" : "agent") satisfies SenderType,
        userId: author === "customer" ? null : staff[author],
        createdAt: new Date(ticket.createdAt.getTime() + minutesLater * 60 * 1000),
      })),
    });
    count += created;
  }

  console.log(`Seeded ${count} replies on ${threads.length} tickets.`);
}

if (import.meta.main) {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });
  seedReplies(prisma)
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
