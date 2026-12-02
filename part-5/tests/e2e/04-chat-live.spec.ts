import { test, expect } from "@playwright/test";
import { signIn } from "./helpers";

// e2e 4: the student opens "Chat with agent" and sends a message; the agent replies from the inbox;
// the student sees it live (no reload) and the unread badge clears.

const IVAN = "ivan.ru.bachelor@demo.local";
const ANNA = "agent.anna@demo.local";
const LIVE = { timeout: 2_500 }; // acceptance: within 2 seconds (plus a little test overhead)

test("chat: student ↔ agent live, unread badges", async ({ browser }) => {
  test.setTimeout(120_000);
  const studentCtx = await browser.newContext();
  const agentCtx = await browser.newContext();
  const student = await studentCtx.newPage();
  const agent = await agentCtx.newPage();

  await signIn(student, IVAN, "en");
  await student.goto("/en/app/chat");
  await expect(student.getByTestId("mode-label")).toHaveAttribute("data-mode", "HUMAN");
  await expect(student.getByTestId("mode-label")).toContainText("Anna Weber");
  await expect(student.getByTestId("chat-header")).toContainText("Anna Weber");

  await signIn(agent, ANNA, "en");
  await agent.goto("/en/office/chat");

  // 1. The student writes (Enter sends).
  const question = `Hello Anna, do I need a translation of my certificate? #${Date.now()}`;
  await student.getByTestId("chat-input").fill(question);
  await student.getByTestId("chat-input").press("Enter");
  await expect(student.getByTestId("chat-message").filter({ hasText: question })).toBeVisible();
  await expect(student.getByTestId("read-receipt")).toHaveAttribute("data-state", "sent");

  // 2. The agent's inbox and sidebar badge update without a reload.
  const row = agent.getByTestId("inbox-row").filter({ hasText: "Ivan Petrov" });
  await expect(row.getByTestId("inbox-unread")).toBeVisible({ timeout: 5_000 });
  await expect(agent.getByTestId("nav-chat")).toContainText("1", LIVE);
  await row.click();
  await expect(agent).toHaveURL(/tab=chat/);
  await expect(agent.getByTestId("chat-message").filter({ hasText: question })).toBeVisible();
  // Opening the conversation marks it read: the student sees the receipt flip live.
  await expect(student.getByTestId("read-receipt")).toHaveAttribute("data-state", "read", { timeout: 5_000 });
  await expect(agent.getByTestId("nav-chat")).not.toContainText(/\d/, { timeout: 5_000 });

  // 3. Agent replies while the student is on the chat page: it appears live.
  const reply1 = `Yes: a certified German or English translation. #${Date.now()}`;
  await agent.getByTestId("chat-input").fill(reply1);
  await agent.getByTestId("chat-send").click();
  await expect(agent.getByTestId("chat-message").filter({ hasText: reply1 })).toBeVisible();
  await expect(student.getByTestId("chat-message").filter({ hasText: reply1 })).toBeVisible(LIVE);

  // 4. The student moves to the dashboard; the next reply raises the badge live (sidebar + dashboard card).
  await student.getByTestId("nav-dashboard").click();
  await expect(student.getByTestId("dashboard-chat-card")).toBeVisible();
  await expect(student.getByTestId("nav-chat")).not.toContainText(/\d/);
  const reply2 = `Upload it to your documents when ready. #${Date.now()}`;
  await agent.getByTestId("chat-input").fill(reply2);
  await agent.getByTestId("chat-input").press("Enter");
  await expect(student.getByTestId("nav-chat")).toContainText("1", LIVE);
  await expect(student.getByTestId("live-count-chat")).toHaveText("1", LIVE);

  // 5. Opening the chat shows the reply and clears the badge.
  await student.getByTestId("nav-chat").click();
  await expect(student.getByTestId("chat-message").filter({ hasText: reply2 })).toBeVisible();
  await expect(student.getByTestId("nav-chat")).not.toContainText(/\d/, { timeout: 5_000 });

  await studentCtx.close();
  await agentCtx.close();
});
