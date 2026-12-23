import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, Text, Pressable, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronRight, HelpCircle, Sparkles } from "lucide-react-native";
import { PRIMARY, ACCENT_YELLOW, STATUS_COLOR, STATUS_BG, ROOMS, CATEGORY_META, PLUMBING_CATEGORIES, ELECTRICAL_CATEGORIES, STRUCTURE_CATEGORIES, ROOF_CATEGORIES, ROOF_VENTILATION_CATEGORIES, GARAGE_CATEGORIES, GARDEN_CATEGORIES, SECURITY_CATEGORIES, FIRE_SAFETY_CATEGORIES, RETIRED_CATEGORIES, APPLIANCE_NAMES, applianceIcon, isBillCategory, systemName, systemIcon, defaultExpectedLifeYears, isHouseBuiltCategory, houseBuiltInstallDate } from "../lib/constants.js";
import { HVAC_TYPES, HVAC_GUIDE_TREE } from "../lib/system-types.js";
import { useAppData } from "../lib/app-data-context.js";
import ItemFields, { initWarrantyRow } from "../components/ItemFields.js";
import DeleteSystemModal from "../components/DeleteSystemModal.js";
import BackButton from "../components/BackButton.js";
import { TODAY } from "../lib/forecast.js";
import { checkExpense } from "../lib/expense-check.js";
import { checkLifeYears } from "../lib/life-check.js";
import { newSystemProblem } from "../lib/system-info.js";
import { systemFields } from "../lib/system-fields.js";
import { toHours, fromHours } from "../lib/task-completion.js";
import { formSnapshot, formChanged, newSystemTypeValues } from "../lib/form-changes.js";
import { useLeaveGuard } from "../lib/use-leave-guard.js";

const KIND_NOUNS = { task: "task", expense: "expense", system: "system", doc: "document", furniture: "furniture item" };
const TODAY_KEY = TODAY.toISOString().slice(0, 10);

// The add/edit form for every kind of item. All of its state lives in
// ItemForm below; this wrapper only exists so the form can be thrown away and
// rebuilt empty: abandoning "Add system" (Back) discards what was typed and
// uploaded, instead of leaving it there for the next system to inherit.
export default function ItemFormScreen(props) {
  const [draft, setDraft] = useState(0);
  // Which nested picker (if any) to reopen on the rebuilt, empty form - so
  // backing out of, say, a Sink and Faucet System's details returns to the
  // Plumbing submenu it was picked from, not all the way to the main "what
  // type of system" grid. See categoryPickerFor below.
  const [resumeStep, setResumeStep] = useState(null);
  return (
    <ItemForm
      key={draft}
      {...props}
      startAtTypePicker={draft > 0}
      resumeStep={draft > 0 ? resumeStep : null}
      onDiscardDraft={(step) => {
        setResumeStep(step || null);
        setDraft((d) => d + 1);
      }}
    />
  );
}

// Which nested picker a category was reached through, if any - see
// onDiscardDraft above and the generic Back handler below.
function categoryPickerFor(category) {
  if (category === "hvac_indoor" || category === "hvac_outdoor") return "hvac";
  if (PLUMBING_CATEGORIES.includes(category)) return "plumbing";
  if (ELECTRICAL_CATEGORIES.includes(category)) return "electrical";
  if (ROOF_VENTILATION_CATEGORIES.includes(category)) return "roof_ventilation";
  if (ROOF_CATEGORIES.includes(category)) return "roof";
  if (STRUCTURE_CATEGORIES.includes(category)) return "structure";
  if (GARAGE_CATEGORIES.includes(category)) return "garage";
  if (GARDEN_CATEGORIES.includes(category)) return "garden";
  if (SECURITY_CATEGORIES.includes(category)) return "security";
  if (FIRE_SAFETY_CATEGORIES.includes(category)) return "fire_safety";
  if (category === "appliance") return "appliance";
  return null;
}

