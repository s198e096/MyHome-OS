import { useState } from "react";
import { Modal, View, Text, Pressable, ActivityIndicator } from "react-native";
import { TriangleAlert, Check } from "lucide-react-native";
import { STATUS_COLOR } from "../lib/constants.js";

// Singular / plural name for each kind of document a system can have, in the
// order they're listed.
const DOC_NOUNS = [
  ["Warranty", "warranty", "warranties"],
  ["Receipt", "receipt", "receipts"],
  ["Manual", "manual", "manuals"],
  ["Invoice", "invoice", "invoices"],
  ["Maintenance Invoice", "maintenance invoice", "maintenance invoices"],
  ["Label", "label photo", "label photos"],
];

// "1 warranty, 2 receipts and 1 manual" - what's about to be affected, spelled
// out so the user can see exactly which documents the choice is about.
export function summarizeDocuments(documents) {
  const known = DOC_NOUNS.map(([type, one, many]) => {
    const n = documents.filter((d) => d.type === type).length;
    return n > 0 ? `${n} ${n === 1 ? one : many}` : null;
  }).filter(Boolean);
  const otherCount = documents.filter((d) => !DOC_NOUNS.some(([type]) => type === d.type)).length;
  if (otherCount > 0) known.push(`${otherCount} other ${otherCount === 1 ? "document" : "documents"}`);
  if (known.length <= 1) return known[0] || "";
  return `${known.slice(0, -1).join(", ")} and ${known[known.length - 1]}`;
}

// "Delete system", plus whichever of its tasks and documents are going too.
export function deleteButtonLabel({ deleteTasks, deleteDocuments }) {
  if (deleteTasks && deleteDocuments) return "Delete system, its tasks and documents";
  if (deleteTasks) return "Delete system and its tasks";
  if (deleteDocuments) return "Delete system and its documents";
  return "Delete system";
}

function CheckRow({ checked, onPress, disabled, title, detail }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      className="flex-row items-start gap-3 rounded-lg px-3 py-2.5 mb-2 active:opacity-60"
      style={{ borderWidth: 1, borderColor: checked ? "#F0C9C9" : "#E0E8D3", backgroundColor: checked ? "#FDF4F4" : "white", opacity: disabled ? 0.5 : undefined }}
    >
      <View
        className="items-center justify-center rounded"
        style={{
          width: 20,
          height: 20,
          marginTop: 1,
          borderWidth: 1.5,
          borderColor: checked ? STATUS_COLOR.red : "#B8B4A8",
          backgroundColor: checked ? STATUS_COLOR.red : "white",
        }}
      >
        {checked && <Check size={13} color="white" strokeWidth={3} />}
      </View>
      <View className="flex-1 min-w-0">
        <Text className="text-[13.5px] font-semibold text-stone-800">{title}</Text>
        <Text className="text-[11.5px] text-stone-500 mt-0.5">{detail}</Text>
      </View>
    </Pressable>
  );
}

// Shown when a system that still has documents or open tasks is deleted.
// Deleting a system never silently decides what happens to its manuals,
// receipts and warranty papers, or to the tasks scheduled for it: the user
// picks whether each goes with it or stays behind (documents in Docs, tasks in
// Tasks, both under General). Open tasks start ticked - a task for a system
// that no longer exists is rarely wanted - and documents start unticked, since
// receipts and warranty papers can still matter without the system.
// `onChoose({ deleteDocuments, deleteTasks })` does the delete; if it throws,
// nothing was removed and the dialog says so and stays open.
// Mounted fresh each time it opens (so the choices start at their defaults).
export default function DeleteSystemModal({ visible, name, documents, tasks = [], onChoose, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleteTasks, setDeleteTasks] = useState(true);
  const [deleteDocuments, setDeleteDocuments] = useState(false);

  const docCount = documents.length;
  const taskCount = tasks.length;
  const hasDocs = docCount > 0;
  const hasTasks = taskCount > 0;
  const has = [
    hasDocs && `${docCount} ${docCount === 1 ? "document" : "documents"} (${summarizeDocuments(documents)})`,
    hasTasks && `${taskCount} open ${taskCount === 1 ? "task" : "tasks"}`,
  ].filter(Boolean);

  async function choose() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await onChoose({ deleteDocuments: hasDocs && deleteDocuments, deleteTasks: hasTasks && deleteTasks });
      // Success leaves this screen (the system is gone), so nothing to reset.
    } catch {
      setError("Couldn't delete. Nothing was removed - try again.");
      setBusy(false);
    }
  }

  function close() {
    if (busy) return;
    setError("");
    onClose();
  }

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={close}>
      <Pressable
        onPress={close}
        style={{ flex: 1, backgroundColor: "rgba(22,36,15,0.35)", alignItems: "center", justifyContent: "center", padding: 24 }}
      >
        {/* An inner Pressable so taps on the card don't fall through to the backdrop. */}
        <Pressable onPress={() => {}} style={{ width: "100%", maxWidth: 380 }}>
          <View className="rounded-2xl bg-white p-4" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
            <View className="flex-row items-center gap-2 mb-1.5">
              <TriangleAlert size={18} color={STATUS_COLOR.red} />
              <Text className="text-[15px] font-semibold text-stone-900 flex-1" numberOfLines={2}>Delete {name}?</Text>
            </View>
            <Text className="text-[13px] text-stone-700 mb-3" style={{ lineHeight: 18 }}>
              This system has {has.join(" and ")}. Tick anything that should be deleted along with it:
            </Text>

            {hasTasks && (
              <CheckRow
                checked={deleteTasks}
                onPress={() => setDeleteTasks((v) => !v)}
                disabled={busy}
                title={`Also delete its ${taskCount === 1 ? "open task" : `${taskCount} open tasks`}`}
                detail={deleteTasks ? "Removed for good, from Tasks and the calendar." : "Stays in Tasks and the calendar, under General."}
              />
            )}
            {hasDocs && (
              <CheckRow
                checked={deleteDocuments}
                onPress={() => setDeleteDocuments((v) => !v)}
                disabled={busy}
                title={`Also delete its ${docCount === 1 ? "document" : `${docCount} documents`}`}
                detail={deleteDocuments ? "Deleted for good, including the uploaded files." : "Stays in Documents, under General."}
              />
            )}

            <Text className="text-[12px] text-stone-500 mt-1 mb-3.5" style={{ lineHeight: 17 }}>
              Its warranty dates are removed with it either way. Completed tasks and expenses stay, but are no longer tied to a system.
            </Text>

            <Pressable
              onPress={choose}
              disabled={busy}
              className="w-full rounded-lg px-3 py-2.5 mb-1 active:opacity-60"
              style={{ backgroundColor: STATUS_COLOR.red, opacity: busy ? 0.5 : undefined }}
            >
              <Text className="text-[13.5px] font-semibold text-white text-center">
                {deleteButtonLabel({ deleteTasks: hasTasks && deleteTasks, deleteDocuments: hasDocs && deleteDocuments })}
              </Text>
            </Pressable>

            {!!error && <Text className="text-[12px] mt-1 mb-1 text-center" style={{ color: STATUS_COLOR.red }}>{error}</Text>}

            <Pressable onPress={close} disabled={busy} className="w-full py-2 items-center flex-row justify-center gap-2 mt-1 active:opacity-60">
              {busy && <ActivityIndicator size="small" color="#78716c" />}
              <Text className="text-[13px] text-stone-500">{busy ? "Deleting..." : "Cancel"}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
