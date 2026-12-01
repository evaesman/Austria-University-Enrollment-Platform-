import { sendDueReminders, syncReminders } from "./reminders";
import { notifyRulesReview } from "./rules-review";
import { runRetention } from "./retention";

/** Jobs run by `/api/cron/[job]`. Schedules: reminders every 15 minutes, the others daily. */
export const JOBS = {
  reminders: async () => ({ sync: await syncReminders(), send: await sendDueReminders() }),
  "rules-review": () => notifyRulesReview(),
  retention: () => runRetention(),
} as const;

export type JobName = keyof typeof JOBS;
export const isJob = (name: string): name is JobName => Object.hasOwn(JOBS, name);