function ItemForm({
  kind, item, hint, systems, replacesSystem, onBack,
  // Set when the form was rebuilt empty after being abandoned: a new system
  // starts again at the "what type of system" page, even an upgrade (which
  // otherwise starts past it, knowing the type from the system it replaces).
  // resumeStep reopens the specific nested picker (HVAC's or Plumbing's)
  // that category was picked through, instead of landing on the bare grid.
  startAtTypePicker, resumeStep, onDiscardDraft,
  // Optional: where to go once a save succeeds (default: onBack, i.e. one step back).
  onSaved,
  // Optional: where to go once a delete is confirmed (default: onBack).
  onDeleted,
  // Opens an already-saved system's own edit page - used only for a
  // two-unit HVAC pick (see the HVAC type gate below), to fill in the
  // Indoor and Outdoor units it just created, one at a time.
  onOpenSystem,
  onAddTask, onUpdateTask, onDeleteTask,
  onAddExpense, onUpdateExpense, onDeleteExpense,
  onAddDocument, onUpdateDocument, onDeleteDocument,
  onAddSystem, onUpdateSystem, onDeleteSystem, onAttachManual,
  warranties: existingWarranties, onAddWarranty, onDeleteWarranty,
  // The edited system's documents (manuals, receipts, warranty papers...) and
  // its open (not yet completed) tasks. When there are any, deleting the
  // system asks what to do with them.
  linkedDocuments = [],
  linkedTasks = [],
  // An edited expense's receipt document (the one whose expenseId is this
  // expense), so its photo shows in the form and can be replaced or removed.
  receiptDocument = null,
  onAddFurniture, onUpdateFurniture, onDeleteFurniture,
}) {
  const isEdit = !!item;
  const { profile } = useAppData();
  const houseYearBuilt = profile?.yearBuilt ?? null;
  // New systems ask what type they are first, so the rest of the form (and
  // which fields apply, e.g. filter size) is tailored to that from the
  // start, rather than showing every field with a category picker buried
  // inside the form. Editing an existing system skips this — its category
  // is already set, and stays changeable inline as before. Upgrading a
  // system already knows the category (from the one being replaced), so
  // it skips the gate too.
  const [categoryChosen, setCategoryChosen] = useState(isEdit || kind !== "system" || (!!replacesSystem && !startAtTypePicker));

  // The "HVAC" tile doesn't pick a category by itself - it needs to know
  // which specific setup this is first, since that determines whether one
  // or two systems (Indoor, Outdoor, or both) get created. See
  // handlePickHvacType and the two render branches below the type gate.
  const [hvacStep, setHvacStep] = useState(resumeStep === "hvac" ? "pick" : null); // null | "pick"
  const [hvacGuiding, setHvacGuiding] = useState(false);
  const [hvacGuideNode, setHvacGuideNode] = useState("start");
  const [hvacGuideHistory, setHvacGuideHistory] = useState([]);
  const [hvacSuggestedType, setHvacSuggestedType] = useState(null);
  const [hvacCreating, setHvacCreating] = useState(false);
  const [hvacError, setHvacError] = useState("");
  // Picking a two-unit type doesn't create anything yet - just previews
  // which units it needs, so backing out of here still leaves nothing
  // behind. Only "Add systems" below actually creates them, at which
  // point this becomes hvacBothUnits instead and the same page turns into
  // the "tap each to fill it in" list.
  const [hvacPendingUnits, setHvacPendingUnits] = useState(null);
  const [hvacBothUnits, setHvacBothUnits] = useState(null);
  // Which of the five HVAC configurations was picked (e.g. "heat_pump") -
  // both units it covers share this, and it can't be changed per-unit once
  // picked (see the read-only type display in ItemFields for hvac systems).
  const [hvacPendingType, setHvacPendingType] = useState(null);
  // Details filled in for a pending unit before it's created - kept locally,
  // keyed by category, so tapping into one and saving never touches the
  // database. The full add-system form below is reused for this (photos, AI
  // auto-fill, receipts/warranty and all), it just saves into here instead of
  // calling onAddSystem - see openHvacUnitEditor and the "Save" branch in
  // handleSubmit. Turned into real systems by handleConfirmHvacUnits.
  const [hvacUnitDrafts, setHvacUnitDrafts] = useState({});
  // Which pending unit's details form is open, if any - the sysXxx/photo/
  // warranty state further down is shared scratch space for whichever one
  // this is, loaded from (or saved back into) hvacUnitDrafts[hvacEditingUnit].
  const [hvacEditingUnit, setHvacEditingUnit] = useState(null);

  // The "Plumbing" tile is just a grouping of its own real categories (see
  // PLUMBING_CATEGORIES) - unlike HVAC, each one stands alone, so picking
  // one sets the category directly, same as any other tile.
  const [plumbingStep, setPlumbingStep] = useState(resumeStep === "plumbing" ? "pick" : null); // null | "pick"

  // Same idea for "Electrical" (see ELECTRICAL_CATEGORIES).
  const [electricalStep, setElectricalStep] = useState(resumeStep === "electrical" ? "pick" : null); // null | "pick"

  // Same idea for "Structure" (see STRUCTURE_CATEGORIES).
  const [structureStep, setStructureStep] = useState(resumeStep === "structure" ? "pick" : null); // null | "pick"

  // "Roof" is itself a group nested one level inside "Structure" - picking
  // it from the Structure list opens this list instead of setting a
  // category directly (see ROOF_CATEGORIES and the "parent" field on
  // groupPickers below).
  const [roofStep, setRoofStep] = useState(resumeStep === "roof" ? "pick" : null); // null | "pick"

  // "Roof Ventilation" is itself a group nested one level inside "Roof" -
  // same idea, one level deeper (see ROOF_VENTILATION_CATEGORIES).
  const [roofVentilationStep, setRoofVentilationStep] = useState(resumeStep === "roof_ventilation" ? "pick" : null); // null | "pick"

  // Same idea for "Garage" (see GARAGE_CATEGORIES).
  const [garageStep, setGarageStep] = useState(resumeStep === "garage" ? "pick" : null); // null | "pick"

  // Same idea for "Garden / Backyard" (see GARDEN_CATEGORIES).
  const [gardenStep, setGardenStep] = useState(resumeStep === "garden" ? "pick" : null); // null | "pick"

  // Same idea for "Security and Access" (see SECURITY_CATEGORIES).
  const [securityStep, setSecurityStep] = useState(resumeStep === "security" ? "pick" : null); // null | "pick"

  // Same idea for "Fire and Life Safety" (see FIRE_SAFETY_CATEGORIES).
  const [fireSafetyStep, setFireSafetyStep] = useState(resumeStep === "fire_safety" ? "pick" : null); // null | "pick"

  // "Appliance" is the one real category shared by every suggested name
  // below - picking one just pre-fills the brand field with that name
  // (still freely editable in the form after), rather than setting a
  // distinct category like Plumbing/Electrical's subsystems do.
  const [applianceStep, setApplianceStep] = useState(resumeStep === "appliance" ? "pick" : null); // null | "pick"

  const [title, setTitle] = useState(
    kind === "expense" ? item?.note || "" : kind === "furniture" ? item?.name || "" : item?.title || item?.label || ""
  );
  // Free-form extra detail for a task, kept off the title so the task name
  // itself stays short - only ever seen by opening the task's own details.
  const [notes, setNotes] = useState(item?.notes || "");
  const [dueDate, setDueDate] = useState(item?.dueDate || TODAY_KEY);
  // When the expense happened: today for a new one, editable (e.g. to log an older receipt).
  const [expenseDate, setExpenseDate] = useState(item?.date || TODAY_KEY);
  // The owner's own time on the job, entered in whatever unit suits (saved as
  // hours). A job someone was hired for (logged by completing a task) keeps the
  // hours the vendor took as they are, so the field isn't offered for those; and
  // household bills have no time to log.
  const savedExpenseTime = fromHours(kind === "expense" ? item?.timeSpentHours : null);
  const [expenseTime, setExpenseTime] = useState(savedExpenseTime.value);
  const [expenseTimeUnit, setExpenseTimeUnit] = useState(savedExpenseTime.unit);
  const [recurrence, setRecurrence] = useState(item?.recurrence || "");
  const [amount, setAmount] = useState(
    kind === "furniture"
      ? item?.value != null ? String(item.value) : ""
      : item?.amount != null ? String(item.amount) : ""
  );
  const [category, setCategory] = useState(
    kind === "furniture" ? item?.room || ROOMS[0] : item?.category || "Maintenance"
  );
  const [systemId, setSystemId] = useState(item ? item.systemId || "" : systems.find((s) => !s.archived)?.id || "");
  const [docType, setDocType] = useState(item?.type || "Receipt");
  const [photoUrl, setPhotoUrl] = useState(item?.photoUrl || "");
  // A system's label photos. The first is the system's own photo; any more are
  // kept as documents (see handleSubmit). Read together by the AI auto-fill.
  const [labelPhotoUrls, setLabelPhotoUrls] = useState(item?.photoUrl ? [item.photoUrl] : []);
  const [expenseReceiptUrl, setExpenseReceiptUrl] = useState(receiptDocument?.photoUrl || "");

  const [sysBrand, setSysBrand] = useState(item?.brand || "");
  // Which specific type this is (e.g. "tankless" for a water heater) - kept
  // separate from brand/manufacturer; see SystemTypePicker.
  const [sysSystemType, setSysSystemType] = useState(item?.systemType || "");
  const [sysModel, setSysModel] = useState(item?.model || "");
  const [sysSerial, setSysSerial] = useState(item?.serialNumber || "");
  const [sysCategory, setSysCategory] = useState(item?.category || replacesSystem?.category || "hvac_indoor");
  const houseBuilt = kind === "system" && isHouseBuiltCategory(sysCategory);
  const [sysLocation, setSysLocation] = useState(item?.location || replacesSystem?.location || "");
  const [sysPurchaseDate, setSysPurchaseDate] = useState(item?.purchaseDate || "");
  const [sysPurchasePrice, setSysPurchasePrice] = useState(item?.purchasePrice != null ? String(item.purchasePrice) : "");
  const [sysLifeYears, setSysLifeYears] = useState(() => {
    if (item?.expectedLifeYears != null) return String(item.expectedLifeYears);
    // A brand-new system doesn't have a category yet (picked in the gate
    // step below) to base a default on; one being edited or upgraded
    // (replacing a system whose category is already known) does.
    const fallback = item
      ? defaultExpectedLifeYears(item.category, item.brand)
      : replacesSystem
        ? defaultExpectedLifeYears(replacesSystem.category, null)
        : null;
    return fallback != null ? String(fallback) : "";
  });
  const [sysReplacementCost, setSysReplacementCost] = useState(item?.replacementCost != null ? String(item.replacementCost) : "");
  const [sysWarranty, setSysWarranty] = useState(item?.warrantyExpiration || "");
  const [sysFilterSize, setSysFilterSize] = useState(item?.filterSize || "");
  // Only shown/saved for "gutters" - see GUTTER_TYPES/DOWNSPOUT_TYPES.
  const [sysGutterType, setSysGutterType] = useState(item?.gutterType || "");
  const [sysDownspoutType, setSysDownspoutType] = useState(item?.downspoutType || "");
  // How it is doing and how big it is, for the systems with no model or serial
  // number to describe them (see system-fields.js).
  const [sysCondition, setSysCondition] = useState(item?.condition || "");
  const [sysSize, setSysSize] = useState(item?.size || "");
  const [sysWarrantyRegistered, setSysWarrantyRegistered] = useState(!!item?.warrantyRegistered);
  const [sysManualUrl, setSysManualUrl] = useState("");
  const [receiptPhotoUrls, setReceiptPhotoUrls] = useState([]);
  const [warrantyPhotoUrls, setWarrantyPhotoUrls] = useState([]);
  const [warrantyList, setWarrantyList] = useState(() =>
    (existingWarranties || []).map((w) => initWarrantyRow(w, item?.purchaseDate || ""))
  );

  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // The dialog shows the documents as they were when it opened - deleting
  // detaches them from the system, so the live list empties mid-delete.
  const [deleteSystemOpen, setDeleteSystemOpen] = useState(false);
  const [deleteSystemDocs, setDeleteSystemDocs] = useState([]);
  const [deleteSystemTasks, setDeleteSystemTasks] = useState([]);
  const insets = useSafeAreaInsets();

  // Warns (as the amount is typed) when an expense looks unusually high for its
  // category or for the system it's against; household bills aren't tied to a system.
  const checkedSystem = kind === "expense" && !isBillCategory(category) ? systems.find((s) => s.id === systemId) : null;
  const amountCheck =
    kind === "expense"
      ? checkExpense({
          amount: parseFloat(amount),
          category,
          systemName: checkedSystem ? systemName(checkedSystem) : null,
          replacementCost: checkedSystem?.replacementCost,
        })
      : null;

  const expenseTimeApplies = kind === "expense" && item?.diy !== false;
  const showExpenseTime = expenseTimeApplies && !isBillCategory(category);

  // Same for a system's expected life, judged against the usual life for its type.
  const lifeCheck =
    kind === "system"
      ? checkLifeYears({ value: sysLifeYears, typicalYears: defaultExpectedLifeYears(sysCategory, sysBrand) })
      : null;
  const flagged = amountCheck || lifeCheck;
  // The details this type of system asks for (a roof has no model number).
  const fields = systemFields(sysCategory, sysSystemType);
  // null clears a value that was saved before; undefined leaves the column out.
  const clearIfSet = (saved) => (saved ? null : undefined);

  // Back asks "Continue without saving?" once anything has been changed from
  // how the form opened. (A new system's type, picked on the page before this
  // form, and the usual life filled in from it don't count as changes.)
  const formValues = {
    title, notes, dueDate, expenseDate, expenseTime, expenseTimeUnit, recurrence, amount, category, systemId, docType,
    photoUrl, labelPhotoUrls, expenseReceiptUrl,
    sysBrand, sysSystemType, sysModel, sysSerial, sysCategory, sysLocation, sysPurchaseDate, sysPurchasePrice, sysLifeYears,
    sysReplacementCost, sysWarranty, sysFilterSize, sysGutterType, sysDownspoutType, sysCondition, sysSize, sysWarrantyRegistered, sysManualUrl,
    receiptPhotoUrls, warrantyPhotoUrls, warrantyList,
  };
  const currentSnapshot = formSnapshot(
    kind === "system" && !isEdit
      ? {
          ...formValues,
          ...newSystemTypeValues({
            lifeYears: sysLifeYears,
            usualLifeYears: defaultExpectedLifeYears(sysCategory, sysBrand),
            brand: sysBrand,
          }),
        }
      : formValues
  );
  const [openedSnapshot] = useState(currentSnapshot);
  const { guard: guardLeave, dialog: leaveDialog } = useLeaveGuard(formChanged(openedSnapshot, currentSnapshot));

  const titles = {
    task: isEdit ? "Edit task" : "Add task",
    expense: isEdit ? "Edit expense" : "Add expense",
    system: isEdit
      ? "Edit system"
      : `${replacesSystem ? "Upgrade" : "Add"} ${CATEGORY_META[sysCategory]?.label || "system"}`,
    doc: isEdit ? "Edit document" : "Add document",
    furniture: isEdit ? "Edit furniture" : "Add furniture",
  };
  async function handleSubmit() {
    // Household bills (electricity, water) belong to the whole home, not a system.
    const finalSystemId = kind === "expense" && isBillCategory(category) ? null : systemId || null;
    setError("");
    try {
      if (kind === "task") {
        if (!title.trim()) return setError("Enter a task name.");
        if (isEdit) await onUpdateTask(item.id, { title: title.trim(), notes: notes.trim() || null, dueDate, systemId: finalSystemId, recurrence: recurrence || null });
        else await onAddTask(title.trim(), dueDate, finalSystemId, recurrence || null, notes.trim() || null);
      } else if (kind === "expense") {
        const num = parseFloat(amount);
        if (!amount || isNaN(num) || num <= 0) return setError("Enter an amount.");
        if (amountCheck?.level === "blocked") return setError(amountCheck.message);
        const note = title.trim() || category;
        // Time logged here is the owner's own, so it counts as a do-it-yourself job.
        const timeHours = showExpenseTime ? toHours(expenseTime, expenseTimeUnit) : null;
        let expenseId = item?.id;
        if (isEdit) {
          const timePatch = expenseTimeApplies ? { timeSpentHours: timeHours, diy: timeHours ? true : item.diy ?? null } : {};
          await onUpdateExpense(item.id, { amount: num, category, note, systemId: finalSystemId, date: expenseDate, ...timePatch });
        } else {
          const created = await onAddExpense(num, category, note, finalSystemId, expenseDate, timeHours);
          expenseId = created?.id;
        }
        // A photo of the receipt, filed under its own "Maintenance Invoices"
        // document category (same as the one attachable when completing a
        // task) and linked to the expense, so the expense shows it. An
        // existing receipt is replaced, or removed if the photo was cleared.
        if (receiptDocument) {
          if (!expenseReceiptUrl) await onDeleteDocument(receiptDocument.id);
          else if (expenseReceiptUrl !== receiptDocument.photoUrl) await onUpdateDocument(receiptDocument.id, { photoUrl: expenseReceiptUrl });
        } else if (expenseReceiptUrl) {
          await onAddDocument(`${note} Invoice`, "Maintenance Invoice", finalSystemId, expenseReceiptUrl, null, expenseId);
        }
      } else if (kind === "doc") {
        if (!title.trim()) return setError("Enter a document label.");
        if (!isEdit && !photoUrl) return setError("Add a photo of the document.");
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
        // Partial saves are expected (e.g. just adding a receipt photo to a
        // system that isn't fully filled in yet), but a new system can't be
        // saved with nothing at all (an appliance needs its name).
        if (!isEdit && !houseBuilt) {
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
            warrantyCount: warrantyList.filter((w) => w.type.trim() && w.expirationDate).length,
            photoCount: labelPhotoUrls.length + receiptPhotoUrls.length + warrantyPhotoUrls.length,
          });
          if (problem) return setError(problem);
        }
        if (lifeCheck?.level === "blocked") return setError(lifeCheck.message);
        const num = (s) => (s.trim() ? parseFloat(s) : null);
        const int = (s) => (s.trim() ? parseInt(s, 10) : null);
        const payload = {
          brand: houseBuilt ? null : sysBrand.trim() || null,
          systemType: sysSystemType || null,
          model: houseBuilt ? null : sysModel.trim() || null,
          serialNumber: houseBuilt ? null : sysSerial.trim() || null,
          category: sysCategory,
          // A roof subsystem has no location - it's the roof itself.
          location: fields.location ? sysLocation.trim() : "",
          // Only for the types that ask for them (system-fields.js). Anything
          // else is cleared if it was set, and otherwise left out entirely so
          // a save works before the 0039 migration has been run.
          condition: fields.condition && sysCondition ? sysCondition : clearIfSet(item?.condition),
          size: fields.size && sysSize.trim() ? sysSize.trim() : clearIfSet(item?.size),
          // A chimney is as old as the house; it has no brand/model/serial or warranty.
          purchaseDate: houseBuilt ? houseBuiltInstallDate(houseYearBuilt) || null : sysPurchaseDate || null,
          purchasePrice: num(sysPurchasePrice),
          expectedLifeYears: int(sysLifeYears),
          replacementCost: num(sysReplacementCost),
          warrantyExpiration: houseBuilt ? null : sysWarranty || null,
          photoUrl: labelPhotoUrls[0] || null,
          filterSize: sysCategory === "hvac_indoor" ? sysFilterSize || null : null,
          gutterType: sysCategory === "gutters" ? sysGutterType || null : null,
          downspoutType: sysCategory === "gutters" ? sysDownspoutType || null : null,
          warrantyRegistered: sysWarrantyRegistered,
        };

        if (hvacEditingUnit) {
          // Nothing is created yet - just remember what was filled in for
          // this unit until "Add systems" is pressed on the overview.
          setHvacUnitDrafts((prev) => ({
            ...prev,
            [hvacEditingUnit]: { payload, manualUrl: sysManualUrl, labelPhotoUrls, receiptPhotoUrls, warrantyPhotoUrls, warrantyList },
          }));
          setHvacEditingUnit(null);
          return;
        }
        const savedSystem = isEdit ? await onUpdateSystem(item.id, payload) : await onAddSystem(payload);
        if (sysManualUrl && savedSystem) {
          await onAttachManual(savedSystem.id, savedSystem.brand, savedSystem.model, sysManualUrl);
        }
        if (savedSystem && houseBuilt) {
          // Nothing else to file: no receipts or warranties for a chimney.
          for (const w of existingWarranties || []) await onDeleteWarranty(w.id);
        } else if (savedSystem) {
          const name = systemName(savedSystem);
          // Label photos beyond the first (which is the system's own photo)
          // are filed as documents, so none of them is lost.
          for (const [i, url] of labelPhotoUrls.slice(1).entries()) {
            await onAddDocument(`${name} Label ${i + 2}`, "Label", savedSystem.id, url);
          }
          for (const [i, url] of receiptPhotoUrls.entries()) {
            const label = receiptPhotoUrls.length > 1 ? `${name} Receipt ${i + 1}` : `${name} Receipt`;
            await onAddDocument(label, "Receipt", savedSystem.id, url);
          }
          for (const [i, url] of warrantyPhotoUrls.entries()) {
            const label = warrantyPhotoUrls.length > 1 ? `${name} Warranty ${i + 1}` : `${name} Warranty`;
            await onAddDocument(label, "Warranty", savedSystem.id, url);
          }
          // Replace this system's warranty rows wholesale with the current
          // list — simpler than diffing, and warranty counts are small.
          for (const w of existingWarranties || []) {
            await onDeleteWarranty(w.id);
          }
          for (const w of warrantyList) {
            if (w.type.trim() && w.expirationDate) {
              await onAddWarranty(savedSystem.id, w.type.trim(), w.expirationDate, !!w.estimated);
            }
          }
        }
      }
      if (onSaved) onSaved();
      else onBack();
    } catch (err) {
      setError(
        err?.message?.includes("schema cache")
          ? `Couldn't save — the database is missing a column this needs (${err.message.match(/'([^']+)'/)?.[1] || "unknown"}). Run the latest Supabase migration, then try again.`
          : "Couldn't save. Try again."
      );
    }
  }

  function handleDelete() {
    // A system with documents or open tasks doesn't use the tap-twice
    // confirm: it opens a dialog asking whether those go too or stay behind
    // (documents in Docs, tasks in Tasks, both under General).
    if (kind === "system" && (linkedDocuments.length > 0 || linkedTasks.length > 0)) {
      setDeleteSystemDocs(linkedDocuments);
      setDeleteSystemTasks(linkedTasks);
      setDeleteSystemOpen(true);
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
    // A route can say where to go after a delete; otherwise it's just one step back.
    if (onDeleted) onDeleted();
    else onBack();
  }

  // A task switched to Daily should start showing today, not wait for its old
  // start date (e.g. a semiannual task that was due months from now). The Start
  // date field updates in view, and can be changed again afterwards.
  function handleRecurrenceChange(value) {
    if (value === "daily" && recurrence !== "daily" && dueDate > TODAY_KEY) setDueDate(TODAY_KEY);
    setRecurrence(value);
  }

  // For an appliance, the generic category alone isn't enough to pick a
  // default life — fill it in once the user types a recognizable name
  // (e.g. "Refrigerator"), but only while they haven't entered one
  // themselves, so this never overwrites a value they already set.
  function handleSysBrandChange(text) {
    setSysBrand(text);
    if (sysCategory === "appliance" && !sysLifeYears) {
      const fallback = defaultExpectedLifeYears(sysCategory, text);
      if (fallback != null) setSysLifeYears(String(fallback));
    }
  }

  // Resolves one of the five HVAC configurations into either a single
  // category (most do need real brand/model entry, so the normal form
  // takes over from here, same as picking any other tile) or - for a
  // split system - a preview of both units it needs. Nothing is created
  // yet for the split case; see handleConfirmHvacUnits.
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
    // Otherwise "hvacStep === 'pick'" would keep matching first and this
    // page would never actually show the preview.
    setHvacStep(null);
  }

  function hvacUnitHasDetails(category) {
    const p = hvacUnitDrafts[category]?.payload;
    return !!(p?.brand && p?.model);
  }

  // Loads a pending unit's saved draft (or blank defaults) into the same
  // sysXxx/photo/warranty state the full form below reads and writes - so
  // that form can be reused as-is for a unit that doesn't exist yet.
  function openHvacUnitEditor(category) {
    const d = hvacUnitDrafts[category];
    const p = d?.payload;
    setSysCategory(category);
    setSysBrand(p?.brand || "");
    // Both units of a pair share the type picked on the previous page - it
    // isn't something that can differ or be re-picked per unit.
    setSysSystemType(hvacPendingType || "");
    setSysModel(p?.model || "");
    setSysSerial(p?.serialNumber || "");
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
    setLabelPhotoUrls(d?.labelPhotoUrls || []);
    setReceiptPhotoUrls(d?.receiptPhotoUrls || []);
    setWarrantyPhotoUrls(d?.warrantyPhotoUrls || []);
    setWarrantyList(d?.warrantyList || []);
    setHvacEditingUnit(category);
  }

  // Everything handleSubmit would do after creating a brand-new system -
  // attaching its manual, filing label/receipt/warranty photos as documents,
  // and adding its warranty rows - run here instead once "Add systems"
  // actually creates it, using the unit's saved draft.
  async function attachSystemExtras(savedSystem, { manualUrl, labelPhotoUrls: labels, receiptPhotoUrls: receipts, warrantyPhotoUrls: warrantyPhotos, warrantyList: warrantyRows }) {
    if (!savedSystem) return;
    if (manualUrl) await onAttachManual(savedSystem.id, savedSystem.brand, savedSystem.model, manualUrl);
    const name = systemName(savedSystem);
    for (const [i, url] of labels.slice(1).entries()) {
      await onAddDocument(`${name} Label ${i + 2}`, "Label", savedSystem.id, url);
    }
    for (const [i, url] of receipts.entries()) {
      const label = receipts.length > 1 ? `${name} Receipt ${i + 1}` : `${name} Receipt`;
      await onAddDocument(label, "Receipt", savedSystem.id, url);
    }
    for (const [i, url] of warrantyPhotos.entries()) {
      const label = warrantyPhotos.length > 1 ? `${name} Warranty ${i + 1}` : `${name} Warranty`;
      await onAddDocument(label, "Warranty", savedSystem.id, url);
    }
    for (const w of warrantyRows) {
      if (w.type.trim() && w.expirationDate) {
        await onAddWarranty(savedSystem.id, w.type.trim(), w.expirationDate, !!w.estimated);
      }
    }
  }

  async function handleConfirmHvacUnits() {
    setHvacError("");
    setHvacCreating(true);
    try {
      const created = [];
      for (const unit of hvacPendingUnits) {
        const d = hvacUnitDrafts[unit.category];
        const payload = d ? d.payload : { category: unit.category, brand: unit.brand, model: null, location: "", systemType: hvacPendingType || null };
        const savedSystem = await onAddSystem(payload);
        created.push(savedSystem);
        if (d) await attachSystemExtras(savedSystem, d);
      }
      setHvacBothUnits(created);
      setHvacPendingUnits(null);
      setHvacUnitDrafts({});
      setHvacPendingType(null);
    } catch {
      setHvacError("Couldn't add these systems. Try again.");
    } finally {
      setHvacCreating(false);
    }
  }

  function hvacGuideBack() {
    if (hvacGuideHistory.length === 0) return setHvacGuiding(false);
    setHvacGuideNode(hvacGuideHistory[hvacGuideHistory.length - 1]);
    setHvacGuideHistory((h) => h.slice(0, -1));
  }

  function answerHvacGuide(yes) {
    const node = HVAC_GUIDE_TREE[hvacGuideNode];
    const next = yes ? node.yes : node.no;
    if (HVAC_GUIDE_TREE[next]) {
      setHvacGuideHistory((h) => [...h, hvacGuideNode]);
      setHvacGuideNode(next);
    } else {
      setHvacSuggestedType(next);
      setHvacGuiding(false);
    }
  }

  if (kind === "system" && !categoryChosen && !hvacEditingUnit && hvacStep === "pick") {
    const current = HVAC_GUIDE_TREE[hvacGuideNode];
    return (
      <ScrollView className="flex-1 bg-[#F5F8F0] px-4" style={{ paddingTop: insets.top + 20 }} showsVerticalScrollIndicator={false}>
        <BackButton onPress={() => setHvacStep(null)} disabled={hvacCreating} className="mb-3" />
        <Text className="text-[17px] font-semibold text-stone-900 mb-1">What type of HVAC system do you have?</Text>
        <Text className="text-[12.5px] text-stone-500 mb-4">
          {hvacSuggestedType ? "Based on your answers, this looks like yours - tap to use it." : "We'll add the right unit(s) for it."}
        </Text>

        {!!hvacError && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{hvacError}</Text>}

        {hvacGuiding ? (
          <View className="rounded-lg p-3 mb-1" style={{ backgroundColor: "#EAF1F8" }}>
            <Text className="text-[12.5px] mb-3" style={{ color: "#3B5169" }}>{current.text}</Text>
            <View className="flex-row gap-2">
              <Pressable onPress={() => answerHvacGuide(true)} className="flex-1 py-2 rounded-lg items-center active:opacity-60" style={{ backgroundColor: PRIMARY }}>
                <Text className="text-[13px] font-semibold text-white">Yes</Text>
              </Pressable>
              <Pressable onPress={() => answerHvacGuide(false)} className="flex-1 py-2 rounded-lg items-center bg-white active:opacity-60" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
                <Text className="text-[13px] font-semibold text-stone-700">No</Text>
              </Pressable>
            </View>
            <Pressable onPress={hvacGuideBack} className="mt-2 active:opacity-60">
              <Text className="text-[12px] text-stone-500">{hvacGuideHistory.length === 0 ? "Cancel" : "Back"}</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View className="rounded-xl bg-white p-1.5 mb-4" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
              {Object.entries(HVAC_TYPES).map(([key, type]) => {
                const suggested = key === hvacSuggestedType;
                return (
                  <Pressable
                    key={key}
                    onPress={() => handlePickHvacType(key)}
                    disabled={hvacCreating}
                    className="flex-row items-center justify-between py-2.5 px-2.5 mb-1 rounded-lg active:opacity-60"
                    style={{ backgroundColor: suggested ? ACCENT_YELLOW : "white", borderWidth: suggested ? 1.5 : 0, borderColor: PRIMARY }}
                  >
                    <View className="flex-row items-center gap-2.5 flex-1">
                      <View className="items-center justify-center rounded-lg" style={{ width: 30, height: 30, backgroundColor: suggested ? "white" : "#F5F8F0" }}>
                        <CATEGORY_META.hvac.icon size={16} color={suggested ? PRIMARY : "#5F5B50"} />
                      </View>
                      <View className="flex-1">
                        <Text className={`text-[13.5px] text-stone-800 ${suggested ? "font-semibold" : ""}`}>{type.label}</Text>
                        {suggested ? (
                          <View className="flex-row items-center gap-1 mt-0.5">
                            <Sparkles size={11} color={PRIMARY} />
                            <Text className="text-[11px] font-semibold" style={{ color: PRIMARY }}>Suggested, based on your answers</Text>
                          </View>
                        ) : (
                          type.hint && <Text className="text-[11px] text-stone-400">{type.hint}</Text>
                        )}
                      </View>
                    </View>
                    {hvacCreating ? <ActivityIndicator size="small" color={PRIMARY} /> : <ChevronRight size={15} color={suggested ? PRIMARY : "#B8B4A8"} />}
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              onPress={() => { setHvacGuideNode("start"); setHvacGuideHistory([]); setHvacSuggestedType(null); setHvacGuiding(true); }}
              className="flex-row items-center gap-1.5 mb-6 py-1 active:opacity-60"
            >
              <HelpCircle size={14} color={PRIMARY} />
              <Text className="text-[12.5px] font-semibold" style={{ color: PRIMARY }}>Not sure? Help me choose</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    );
  }

  if (kind === "system" && !categoryChosen && !hvacEditingUnit && (hvacPendingUnits || hvacBothUnits)) {
    // Before "Add systems" is pressed, nothing exists yet - these rows are
    // just a preview (category label/icon), not real systems to open.
    const pending = !hvacBothUnits;
    const rows = pending ? hvacPendingUnits : hvacBothUnits;
    return (
      <ScrollView className="flex-1 bg-[#F5F8F0] px-4" style={{ paddingTop: insets.top + 20 }} showsVerticalScrollIndicator={false}>
        <BackButton
          onPress={pending ? () => { setHvacPendingUnits(null); setHvacUnitDrafts({}); setHvacPendingType(null); setHvacStep("pick"); } : onBack}
          disabled={hvacCreating}
          className="mb-3"
        />
        <Text className="text-[17px] font-semibold text-stone-900 mb-1">{pending ? "Add both units?" : "Both units added"}</Text>
        <Text className="text-[12.5px] text-stone-500 mb-4">
          {pending
            ? "That HVAC type includes an Indoor and an Outdoor unit - both will be added as separate systems. Tap each one to fill in its details first, or just add them as-is."
            : "Tap each one to fill in its details."}
        </Text>

        {!!hvacError && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{hvacError}</Text>}

        <View className="rounded-xl bg-white px-3 mb-6" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
          {rows.map((row, i) => {
            const meta = pending ? CATEGORY_META[row.category] : null;
            const Icon = pending ? meta.icon : systemIcon(row);
            const draftPayload = pending ? hvacUnitDrafts[row.category]?.payload : null;
            const label = pending ? draftPayload?.brand || meta.label : systemName(row);
            const done = pending ? hvacUnitHasDetails(row.category) : true;
            const rowStyle = { borderBottomWidth: i < rows.length - 1 ? 1 : 0, borderBottomColor: "#E7EEDB" };
            const inner = (
              <View className="flex-row items-center gap-2 flex-1">
                <Icon size={16} color="#5F5B50" />
                <Text className="text-[13.5px] text-stone-800 flex-1" numberOfLines={1}>{label}</Text>
              </View>
            );
            return (
              <Pressable
                key={pending ? row.category : row.id}
                onPress={() => (pending ? openHvacUnitEditor(row.category) : onOpenSystem(row.id))}
                className="flex-row items-center justify-between py-2.5 active:opacity-60"
                style={rowStyle}
              >
                {inner}
                {pending ? (
                  <View className="px-2 py-0.5 rounded-full" style={{ backgroundColor: done ? STATUS_BG.green : "#F2F0EA" }}>
                    <Text className="text-[10.5px] font-semibold" style={{ color: done ? STATUS_COLOR.green : "#9C9890" }}>
                      {done ? "Completed" : "Not started"}
                    </Text>
                  </View>
                ) : (
                  <ChevronRight size={15} color="#B8B4A8" />
                )}
              </Pressable>
            );
          })}
        </View>

        {pending && (
          <Pressable
            onPress={handleConfirmHvacUnits}
            disabled={hvacCreating}
            className="w-full py-2.5 rounded-lg items-center flex-row justify-center gap-2 active:opacity-60"
            style={{ backgroundColor: PRIMARY, opacity: hvacCreating ? 0.6 : undefined }}
          >
            {hvacCreating && <ActivityIndicator size="small" color="white" />}
            <Text className="text-[13.5px] font-semibold text-white">{hvacCreating ? "Adding..." : "Add systems"}</Text>
          </Pressable>
        )}
      </ScrollView>
    );
  }

  // Each of these groups is a tile that just opens a flat list of its own
  // real categories - picking one sets it directly, same as any other tile,
  // the group tile is only there to organize the grid below. "Roof" is the
  // one exception: it's itself one of Structure's categories (see
  // STRUCTURE_CATEGORIES) but also has its own group here (`parent:
  // "structure"`) - picking "Roof" from the Structure list opens this one
  // instead of setting a category directly, same dispatch as the top-level
  // grid uses to open Structure itself (see the nested-group check below).
  const groupPickers = [
    { name: "plumbing", step: plumbingStep, setStep: setPlumbingStep, categories: PLUMBING_CATEGORIES },
    { name: "electrical", step: electricalStep, setStep: setElectricalStep, categories: ELECTRICAL_CATEGORIES },
    { name: "structure", step: structureStep, setStep: setStructureStep, categories: STRUCTURE_CATEGORIES },
    { name: "roof", question: "What part of the roof is this?", step: roofStep, setStep: setRoofStep, categories: ROOF_CATEGORIES, parent: "structure" },
    { name: "roof_ventilation", question: "Is this an intake or exhaust vent?", step: roofVentilationStep, setStep: setRoofVentilationStep, categories: ROOF_VENTILATION_CATEGORIES, parent: "roof" },
    { name: "garage", step: garageStep, setStep: setGarageStep, categories: GARAGE_CATEGORIES },
    { name: "garden", question: "What would you like to add to your garden or backyard?", step: gardenStep, setStep: setGardenStep, categories: GARDEN_CATEGORIES },
    { name: "security", question: "What type of security or access system is this?", step: securityStep, setStep: setSecurityStep, categories: SECURITY_CATEGORIES },
    { name: "fire_safety", question: "What type of fire or life safety system is this?", step: fireSafetyStep, setStep: setFireSafetyStep, categories: FIRE_SAFETY_CATEGORIES },
  ];
  // The deepest active group - e.g. once "Roof" opens its own list inside
  // Structure's, both stay "pick" at once, and this shows Roof's (the one
  // with no active child of its own) rather than Structure's underneath it.
  const activeGroup = groupPickers.find(
    (g) => g.step === "pick" && !groupPickers.some((child) => child.parent === g.name && child.step === "pick")
  );

  if (kind === "system" && !categoryChosen && activeGroup) {
    return (
      <ScrollView className="flex-1 bg-[#F5F8F0] px-4" style={{ paddingTop: insets.top + 20 }} showsVerticalScrollIndicator={false}>
        <BackButton onPress={() => activeGroup.setStep(null)} className="mb-3" />
        <Text className="text-[17px] font-semibold text-stone-900 mb-1">
          {activeGroup.question || `What type of ${activeGroup.name} system is this?`}
        </Text>
        <Text className="text-[12.5px] text-stone-500 mb-4">We&apos;ll tailor the next page to what you&apos;re adding.</Text>
        <View className="rounded-xl bg-white p-1.5 mb-6" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
          {activeGroup.categories.map((key) => {
            const meta = CATEGORY_META[key];
            const Icon = meta.icon;
            return (
              <Pressable
                key={key}
                onPress={() => {
                  const nested = groupPickers.find((g) => g.name === key);
                  if (nested) {
                    nested.setStep("pick");
                    return;
                  }
                  setSysCategory(key);
                  setSysSystemType("");
                  const fallback = defaultExpectedLifeYears(key, sysBrand);
                  if (fallback != null) setSysLifeYears(String(fallback));
                  setCategoryChosen(true);
                  groupPickers.forEach((g) => g.setStep(null));
                }}
                className="flex-row items-center justify-between py-2.5 px-2.5 mb-1 rounded-lg active:opacity-60"
              >
                <View className="flex-row items-center gap-2.5 flex-1">
                  <View className="items-center justify-center rounded-lg" style={{ width: 30, height: 30, backgroundColor: "#F5F8F0" }}>
                    <Icon size={16} color="#5F5B50" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[13.5px] text-stone-800">{meta.label}</Text>
                    {!!meta.hint && <Text className="text-[11.5px] text-stone-400 mt-0.5">{meta.hint}</Text>}
                  </View>
                </View>
                <ChevronRight size={15} color="#B8B4A8" />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    );
  }

  if (kind === "system" && !categoryChosen && applianceStep === "pick") {
    return (
      <ScrollView className="flex-1 bg-[#F5F8F0] px-4" style={{ paddingTop: insets.top + 20 }} showsVerticalScrollIndicator={false}>
        <BackButton onPress={() => setApplianceStep(null)} className="mb-3" />
        <Text className="text-[17px] font-semibold text-stone-900 mb-1">What appliance is this?</Text>
        <Text className="text-[12.5px] text-stone-500 mb-4">You can rename it on the next page if needed.</Text>
        <View className="rounded-xl bg-white p-1.5 mb-6" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
          {[...APPLIANCE_NAMES, "Other"].map((name) => {
            const Icon = applianceIcon(name === "Other" ? "" : name);
            return (
              <Pressable
                key={name}
                onPress={() => {
                  setSysCategory("appliance");
                  setSysSystemType("");
                  if (name !== "Other") {
                    setSysBrand(name);
                    const fallback = defaultExpectedLifeYears("appliance", name);
                    if (fallback != null) setSysLifeYears(String(fallback));
                  }
                  setCategoryChosen(true);
                  setApplianceStep(null);
                }}
                className="flex-row items-center justify-between py-2.5 px-2.5 mb-1 rounded-lg active:opacity-60"
              >
                <View className="flex-row items-center gap-2.5 flex-1">
                  <View className="items-center justify-center rounded-lg" style={{ width: 30, height: 30, backgroundColor: "#F5F8F0" }}>
                    <Icon size={16} color="#5F5B50" />
                  </View>
                  <Text className="text-[13.5px] text-stone-800">{name === "Other" ? "Other appliance" : name}</Text>
                </View>
                <ChevronRight size={15} color="#B8B4A8" />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    );
  }

  if (kind === "system" && !categoryChosen && !hvacEditingUnit) {
    const options = Object.entries(CATEGORY_META).filter(
      ([key]) =>
        key !== "hvac_indoor" &&
        key !== "hvac_outdoor" &&
        key !== "faucet" &&
        key !== "sink" &&
        !RETIRED_CATEGORIES.includes(key) &&
        !PLUMBING_CATEGORIES.includes(key) &&
        !ELECTRICAL_CATEGORIES.includes(key) &&
        !STRUCTURE_CATEGORIES.includes(key) &&
        !ROOF_CATEGORIES.includes(key) &&
        !ROOF_VENTILATION_CATEGORIES.includes(key) &&
        !GARAGE_CATEGORIES.includes(key) &&
        !GARDEN_CATEGORIES.includes(key) &&
        !SECURITY_CATEGORIES.includes(key) &&
        !FIRE_SAFETY_CATEGORIES.includes(key)
    );
    return (
      <ScrollView className="flex-1 bg-[#F5F8F0] px-4" style={{ paddingTop: insets.top + 20 }} showsVerticalScrollIndicator={false}>
        <BackButton onPress={guardLeave(onBack)} className="mb-3" />
        <Text className="text-[17px] font-semibold text-stone-900 mb-1">What type of system is this?</Text>
        <Text className="text-[12.5px] text-stone-500 mb-4">We&apos;ll tailor the next page to what you&apos;re adding.</Text>
        <View className="flex-row flex-wrap gap-2 mb-6">
          {options.map(([key, meta]) => {
            const Icon = meta.icon;
            return (
              <Pressable
                key={key}
                onPress={() => {
                  if (key === "hvac") {
                    setHvacStep("pick");
                    return;
                  }
                  if (key === "plumbing") {
                    setPlumbingStep("pick");
                    return;
                  }
                  if (key === "electrical") {
                    setElectricalStep("pick");
                    return;
                  }
                  if (key === "structure") {
                    setStructureStep("pick");
                    return;
                  }
                  if (key === "garage") {
                    setGarageStep("pick");
                    return;
                  }
                  if (key === "garden") {
                    setGardenStep("pick");
                    return;
                  }
                  if (key === "security") {
                    setSecurityStep("pick");
                    return;
                  }
                  if (key === "fire_safety") {
                    setFireSafetyStep("pick");
                    return;
                  }
                  if (key === "appliance") {
                    setApplianceStep("pick");
                    return;
                  }
                  setSysCategory(key);
                  // The previous category's type (e.g. "tankless") means
                  // nothing under a different one.
                  setSysSystemType("");
                  const fallback = defaultExpectedLifeYears(key, sysBrand);
                  if (fallback != null) setSysLifeYears(String(fallback));
                  setCategoryChosen(true);
                }}
                className="items-center justify-center rounded-xl py-3 px-2 active:opacity-60"
                style={{ flexBasis: "31%", flexGrow: 1, backgroundColor: "white", borderWidth: 1, borderColor: "#E0E8D3" }}
              >
                <Icon size={20} color="#5F5B50" />
                <Text className="text-[11.5px] font-semibold mt-1.5 text-center" style={{ color: "#5F5B50" }} numberOfLines={2}>
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {leaveDialog}
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
    <ScrollView
      className="flex-1 bg-[#F5F8F0] px-4"
      style={{ paddingTop: insets.top + 20 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Back from a new system abandons it: the form is rebuilt empty and
          shows the type page again, so nothing typed or uploaded here is still
          there for the next system.
          Back out of a pending HVAC unit's details just discards this visit's
          edits and returns to the two-unit overview - nothing to abandon, since
          nothing here was created yet either way. */}
      <BackButton
        onPress={
          hvacEditingUnit
            ? () => setHvacEditingUnit(null)
            : guardLeave(() => (kind === "system" && !isEdit ? onDiscardDraft(categoryPickerFor(sysCategory)) : onBack()))
        }
        className="mb-3"
      />

      {!!hint && (
        <View className="rounded-lg px-3 py-2 mb-3" style={{ backgroundColor: "#EAF1F8" }}>
          <Text className="text-[12px]" style={{ color: "#3B5169" }}>{hint}</Text>
        </View>
      )}

      <Text className="text-[17px] font-semibold text-stone-900 mb-4">{titles[kind]}</Text>

      <ItemFields
        kind={kind} systems={systems}
        title={title} setTitle={setTitle}
        notes={notes} setNotes={setNotes}
        dueDate={dueDate} setDueDate={setDueDate}
        recurrence={recurrence} setRecurrence={handleRecurrenceChange}
        amount={amount} setAmount={setAmount}
        amountCheck={amountCheck}
        expenseDate={expenseDate} setExpenseDate={setExpenseDate}
        showExpenseTime={showExpenseTime}
        expenseTime={expenseTime} setExpenseTime={setExpenseTime}
        expenseTimeUnit={expenseTimeUnit} setExpenseTimeUnit={setExpenseTimeUnit}
        category={category} setCategory={setCategory}
        systemId={systemId} setSystemId={setSystemId}
        docType={docType} setDocType={setDocType}
        photoUrl={photoUrl} setPhotoUrl={setPhotoUrl}
        labelPhotoUrls={labelPhotoUrls} setLabelPhotoUrls={setLabelPhotoUrls}
        expenseReceiptUrl={expenseReceiptUrl} setExpenseReceiptUrl={setExpenseReceiptUrl}
        sysBrand={sysBrand} setSysBrand={handleSysBrandChange}
        sysSystemType={sysSystemType} setSysSystemType={setSysSystemType}
        sysModel={sysModel} setSysModel={setSysModel}
        sysSerial={sysSerial} setSysSerial={setSysSerial}
        sysCategory={sysCategory} setSysCategory={setSysCategory}
        sysLocation={sysLocation} setSysLocation={setSysLocation}
        sysPurchaseDate={sysPurchaseDate} setSysPurchaseDate={setSysPurchaseDate}
        sysPurchasePrice={sysPurchasePrice} setSysPurchasePrice={setSysPurchasePrice}
        sysLifeYears={sysLifeYears} setSysLifeYears={setSysLifeYears}
        lifeCheck={lifeCheck}
        sysReplacementCost={sysReplacementCost} setSysReplacementCost={setSysReplacementCost}
        sysWarranty={sysWarranty} setSysWarranty={setSysWarranty}
        warranties={warrantyList} setWarranties={setWarrantyList}
        sysWarrantyRegistered={sysWarrantyRegistered} setSysWarrantyRegistered={setSysWarrantyRegistered}
        sysFilterSize={sysFilterSize} setSysFilterSize={setSysFilterSize}
        sysGutterType={sysGutterType} setSysGutterType={setSysGutterType}
        sysDownspoutType={sysDownspoutType} setSysDownspoutType={setSysDownspoutType}
        sysCondition={sysCondition} setSysCondition={setSysCondition}
        sysSize={sysSize} setSysSize={setSysSize}
        sysManualUrl={sysManualUrl} setSysManualUrl={setSysManualUrl}
        receiptPhotoUrls={receiptPhotoUrls} setReceiptPhotoUrls={setReceiptPhotoUrls}
        warrantyPhotoUrls={warrantyPhotoUrls} setWarrantyPhotoUrls={setWarrantyPhotoUrls}
        houseYearBuilt={houseYearBuilt}
        hideCategoryPicker={kind === "system" && !isEdit}
        showSystemTypePicker
      />

      {!!error && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</Text>}

      <Pressable
        onPress={handleSubmit}
        className="w-full py-2.5 rounded-lg items-center active:opacity-60"
        style={{ backgroundColor: PRIMARY }}
      >
        <Text className="text-[13.5px] font-semibold text-white">
          {flagged && flagged.level !== "blocked" ? "Save anyway" : isEdit ? "Save changes" : "Save"}
        </Text>
      </Pressable>

      {isEdit && (
        <Pressable
          onPress={handleDelete}
          className="w-full py-2.5 rounded-lg mt-2 items-center active:opacity-60"
          style={{
            borderWidth: 1,
            borderColor: "#F0C9C9",
            backgroundColor: confirmingDelete ? STATUS_BG.red : "white",
          }}
        >
          <Text className="text-[13.5px] font-semibold" style={{ color: STATUS_COLOR.red }}>
            {confirmingDelete ? "Tap again to delete" : `Delete ${KIND_NOUNS[kind]}`}
          </Text>
        </Pressable>
      )}

      {/* Mounted only while open, so each time starts at the dialog's defaults. */}
      {kind === "system" && isEdit && deleteSystemOpen && (
        <DeleteSystemModal
          visible
          name={systemName(item)}
          documents={deleteSystemDocs}
          tasks={deleteSystemTasks}
          onClose={() => setDeleteSystemOpen(false)}
          onChoose={async (options) => {
            await onDeleteSystem(item.id, options);
            onBack();
          }}
        />
      )}

      {leaveDialog}

      <View style={{ height: 24 }} />
    </ScrollView>
    </KeyboardAvoidingView>
  );
}
