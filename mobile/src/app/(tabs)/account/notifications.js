import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { useAppData } from "../../../lib/app-data-context.js";
import { getReminderHour, setReminderHour, syncTaskNotifications } from "../../../lib/notifications.js";
import { DEFAULT_REMINDER_HOUR } from "../../../lib/reminder-time.js";
import NotificationsSettingsScreen from "../../../screens/NotificationsSettingsScreen.js";

export default function NotificationsSettings() {
  const router = useRouter();
  const { tasks } = useAppData();

  // What time of day task reminders go off (kept on this phone, see
  // notifications.js). Changing it reschedules every pending reminder.
  const [reminderHour, setReminderHourState] = useState(DEFAULT_REMINDER_HOUR);
  useEffect(() => {
    let cancelled = false;
    getReminderHour().then((hour) => {
      if (!cancelled) setReminderHourState(hour);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleChangeReminderHour(hour) {
    setReminderHourState(hour);
    try {
      await setReminderHour(hour);
      await syncTaskNotifications(tasks);
    } catch (err) {
      console.error("Failed to update the reminder time:", err);
    }
  }

  return (
    <NotificationsSettingsScreen
      onBack={() => router.back()}
      reminderHour={reminderHour}
      onChangeReminderHour={handleChangeReminderHour}
    />
  );
}
