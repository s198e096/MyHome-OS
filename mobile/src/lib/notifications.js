import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { planReminders, validReminderHour, DEFAULT_REMINDER_HOUR } from "./reminder-time.js";

// Local-only (no push server): reminder notifications per open task, fired
// on-device - a heads-up a week ahead and another on the due date, at the hour
// the user chose (see reminder-time.js).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const CHANNEL_ID = "task-reminders";
const NOTIFICATION_TYPE = "task-due";
const REMINDER_HOUR_KEY = "task_reminder_hour";

// The hour of day reminders go off. Kept on this phone (not the account),
// since the reminders themselves are scheduled on this phone only.
export async function getReminderHour() {
  try {
    return validReminderHour(await AsyncStorage.getItem(REMINDER_HOUR_KEY));
  } catch {
    return DEFAULT_REMINDER_HOUR;
  }
}

export async function setReminderHour(hour) {
  await AsyncStorage.setItem(REMINDER_HOUR_KEY, String(validReminderHour(hour)));
}

let channelReady = false;

async function ensureChannel() {
  if (channelReady) return;
  channelReady = true;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Task reminders",
      // eslint-disable-next-line import/namespace -- re-exported via `export *`, which this rule's resolver doesn't see
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
}

// Shows the OS notification-permission prompt. Called once, deliberately,
// as soon as the onboarding Welcome screen appears (see permissions.js) —
// never as a side effect of syncing, so it doesn't surprise the user mid-task.
export async function requestNotificationPermission() {
  await ensureChannel();
  await Notifications.requestPermissionsAsync();
}

// Whether the user has allowed notifications for this app. When they've said
// no (or iOS has it denied for this app), scheduling throws for every task, so
// the sync below checks first and simply does nothing instead.
async function notificationsAllowed() {
  const permissions = await Notifications.getPermissionsAsync();
  return !!permissions.granted;
}

async function cancelOurs() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const ours = scheduled.filter((n) => n.content.data?.type === NOTIFICATION_TYPE);
  await Promise.all(ours.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

async function runSync(tasks) {
  await ensureChannel();
  await cancelOurs();
  // Permission denied: nothing can be scheduled. Any reminders left over from
  // when it was allowed were just cleared above, so none fire unexpectedly.
  if (!(await notificationsAllowed())) return;

  const hour = await getReminderHour();
  for (const r of planReminders(tasks, hour)) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: r.title,
        body: r.body,
        data: { type: NOTIFICATION_TYPE, kind: r.kind, taskId: r.taskId },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.at,
        channelId: CHANNEL_ID,
      },
    });
  }
}

// Syncs run one at a time: a task change and a reminder-time change can land
// together, and two overlapping syncs would each cancel and then schedule, so
// some reminders would end up scheduled twice. The chain is neutralized on
// each link so one failed sync doesn't break the later ones.
let syncChain = Promise.resolve();

// Keeps the device's scheduled reminders in sync with the current open-tasks
// list: cancels every one of ours, then reschedules fresh (a heads-up a week
// ahead and a due-day reminder per open task, see planReminders). Reconciling
// from scratch (rather than tracking an id per task) is simpler and
// self-healing — no stale notification can survive a task being edited,
// completed, or deleted, and it needs no server-side state.
export function syncTaskNotifications(tasks) {
  const turn = syncChain.then(() => runSync(tasks));
  syncChain = turn.catch(() => {});
  return turn;
}

export function clearTaskNotifications() {
  const turn = syncChain.then(cancelOurs);
  syncChain = turn.catch(() => {});
  return turn;
}
