import { useState } from "react";
import { View, Text, TextInput, Pressable, Platform } from "react-native";
import { useRouter } from "expo-router";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Picker } from "@react-native-picker/picker";
import { Sparkles, Calculator, X, Plus, ChevronDown } from "lucide-react-native";
import { PRIMARY, ACCENT_YELLOW, STATUS_COLOR, CATEGORY_META, RETIRED_CATEGORIES, ROOMS, FILTER_OPTIONS, RECURRENCE_OPTIONS, EXPENSE_CATEGORIES, GUTTER_TYPES, DOWNSPOUT_TYPES, TASK_TITLE_MAX_LENGTH, isBillCategory, systemName, isHouseBuiltCategory } from "../lib/constants.js";
import { TODAY } from "../lib/forecast.js";
import { scanSystemLabel, scanWarrantyDocs } from "../lib/db.js";
import { manufactureDateToInstalled, MANUFACTURE_DATE_NOTE } from "../lib/manufacture-date.js";
import { isManualsLibUrl } from "../lib/manual-links.js";
import { scannedModelNumber, labelFillSummary, docsFillSummary } from "../lib/scan-result.js";
import { useAiFill } from "../lib/ai-fill.js";
import AiFillNote, { AiFillSuccess } from "./AiFillNote.js";
import PhotoPicker from "./PhotoPicker.js";
import MultiPhotoPicker from "./MultiPhotoPicker.js";
import SelectModal from "./SelectModal.js";
import CurrencyInput from "./CurrencyInput.js";
import FieldWarning from "./FieldWarning.js";
import TimeSpentField from "./TimeSpentField.js";
import SystemTypePicker from "./SystemTypePicker.js";
import { HVAC_TYPES } from "../lib/system-types.js";
import { systemFields, CONDITION_OPTIONS, conditionLabel } from "../lib/system-fields.js";

const fieldStyle = { borderWidth: 1, borderColor: "#E0E8D3" };
const pickerBoxStyle = { borderWidth: 1, borderColor: "#E0E8D3", borderRadius: 8, overflow: "hidden" };

const WARRANTY_TYPES = ["General", "Parts", "Labor", "Replacement"];

// Photos of a system's label that can be read together in one auto-fill (the
// model number and serial number are often in different places on the unit).
export const MAX_LABEL_PHOTOS = 4;

function formatDuration(months) {
  return months % 12 === 0 ? `${months / 12}-year` : `${months}-month`;
}

