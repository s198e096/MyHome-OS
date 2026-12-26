import { useState, useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PRIMARY, STATUS_COLOR, STATUS_BG, ROOMS, CATEGORY_META, defaultExpectedLifeYears, systemIcon, systemName } from "../lib/constants.js";
import { systemFields } from "../lib/system-fields.js";
import { HVAC_TYPES } from "../lib/system-types.js";
import { newSystemProblem } from "../lib/system-info.js";
import { formSnapshot, formChanged } from "../lib/form-changes.js";
import { useLeaveGuard } from "../lib/use-leave-guard.jsx";
import ItemFields, { initWarrantyRow } from "../components/ItemFields.jsx";
import SystemTypePicker from "../components/SystemTypePicker.jsx";
import SystemConfigPicker from "../components/SystemConfigPicker.jsx";
import DeleteSystemModal from "../components/DeleteSystemModal.jsx";

const KIND_NOUNS = { task: "task", expense: "expense", system: "system", doc: "document", furniture: "furniture item" };

// The "Add both units?" / "Both units added" overview shown after picking a
// two-unit HVAC configuration. `pending` is true before "Add systems" is
// pressed (rows are a preview - draftFor/CATEGORY_META describe them; nothing
// exists yet) and false after (rows are the real, saved systems).
function HvacUnitsStep({ pending, rows, draftFor, hvacError, hvacCreating, onBack, onOpenUnit, onConfirm }) {
  return (
    <div>
      <button onClick={onBack} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
        <ChevronLeft size={16} /> Back
      </button>
      <div className="text-[19px] font-semibold text-stone-900 mb-1">{pending ? "Add both units?" : "Both units added"}</div>
      <div className="text-[14.5px] text-stone-500 mb-4">
        {pending
          ? "That HVAC type includes an Indoor and an Outdoor unit - both will be added as separate systems. Tap each one to fill in its details first, or just add them as-is."
          : "Tap each one to fill in its details."}
      </div>

      {!!hvacError && <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.red }}>{hvacError}</div>}

      <div className="rounded-xl bg-white px-3 mb-6" style={{ border: "1px solid #E0E8D3" }}>
        {rows.map((row, i) => {
          const meta = pending ? CATEGORY_META[row.category] : null;
          const Icon = pending ? meta.icon : systemIcon(row);
          const draftPayload = pending ? draftFor(row.category)?.payload : null;
          const label = pending ? draftPayload?.brand || meta.label : systemName(row);
          const done = pending ? !!(draftPayload?.brand && draftPayload?.model) : true;
          return (
            <button
              key={pending ? row.category : row.id}
              onClick={() => onOpenUnit(pending ? row.category : row.id)}
              className="w-full flex items-center justify-between py-2.5 text-left"
              style={{ borderBottom: i < rows.length - 1 ? "1px solid #E7EEDB" : "none" }}
            >
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <Icon size={16} color="#5F5B50" />
                <span className="text-[15.5px] text-stone-800 truncate">{label}</span>
              </div>
              {pending ? (
                <span
                  className="px-2 py-0.5 rounded-full text-[12px] font-semibold flex-shrink-0"
                  style={{ background: done ? STATUS_BG.green : "#F2F0EA", color: done ? STATUS_COLOR.green : "#9C9890" }}
                >
                  {done ? "Completed" : "Not started"}
                </span>
              ) : (
                <ChevronRight size={15} color="#B8B4A8" className="flex-shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {pending && (
        <button
          onClick={onConfirm}
          disabled={hvacCreating}
          className="w-full py-2.5 rounded-lg text-[15.5px] font-semibold text-white"
          style={{ background: PRIMARY, opacity: hvacCreating ? 0.6 : 1 }}
        >
          {hvacCreating ? "Adding..." : "Add systems"}
        </button>
      )}
    </div>
  );
}

export default function ItemFormScreen({
  kind, item, hint, systems, onBack,
  onAddTask, onUpdateTask, onDeleteTask,
  onAddExpense, onUpdateExpense, onDeleteExpense,
  onAddDocument, onUpdateDocument, onDeleteDocument,
  onAddSystem, onUpdateSystem, onDeleteSystem, onAttachManual,
  // Adds a system without closing the form - used only for a two-unit HVAC
  // pick, to create both units in one batch without the form disappearing
  // after the first one.
  onAddSystemSilent,
  // Opens an already-saved system's own edit page - used only for a two-unit
  // HVAC pick, to view/fill in the Indoor and Outdoor units it just created.
  onOpenSystem,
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
  const [notes, setNotes] = useState(item?.notes || "");
  const [recurrence, setRecurrence] = useState(item?.recurrence || "");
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
  const [sysPurchaseDate, setSysPurchaseDate] = useState(item?.purchaseDate || "");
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
  const [warrantyList, setWarrantyList] = useState(() => warranties.map((w) => initWarrantyRow(w, item?.purchaseDate || "")));
  const [sysFilterSize, setSysFilterSize] = useState(item?.filterSize || "");
  const [sysManualUrl, setSysManualUrl] = useState("");

  // The "HVAC" tile doesn't pick a category by itself - it needs to know
  // which specific setup this is first, since that determines whether one or
  // two systems (Indoor, Outdoor, or both) get created. See
  // handlePickHvacType and the two render branches below the type gate.
  const [hvacStep, setHvacStep] = useState(null); // null | "pick"
  // Picking a two-unit type doesn't create anything yet - just previews which
  // units it needs, so backing out of here still leaves nothing behind. Only
  // "Add systems" actually creates them, at which point this becomes
  // hvacCreatedUnits instead and the same page turns into the "tap each to
  // view it" list.
  const [hvacPendingUnits, setHvacPendingUnits] = useState(null);
  const [hvacCreatedUnits, setHvacCreatedUnits] = useState(null);
  // Which of the five HVAC configurations was picked (e.g. "heat_pump") -
  // both units it covers share this, and it can't be changed per-unit once
  // picked (see the read-only type display in ItemFields for hvac systems).
  const [hvacPendingType, setHvacPendingType] = useState(null);
  // Details filled in for a pending unit before it's created - kept locally,
  // keyed by category, so tapping into one and saving never touches the
  // database. The full add-system form below is reused for this, it just
  // saves into here instead of calling onAddSystem - see openHvacUnitEditor
  // and the hvacEditingUnit branch in handleSubmit. Turned into real systems
  // by handleConfirmHvacUnits.
  const [hvacUnitDrafts, setHvacUnitDrafts] = useState({});
  // Which pending unit's details form is open, if any - the sysXxx state
  // above is shared scratch space for whichever one this is, loaded from (or
  // saved back into) hvacUnitDrafts[hvacEditingUnit].
  const [hvacEditingUnit, setHvacEditingUnit] = useState(null);
  const [hvacCreating, setHvacCreating] = useState(false);
  const [hvacError, setHvacError] = useState("");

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

  // Resolves one of the five HVAC configurations into either a single
  // category (most do need real brand/model entry, so the normal form takes
  // over from here, same as picking any other tile) or - for a split system -
  // a preview of both units it needs. Nothing is created yet for the split
  // case; see handleConfirmHvacUnits.
  function handlePickHvacType(key) {
    const units = HVAC_TYPES[key].units;
    if (units.length === 1) {
      setSysCategory(units[0].category);
      setSysSystemType(key);
      const fallback = defaultExpectedLifeYears(units[0].category, sysBrand);
      if (fallback != null) setSysLifeYears(String(fallback));
      setCategoryChosen(true);
      setHvacStep(null);
      return;
    }
    setHvacError("");
    setHvacPendingType(key);
    setHvacPendingUnits(units);
    setHvacStep(null);
  }

  // Loads a pending unit's saved draft (or blank defaults) into the same
  // sysXxx state the full form below reads and writes - so that form can be
  // reused as-is for a unit that doesn't exist yet.
  function openHvacUnitEditor(category) {
    const d = hvacUnitDrafts[category];
    const p = d?.payload;
    setSysCategory(category);
    setSysBrand(p?.brand || "");
    // Both units of a pair share the type picked on the previous page - it
    // isn't something that can differ or be re-picked per unit.
    setSysSystemType(hvacPendingType || "");
    setSysModel(p?.model || "");
    setSysSerial(p?.serial || "");
    setSysLocation(p?.location || "");
    setSysPurchaseDate(p?.purchaseDate || "");
    setSysPurchasePrice(p?.purchasePrice != null ? String(p.purchasePrice) : "");
    if (p?.expectedLifeYears != null) {
      setSysLifeYears(String(p.expectedLifeYears));
    } else {
      const fallback = defaultExpectedLifeYears(category, p?.brand || "");
      setSysLifeYears(fallback != null ? String(fallback) : "");
    }
    setSysReplacementCost(p?.replacementCost != null ? String(p.replacementCost) : "");
    setSysWarranty(p?.warrantyExpiration || "");
    setSysFilterSize(p?.filterSize || "");
    setSysWarrantyRegistered(!!p?.warrantyRegistered);
    setSysManualUrl(d?.manualUrl || "");
    setSysPhotoUrls(p?.photoUrl ? [p.photoUrl] : []);
    setWarrantyList(d?.warrantyList || []);
    setHvacEditingUnit(category);
  }

  async function handleConfirmHvacUnits() {
    setHvacError("");
    setHvacCreating(true);
    try {
      const created = [];
      for (const unit of hvacPendingUnits) {
        const d = hvacUnitDrafts[unit.category];
        const payload = d
          ? d.payload
          : {
              brand: unit.brand, model: "", serial: "", category: unit.category, systemType: hvacPendingType || "",
              condition: "", size: "", location: "", purchaseDate: "", purchasePrice: null, expectedLifeYears: null,
              replacementCost: null, warrantyExpiration: "", warrantyRegistered: false, photoUrl: null, filterSize: null,
            };
        const savedSystem = await onAddSystemSilent(payload);
        created.push(savedSystem);
        if (d && savedSystem) {
          if (d.manualUrl) await onAttachManual(savedSystem.id, savedSystem.brand, savedSystem.model, d.manualUrl);
          for (const w of d.warrantyList || []) {
            if (w.type.trim() && w.expirationDate) await onAddWarranty(savedSystem.id, w.type.trim(), w.expirationDate, !!w.estimated);
          }
        }
      }
      setHvacCreatedUnits(created);
      setHvacPendingUnits(null);
      setHvacUnitDrafts({});
    } catch {
      setHvacError("Couldn't add these systems. Try again.");
    } finally {
      setHvacCreating(false);
    }
  }

  async function handleSubmit() {
    const finalSystemId = systemId || null;
    setError("");
    try {
      if (kind === "task") {
        if (!title.trim()) return setError("Enter a task name.");
        if (isEdit) await onUpdateTask(item.id, { title: title.trim(), notes: notes.trim() || null, dueDate, systemId: finalSystemId, recurrence: recurrence || null });
        else await onAddTask(title.trim(), dueDate, finalSystemId, recurrence || null, notes.trim() || null);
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

        if (hvacEditingUnit) {
          // Nothing is created yet - just remember what was filled in for
          // this unit until "Add systems" is pressed on the overview.
          setHvacUnitDrafts((prev) => ({ ...prev, [hvacEditingUnit]: { payload, manualUrl: sysManualUrl, warrantyList } }));
          setHvacEditingUnit(null);
          return;
        }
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

  if (kind === "system" && !categoryChosen && !hvacEditingUnit && hvacStep === "pick") {
    return (
      <div>
        <button onClick={() => setHvacStep(null)} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
          <ChevronLeft size={16} /> Back
        </button>
        {!!hvacError && <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.red }}>{hvacError}</div>}
        <SystemConfigPicker
          category="hvac_indoor"
          type={null}
          onPick={handlePickHvacType}
          title="What type of HVAC system do you have?"
          subtitle="We'll add the right unit(s) for it."
        />
      </div>
    );
  }

  if (kind === "system" && !categoryChosen && !hvacEditingUnit && (hvacPendingUnits || hvacCreatedUnits)) {
    const pending = !hvacCreatedUnits;
    return (
      <HvacUnitsStep
        pending={pending}
        rows={pending ? hvacPendingUnits : hvacCreatedUnits}
        draftFor={(category) => hvacUnitDrafts[category]}
        hvacError={hvacError}
        hvacCreating={hvacCreating}
        onBack={
          pending
            ? () => {
                setHvacPendingUnits(null);
                setHvacUnitDrafts({});
                setHvacPendingType(null);
                setHvacStep("pick");
              }
            : onBack
        }
        onOpenUnit={(idOrCategory) => (pending ? openHvacUnitEditor(idOrCategory) : onOpenSystem(hvacCreatedUnits.find((s) => s.id === idOrCategory)))}
        onConfirm={handleConfirmHvacUnits}
      />
    );
  }

  if (kind === "system" && !categoryChosen && !hvacEditingUnit) {
    return <SystemTypePicker onPick={handlePickCategory} onPickHvac={() => setHvacStep("pick")} onBack={onBack} />;
  }

  return (
    <div>
      <button
        onClick={guard(
          hvacEditingUnit
            ? () => setHvacEditingUnit(null)
            : kind === "system" && !isEdit && !replacesSystem
              ? () => setCategoryChosen(false)
              : onBack
        )}
        className="flex items-center gap-1 mb-3 text-[15px] text-stone-500"
      >
        <ChevronLeft size={16} /> {hvacEditingUnit ? "Back" : kind === "system" && !isEdit && !replacesSystem ? "Change type" : backLabels[kind]}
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
        <div className="rounded-lg px-3 py-2 mb-3 text-[13.5px]" style={{ background: "#EAF1F8", color: "#3B5169" }}>
          {hint}
        </div>
      )}

      <div className="text-[19px] font-semibold text-stone-900 mb-4">{titles[kind]}</div>

      <ItemFields
        kind={kind} systems={systems} isEdit={isEdit}
        title={title} setTitle={setTitle}
        dueDate={dueDate} setDueDate={setDueDate}
        notes={notes} setNotes={setNotes}
        recurrence={recurrence} setRecurrence={setRecurrence}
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

      {error && <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</div>}

      <button
        onClick={handleSubmit}
        className="w-full py-2.5 rounded-lg text-[15.5px] font-semibold"
        style={{ background: PRIMARY, color: "white" }}
      >
        {isEdit ? "Save changes" : "Save"}
      </button>

      {isEdit && (
        <button
          onClick={handleDelete}
          className="w-full py-2.5 rounded-lg text-[15.5px] font-semibold mt-2"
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
