import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { openStripePage } from "../../../lib/stripe-browser.js";
import { useAppData } from "../../../lib/app-data-context.js";
import { useSession } from "../../../lib/auth-context.js";
import { getReminderHour, setReminderHour, syncTaskNotifications } from "../../../lib/notifications.js";
import { DEFAULT_REMINDER_HOUR } from "../../../lib/reminder-time.js";
import { useTutorial } from "../../../lib/tutorial-context.js";
import { REPORT_CATALOG } from "../../../lib/reports/catalog.js";
import { createReportPdf, shareReportPdf } from "../../../lib/reports/generate.js";
import AnimatedTabScreen from "../../../components/AnimatedTabScreen.js";
import AccountScreen from "../../../screens/AccountScreen.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function Account() {
  const router = useRouter();
  const {
    profile, systems, tasks, expenses, documents, warranties, furniture,
    activeReportPurchase, buyReport, refreshReportPurchases, saveProfile,
  } = useAppData();
  const { signOut } = useSession();
  const tutorial = useTutorial();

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

  // Per-report screen state: { busy, status, error, notice, paymentPending }
  // (`error` is something that went wrong, shown in red; `notice` is neutral.)
  const [ui, setUi] = useState({});
  const patch = (type, next) => setUi((u) => ({ ...u, [type]: { ...u[type], ...next } }));

  const reports = REPORT_CATALOG.map((r) => ({ ...r, purchase: activeReportPurchase(r.type), ...ui[r.type] }));

  // The webhook records a purchase a moment after Stripe confirms payment, so
  // look for it a few times before telling the user it hasn't arrived.
  async function waitForPurchase(type, attempts = 8) {
    for (let attempt = 0; attempt < attempts; attempt++) {
      const list = await refreshReportPurchases();
      if (list.some((p) => p.reportType === type && new Date(p.expiresAt).getTime() > Date.now())) return true;
      if (attempt < attempts - 1) await sleep(1500);
    }
    return false;
  }

  async function handleBuy(type) {
    patch(type, { busy: true, status: "Opening checkout…", error: "", notice: "", paymentPending: false });
    try {
      const url = await buyReport(type);
      // Resolves when the checkout page closes: "success" or "cancel" when
      // Stripe sent the browser back to the app, or null when the person just
      // closed it (paid or not - the app can't tell).
      const outcome = await openStripePage(url);
      if (outcome === "cancel") {
        patch(type, { notice: "Payment not completed.", paymentPending: false });
        return;
      }
      if (outcome === "success") {
        // Paid: the webhook records the purchase a moment later, so wait for it.
        patch(type, { status: "Confirming your payment…" });
        const paid = await waitForPurchase(type);
        patch(
          type,
          paid
            ? { notice: "", paymentPending: false }
            : { notice: "Your payment went through, but the report isn't unlocked yet. It can take a minute.", paymentPending: true }
        );
        return;
      }
      // Closed without being sent back: look briefly, and don't claim to be
      // confirming a payment that may never have happened.
      patch(type, { status: "Checking…" });
      const paid = await waitForPurchase(type, 2);
      patch(
        type,
        paid
          ? { notice: "", paymentPending: false }
          : { notice: "Payment not completed. If you did pay, it can take a minute to show up.", paymentPending: true }
      );
    } catch (err) {
      // Surfaces the server's actual reason (e.g. "This report isn't
      // available for purchase yet") instead of a one-size-fits-all
      // message that hides what's actually wrong.
      patch(type, { error: err?.message || "Couldn't start checkout. Try again." });
    } finally {
      patch(type, { busy: false, status: "" });
    }
  }

  async function handleRecheck(type) {
    patch(type, { busy: true, status: "Checking…", error: "", notice: "" });
    try {
      const paid = await waitForPurchase(type);
      patch(type, paid ? { paymentPending: false } : { notice: "Still nothing yet. Give it a minute and try again.", paymentPending: true });
    } catch {
      patch(type, { error: "Couldn't check. Try again." });
    } finally {
      patch(type, { busy: false, status: "" });
    }
  }

  async function handleGenerate(type) {
    patch(type, { busy: true, status: "Preparing…", error: "" });
    try {
      const uri = await createReportPdf(
        type,
        { profile, systems, tasks, expenses, documents, warranties, furniture },
        (status) => patch(type, { status })
      );
      await shareReportPdf(uri, type);
    } catch (err) {
      patch(type, { error: err?.message?.startsWith("Reports are created") ? err.message : "Couldn't create the report. Try again." });
    } finally {
      patch(type, { busy: false, status: "" });
    }
  }

  return (
    <AnimatedTabScreen tabKey="account">
      <AccountScreen
        profile={profile}
        reports={reports}
        onBuyReport={handleBuy}
        onGenerateReport={handleGenerate}
        onRecheckReport={handleRecheck}
        onEdit={() => router.push("/account/edit")}
        onManagePlan={() => router.push("/account/plan")}
        onSignOut={signOut}
        onDeleteAccount={() => router.push("/account/delete")}
        onChangeAvatar={(type) => saveProfile({ avatarType: type })}
        reminderHour={reminderHour}
        onChangeReminderHour={handleChangeReminderHour}
        tutorial={tutorial?.step === 4 ? tutorial : null}
      />
    </AnimatedTabScreen>
  );
}
