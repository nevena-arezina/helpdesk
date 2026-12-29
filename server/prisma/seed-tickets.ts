// Fills the tickets table with 100 sample tickets for trying out sorting and
// filtering, then adds sample replies to a few (seed-replies.ts) and marks
// some as resolved by the AI (seed-resolutions.ts). Replaces every existing
// ticket and reply. Run from server/:
//   bun prisma/seed-tickets.ts
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  type TicketCategory,
  type TicketStatus,
} from "../src/generated/prisma/client";
import { seedReplies } from "./seed-replies";
import { seedResolutions } from "./seed-resolutions";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

type Row = [
  status: TicketStatus,
  category: TicketCategory | null,
  senderName: string,
  senderEmail: string,
  createdAt: string,
  subject: string,
  body: string,
];

const tech = "technical_question";
const general = "general_question";
const refund = "refund_request";

// Spread over Oct-Dec 2026, across all statuses and categories (some not yet
// categorized), with a few senders who wrote in more than once.
const rows: Row[] = [
  // --- Open ---
  ["open", tech, "Alice Johnson", "alice.johnson@example.com", "2026-12-28T08:42:00Z", "App crashes when uploading files over 50 MB", "Every time I upload a video larger than about 50 MB the app freezes and then closes. Smaller files work fine. I'm on the latest version on macOS."],
  ["open", refund, "Marcus Chen", "marcus.chen@example.net", "2026-12-28T07:15:00Z", "Charged twice for my December subscription", "My card statement shows two charges of $49.00 on December 1st. Please refund the duplicate."],
  ["open", null, "Priya Patel", "priya.patel@example.org", "2026-12-27T22:03:00Z", "Quick question", "Hi, is anyone there? I sent an email last week and haven't heard back."],
  ["open", tech, "James O'Brien", "james.obrien@example.com", "2026-12-27T18:30:00Z", "Password reset email never arrives", "I've requested a password reset five times today. Nothing in my inbox or spam folder."],
  ["open", general, "Sofia Rodriguez", "sofia.rodriguez@example.com", "2026-12-27T15:12:00Z", "How do I export my data to CSV?", "I need to export all of last quarter's projects to CSV for our finance team. Where is the export option?"],
  ["open", tech, "Daniel Kim", "daniel.kim@example.net", "2026-12-27T11:47:00Z", "Two-factor codes not arriving by SMS", "I turned on two-factor authentication, but the SMS code never arrives. My number is correct in my profile."],
  ["open", refund, "Emma Watson", "emma.watson@example.org", "2026-12-27T09:05:00Z", "Accidentally upgraded to the Business plan", "I clicked the wrong button and was upgraded to Business ($199/month). Could you switch me back to Starter and refund the difference?"],
  ["open", general, "Liam Thompson", "liam.thompson@example.com", "2026-12-26T20:18:00Z", "Can I add more people to my team?", "We hired three new people. How do I invite them to our workspace, and does it change our bill?"],
  ["open", tech, "Aisha Mohammed", "aisha.mohammed@example.com", "2026-11-20T16:40:00Z", "Search doesn't find documents added this week", "Documents I uploaded since Monday don't show up in search results, even when I search the exact file name."],
  ["open", tech, "Carlos Mendez", "carlos.mendez@example.net", "2026-12-26T13:22:00Z", "Login with Google shows redirect_uri_mismatch", "Signing in with Google fails with 'Error 400: redirect_uri_mismatch'. It worked fine until yesterday."],
  ["open", refund, "Rachel Green", "rachel.green@example.org", "2026-12-26T10:00:00Z", "Refund for unused annual plan", "I paid for a year in October but our company has closed. Can I get a refund for the remaining months?"],
  ["open", general, "Tom Baker", "tom.baker@example.com", "2026-12-25T19:35:00Z", "What's the difference between Pro and Business?", "Could you explain what Business includes that Pro doesn't? Mainly interested in user limits and support."],
  ["open", null, "Nina Kowalski", "nina.kowalski@example.com", "2026-12-25T12:10:00Z", "Re: my account", "Following up on my previous message about my account. Please let me know."],
  ["open", tech, "David Park", "david.park@example.net", "2026-12-24T17:55:00Z", "Mobile app stuck on loading screen", "Since the last update the iOS app shows the loading spinner forever. Reinstalling didn't help. iPhone 15, iOS 20.2."],
  ["open", general, "Laura Martinez", "laura.martinez@example.org", "2026-10-29T09:28:00Z", "How do I change my account email address?", "I've changed jobs and need to move my account to my new email address without losing my data."],
  ["open", refund, "Michael Brown", "michael.brown@example.com", "2026-12-23T21:14:00Z", "Still charged after cancelling", "I cancelled my subscription on November 20th and got a confirmation email, but I was charged again on December 1st."],
  ["open", tech, "Yuki Tanaka", "yuki.tanaka@example.com", "2026-12-23T14:02:00Z", "API returns 429 well below the rate limit", "We're getting 429 Too Many Requests at around 20 requests per minute. The docs say our plan allows 600."],
  ["open", general, "Hans Mueller", "hans.mueller@example.net", "2026-12-23T08:47:00Z", "Do you accept bank transfers?", "Our company can't pay by credit card. Is it possible to pay invoices by bank transfer?"],
  ["open", tech, "Fatima Zahra", "fatima.zahra@example.org", "2026-11-08T19:31:00Z", "Calendar sync duplicates every event", "After connecting Outlook, every event appears twice in my calendar. Disconnecting and reconnecting didn't fix it."],
  ["open", refund, "Oliver Smith", "oliver.smith@example.com", "2026-12-22T11:20:00Z", "Service outage cost us a day of sales", "Your outage on December 19th took our store offline for 7 hours. We'd like a credit for that day."],
  ["open", tech, "Grace Lee", "grace.lee@example.com", "2026-12-21T16:08:00Z", "Images in my reports appear blurry", "Charts look sharp on screen but come out blurry in the PDF export. Is there a higher resolution setting?"],
  ["open", general, "Ethan Wright", "ethan.wright@example.net", "2026-10-14T10:44:00Z", "Do you offer nonprofit discounts?", "We're a registered charity with 12 staff. Do you have special pricing for nonprofits?"],
  ["open", null, "Zoe Adams", "zoe.adams@example.org", "2026-12-20T23:59:00Z", "URGENT!!!", "Nothing works. Please call me as soon as possible."],
  ["open", tech, "Mateo Garcia", "mateo.garcia@example.com", "2026-12-20T13:37:00Z", "Webhook deliveries failing with timeout", "Our webhook endpoint responds in under a second, but your dashboard shows every delivery as timed out since Friday."],
  ["open", refund, "Chloe Dubois", "chloe.dubois@example.com", "2026-12-19T18:25:00Z", "Charged in USD instead of EUR", "My invoice was always in EUR, but this month I was charged in USD and my bank added conversion fees. Please refund the fees."],
  ["open", general, "Benjamin Clark", "benjamin.clark@example.net", "2026-12-19T09:50:00Z", "Where can I find the API documentation?", "I'm a developer looking to integrate with your product. Is there public API documentation?"],
  ["open", tech, "Isabella Rossi", "isabella.rossi@example.org", "2026-12-18T15:16:00Z", "Can't upload a profile picture", "When I try to upload a profile picture I get 'Something went wrong'. The image is a 2 MB JPEG."],
  ["open", tech, "Alice Johnson", "alice.johnson@example.com", "2026-12-18T08:03:00Z", "Dark mode resets after every login", "I turn on dark mode in settings, but it switches back to light mode the next time I sign in."],
  ["open", general, "Noah Wilson", "noah.wilson@example.com", "2026-12-17T20:41:00Z", "Is there a desktop app for Windows?", "I prefer desktop apps over the browser. Do you have one for Windows 11?"],
  ["open", refund, "Mia Anderson", "mia.anderson@example.net", "2026-10-23T12:29:00Z", "Refund for a duplicate account", "I accidentally created a second account and paid for both. Could you refund the second one?"],
  ["open", tech, "Lucas Silva", "lucas.silva@example.org", "2026-11-26T17:12:00Z", "Notifications arrive hours late", "Email notifications for new comments arrive 3 to 4 hours after the comment was posted."],
  ["open", null, "Amelia Taylor", "amelia.taylor@example.com", "2026-12-16T09:45:00Z", "(no subject)", "Hello, I would like some help with my order please."],
  ["open", general, "Henry Moore", "henry.moore@example.com", "2026-12-15T14:33:00Z", "Can I change my billing date?", "I get paid on the 15th. Is it possible to move my billing date from the 1st to the 16th?"],
  ["open", tech, "Ava Martin", "ava.martin@example.net", "2026-12-15T08:20:00Z", "Two-step login loop on Safari", "On Safari, after entering my code I'm sent back to the login page. Chrome works fine."],
  ["open", refund, "Marcus Chen", "marcus.chen@example.net", "2026-12-14T19:07:00Z", "Refund for November overcharge", "I was billed for 12 seats in November but we only had 8. Please refund the extra 4 seats."],
  ["open", tech, "Sebastian Novak", "sebastian.novak@example.org", "2026-11-13T10:58:00Z", "Excel import skips rows with accents", "When I import an .xlsx file, rows with names like 'José' or 'Zoë' are silently skipped."],
  ["open", general, "Harper Young", "harper.young@example.com", "2026-12-13T16:24:00Z", "How long do you keep deleted files?", "If I delete a file by mistake, how long do I have to restore it?"],
  ["open", tech, "Jack Hall", "jack.hall@example.com", "2026-12-13T07:39:00Z", "Session expires every 5 minutes", "I'm logged out every few minutes, even while actively working. This started after the weekend."],
  ["open", refund, "Lily Scott", "lily.scott@example.net", "2026-12-12T13:15:00Z", "Charged for a plan I never chose", "I signed up for the free trial and was charged $99 without choosing a plan. I'd like a refund."],
  ["open", tech, "Ryan King", "ryan.king@example.org", "2026-12-12T08:52:00Z", "Keyboard shortcuts don't work on Linux", "None of the documented keyboard shortcuts do anything in Firefox on Ubuntu 26.04."],
  ["open", general, "Ella Turner", "ella.turner@example.com", "2026-12-11T18:46:00Z", "Do you have a referral program?", "Several friends want to sign up. Do you offer anything for referrals?"],
  ["open", tech, "Daniel Kim", "daniel.kim@example.net", "2026-12-11T11:09:00Z", "Shared links say 'access denied'", "I share a document with 'anyone with the link', but people outside my team get 'access denied'."],
  ["open", null, "Victor Petrov", "victor.petrov@example.com", "2026-10-03T15:27:00Z", "Invoice", "Please send invoice."],
  ["open", tech, "Hannah Becker", "hannah.becker@example.org", "2026-12-10T09:14:00Z", "Copy and paste breaks table formatting", "Pasting a table from Google Sheets into a document puts everything in one column."],
  ["open", refund, "Samuel Okafor", "samuel.okafor@example.com", "2026-12-09T17:38:00Z", "Refund for a cancelled workshop seat", "I bought a seat for the December 12th workshop, which was cancelled. How do I get my money back?"],
  ["open", general, "Olivia Brooks", "olivia.brooks@example.net", "2026-11-02T10:01:00Z", "Is my data stored in the EU?", "For GDPR reasons we need to know where our data is stored. Do you have EU data centers?"],
  ["open", tech, "Arjun Mehta", "arjun.mehta@example.com", "2026-12-08T14:49:00Z", "Dashboard charts show the wrong time zone", "Our dashboard charts use UTC even though my profile is set to Asia/Kolkata."],
  ["open", tech, "Zara Hussain", "zara.hussain@example.org", "2026-12-08T08:26:00Z", "Bulk delete removes only the first item", "When I select 20 items and click Delete, only the first one is removed."],
  ["open", general, "Aisha Mohammed", "aisha.mohammed@example.com", "2026-12-07T19:53:00Z", "Can I pause my subscription?", "I'm going on parental leave for 3 months. Can I pause my subscription instead of cancelling?"],
  ["open", refund, "Peter Jensen", "peter.jensen@example.net", "2026-12-07T12:17:00Z", "Want my money back - the product doesn't do what was advertised", "Your website says the Pro plan includes offline mode, but it doesn't. I'd like a full refund."],

  // --- Resolved ---
  ["resolved", tech, "Grace Lee", "grace.lee@example.com", "2026-12-27T16:32:00Z", "Can't connect my Slack workspace", "Connecting Slack fails with 'invalid_team'. I'm an admin of the workspace."],
  ["resolved", refund, "Tom Baker", "tom.baker@example.com", "2026-12-24T09:44:00Z", "Double charge on November invoice", "I was charged twice for November. Please refund one of the charges."],
  ["resolved", general, "Sofia Rodriguez", "sofia.rodriguez@example.com", "2026-12-05T13:21:00Z", "How do I add my company logo to invoices?", "We'd like our logo to appear on invoices we send to clients. Is that possible?"],
  ["resolved", tech, "Benjamin Clark", "benjamin.clark@example.net", "2026-12-21T18:06:00Z", "API key stopped working after rotation", "I rotated my API key and now every request returns 401, even with the new key."],
  ["resolved", general, "Isabella Rossi", "isabella.rossi@example.org", "2026-12-19T10:38:00Z", "Where do I find my invoices?", "I need copies of my last three invoices for my accountant."],
  ["resolved", tech, "Noah Wilson", "noah.wilson@example.com", "2026-12-03T15:55:00Z", "Printing cuts off the right side of the page", "When I print a report, the last column is cut off. I'm using A4 paper."],
  ["resolved", refund, "Hannah Becker", "hannah.becker@example.org", "2026-12-02T11:13:00Z", "Refund for seats removed mid-month", "I removed 5 seats on November 15th. Shouldn't I get a prorated refund?"],
  ["resolved", tech, "Lucas Silva", "lucas.silva@example.org", "2026-12-01T17:47:00Z", "Two-factor app shows invalid code", "My authenticator app codes are always rejected. I've double-checked the time on my phone."],
  ["resolved", general, "Ella Turner", "ella.turner@example.com", "2026-11-30T09:30:00Z", "Can I transfer ownership of my workspace?", "I'm leaving the company and need to hand the workspace over to my colleague."],
  ["resolved", null, "Victor Petrov", "victor.petrov@example.com", "2026-12-16T14:08:00Z", "Hello", "Hi, I can't find the settings page. Where is it?"],
  ["resolved", tech, "Mateo Garcia", "mateo.garcia@example.com", "2026-11-28T19:22:00Z", "CSV export has garbled characters", "When I open the exported CSV in Excel, accented characters look like 'Ã©'."],
  ["resolved", refund, "Chloe Dubois", "chloe.dubois@example.com", "2026-11-27T12:40:00Z", "Refund after downgrading plan", "I downgraded from Business to Pro on day 2 of the billing period. Can I get the difference back?"],
  ["resolved", general, "Harper Young", "harper.young@example.com", "2026-12-10T08:15:00Z", "Is there a limit on file storage?", "How much storage does the Pro plan include, and what happens if we go over?"],
  ["resolved", tech, "Jack Hall", "jack.hall@example.com", "2026-12-13T16:51:00Z", "Can't invite users with a plus sign in their email", "Inviting 'jane+work@example.com' fails with 'invalid email'. Plus signs are valid in email addresses."],
  ["resolved", general, "Ava Martin", "ava.martin@example.net", "2026-11-24T10:27:00Z", "How do I set up single sign-on?", "We use Okta. Is SSO available on our plan, and where do I configure it?"],
  ["resolved", refund, "Oliver Smith", "oliver.smith@example.com", "2026-11-22T13:59:00Z", "Charged after the trial ended without warning", "I didn't get a reminder that my trial was ending and was charged $49. I'd like a refund."],
  ["resolved", tech, "Fatima Zahra", "fatima.zahra@example.org", "2026-11-21T09:03:00Z", "Uploaded PDFs show a blank preview", "PDFs upload successfully but the preview is completely white."],
  ["resolved", null, "Zoe Adams", "zoe.adams@example.org", "2026-11-19T21:36:00Z", "help", "I forgot which email I used to sign up. Can you look it up by my name?"],
  ["resolved", general, "Henry Moore", "henry.moore@example.com", "2026-11-18T15:12:00Z", "Do you have a status page?", "Is there a page where I can check whether your service is down?"],
  ["resolved", tech, "Ryan King", "ryan.king@example.org", "2026-11-17T08:48:00Z", "Zapier integration stopped triggering", "Our Zap that creates tasks from new form entries stopped firing on November 15th."],
  ["resolved", refund, "Lily Scott", "lily.scott@example.net", "2026-11-15T17:25:00Z", "Refund for an annual plan bought by mistake", "I meant to choose monthly billing but picked annual by mistake an hour ago."],
  ["resolved", general, "Olivia Brooks", "olivia.brooks@example.net", "2026-11-14T11:41:00Z", "Can guests comment without an account?", "We'd like clients to leave feedback on documents without signing up. Is that possible?"],
  ["resolved", tech, "Arjun Mehta", "arjun.mehta@example.com", "2026-11-12T14:17:00Z", "Reports page loads very slowly", "The Reports page takes over 30 seconds to load. We have about 2,000 projects."],
  ["resolved", tech, "Laura Martinez", "laura.martinez@example.org", "2026-11-11T09:54:00Z", "Email verification link has expired", "I clicked the verification link a day after signing up and it says it's expired. How do I get a new one?"],
  ["resolved", refund, "Samuel Okafor", "samuel.okafor@example.com", "2026-11-09T16:30:00Z", "Refund for extra storage add-on", "I bought 100 GB of extra storage but realized our plan already includes enough."],
  ["resolved", general, "Mia Anderson", "mia.anderson@example.net", "2026-11-07T10:06:00Z", "How do I delete my account?", "I'd like to delete my account and all my data permanently."],
  ["resolved", tech, "Sebastian Novak", "sebastian.novak@example.org", "2026-11-05T13:43:00Z", "Recurring tasks are created twice", "Every weekly recurring task shows up twice on Monday mornings."],
  ["resolved", general, "Ethan Wright", "ethan.wright@example.net", "2026-11-03T08:19:00Z", "Can I get a quote for 200 users?", "We're evaluating your product for our whole company. Could you send pricing for 200 users?"],
  ["resolved", null, "Amelia Taylor", "amelia.taylor@example.com", "2026-12-26T18:56:00Z", "Thanks!", "Just wanted to say thanks for fixing my issue so quickly last week."],
  ["resolved", tech, "Zara Hussain", "zara.hussain@example.org", "2026-10-30T12:32:00Z", "Browser extension can't sign in", "The Chrome extension keeps saying 'please sign in' even though I'm signed in on the website."],

  // --- Closed ---
  ["closed", refund, "Peter Jensen", "peter.jensen@example.net", "2026-10-28T15:09:00Z", "Refund request for October", "Please refund my October payment. I didn't use the product at all this month."],
  ["closed", tech, "Alice Johnson", "alice.johnson@example.com", "2026-10-27T09:45:00Z", "Font looks too small on 4K monitor", "Everything in the app is tiny on my 4K monitor. Is there a zoom or scaling setting?"],
  ["closed", general, "Marcus Chen", "marcus.chen@example.net", "2026-10-25T14:21:00Z", "Do you offer training sessions?", "Our team would benefit from a live training session. Is that something you offer?"],
  ["closed", null, "Priya Patel", "priya.patel@example.org", "2026-12-22T11:58:00Z", "Test", "Test message, please ignore."],
  ["closed", tech, "Carlos Mendez", "carlos.mendez@example.net", "2026-10-22T17:34:00Z", "Can't log in after changing my password", "I changed my password and now neither the old nor the new one works."],
  ["closed", refund, "Emma Watson", "emma.watson@example.org", "2026-10-21T10:10:00Z", "Charged for 13 months on an annual plan", "My annual plan renewed a month early. I'd like a refund for the extra month."],
  ["closed", general, "Liam Thompson", "liam.thompson@example.com", "2026-10-19T13:47:00Z", "What happens to my data if I cancel?", "If I cancel, how long do you keep my data, and can I download it first?"],
  ["closed", tech, "David Park", "david.park@example.net", "2026-10-18T08:23:00Z", "Android app crashes on startup", "The Android app crashes immediately after opening on my Pixel 9."],
  ["closed", refund, "Nina Kowalski", "nina.kowalski@example.com", "2026-10-16T16:59:00Z", "Refund for a duplicate purchase", "I purchased the same add-on twice by mistake."],
  ["closed", general, "Yuki Tanaka", "yuki.tanaka@example.com", "2026-11-27T11:35:00Z", "Do you support Japanese language?", "Is the interface available in Japanese?"],
  ["closed", tech, "Hans Mueller", "hans.mueller@example.net", "2026-10-13T09:12:00Z", "Two-factor locked me out after a phone change", "I got a new phone and lost access to my authenticator app. How do I get back in?"],
  ["closed", null, "Rachel Green", "rachel.green@example.org", "2026-10-12T18:48:00Z", "Fwd: invoice #4821", "Forwarding this invoice. Can you confirm it's been paid?"],
  ["closed", refund, "Michael Brown", "michael.brown@example.com", "2026-10-10T12:24:00Z", "Refund for tax charged in error", "We're VAT-registered in Ireland but were charged VAT anyway. Please refund the VAT amount."],
  ["closed", tech, "Grace Lee", "grace.lee@example.com", "2026-10-09T15:01:00Z", "Auto-save not working in drafts", "I lost an hour of work because my draft didn't auto-save."],
  ["closed", general, "Tom Baker", "tom.baker@example.com", "2026-12-17T10:37:00Z", "Are there student discounts?", "I'm a university student. Do you have student pricing?"],
  ["closed", tech, "Daniel Kim", "daniel.kim@example.net", "2026-10-07T14:13:00Z", "Error 500 when saving settings", "Saving any change on the settings page shows 'Internal Server Error'."],
  ["closed", refund, "Aisha Mohammed", "aisha.mohammed@example.com", "2026-12-09T08:50:00Z", "Refund for unused seats", "We had 10 seats but only used 6 last month. Can we get credit for the unused 4?"],
  ["closed", general, "Fatima Zahra", "fatima.zahra@example.org", "2026-10-04T17:26:00Z", "Can I use the product offline?", "I travel a lot. Does the app work without an internet connection?"],
  ["closed", tech, "Benjamin Clark", "benjamin.clark@example.net", "2026-10-02T12:02:00Z", "Drag and drop doesn't work in Firefox", "I can't drag files into the upload area in Firefox. It works in Chrome."],
  ["closed", refund, "Ava Martin", "ava.martin@example.net", "2026-10-01T09:39:00Z", "Cancel and refund my September payment", "I meant to cancel before September renewed. Please cancel and refund."],
];

// When a resolved or closed ticket was dealt with: 3 to 38 hours after it
// came in, the way an agent would get to it, so the dashboard's average
// resolution time looks real. Varies with the hour the ticket arrived.
// Open tickets keep the time of seeding.
function seededUpdatedAt(status: TicketStatus, createdAt: Date) {
  if (status !== "resolved" && status !== "closed") return undefined;
  const hours = 3 + (createdAt.getUTCHours() % 6) * 7;
  return new Date(createdAt.getTime() + hours * 60 * 60 * 1000);
}

async function main() {
  await prisma.ticket.deleteMany();

  const { count } = await prisma.ticket.createMany({
    data: rows.map(
      ([status, category, senderName, senderEmail, createdAt, subject, body]) => ({
        status,
        // Given here, the trigger keeps it rather than using the seeding time.
        resolvedAt: status === "resolved" ? seededUpdatedAt(status, new Date(createdAt)) : null,
        category,
        senderName,
        senderEmail,
        createdAt: new Date(createdAt),
        updatedAt: seededUpdatedAt(status, new Date(createdAt)),
        subject,
        body,
      }),
    ),
  });

  console.log(`Seeded ${count} tickets.`);

  await seedReplies(prisma);
  await seedResolutions(prisma);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
