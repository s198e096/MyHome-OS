import { useState, useEffect, useRef } from "react";
import { ChevronLeft } from "lucide-react";
import { PRIMARY, STATUS_COLOR, STATUS_BG, ROOMS, defaultExpectedLifeYears } from "../lib/constants.js";
import { systemFields } from "../lib/system-fields.js";
import { newSystemProblem } from "../lib/system-info.js";
import { formSnapshot, formChanged } from "../lib/form-changes.js";
import { useLeaveGuard } from "../lib/use-leave-guard.jsx";
import ItemFields from "../components/ItemFields.jsx";
import SystemTypePicker from "../components/SystemTypePicker.jsx";
import DeleteSystemModal from "../components/DeleteSystemModal.jsx";

const KIND_NOUNS = { task: "task", expense: "expense", system: "system", doc: "document", furniture: "furniture item" };

export default function ItemFormScreen({
  kind, item, hint, systems, onBack,
  onAddTask, onUpdateTask, onDeleteTask,
  onAddExpense, onUpdateExpense, onDeleteExpense,
  onAddDocument, onUpdateDocument, onDeleteDocument,
  onAddSystem, onUpdateSystem, onDeleteSystem, onAttachManual,
  linkedTasks = [], linkedDocuments = [],
  warranties = [], onAddWarranty, onDeleteWarranty,
  // Set only when adding a system via "Upgrade a system" and replacing one
  // already tracked - its category/location carry over (a like-for-like
  // swap), so the type-picker gate is skipped, same as editing.
  replacesSystem = null,
  onAddFurniture, onUpdateFurniture, onDeleteFurniture,
}) {
  const isEdit = !!item;

  // A brand-new system picks its type first (see SystemTypePicker) so the
  // rest of the form only asks for what actually applies to that type.
  // Editing an existing system (or upgrading one - see replacesSystem above)
  // already has a category, so it skips straight to the form.
  const [categoryChosen, setCategoryChosen] = useState(isEdit || kind !== "system" || !!replacesSystem);

  const [title, setTitle] = useState(
    kind === "expense" ? item?.note || "" : kind === "furniture" ? item?.name || "" : item?.title || item?.label || ""
  );
  const [dueDate, setDueDate] = useState(item?.dueDate || "2026-10-01");
  const [amount, setAmount] = useState(
    kind === "furniture"
      ? item?.value != null ? String(item.value) : ""
      : item?.amount != null ? String(item.amount) : ""
  );
  const [category, setCategory] = useState(
    kind === "furniture" ? item?.room || ROOMS[0] : item?.category || "Maintenance"
  );
  const [systemId, setSystemId] = useState(item ? item.systemId || "" : systems[0]?.id || "");
  const [docType, setDocType] = useState(item?.type || "Receipt");
  const [photoUrl, setPhotoUrl] = useState(item?.photoUrl || "");
  // Systems get their own photo state (an array - some types allow several
  // label photos to help the AI scan, see ItemFields); only the first is
  // persisted as the system's own photo_url, same as before.
  const [sysPhotoUrls, setSysPhotoUrls] = useState(item?.photoUrl ? [item.photoUrl] : []);

  const [sysBrand, setSysBrand] = useState(item?.brand || "");
  const [sysModel, setSysModel] = useState(item?.model || "");
  const [sysSerial, setSysSerial] = useState(item?.serial || "");
  const [sysCategory, setSysCategory] = useState(item?.category || replacesSystem?.category || "");
  const [sysSystemType, setSysSystemType] = useState(item?.systemType || "");
  const [sysCondition, setSysCondition] = useState(item?.condition || "");
  const [sysSize, setSysSize] = useState(item?.size || "");
  const [sysLocation, setSysLocation] = useState(item?.location || replacesSystem?.location || "");
  const [sysPurchaseDate, setSysPurchaseDate] = useState(item?.purchaseDate || "2026-01-01");
  const [sysPurchasePrice, setSysPurchasePrice] = useState(item?.purchasePrice != null ? String(item.purchasePrice) : "");
  const [sysLifeYears, setSysLifeYears] = useState(() => {
    if (item?.expectedLifeYears != null) return String(item.expectedLifeYears);
    if (replacesSystem) {
      const life = defaultExpectedLifeYears(replacesSystem.category, null);
      if (life != null) return String(life);
    }
    return "";
  });
  const [sysReplacementCost, setSysReplacementCost] = useState(item?.replacementCost != null ? String(item.replacementCost) : "");
  const [sysWarranty, setSysWarranty] = useState(item?.warrantyExpiration || "");
  const [sysWarrantyRegistered, setSysWarrantyRegistered] = useState(item?.warrantyRegistered || false);
  const [warrantyList, setWarrantyList] = useState(
    () => warranties.map((w) => ({ type: w.type, expirationDate: w.expirationDate, estimated: w.estimated }))
  );
  const [sysFilterSize, setSysFilterSize] = useState(item?.filterSize || "");
  const [sysManualUrl, setSysManualUrl] = useState("");

  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Whether leaving right now would throw away unsaved changes - compared
  // against a snapshot taken the moment the real form appears (not before:
  // picking a system's type pre-fills a couple of fields, which shouldn't by
  // itself count as a change - see form-changes.js).
  const currentValues = {
    title, dueDate, amount, category, systemId, docType, photoUrl, sysPhotoUrls,
    sysBrand, sysModel, sysSerial, sysCategory, sysSystemType, sysCondition, sysSize, sysLocation,
    sysPurchaseDate, sysPurchasePrice, sysLifeYears, sysReplacementCost, sysWarranty, sysWarrantyRegistered, warrantyList, sysFilterSize,
  };
  const openedSnapshotRef = useRef(null);
  useEffect(() => {
    if (categoryChosen) openedSnapshotRef.current = formSnapshot(currentValues);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryChosen]);
  const changed = openedSnapshotRef.current !== null && formChanged(openedSnapshotRef.current, formSnapshot(currentValues));
  const { guard, dialog } = useLeaveGuard(changed);

  const titles = {
    task: isEdit ? "Edit task" : "Add task",
    expense: isEdit ? "Edit expense" : "Add expense",
    system: isEdit ? "Edit system" : "Add system",
    doc: isEdit ? "Edit document" : "Add document",
    furniture: isEdit ? "Edit furniture" : "Add furniture",
  };
  const backLabels = {
    task: "Tasks",
    expense: "Costs",
    doc: "Docs",
    system: isEdit ? `${item.brand} ${item.model}` : "Systems",
    furniture: "Furniture",
  };

  // Fired by SystemTypePicker once a real category is chosen. `extra.brand`
  // pre-fills Brand for an appliance name picked from its own sub-list.
  function handlePickCategory(pickedCategory, extra) {
    setSysCategory(pickedCategory);
    if (extra?.brand) setSysBrand(extra.brand);
    const life = defaultExpectedLifeYears(pickedCategory, extra?.brand);
    if (life != null) setSysLifeYears(String(life));
    setCategoryChosen(true);
  }

  async function handleSubmit() {
    const finalSystemId = systemId || null;
    setError("");
    try {
      if (kind === "task") {
        if (!title.trim()) return setError("Enter a task name.");
        if (isEdit) await onUpdateTask(item.id, { title: title.trim(), dueDate, systemId: finalSystemId });
        else await onAddTask(title.trim(), dueDate, finalSystemId);
      } else if (kind === "expense") {
        const num = parseFloat(amount);
        if (!amount || isNaN(num) || num <= 0) return setError("Enter an amount.");
        if (isEdit) await onUpdateExpense(item.id, { amount: num, category, note: title.trim() || category, systemId: finalSystemId });
        else await onAddExpense(num, category, title.trim() || category, finalSystemId);
      } else if (kind === "doc") {
        if (!title.trim()) return setError("Enter a document label.");
        if (isEdit) await onUpdateDocument(item.id, { label: title.trim(), type: docType, systemId: finalSystemId, photoUrl: photoUrl || null });
        else await onAddDocument(title.trim(), docType, finalSystemId, photoUrl);
      } else if (kind === "furniture") {
        if (!title.trim()) return setError("Enter a furniture item name.");
        const val = parseFloat(amount);
        if (!amount || isNaN(val) || val < 0) return setError("Enter a valid estimated value.");

        const payload = { name: title.trim(), room: category, value: val, photoUrl: photoUrl || null };
        if (isEdit) await onUpdateFurniture(item.id, payload);
        else await onAddFurniture(payload);
      } else if (kind === "system") {
        const fields = systemFields(sysCategory, sysSystemType);

        if (!isEdit) {
          const problem = newSystemProblem({
            category: sysCategory,
            brand: sysBrand,
            model: sysModel,
            serial: sysSerial,
            systemType: sysSystemType,
            condition: sysCondition,
            size: sysSize,
            location: sysLocation,
            purchaseDate: sysPurchaseDate,
            purchasePrice: sysPurchasePrice,
            replacementCost: sysReplacementCost,
            photoCount: sysPhotoUrls.length,
            warrantyCount: warrantyList.filter((w) => w.type.trim() && w.expirationDate).length,
          });
          if (problem) return setError(problem);
        }

        const price = sysPurchasePrice.trim() ? parseFloat(sysPurchasePrice) : null;
        if (sysPurchasePrice.trim() && (isNaN(price) || price < 0)) return setError("Enter a valid purchase price.");
        const life = sysLifeYears.trim() ? parseInt(sysLifeYears, 10) : null;
        if (sysLifeYears.trim() && (isNaN(life) || life <= 0)) return setError("Enter a valid expected life, in years.");
        const replCost = sysReplacementCost.trim() ? parseFloat(sysReplacementCost) : null;
        if (sysReplacementCost.trim() && (isNaN(replCost) || replCost < 0)) return setError("Enter a valid replacement cost.");

        const payload = {
          brand: fields.brand ? sysBrand.trim() : "",
          model: fields.model ? sysModel.trim() : "",
          serial: fields.serial ? sysSerial.trim() : "",
          category: sysCategory,
          systemType: sysSystemType || "",
          condition: fields.condition ? sysCondition : "",
          size: fields.size ? sysSize.trim() : "",
          location: fields.location ? sysLocation.trim() : "",
          purchaseDate: sysPurchaseDate,
          purchasePrice: price,
          expectedLifeYears: life,
          replacementCost: replCost,
          warrantyExpiration: sysWarranty,
          warrantyRegistered: sysWarrantyRegistered,
          photoUrl: sysPhotoUrls[0] || null,
          filterSize: sysCategory === "hvac_indoor" ? sysFilterSize || null : null,
        };
        const savedSystem = isEdit ? await onUpdateSystem(item.id, payload) : await onAddSystem(payload);
        if (sysManualUrl && savedSystem) {
          await onAttachManual(savedSystem.id, savedSystem.brand, savedSystem.model, sysManualUrl);
        }
        if (savedSystem) {
          // Reconciled by delete-all-then-re-add rather than diffed, since
          // rows have no stable identity once a row is freely added/edited/removed.
          for (const w of warranties) await onDeleteWarranty(w.id);
          for (const w of warrantyList) {
            if (w.type.trim() && w.expirationDate) await onAddWarranty(savedSystem.id, w.type.trim(), w.expirationDate, !!w.estimated);
          }
        }
      }
    } catch (err) {
      setError(
        err?.message?.includes("schema cache")
          ? `Couldn't save — the database is missing a column this needs (${err.message.match(/'([^']+)'/)?.[1] || "unknown"}). Run the latest Supabase migration, then try again.`
          : "Couldn't save. Try again."
      );
    }
  }

  const systemHasLinks = kind === "system" && (linkedTasks.length > 0 || linkedDocuments.length > 0);

  function handleDelete() {
    if (systemHasLinks) {
      setShowDeleteModal(true);
      return;
    }
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    if (kind === "task") onDeleteTask(item.id);
    else if (kind === "expense") onDeleteExpense(item.id);
    else if (kind === "doc") onDeleteDocument(item.id);
    else if (kind === "furniture") onDeleteFurniture(item.id);
    else if (kind === "system") onDeleteSystem(item.id);
  }

  if (kind === "system" && !categoryChosen) {
    return <SystemTypePicker onPick={handlePickCategory} onBack={onBack} />;
  }

  return (
    <div>
      <button onClick={guard(kind === "system" && !isEdit && !replacesSystem ? () => setCategoryChosen(false) : onBack)} className="flex items-center gap-1 mb-3 text-[13px] text-stone-500">
        <ChevronLeft size={16} /> {kind === "system" && !isEdit && !replacesSystem ? "Change type" : backLabels[kind]}
      </button>

      {photoUrl && !photoUrl.toLowerCase().endsWith(".pdf") && (kind === "furniture" || kind === "doc") && (
        <div className="rounded-xl bg-white p-2 mb-4" style={{ border: "1px solid #E0E8D3" }}>
          <img
            src={photoUrl}
            alt=""
            className="w-full rounded-lg object-cover"
            style={{ height: 180 }}
          />
        </div>
      )}

      {hint && (
        <div className="rounded-lg px-3 py-2 mb-3 text-[12px]" style={{ background: "#EAF1F8", color: "#3B5169" }}>
          {hint}
        </div>
      )}

      <div className="text-[17px] font-semibold text-stone-900 mb-4">{titles[kind]}</div>

      <ItemFields
        kind={kind} systems={systems} isEdit={isEdit}
        title={title} setTitle={setTitle}
        dueDate={dueDate} setDueDate={setDueDate}
        amount={amount} setAmount={setAmount}
        category={category} setCategory={setCategory}
        systemId={systemId} setSystemId={setSystemId}
        docType={docType} setDocType={setDocType}
        photoUrl={photoUrl} setPhotoUrl={setPhotoUrl}
        sysPhotoUrls={sysPhotoUrls} setSysPhotoUrls={setSysPhotoUrls}
        sysBrand={sysBrand} setSysBrand={setSysBrand}
        sysModel={sysModel} setSysModel={setSysModel}
        sysSerial={sysSerial} setSysSerial={setSysSerial}
        sysCategory={sysCategory} setSysCategory={setSysCategory}
        sysSystemType={sysSystemType} setSysSystemType={setSysSystemType}
        sysCondition={sysCondition} setSysCondition={setSysCondition}
        sysSize={sysSize} setSysSize={setSysSize}
        sysLocation={sysLocation} setSysLocation={setSysLocation}
        sysPurchaseDate={sysPurchaseDate} setSysPurchaseDate={setSysPurchaseDate}
        sysPurchasePrice={sysPurchasePrice} setSysPurchasePrice={setSysPurchasePrice}
        sysLifeYears={sysLifeYears} setSysLifeYears={setSysLifeYears}
        sysReplacementCost={sysReplacementCost} setSysReplacementCost={setSysReplacementCost}
        sysWarranty={sysWarranty} setSysWarranty={setSysWarranty}
        sysWarrantyRegistered={sysWarrantyRegistered} setSysWarrantyRegistered={setSysWarrantyRegistered}
        warrantyList={warrantyList} setWarrantyList={setWarrantyList}
        sysFilterSize={sysFilterSize} setSysFilterSize={setSysFilterSize}
        sysManualUrl={sysManualUrl} setSysManualUrl={setSysManualUrl}
      />

      {error && <div className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</div>}

      <button
        onClick={handleSubmit}
        className="w-full py-2.5 rounded-lg text-[13.5px] font-semibold"
        style={{ background: PRIMARY, color: "white" }}
      >
        {isEdit ? "Save changes" : "Save"}
      </button>

      {isEdit && (
        <button
          onClick={handleDelete}
          className="w-full py-2.5 rounded-lg text-[13.5px] font-semibold mt-2"
          style={{
            border: "1px solid #F0C9C9",
            color: STATUS_COLOR.red,
            background: confirmingDelete ? STATUS_BG.red : "white",
          }}
        >
          {confirmingDelete ? "Tap again to delete" : `Delete ${KIND_NOUNS[kind]}`}
        </button>
      )}
      {dialog}
      {kind === "system" && (
        <DeleteSystemModal
          visible={showDeleteModal}
          name={`${item?.brand} ${item?.model}`.trim() || "this system"}
          tasks={linkedTasks}
          documents={linkedDocuments}
          onClose={() => setShowDeleteModal(false)}
          onChoose={(opts) => onDeleteSystem(item.id, opts)}
        />
      )}
    </div>
  );
}
