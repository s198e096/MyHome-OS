import { useState } from "react";
import LeaveWithoutSavingModal from "../components/LeaveWithoutSavingModal.js";

// Makes leaving a form ask "Continue without saving?" while it has unsaved
// changes. `changed` says whether it does (see lib/form-changes.js).
//
//   const { guard, dialog } = useLeaveGuard(changed);
//   <BackButton onPress={guard(onBack)} />
//   ...
//   {dialog}
//
// `guard(leave)` gives back a press handler: with nothing changed it just runs
// `leave`; otherwise it opens the dialog, and `leave` only runs on Yes. Saving
// and deleting leave through their own paths, so they never ask.
export function useLeaveGuard(changed) {
  const [pendingLeave, setPendingLeave] = useState(null);

  function guard(leave) {
    return () => {
      if (changed) setPendingLeave(() => leave);
      else leave();
    };
  }

  const dialog = (
    <LeaveWithoutSavingModal
      visible={!!pendingLeave}
      onNo={() => setPendingLeave(null)}
      onYes={() => {
        const leave = pendingLeave;
        setPendingLeave(null);
        leave?.();
      }}
    />
  );

  return { guard, dialog };
}