function formatMonthYear(dateStr) {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

// The single systems.warranty_expiration column (used elsewhere in the app
// as a one-line "is this still covered" summary) is derived from whichever
// of this system's warranty entries expires latest.
function latestExpiration(list) {
  const dates = list.map((w) => w.expirationDate).filter(Boolean);
  return dates.length ? dates.reduce((max, d) => (d > max ? d : max)) : "";
}

function monthsBetween(purchaseDate, expirationDate) {
  if (!purchaseDate || !expirationDate) return null;
  const p = new Date(`${purchaseDate}T00:00:00`);
  const e = new Date(`${expirationDate}T00:00:00`);
  return (e.getFullYear() - p.getFullYear()) * 12 + (e.getMonth() - p.getMonth());
}

function monthsToUnit(months) {
  if (!months || months <= 0) return { value: "", unit: "years" };
  return months % 12 === 0 ? { value: String(months / 12), unit: "years" } : { value: String(months), unit: "months" };
}

// Warranty length is entered as a duration (years or months) rather than an exact
// date — the expiration is derived from purchaseDate + duration, since that's how
// warranties are actually specified ("5-year parts warranty"), not as a calendar date.
function computeExpiration(purchaseDate, durationValue, durationUnit) {
  const n = parseFloat(durationValue);
  if (!purchaseDate || !durationValue || Number.isNaN(n) || n <= 0) return "";
  const months = Math.round(durationUnit === "years" ? n * 12 : n);
  const d = new Date(`${purchaseDate}T00:00:00`);
  d.setMonth(d.getMonth() + months);
  return dateKey(d);
}

// Reconstructs a duration (value+unit) for a persisted or AI-extracted warranty row
// that only carries an absolute expirationDate, so the UI can always show a duration
// input instead of a raw date.
export function initWarrantyRow(w, purchaseDate) {
  const { value, unit } = monthsToUnit(monthsBetween(purchaseDate, w.expirationDate));
  return { id: w.id, type: w.type, expirationDate: w.expirationDate || "", estimated: w.estimated, durationValue: value, durationUnit: unit };
}

// "YYYY-MM-DD" for a date as the phone's own calendar sees it. toISOString()
// gives the UTC date instead, which is a different day for part of every
// evening (or morning, east of Greenwich) - a picked date could save as the
// day before or after.
function dateKey(date) {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

// `maxDate` ("YYYY-MM-DD", optional) is the latest date the picker lets you choose.
// An `optional` field with no date shows "Not set"; tapping it sets today's
// date, so the date the picker then shows is the date that is actually kept
// (the picker only reports a change when the date differs from what it shows,
// so leaving it on its default would have saved nothing at all).
export function DateField({ label, value, onChange, optional, maxDate }) {
  const [androidOpen, setAndroidOpen] = useState(false);
  // Driven by the value alone, so a date that arrives some other way (an AI
  // scan filling it in) is shown, and clearing it puts "Not set" back.
  const active = !optional || !!value;
  const dateObj = value ? new Date(`${value}T00:00:00`) : new Date();
  const maximumDate = maxDate ? new Date(`${maxDate}T00:00:00`) : undefined;

  function handleChange(event, selected) {
    if (Platform.OS === "android") setAndroidOpen(false);
    if (event.type === "dismissed") return;
    if (selected) onChange(dateKey(selected));
  }

  function handleClear() {
    onChange("");
  }

  if (!active) {
    return (
      <View className="mb-2">
        {label && <Text className="text-[11px] text-stone-500 mb-1">{label}</Text>}
        <Pressable onPress={() => onChange(dateKey(new Date()))} className="w-full px-3 py-2 rounded-lg active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px]" style={{ color: "#9C978C" }}>Not set — tap to add a date</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="mb-2">
      {label && (
        <View className="flex-row items-center justify-between mb-1">
          <Text className="text-[11px] text-stone-500">{label}</Text>
          {optional && (
            <Pressable className="active:opacity-60" onPress={handleClear} hitSlop={8}>
              <Text className="text-[11px] font-semibold" style={{ color: STATUS_COLOR.red }}>Clear</Text>
            </Pressable>
          )}
        </View>
      )}
      {Platform.OS === "android" && (
        <Pressable onPress={() => setAndroidOpen(true)} className="w-full px-3 py-2 rounded-lg active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] text-stone-800">
            {value ? dateObj.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Select date"}
          </Text>
        </Pressable>
      )}
      {(Platform.OS === "ios" || androidOpen) && (
        <DateTimePicker
          value={dateObj}
          mode="date"
          maximumDate={maximumDate}
          display={Platform.OS === "ios" ? "compact" : "default"}
          onChange={handleChange}
          style={Platform.OS === "ios" ? { alignSelf: "flex-start" } : undefined}
        />
      )}
    </View>
  );
}

export default function ItemFields({
  kind, systems,
  title, setTitle,
  notes, setNotes,
  dueDate, setDueDate,
  recurrence, setRecurrence,
  amount, setAmount,
  amountCheck,
  expenseDate, setExpenseDate,
  // The owner's time on the job (hidden for household bills and hired jobs).
  showExpenseTime, expenseTime, setExpenseTime, expenseTimeUnit, setExpenseTimeUnit,
  category, setCategory,
  systemId, setSystemId,
  docType, setDocType,
  photoUrl, setPhotoUrl,
  // A system's label photos (the first is the system's own photo).
  labelPhotoUrls = [], setLabelPhotoUrls,
  expenseReceiptUrl, setExpenseReceiptUrl,
  sysBrand, setSysBrand,
  sysSystemType, setSysSystemType,
  sysModel, setSysModel,
  sysSerial, setSysSerial,
  sysCategory, setSysCategory,
  sysLocation, setSysLocation,
  sysPurchaseDate, setSysPurchaseDate,
  sysPurchasePrice, setSysPurchasePrice,
  sysLifeYears, setSysLifeYears,
  lifeCheck,
  sysReplacementCost, setSysReplacementCost,
  setSysWarranty,
  warranties, setWarranties,
  sysWarrantyRegistered, setSysWarrantyRegistered,
  sysFilterSize, setSysFilterSize,
  sysGutterType, setSysGutterType,
  sysDownspoutType, setSysDownspoutType,
  // How it is doing and how big it is - only for the types that ask for them
  // (see system-fields.js).
  sysCondition, setSysCondition,
  sysSize, setSysSize,
  sysManualUrl, setSysManualUrl,
  receiptPhotoUrls, setReceiptPhotoUrls,
  warrantyPhotoUrls, setWarrantyPhotoUrls,
  hideCategoryPicker,
  // With the category picker hidden, still show the type picker beneath it
  // (the add page: the category was just chosen on the page before). Left
  // off by onboarding, whose step already says what the system is.
  showSystemTypePicker,
  hidePhotoSection,
  // Set by a parent that runs its own label scan (onboarding); otherwise the
  // add/edit form tracks it here. The label-derived "Date installed", so the
  // note below the field shows only while the field still holds that date.
  labelPurchaseDate,
  // The year the house was built (house-built systems like a chimney take it as their install date).
  houseYearBuilt,
}) {
  const router = useRouter();
  // A chimney (or any house-built system): just a photo, no label/serial/warranty.
  const houseBuilt = kind === "system" && isHouseBuiltCategory(sysCategory);
  // Free plan: 10 AI auto-fills in total, shared by both buttons below.
  const aiFill = useAiFill();
  const [fillLimitHit, setFillLimitHit] = useState(false);
  const fillBlocked = aiFill.isFreePlan && (aiFill.exhausted || fillLimitHit);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState("");
  // What the last label read filled in ({ message, hint }) - the green
  // confirmation under the button. Cleared (with the error and the manual
  // note) whenever the label photos change, since it described the old ones.
  const [scanSummary, setScanSummary] = useState(null);
  const [localLabelDate, setLocalLabelDate] = useState("");
  const labelDate = labelPurchaseDate !== undefined ? labelPurchaseDate : localLabelDate;
  const dateIsFromLabel = !!labelDate && sysPurchaseDate === labelDate;
  const [scanningWarranty, setScanningWarranty] = useState(false);
  const [warrantyScanError, setWarrantyScanError] = useState("");
  const [docsSummary, setDocsSummary] = useState("");
  const [warrantyEstimate, setWarrantyEstimate] = useState(null);
  const [warrantyTypeDropdownIndex, setWarrantyTypeDropdownIndex] = useState(null);
  const [warrantyBlockedMessage, setWarrantyBlockedMessage] = useState("");
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [recurrenceDropdownOpen, setRecurrenceDropdownOpen] = useState(false);
  const [systemDropdownOpen, setSystemDropdownOpen] = useState(false);
  const [docTypeDropdownOpen, setDocTypeDropdownOpen] = useState(false);
  const [expenseCategoryDropdownOpen, setExpenseCategoryDropdownOpen] = useState(false);
  const [roofTypeDropdownOpen, setRoofTypeDropdownOpen] = useState(false);
  const [conditionDropdownOpen, setConditionDropdownOpen] = useState(false);
  const [gutterTypeDropdownOpen, setGutterTypeDropdownOpen] = useState(false);
  const [downspoutTypeDropdownOpen, setDownspoutTypeDropdownOpen] = useState(false);
  // Which details this type of system has - a roof or a fence has no model
  // or serial number, and is described by its material, condition and size
  // instead (see system-fields.js).
  const fields = systemFields(sysCategory, sysSystemType);
  // A field a type doesn't have still shows if the system already holds a
  // value in it (typed before, or a name given in onboarding), so it can be
  // read and cleared rather than silently kept out of sight.
  const showBrand = fields.brand !== null || !!sysBrand?.trim();
  const brandField = fields.brand || { label: "Name", placeholder: "e.g. Back fence" };
  const showModel = fields.model !== null || !!sysModel?.trim();
  const modelField = fields.model || systemFields("").model;
  const showSerial = fields.serial !== null || !!sysSerial?.trim();
  const serialField = fields.serial || systemFields("").serial;
  const typeField = fields.typeField;

  // A different set of label photos means the last read (its confirmation, its
  // error, the manual it found) described photos that are no longer all there.
  function handleLabelPhotosChange(urls) {
    setLabelPhotoUrls(urls);
    setScanError("");
    setScanSummary(null);
    setSysManualUrl("");
  }

  function clearDocsNotes() {
    setWarrantyScanError("");
    setDocsSummary("");
    setWarrantyEstimate(null);
  }

  function handleReceiptPhotosChange(urls) {
    setReceiptPhotoUrls(urls);
    clearDocsNotes();
  }

  function handleWarrantyPhotosChange(urls) {
    setWarrantyPhotoUrls(urls);
    clearDocsNotes();
  }

  async function handleScan() {
    if (fillBlocked || labelPhotoUrls.length === 0) return;
    setScanning(true);
    setScanError("");
    setScanSummary(null);
    setSysManualUrl("");
    try {
      const result = await scanSystemLabel(labelPhotoUrls);
      // The Model field only ever gets the model number — never the
      // manufacturer's name in front of it.
      const modelNumber = scannedModelNumber(result.brand, result.model);
      // What actually landed in the form, field by field. The confirmation
      // and the error are both worked out from this, so they can't disagree
      // with what the fields show (e.g. an error while the serial # got filled).
      const filled = [];
      if (sysCategory !== "appliance" && result.brand) {
        // For an appliance, `brand` holds the appliance's own name (e.g.
        // "Dishwasher" — it's what the icon and list label key off), so a
        // scanned manufacturer must not replace it.
        setSysBrand(result.brand);
        filled.push("brand");
      }
      if (modelNumber) {
        setSysModel(modelNumber);
        filled.push("model number");
      }
      if (result.serialNumber) {
        setSysSerial(result.serialNumber);
        filled.push("serial number");
      }
      // Default "Date installed" to the label's manufacture date — but only
      // into an empty field (or one still holding a previous label date), so
      // a date the user typed or a receipt supplied is never overwritten.
      const fromLabel = manufactureDateToInstalled(result.manufactureDate);
      if (fromLabel && (!sysPurchaseDate || dateIsFromLabel)) {
        handlePurchaseDateChange(fromLabel);
        setLocalLabelDate(fromLabel);
        filled.push("date installed");
      }
      // Confirming the type already chosen (e.g. "appliance") changes nothing
      // visible, so it only counts when the scan actually switched it.
      if (result.category && result.category !== sysCategory) {
        setSysCategory(result.category);
        filled.push("system type");
      }
      if (result.manualUrl) setSysManualUrl(result.manualUrl);
      const summary = labelFillSummary(filled, { foundModel: !!modelNumber, foundSerial: !!result.serialNumber });
      if (summary) {
        setScanSummary(summary);
      } else {
        setScanError("Couldn't read the label clearly. Try a closer, well-lit photo, or fill it in manually.");
      }
    } catch (err) {
      if (err?.limitReached) setFillLimitHit(true);
      else setScanError("AI scan failed. You can fill in the fields manually.");
    } finally {
      setScanning(false);
      aiFill.refresh();
    }
  }

  async function handleScanWarrantyDocs() {
    if (fillBlocked) return;
    setScanningWarranty(true);
    clearDocsNotes();
    try {
      const result = await scanWarrantyDocs({
        receiptPhotoUrls,
        warrantyPhotoUrls,
        brand: sysBrand || undefined,
        model: sysModel || undefined,
        category: sysCategory || undefined,
        purchaseDate: sysPurchaseDate || undefined,
      });
      const purchaseDate = result.purchaseDate || sysPurchaseDate;
      if (result.purchaseDate) setSysPurchaseDate(result.purchaseDate);
      if (result.purchasePrice != null) setSysPurchasePrice(String(result.purchasePrice));
      const found = result.warranties || [];
      const confident = found.filter((w) => !w.estimated);
      const estimate = found.find((w) => w.estimated);
      if (confident.length > 0) {
        const withDuration = confident.map((w) => initWarrantyRow(w, purchaseDate));
        setWarranties(withDuration);
        setSysWarranty(latestExpiration(withDuration));
      }
      if (estimate) setWarrantyEstimate(estimate);
      // A confirmation for what was filled in; an error only when the read
      // turned up nothing at all (a suggested estimate counts as something).
      const summary = docsFillSummary({
        purchaseDate: !!result.purchaseDate,
        purchasePrice: result.purchasePrice != null,
        warrantyCount: confident.length,
      });
      if (summary) setDocsSummary(summary);
      else if (!estimate) {
        setWarrantyScanError("Couldn't find a purchase date, price, or warranty info there. You can fill them in manually.");
      }
    } catch (err) {
      if (err?.limitReached) setFillLimitHit(true);
      else setWarrantyScanError("AI scan failed. You can fill in the fields manually.");
    } finally {
      setScanningWarranty(false);
      aiFill.refresh();
    }
  }

  function acceptWarrantyEstimate() {
    const { value, unit } = monthsToUnit(warrantyEstimate.durationMonths);
    const next = [...warranties, {
      type: warrantyEstimate.type,
      expirationDate: warrantyEstimate.expirationDate,
      estimated: true,
      durationValue: value,
      durationUnit: unit,
    }];
    setWarranties(next);
    setSysWarranty(latestExpiration(next));
    setWarrantyEstimate(null);
  }

  function addWarrantyRow() {
    if (!sysPurchaseDate) {
      setWarrantyBlockedMessage("Add the date installed above before adding a warranty — the expiration is calculated from it.");
      return;
    }
    setWarrantyBlockedMessage("");
    setWarranties([...warranties, { type: "General", durationValue: "", durationUnit: "years", expirationDate: "" }]);
  }

  function updateWarrantyRow(index, patch) {
    const next = warranties.map((w, i) => {
      if (i !== index) return w;
      const merged = { ...w, ...patch };
      merged.expirationDate = computeExpiration(sysPurchaseDate, merged.durationValue, merged.durationUnit);
      return merged;
    });
    setWarranties(next);
    setSysWarranty(latestExpiration(next));
  }

  function removeWarrantyRow(index) {
    const next = warranties.filter((_, i) => i !== index);
    setWarranties(next);
    setSysWarranty(latestExpiration(next));
  }

  function handlePurchaseDateChange(date) {
    setSysPurchaseDate(date);
    setWarrantyBlockedMessage("");
    if (!date) return;
    const next = warranties.map((w) =>
      w.durationValue ? { ...w, expirationDate: computeExpiration(date, w.durationValue, w.durationUnit) } : w
    );
    setWarranties(next);
    setSysWarranty(latestExpiration(next));
  }

  return (
    <>
      {(kind === "task" || kind === "doc" || kind === "furniture") && (
        <>
          <Text className="text-[11px] text-stone-500 mb-1">
            {kind === "task" ? "Task Name" : kind === "furniture" ? "Furniture name" : "Document label"}
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={
              kind === "task" ? "e.g. Replace air filter" :
              kind === "furniture" ? "e.g. Sofa, Dining table" :
              "e.g. Water heater receipt"
            }
            maxLength={kind === "task" ? TASK_TITLE_MAX_LENGTH : undefined}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={fieldStyle}
          />
          {kind === "task" && (
            <Text className="text-[11px] text-stone-400 mb-2 text-right" style={{ marginTop: -8 }}>
              {title.length}/{TASK_TITLE_MAX_LENGTH}
            </Text>
          )}
        </>
      )}

      {kind === "task" && (
        <>
          <DateField label="Start date" value={dueDate} onChange={setDueDate} />
          <Text className="text-[11px] text-stone-500 mb-1">Repeat</Text>
          <Pressable
            onPress={() => setRecurrenceDropdownOpen(true)}
            className="w-full mb-2 flex-row items-center justify-between px-3 py-2.5 rounded-lg active:opacity-60"
            style={fieldStyle}
          >
            <Text className="text-[13.5px] text-stone-800">
              {RECURRENCE_OPTIONS.find((r) => r.key === recurrence)?.label || "Does not repeat"}
            </Text>
            <ChevronDown size={14} color="#78716c" />
          </Pressable>
          <SelectModal
            visible={recurrenceDropdownOpen}
            title="Repeat"
            options={[{ value: "", label: "Does not repeat" }, ...RECURRENCE_OPTIONS.map((r) => ({ value: r.key, label: r.label }))]}
            selectedValue={recurrence || ""}
            onSelect={(value) => {
              setRecurrence(value);
              setRecurrenceDropdownOpen(false);
            }}
            onClose={() => setRecurrenceDropdownOpen(false)}
          />
          <Text className="text-[11px] text-stone-500 mb-1">Notes (optional)</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Add any extra details about this task..."
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={[fieldStyle, { minHeight: 90 }]}
          />
        </>
      )}

      {kind === "expense" && (
        <>
          <Text className="text-[11px] text-stone-500 mb-1">Amount</Text>
          <CurrencyInput value={amount} onChangeText={setAmount} placeholder="120" className="w-full mb-2 rounded-lg" />
          <FieldWarning check={amountCheck} />
          <Text className="text-[11px] text-stone-500 mb-1">Category</Text>
          <Pressable
            onPress={() => setExpenseCategoryDropdownOpen(true)}
            className="w-full mb-2 flex-row items-center justify-between px-3 py-2.5 rounded-lg active:opacity-60"
            style={fieldStyle}
          >
            <Text className="text-[13.5px] text-stone-800">{category}</Text>
            <ChevronDown size={14} color="#78716c" />
          </Pressable>
          <SelectModal
            visible={expenseCategoryDropdownOpen}
            title="Expense category"
            options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))}
            selectedValue={category}
            onSelect={(value) => {
              setCategory(value);
              setExpenseCategoryDropdownOpen(false);
            }}
            onClose={() => setExpenseCategoryDropdownOpen(false)}
          />
          <DateField label="Date" value={expenseDate} onChange={setExpenseDate} maxDate={TODAY.toISOString().slice(0, 10)} />
          <Text className="text-[11px] text-stone-500 mb-1">Note</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={isBillCategory(category) ? "e.g. October bill" : "e.g. Gutter cleaning"}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={fieldStyle}
          />
          {showExpenseTime && (
            <TimeSpentField
              label="Time you spent (optional)"
              hint="Adds to the time-spent chart on the Costs page."
              value={expenseTime}
              onChangeText={setExpenseTime}
              unit={expenseTimeUnit}
              onChangeUnit={setExpenseTimeUnit}
            />
          )}

          <Text className="text-[11px] text-stone-500 mb-1">Receipt photo (optional)</Text>
          <PhotoPicker photoUrl={expenseReceiptUrl} onChange={setExpenseReceiptUrl} />
          <Text className="text-[11px] text-stone-400 mb-2" style={{ marginTop: -8 }}>
            Filed under Documents → Maintenance Invoices.
          </Text>
        </>
      )}

      {kind === "doc" && (
        <>
          <Pressable
            onPress={() => setDocTypeDropdownOpen(true)}
            className="w-full mb-2 flex-row items-center justify-between px-3 py-2.5 rounded-lg active:opacity-60"
            style={fieldStyle}
          >
            <Text className="text-[13.5px] text-stone-800">{docType}</Text>
            <ChevronDown size={14} color="#78716c" />
          </Pressable>
          <SelectModal
            visible={docTypeDropdownOpen}
            title="Document type"
            options={["Receipt", "Warranty", "Invoice", "Manual", "Maintenance Invoice", "Label"].map((t) => ({ value: t, label: t }))}
            selectedValue={docType}
            onSelect={(value) => {
              setDocType(value);
              setDocTypeDropdownOpen(false);
            }}
            onClose={() => setDocTypeDropdownOpen(false)}
          />

          <Text className="text-[11px] text-stone-500 mb-1">Photo (required)</Text>
          <PhotoPicker photoUrl={photoUrl} onChange={setPhotoUrl} />
        </>
      )}

      {(kind === "task" || (kind === "expense" && !isBillCategory(category)) || kind === "doc") && (
        <>
          <Text className="text-[11px] text-stone-500 mb-1">System</Text>
          <Pressable
            onPress={() => setSystemDropdownOpen(true)}
            className="w-full mb-3 flex-row items-center justify-between px-3 py-2.5 rounded-lg active:opacity-60"
            style={fieldStyle}
          >
            <Text className="text-[13.5px] text-stone-800">
              {systemId ? systemName(systems.find((s) => s.id === systemId)) : "General"}
            </Text>
            <ChevronDown size={14} color="#78716c" />
          </Pressable>
          <SelectModal
            visible={systemDropdownOpen}
            title="System"
            options={[
              { value: "", label: "General" },
              ...systems.filter((s) => !s.archived).map((s) => ({ value: s.id, label: systemName(s) })),
            ]}
            selectedValue={systemId}
            onSelect={(value) => {
              setSystemId(value);
              setSystemDropdownOpen(false);
            }}
            onClose={() => setSystemDropdownOpen(false)}
          />
        </>
      )}

      {kind === "system" && (
        <>
          {!hidePhotoSection && houseBuilt && (
            <MultiPhotoPicker label="Photo" photoUrls={labelPhotoUrls} onChange={handleLabelPhotosChange} max={1} />
          )}
          {/* No label to read on a roof, a fence or a deck, so: one plain photo,
              or none at all (see `photo` in system-fields.js). */}
          {!hidePhotoSection && !houseBuilt && typeof fields.photo === "string" && (
            <MultiPhotoPicker label={fields.photo} photoUrls={labelPhotoUrls} onChange={handleLabelPhotosChange} max={1} />
          )}
          {!hidePhotoSection && !houseBuilt && fields.photo === undefined && (
            <>
              {/* Several photos can be read together: the model number and the
                  serial number are often on different parts of the unit. The
                  first one is also the system's own photo. */}
              <MultiPhotoPicker label="Label photos" photoUrls={labelPhotoUrls} onChange={handleLabelPhotosChange} max={MAX_LABEL_PHOTOS} />
              <Text className="text-[11px] text-stone-400 mb-2" style={{ marginTop: -8 }}>
                Model and serial numbers are often in different spots. Add a photo of each.
              </Text>

              {labelPhotoUrls.length > 0 && (
                <Pressable
                  onPress={handleScan}
                  disabled={scanning || fillBlocked}
                  className="w-full mb-3 flex-row items-center justify-center gap-1.5 py-2 rounded-lg active:opacity-60"
                  style={{ backgroundColor: ACCENT_YELLOW, opacity: scanning || fillBlocked ? 0.6 : undefined }}
                >
                  <Sparkles size={15} color={PRIMARY} />
                  <Text className="text-[12.5px] font-semibold" style={{ color: PRIMARY }}>
                    {scanning ? "Reading label..." : "Auto-fill with AI"}
                  </Text>
                </Pressable>
              )}
              {labelPhotoUrls.length > 0 && <AiFillNote limitHit={fillLimitHit} onUpgrade={() => router.push("/account/plan")} />}
              {!!scanError && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{scanError}</Text>}
              {!!scanSummary && <AiFillSuccess message={scanSummary.message} />}
              {!!scanSummary?.hint && <Text className="text-[11.5px] text-stone-500 mb-2">{scanSummary.hint}</Text>}
              {sysManualUrl && (
                <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.green }}>
                  {isManualsLibUrl(sysManualUrl)
                    ? "Found this model's manual on ManualsLib — a link to it will be added to this system's Documents when you save."
                    : "Found the owner's manual — it'll be attached to this system's Documents when you save."}
                </Text>
              )}
            </>
          )}

          {/* A system is identified by what it is and who made it, in that
              order - the same order its name reads in every list ("Water
              heater (Rheem)"). The type comes first: a dropdown when editing.
              While adding there is no such field - the type was just picked
              on the previous page and is in this page's heading - and
              onboarding's step already says what the system is. */}
          {!hideCategoryPicker && (
            <>
              <Text className="text-[11px] text-stone-500 mb-1">System</Text>
              <Pressable
                onPress={() => setCategoryDropdownOpen(true)}
                className="w-full mb-2 flex-row items-center justify-between px-3 py-2.5 rounded-lg active:opacity-60"
                style={fieldStyle}
              >
                <Text className="text-[13.5px] text-stone-800">{CATEGORY_META[sysCategory]?.label || "Select type"}</Text>
                <ChevronDown size={14} color="#78716c" />
              </Pressable>
              <SelectModal
                visible={categoryDropdownOpen}
                title="System"
                options={Object.entries(CATEGORY_META)
                  .filter(([key]) => key !== "hvac" && (!RETIRED_CATEGORIES.includes(key) || key === sysCategory))
                  .map(([key, meta]) => ({ value: key, label: meta.label }))}
                selectedValue={sysCategory}
                onSelect={(value) => {
                  setSysCategory(value);
                  // The previous category's type (e.g. "tankless") means
                  // nothing under a different one.
                  setSysSystemType("");
                  setCategoryDropdownOpen(false);
                }}
                onClose={() => setCategoryDropdownOpen(false)}
              />
            </>
          )}

          {/* The HVAC type (which of the five configurations this is) was
              already decided by the time an Indoor or Outdoor unit exists -
              both units of a pair share it, so it's shown here read-only
              rather than as a picker that could put them out of sync. */}
          {sysCategory === "hvac_indoor" || sysCategory === "hvac_outdoor" ? (
            !!HVAC_TYPES[sysSystemType] && (
              <View className="rounded-xl bg-white p-3 mb-2" style={fieldStyle}>
                <Text className="text-[11px] text-stone-500 mb-0.5">HVAC type</Text>
                <Text className="text-[13.5px] font-semibold text-stone-800">{HVAC_TYPES[sysSystemType].label}</Text>
              </View>
            )
          ) : typeField ? (
            <>
              <Text className="text-[11px] text-stone-500 mb-1">{typeField.label}</Text>
              <Pressable
                onPress={() => setRoofTypeDropdownOpen(true)}
                className="w-full mb-2 flex-row items-center justify-between px-3 py-2.5 rounded-lg active:opacity-60"
                style={fieldStyle}
              >
                <Text className="text-[13.5px] text-stone-800">
                  {typeField.options.find((t) => t.key === sysSystemType)?.label || "Select type"}
                </Text>
                <ChevronDown size={14} color="#78716c" />
              </Pressable>
              <SelectModal
                visible={roofTypeDropdownOpen}
                title={typeField.label}
                options={typeField.options.map((t) => ({ value: t.key, label: t.label }))}
                selectedValue={sysSystemType}
                onSelect={(value) => {
                  setSysSystemType(value);
                  setRoofTypeDropdownOpen(false);
                }}
                onClose={() => setRoofTypeDropdownOpen(false)}
              />
            </>
          ) : !hideCategoryPicker || showSystemTypePicker ? (
            <SystemTypePicker category={sysCategory} type={sysSystemType} onPick={setSysSystemType} />
          ) : null}
          {/* Appliances share one category, so what the appliance IS (Oven,
              Microwave) goes in this field instead of the maker - two
              appliances from the same manufacturer would otherwise look
              identical in every list. */}
          {!houseBuilt && (
            <>
          {showBrand && (
            <>
          <Text className="text-[11px] text-stone-500 mb-1">{brandField.label}</Text>
          <TextInput
            value={sysBrand}
            onChangeText={setSysBrand}
            placeholder={brandField.placeholder}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={fieldStyle}
          />
            </>
          )}
          {showModel && (
            <>
          <Text className="text-[11px] text-stone-500 mb-1">{modelField.label}</Text>
          <TextInput
            value={sysModel}
            onChangeText={setSysModel}
            placeholder={modelField.placeholder}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={fieldStyle}
          />
            </>
          )}
          {showSerial && (
            <>
          <Text className="text-[11px] text-stone-500 mb-1">{serialField.label}</Text>
          <TextInput
            value={sysSerial}
            onChangeText={setSysSerial}
            placeholder={serialField.placeholder}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={fieldStyle}
          />
            </>
          )}
            </>
          )}

          {/* What a system with no model or serial number is described by
              instead: how it is doing, and how big it is. */}
          {fields.condition && (
            <>
              <Text className="text-[11px] text-stone-500 mb-1">Condition</Text>
              <Pressable
                onPress={() => setConditionDropdownOpen(true)}
                className="w-full mb-2 flex-row items-center justify-between px-3 py-2.5 rounded-lg active:opacity-60"
                style={fieldStyle}
              >
                <Text className="text-[13.5px]" style={{ color: sysCondition ? "#1C1917" : "#9C978C" }}>
                  {conditionLabel(sysCondition) || "Select condition"}
                </Text>
                <ChevronDown size={14} color="#78716c" />
              </Pressable>
              <SelectModal
                visible={conditionDropdownOpen}
                title="Condition"
                options={CONDITION_OPTIONS.map((o) => ({ value: o.key, label: o.label }))}
                selectedValue={sysCondition}
                onSelect={(value) => {
                  setSysCondition(value);
                  setConditionDropdownOpen(false);
                }}
                onClose={() => setConditionDropdownOpen(false)}
              />
            </>
          )}
          {!!fields.size && (
            <>
              <Text className="text-[11px] text-stone-500 mb-1">{fields.size.label}</Text>
              <TextInput
                value={sysSize}
                onChangeText={setSysSize}
                placeholder={fields.size.placeholder}
                className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
                style={fieldStyle}
              />
            </>
          )}
          {sysCategory === "hvac_indoor" && (
            <View className="rounded-xl bg-white p-3 mb-2" style={fieldStyle}>
              <Text className="text-[13px] font-semibold text-stone-800 mb-2">Filter size</Text>
              <View className="flex-row flex-wrap gap-2 mb-2">
                {FILTER_OPTIONS.map((f) => {
                  const selected = sysFilterSize === f.key;
                  return (
                    <Pressable
                      key={f.key}
                      onPress={() => setSysFilterSize(f.key)}
                      className="rounded-full px-3 py-1.5 active:opacity-60"
                      style={{
                        backgroundColor: selected ? PRIMARY : "white",
                        borderWidth: selected ? 0 : 1,
                        borderColor: "#D8D5CB",
                      }}
                    >
                      <Text className="text-[12.5px] font-semibold" style={{ color: selected ? "white" : "#5F5B50" }}>
                        {f.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {!!sysFilterSize && (
                <View className="rounded-lg px-3 py-2 flex-row items-start gap-2" style={{ backgroundColor: "#EAF1F8" }}>
                  <Calculator size={15} color="#3B5169" style={{ marginTop: 2 }} />
                  <Text className="text-[12px] flex-1" style={{ color: "#3B5169" }}>
                    Filter reminder set automatically: every {FILTER_OPTIONS.find((f) => f.key === sysFilterSize)?.days} days, based on filter size — not a fixed guess.
                  </Text>
                </View>
              )}
            </View>
          )}

          {sysCategory === "gutters" && (
            <>
              <Text className="text-[11px] text-stone-500 mb-1">Gutter type</Text>
              <Pressable
                onPress={() => setGutterTypeDropdownOpen(true)}
                className="w-full mb-2 flex-row items-center justify-between px-3 py-2.5 rounded-lg active:opacity-60"
                style={fieldStyle}
              >
                <Text className="text-[13.5px] text-stone-800">
                  {GUTTER_TYPES.find((t) => t.key === sysGutterType)?.label || "Select type"}
                </Text>
                <ChevronDown size={14} color="#78716c" />
              </Pressable>
              <SelectModal
                visible={gutterTypeDropdownOpen}
                title="Gutter type"
                options={GUTTER_TYPES.map((t) => ({ value: t.key, label: t.label }))}
                selectedValue={sysGutterType}
                onSelect={(value) => {
                  setSysGutterType(value);
                  setGutterTypeDropdownOpen(false);
                }}
                onClose={() => setGutterTypeDropdownOpen(false)}
              />

              <Text className="text-[11px] text-stone-500 mb-1">Downspout type</Text>
              <Pressable
                onPress={() => setDownspoutTypeDropdownOpen(true)}
                className="w-full mb-2 flex-row items-center justify-between px-3 py-2.5 rounded-lg active:opacity-60"
                style={fieldStyle}
              >
                <Text className="text-[13.5px] text-stone-800">
                  {DOWNSPOUT_TYPES.find((t) => t.key === sysDownspoutType)?.label || "Select type"}
                </Text>
                <ChevronDown size={14} color="#78716c" />
              </Pressable>
              <SelectModal
                visible={downspoutTypeDropdownOpen}
                title="Downspout type"
                options={DOWNSPOUT_TYPES.map((t) => ({ value: t.key, label: t.label }))}
                selectedValue={sysDownspoutType}
                onSelect={(value) => {
                  setSysDownspoutType(value);
                  setDownspoutTypeDropdownOpen(false);
                }}
                onClose={() => setDownspoutTypeDropdownOpen(false)}
              />
            </>
          )}

          {fields.location && (
            <>
          <Text className="text-[11px] text-stone-500 mb-1">Location</Text>
          <TextInput
            value={sysLocation}
            onChangeText={setSysLocation}
            placeholder="e.g. Attic, Garage, Kitchen"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={fieldStyle}
          />
            </>
          )}

          {!hidePhotoSection && !houseBuilt && (
            <View className="mb-2">
              <Text className="text-[13px] font-semibold text-stone-800 mb-2">Receipt & warranty (optional)</Text>
              <MultiPhotoPicker label="Receipt" photoUrls={receiptPhotoUrls} onChange={handleReceiptPhotosChange} />
              <MultiPhotoPicker label="Warranty certificate" photoUrls={warrantyPhotoUrls} onChange={handleWarrantyPhotosChange} />

              {(receiptPhotoUrls.length > 0 || warrantyPhotoUrls.length > 0) && (
                <Pressable
                  onPress={handleScanWarrantyDocs}
                  disabled={scanningWarranty || fillBlocked}
                  className="w-full mb-2 flex-row items-center justify-center gap-1.5 py-2 rounded-lg active:opacity-60"
                  style={{ backgroundColor: ACCENT_YELLOW, opacity: scanningWarranty || fillBlocked ? 0.6 : undefined }}
                >
                  <Sparkles size={15} color={PRIMARY} />
                  <Text className="text-[12.5px] font-semibold" style={{ color: PRIMARY }}>
                    {scanningWarranty ? "Reading documents..." : "Extract purchase date, price & warranty"}
                  </Text>
                </Pressable>
              )}
              {(receiptPhotoUrls.length > 0 || warrantyPhotoUrls.length > 0) && (
                <AiFillNote limitHit={fillLimitHit} onUpgrade={() => router.push("/account/plan")} />
              )}
              {!!warrantyScanError && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{warrantyScanError}</Text>}
              {!!docsSummary && <AiFillSuccess message={docsSummary} />}
              {warrantyEstimate && (
                <View className="rounded-lg px-3 py-2.5 mb-2" style={{ backgroundColor: "#EAF1F8" }}>
                  <Text className="text-[12px] mb-2" style={{ color: "#3B5169" }}>
                    No warranty info found on your documents, but this product typically carries about a {formatDuration(warrantyEstimate.durationMonths)} warranty — estimated to expire {formatMonthYear(warrantyEstimate.expirationDate)}.
                  </Text>
                  <View className="flex-row gap-2">
                    <Pressable onPress={acceptWarrantyEstimate} className="flex-1 py-1.5 rounded-lg items-center active:opacity-60" style={{ backgroundColor: PRIMARY }}>
                      <Text className="text-[12px] font-semibold text-white">Use this date</Text>
                    </Pressable>
                    <Pressable onPress={() => setWarrantyEstimate(null)} className="flex-1 py-1.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
                      <Text className="text-[12px] font-semibold text-stone-700">Dismiss</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          )}

          {houseBuilt ? (
            <View className="mb-2">
              <Text className="text-[11px] text-stone-500 mb-1">Date installed</Text>
              <Text className="text-[13.5px] text-stone-800">
                {houseYearBuilt ? `${houseYearBuilt} (the year the house was built)` : "Set when the house's year built is added to your profile"}
              </Text>
            </View>
          ) : (
            <DateField label="Date installed" value={sysPurchaseDate} onChange={handlePurchaseDateChange} optional />
          )}
          {!houseBuilt && dateIsFromLabel && <Text className="text-[11px] text-stone-400 mb-2">{MANUFACTURE_DATE_NOTE}</Text>}

          <Text className="text-[11px] text-stone-500 mb-1">Purchase price</Text>
          <CurrencyInput value={sysPurchasePrice} onChangeText={setSysPurchasePrice} placeholder="450" className="w-full mb-2 rounded-lg" />
          <Text className="text-[11px] text-stone-500 mb-1">Expected life (years)</Text>
          <TextInput
            value={sysLifeYears}
            onChangeText={setSysLifeYears}
            placeholder="e.g. 15"
            inputMode="numeric"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={fieldStyle}
          />
          <FieldWarning check={lifeCheck} />
          <Text className="text-[11px] text-stone-500 mb-1">Estimated replacement cost</Text>
          <CurrencyInput
            value={sysReplacementCost}
            onChangeText={setSysReplacementCost}
            placeholder="3,500"
            className="w-full mb-2 rounded-lg"
          />

          {!houseBuilt && (
          <View className="mb-2">
            <Text className="text-[11px] text-stone-500 mb-1">Warranty (optional)</Text>
            {warranties.length === 0 && (
              <Text className="text-[12px] text-stone-400 mb-2">Nothing added yet.</Text>
            )}
            {warranties.map((w, i) => (
              <View key={i} className="rounded-lg p-2 mb-2" style={fieldStyle}>
                <View className="flex-row items-center justify-between mb-2">
                  <Pressable
                    onPress={() => setWarrantyTypeDropdownIndex(i)}
                    className="flex-1 flex-row items-center justify-between px-3 py-2 rounded-lg active:opacity-60"
                    style={fieldStyle}
                  >
                    <Text className="text-[13px] text-stone-800">{w.type || "Select type"}</Text>
                    <ChevronDown size={14} color="#78716c" />
                  </Pressable>
                  <Pressable onPress={() => removeWarrantyRow(i)} hitSlop={8} className="pl-2 active:opacity-60">
                    <X size={16} color="#B8B4A8" />
                  </Pressable>
                </View>
                <View className="flex-row items-center gap-2 mb-1.5">
                  <TextInput
                    value={w.durationValue}
                    onChangeText={(v) => updateWarrantyRow(i, { durationValue: v })}
                    placeholder="Length"
                    inputMode="decimal"
                    className="px-3 py-2 rounded-lg text-[13px]"
                    style={[fieldStyle, { width: 72 }]}
                  />
                  <View className="flex-row gap-1.5">
                    {["years", "months"].map((u) => {
                      const selected = (w.durationUnit || "years") === u;
                      return (
                        <Pressable
                          key={u}
                          onPress={() => updateWarrantyRow(i, { durationUnit: u })}
                          className="rounded-full px-2.5 py-1.5 active:opacity-60"
                          style={{ backgroundColor: selected ? PRIMARY : "white", borderWidth: selected ? 0 : 1, borderColor: "#D8D5CB" }}
                        >
                          <Text className="text-[11.5px] font-semibold" style={{ color: selected ? "white" : "#5F5B50" }}>
                            {u === "years" ? "Years" : "Months"}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                <Text className="text-[12px]" style={{ color: w.expirationDate ? "#5F5B50" : "#9C978C" }}>
                  {w.expirationDate
                    ? `Expires ${formatMonthYear(w.expirationDate)}`
                    : sysPurchaseDate
                      ? "Enter a length to calculate the expiration"
                      : "Add the date installed above to calculate the expiration"}
                </Text>
              </View>
            ))}
            <Pressable onPress={addWarrantyRow} className="flex-row items-center gap-1 active:opacity-60" hitSlop={6}>
              <Plus size={13} color={PRIMARY} />
              <Text className="text-[12px] font-semibold" style={{ color: PRIMARY }}>Add warranty</Text>
            </Pressable>
            {!!warrantyBlockedMessage && (
              <Text className="text-[12px] mt-1.5" style={{ color: STATUS_COLOR.red }}>{warrantyBlockedMessage}</Text>
            )}
            {setSysWarrantyRegistered && (
              <View className="mt-3 pt-3" style={{ borderTopWidth: 1, borderTopColor: "#E7EEDB" }}>
                <Text className="text-[13px] font-semibold text-stone-800">Is this system registered with the vendor?</Text>
                <Text className="text-[11.5px] text-stone-500 mt-0.5 mb-2">
                  Registering with the manufacturer is often needed to keep the warranty valid.
                </Text>
                <View className="flex-row gap-2">
                  {[
                    { label: "Yes", value: true },
                    { label: "No", value: false },
                  ].map(({ label, value }) => {
                    const selected = !!sysWarrantyRegistered === value;
                    return (
                      <Pressable
                        key={label}
                        onPress={() => setSysWarrantyRegistered(value)}
                        className="rounded-full px-5 py-1.5 active:opacity-60"
                        style={{ backgroundColor: selected ? PRIMARY : "white", borderWidth: selected ? 0 : 1, borderColor: "#D8D5CB" }}
                      >
                        <Text className="text-[12.5px] font-semibold" style={{ color: selected ? "white" : "#5F5B50" }}>{label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </View>
          )}
        </>
      )}

      {kind === "furniture" && (
        <>
          <View className="w-full mb-2" style={pickerBoxStyle}>
            <Picker selectedValue={category} onValueChange={setCategory}>
              {ROOMS.map((r) => (
                <Picker.Item key={r} label={r} value={r} />
              ))}
            </Picker>
          </View>
          <CurrencyInput value={amount} onChangeText={setAmount} placeholder="Estimated value" className="w-full mb-2 rounded-lg" />

          <PhotoPicker photoUrl={photoUrl} onChange={setPhotoUrl} />
        </>
      )}

      <SelectModal
        visible={warrantyTypeDropdownIndex !== null}
        title="Warranty type"
        options={WARRANTY_TYPES.map((t) => ({ value: t, label: t }))}
        selectedValue={warrantyTypeDropdownIndex !== null ? warranties[warrantyTypeDropdownIndex]?.type : null}
        onSelect={(value) => {
          updateWarrantyRow(warrantyTypeDropdownIndex, { type: value });
          setWarrantyTypeDropdownIndex(null);
        }}
        onClose={() => setWarrantyTypeDropdownIndex(null)}
        allowCustom
        customLabel="Custom type..."
        customTitle="Custom warranty type"
        customPlaceholder="e.g. Compressor, Sealed system"
      />
    </>
  );
}
