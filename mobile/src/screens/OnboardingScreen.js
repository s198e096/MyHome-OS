import { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, ScrollView, Image, KeyboardAvoidingView, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MapPin, Sparkles, ChevronLeft, ChevronRight, Check, Search, X, Plus, Minus } from "lucide-react-native";
import {
  PRIMARY,
  HERO_BG_TOP,
  HERO_BG_BOTTOM,
  ACCENT_YELLOW,
  STATUS_COLOR,
  STATUS_BG,
  CATEGORY_META,
  ONBOARDING_STRUCTURE_CATEGORIES,
  ONBOARDING_FIXTURE_CATEGORIES,
  FREE_SYSTEM_LIMIT,
  systemIcon,
  defaultExpectedLifeYears,
} from "../lib/constants.js";
import { autocompleteAddress } from "../lib/mapbox.js";
import { fetchPropertyDetails, scanSystemLabel, scanWarrantyDocs } from "../lib/db.js";
import { money } from "../lib/forecast.js";
import { useAiFill } from "../lib/ai-fill.js";
import AiFillNote from "../components/AiFillNote.js";
import { manufactureDateToInstalled } from "../lib/manufacture-date.js";
import { isManualsLibUrl } from "../lib/manual-links.js";
import { scannedModelNumber } from "../lib/scan-result.js";
import { checkLifeYears } from "../lib/life-check.js";
import { buildFeatureSummary } from "../lib/propertyFeatures.js";
import { useAppData } from "../lib/app-data-context.js";
import { useSession } from "../lib/auth-context.js";
import { requestOnboardingPermissions } from "../lib/permissions.js";
import OnboardingTransition from "../components/OnboardingTransition.js";
import BackButton from "../components/BackButton.js";
import ItemFields, { initWarrantyRow } from "../components/ItemFields.js";
import PhotoPicker from "../components/PhotoPicker.js";
import MultiPhotoPicker from "../components/MultiPhotoPicker.js";
import SkipButton from "../components/SkipButton.js";
import HvacGuideIllustration from "../components/HvacGuideIllustrations.js";
import WaterHeaterGuideIllustration from "../components/WaterHeaterGuideIllustrations.js";
import GeneratorGuideIllustration from "../components/GeneratorGuideIllustrations.js";
import SolarGuideIllustration from "../components/SolarGuideIllustrations.js";
import EvChargerGuideIllustration from "../components/EvChargerGuideIllustrations.js";

const fieldStyle = { borderWidth: 1, borderColor: "#E0E8D3" };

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

// Shared "add a few of these, one at a time" step used for systems,
// appliances, and house-structure items after the property step. Each add
// persists immediately (addSystem), so nothing is lost if the app is
// backgrounded mid-step; items can be removed again with one tap.
function QuickAddStep({ title, subtitle, categories, fixedCategory, doneLabel, onDone, onBack }) {
  const insets = useSafeAreaInsets();
  const { systems, addSystem, deleteSystem } = useAppData();
  const [category, setCategory] = useState(fixedCategory || categories[0]);
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [finishing, setFinishing] = useState(false);

  const relevantCategories = fixedCategory ? [fixedCategory] : categories;
  const added = systems.filter((s) => relevantCategories.includes(s.category));

  async function handleAdd() {
    setAdding(true);
    setAddError("");
    const trimmedName = name.trim();
    // Guard against a stale `category` value (e.g. left over from this same
    // component instance being reused for a previous step's categories) —
    // always fall back to a category this step actually offers.
    const categoryToAdd = fixedCategory || (categories.includes(category) ? category : categories[0]);
    try {
      // One tap adds `quantity` separate entries (so e.g. "3 windows" doesn't
      // mean tapping Add three times) — numbered individually when a name
      // was given, so they stay distinguishable in the list.
      for (let i = 0; i < quantity; i++) {
        const brand = trimmedName ? (quantity > 1 ? `${trimmedName} ${i + 1}` : trimmedName) : null;
        await addSystem({ category: categoryToAdd, brand, model: null, location: "" });
      }
      setName("");
      setQuantity(1);
    } catch {
      setAddError("Couldn't add that. Try again.");
    } finally {
      setAdding(false);
    }
  }

  async function handleDone() {
    setFinishing(true);
    try {
      await onDone();
    } finally {
      setFinishing(false);
    }
  }

  const activeMeta = CATEGORY_META[fixedCategory || category];
  const ActiveIcon = activeMeta.icon;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <ScrollView
        className="flex-1 bg-[#F5F8F0] px-4"
        contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {onBack && <BackButton onPress={onBack} className="mb-3" />}

        <Text className="text-[17px] font-semibold text-stone-900 mb-1">{title}</Text>
        <Text className="text-[12.5px] text-stone-500 mb-4">{subtitle}</Text>

        {added.length > 0 && (
          <>
            <Text className="text-[11px] font-semibold text-stone-500 mb-1.5">ADDED ({added.length})</Text>
            <View className="rounded-xl bg-white px-3 mb-5" style={fieldStyle}>
              {added.map((sys, i) => {
                const meta = CATEGORY_META[sys.category];
                const Icon = systemIcon(sys);
                return (
                  <View
                    key={sys.id}
                    className="flex-row items-center justify-between py-2.5"
                    style={{ borderBottomWidth: i < added.length - 1 ? 1 : 0, borderBottomColor: "#E7EEDB" }}
                  >
                    <View className="flex-row items-center gap-2.5 flex-1">
                      <View className="items-center justify-center rounded-lg" style={{ width: 28, height: 28, backgroundColor: "#F5F8F0" }}>
                        <Icon size={14} color="#5F5B50" />
                      </View>
                      <View className="flex-1">
                        <Text className="text-[13.5px] text-stone-800">{sys.brand ? sys.brand : meta.label}</Text>
                        {!!sys.brand && <Text className="text-[11px] text-stone-400">{meta.label}</Text>}
                      </View>
                    </View>
                    <Pressable className="active:opacity-60" onPress={() => deleteSystem(sys.id)} hitSlop={8}>
                      <X size={16} color="#B8B4A8" />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </>
        )}

        <View className="rounded-xl bg-white p-3 mb-5" style={fieldStyle}>
          {!fixedCategory && (
            <>
              <Text className="text-[11px] text-stone-500 mb-1.5">What are you adding?</Text>
              <View className="flex-row flex-wrap gap-2 mb-3">
                {categories.map((key) => {
                  const meta = CATEGORY_META[key];
                  const Icon = meta.icon;
                  const selected = category === key;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => setCategory(key)}
                      className="items-center rounded-lg py-2.5 active:opacity-60"
                      style={{
                        minWidth: 84,
                        flexGrow: 1,
                        backgroundColor: selected ? PRIMARY : "#F5F8F0",
                        borderWidth: selected ? 0 : 1,
                        borderColor: "#E0E8D3",
                      }}
                    >
                      <Icon size={18} color={selected ? "white" : "#5F5B50"} />
                      <Text className="text-[12px] font-semibold mt-1" style={{ color: selected ? "white" : "#5F5B50" }}>
                        {meta.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          <View className="flex-row gap-2">
            <View className="flex-1">
              <Text className="text-[11px] text-stone-500 mb-1">Name (optional)</Text>
              <View className="flex-row items-center rounded-lg" style={fieldStyle}>
                <View className="items-center justify-center" style={{ width: 32 }}>
                  <ActiveIcon size={14} color="#9C978C" />
                </View>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder={fixedCategory ? "e.g. Refrigerator, Dishwasher" : `e.g. ${activeMeta.label}`}
                  className="flex-1 py-2 pr-3 text-[13.5px]"
                  returnKeyType="done"
                  onSubmitEditing={handleAdd}
                />
              </View>
            </View>
            <View>
              <Text className="text-[11px] text-stone-500 mb-1">Qty</Text>
              <View className="flex-row items-center rounded-lg" style={fieldStyle}>
                <Pressable
                  onPress={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="items-center justify-center active:opacity-60"
                  style={{ width: 32, height: 36 }}
                  hitSlop={6}
                >
                  <Minus size={14} color={PRIMARY} />
                </Pressable>
                <Text className="text-[13.5px] font-semibold text-center" style={{ width: 22 }}>{quantity}</Text>
                <Pressable
                  onPress={() => setQuantity((q) => Math.min(20, q + 1))}
                  className="items-center justify-center active:opacity-60"
                  style={{ width: 32, height: 36 }}
                  hitSlop={6}
                >
                  <Plus size={14} color={PRIMARY} />
                </Pressable>
              </View>
            </View>
          </View>

          {!!addError && <Text className="text-[12px] mt-2" style={{ color: STATUS_COLOR.red }}>{addError}</Text>}

          <Pressable
            onPress={handleAdd}
            disabled={adding}
            className="w-full py-2.5 rounded-lg items-center flex-row justify-center gap-1.5 mt-3 active:opacity-60"
            style={{ backgroundColor: ACCENT_YELLOW, opacity: adding ? 0.6 : undefined }}
          >
            <Plus size={15} color={PRIMARY} />
            <Text className="text-[13.5px] font-semibold" style={{ color: PRIMARY }}>
              {quantity > 1 ? `Add ${quantity} ${activeMeta.label.toLowerCase()}s` : `Add ${activeMeta.label.toLowerCase()}`}
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={handleDone}
          disabled={finishing}
          className="w-full py-2.5 rounded-lg items-center active:opacity-60"
          style={{ backgroundColor: PRIMARY, opacity: finishing ? 0.6 : undefined }}
        >
          <Text className="text-[13.5px] font-semibold text-white">{finishing ? "Saving..." : doneLabel}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// A system counts as "completed" for the walkthrough once its two required
// identifying details are filled in: brand and model. Everything else
// SystemDetailsStep collects (photo, dates, cost, expected life — the last of
// which quick-add already defaults from the category, so it can't be used as
// a "did the user fill this in" signal) is optional.
function systemHasDetails(s) {
  return !!(s.brand && s.model);
}

// Full-screen hub listing every added system with its completion status —
// tap a completed one to review/edit it, or a not-started one to fill it in.
// Every exit from SystemDetailsStep (Save or Skip) returns here, rather than
// auto-advancing through a fixed queue, so the user can work through them in
// any order and stop whenever they're satisfied.
function SystemsOverviewStep({ systems, onSelect, onFinish, onBack }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      className="flex-1 bg-[#F5F8F0] px-4"
      contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }}
      showsVerticalScrollIndicator={false}
    >
      <BackButton onPress={onBack} className="mb-3" />

      <Text className="text-[17px] font-semibold text-stone-900 mb-1">Your systems</Text>
      <Text className="text-[12.5px] text-stone-500 mb-4">
        Tap a completed system to review it, or a not-started one to fill it in. Finish whenever you&apos;re ready — you can always add more later.
      </Text>

      {systems.length === 0 ? (
        <View className="rounded-xl bg-white p-4 mb-6" style={fieldStyle}>
          <Text className="text-[13px] text-stone-500">You haven&apos;t added any systems yet.</Text>
        </View>
      ) : (
        <View className="rounded-xl bg-white px-3 mb-6" style={fieldStyle}>
          {systems.map((sys, i) => {
            const meta = CATEGORY_META[sys.category];
            const Icon = systemIcon(sys);
            const done = systemHasDetails(sys);
            return (
              <Pressable
                key={sys.id}
                onPress={() => onSelect(sys)}
                className="flex-row items-center justify-between py-2.5 active:opacity-60"
                style={{ borderBottomWidth: i < systems.length - 1 ? 1 : 0, borderBottomColor: "#E7EEDB" }}
              >
                <View className="flex-row items-center gap-2 flex-1">
                  <Icon size={16} color="#5F5B50" />
                  <Text className="text-[13.5px] text-stone-800 flex-1" numberOfLines={1}>
                    {sys.brand ? sys.brand : meta.label}
                  </Text>
                </View>
                <View className="flex-row items-center gap-2">
                  <View className="px-2 py-0.5 rounded-full" style={{ backgroundColor: done ? STATUS_BG.green : "#F2F0EA" }}>
                    <Text className="text-[10.5px] font-semibold" style={{ color: done ? STATUS_COLOR.green : "#9C9890" }}>
                      {done ? "Completed" : "Not started"}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-0.5">
                    <Text className="text-[11.5px] font-semibold" style={{ color: PRIMARY }}>{done ? "Edit" : "Start"}</Text>
                    <ChevronRight size={14} color={PRIMARY} />
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      <Pressable onPress={onFinish} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={{ backgroundColor: PRIMARY }}>
        <Text className="text-[13.5px] font-semibold text-white">Finish setup</Text>
      </Pressable>
    </ScrollView>
  );
}

// Fills in one system's details: a photo (AI auto-fill, same scanSystemLabel
// flow as the regular Add/Edit System form) or manual entry, then returns to
// the systems overview. Nothing here is required — Save keeps whatever was
// filled in (even partial), and Skip returns with no changes at all, so this
// never blocks finishing onboarding.
function SystemDetailsStep({ system, onDone }) {
  const insets = useSafeAreaInsets();
  const { updateSystem, attachManualDocument, addDocument, warranties, addWarranty, deleteWarranty } = useAppData();
  // Free plan: 10 AI auto-fills in total. Once they're gone, photos are still
  // saved - they just aren't read - and the note under each picker says why.
  const aiFill = useAiFill();
  const isStructure = ONBOARDING_STRUCTURE_CATEGORIES.includes(system.category);
  // Toilets rarely have an easy-to-photograph label (it's often inside the
  // tank, if printed at all) — still try to read one if the photo happens
  // to include it, but frame the prompt around condition instead, and don't
  // treat a missing label as a scan failure.
  const labelOptional = system.category === "toilet";

  // Guides the user through: 1) a photo (label for systems/appliances, a
  // condition photo for structure items) which auto-fills from the label
  // when possible, 2) an optional receipt/warranty photo, 3) the rest of
  // the fields, pre-filled from the scan where available.
  const [subStep, setSubStep] = useState("photo");

  const [photoUrl, setPhotoUrl] = useState(system.photoUrl || "");
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState("");

  const [receiptPhotoUrls, setReceiptPhotoUrls] = useState([]);
  const [warrantyPhotoUrls, setWarrantyPhotoUrls] = useState([]);
  const [scanningWarranty, setScanningWarranty] = useState(false);
  const [warrantyScanError, setWarrantyScanError] = useState("");
  const [warrantyEstimate, setWarrantyEstimate] = useState(null);
  const [warrantyList, setWarrantyList] = useState(() =>
    warranties.filter((w) => w.systemId === system.id).map((w) => initWarrantyRow(w, system.purchaseDate || ""))
  );

  const [sysBrand, setSysBrand] = useState(system.brand || "");
  const [sysModel, setSysModel] = useState(system.model || "");
  const [sysSerial, setSysSerial] = useState(system.serialNumber || "");
  const [sysCategory, setSysCategory] = useState(system.category);
  const [sysLocation, setSysLocation] = useState(system.location || "");
  const [sysPurchaseDate, setSysPurchaseDate] = useState(system.purchaseDate || "");
  // The "Date installed" the label scan pre-filled from its manufacture date —
  // lets the form show a note while the field still holds it.
  const [labelPurchaseDate, setLabelPurchaseDate] = useState("");
  const [sysPurchasePrice, setSysPurchasePrice] = useState(system.purchasePrice != null ? String(system.purchasePrice) : "");
  // What "Expected life" starts as (the system's own, or the default for its
  // type) - so the fields step can tell whether it has been changed.
  const initialLifeYears = (() => {
    if (system.expectedLifeYears != null) return String(system.expectedLifeYears);
    const fallback = defaultExpectedLifeYears(system.category, system.brand);
    return fallback != null ? String(fallback) : "";
  })();
  const [sysLifeYears, setSysLifeYears] = useState(initialLifeYears);
  const [sysReplacementCost, setSysReplacementCost] = useState(system.replacementCost != null ? String(system.replacementCost) : "");
  const [sysWarranty, setSysWarranty] = useState(system.warrantyExpiration || "");
  const [sysWarrantyRegistered, setSysWarrantyRegistered] = useState(!!system.warrantyRegistered);
  const [sysFilterSize, setSysFilterSize] = useState(system.filterSize || "");
  const [sysManualUrl, setSysManualUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // True once the label read (or the receipt/warranty read) has failed for the
  // photos currently picked: the step stays put, shows the error, and offers
  // "Try again" / "Continue without auto-fill" instead of moving on.
  const [labelReadFailed, setLabelReadFailed] = useState(false);
  const [docsReadFailed, setDocsReadFailed] = useState(false);
  // Whether a label read actually filled anything in - what the "Fill in the
  // rest" step's "Auto-filled from the label" line is based on.
  const [labelFilled, setLabelFilled] = useState(false);
  // The fields as they were just before a scan filled them in, so removing the
  // photo or choosing Skip can put back exactly what the scan changed.
  const beforeLabelScan = useRef(null);
  const beforeDocsScan = useRef(null);

  const meta = CATEGORY_META[system.category];

  // Warns when the expected life looks unusual for this type of system.
  const lifeCheck = checkLifeYears({ value: sysLifeYears, typicalYears: defaultExpectedLifeYears(sysCategory, sysBrand) });

  // Puts back whatever the label scan filled in (brand, model, serial, date,
  // category, manual link), leaving everything the scan didn't touch alone.
  function undoLabelScan() {
    const before = beforeLabelScan.current;
    beforeLabelScan.current = null;
    if (!before) return;
    setSysBrand(before.brand);
    setSysModel(before.model);
    setSysSerial(before.serial);
    setSysCategory(before.category);
    setSysPurchaseDate(before.purchaseDate);
    setLabelPurchaseDate(before.labelPurchaseDate);
    setSysManualUrl(before.manualUrl);
    setLabelFilled(false);
  }

  // Same for the receipt/warranty scan (purchase date and price, warranties).
  function undoDocsScan() {
    const before = beforeDocsScan.current;
    beforeDocsScan.current = null;
    setWarrantyEstimate(null);
    if (!before) return;
    setSysPurchaseDate(before.purchaseDate);
    setSysPurchasePrice(before.purchasePrice);
    setWarrantyList(before.warranties);
    setSysWarranty(before.warrantyExpiration);
  }

  // A different (or removed) label photo means the earlier read no longer
  // applies: drop what it filled in and clear any error about it.
  function handlePhotoChange(url) {
    if (url !== photoUrl) {
      undoLabelScan();
      setScanError("");
      setLabelReadFailed(false);
    }
    setPhotoUrl(url);
  }

  function handleReceiptPhotosChange(urls) {
    setReceiptPhotoUrls(urls);
    setWarrantyScanError("");
    setDocsReadFailed(false);
  }

  function handleWarrantyPhotosChange(urls) {
    setWarrantyPhotoUrls(urls);
    setWarrantyScanError("");
    setDocsReadFailed(false);
  }

  // Resolves true when the read went fine (or didn't need to happen), false
  // when it failed or found nothing - the caller then stays on the photo step
  // so the error is seen before anything moves on.
  async function runScan() {
    setScanning(true);
    setScanError("");
    // Remember the form as it was before the first read so it can be undone.
    if (!beforeLabelScan.current) {
      beforeLabelScan.current = {
        brand: sysBrand,
        model: sysModel,
        serial: sysSerial,
        category: sysCategory,
        purchaseDate: sysPurchaseDate,
        labelPurchaseDate,
        manualUrl: sysManualUrl,
      };
    }
    setSysManualUrl("");
    let ok = true;
    try {
      const result = await scanSystemLabel(photoUrl);
      // The Model field only ever gets the model number — never the
      // manufacturer's name in front of it.
      const modelNumber = scannedModelNumber(result.brand, result.model);
      if (system.category !== "appliance" && result.brand) {
        // For an appliance, `brand` holds the appliance's own name (e.g.
        // "Refrigerator", from the checklist step — it's what the icon and
        // list label key off), so a scanned manufacturer must not replace it.
        setSysBrand(result.brand);
      }
      if (modelNumber) setSysModel(modelNumber);
      if (result.serialNumber) setSysSerial(result.serialNumber);
      // Default "Date installed" to the label's manufacture date, but only
      // into an empty field (or one still holding a previous label date); a
      // receipt scan later in this flow overrides it with the real purchase date.
      const fromLabel = manufactureDateToInstalled(result.manufactureDate);
      if (fromLabel && (!sysPurchaseDate || sysPurchaseDate === labelPurchaseDate)) {
        setSysPurchaseDate(fromLabel);
        setLabelPurchaseDate(fromLabel);
      }
      if (result.category) setSysCategory(result.category);
      if (result.manualUrl) setSysManualUrl(result.manualUrl);
      // Category alone (e.g. confirming "appliance", which rarely changes
      // anything visible) isn't a useful fill — only count brand/model,
      // since those are what the user is actually waiting to see appear.
      // For toilets, no label found isn't a failure — it's the expected
      // case when the photo is just of its condition.
      // The serial number counts too: reporting "couldn't read the label" while
      // the serial number just landed in its field would contradict the form.
      const filledSomething =
        (system.category === "appliance" ? !!modelNumber : !!(result.brand || modelNumber)) || !!result.serialNumber;
      if (filledSomething) setLabelFilled(true);
      if (!filledSomething && !labelOptional) {
        setScanError("Couldn't read the label clearly. Try again with a clearer photo, or continue and fill in the details yourself.");
        ok = false;
      }
    } catch (err) {
      // A used-up allowance isn't a failure: the note under the pickers
      // explains it once the count is re-read below.
      if (!err?.limitReached) {
        setScanError("The label read failed. Try again, or continue and fill in the details yourself.");
        ok = false;
      }
    } finally {
      setScanning(false);
      aiFill.refresh();
    }
    return ok;
  }

  // Only auto-scan when there's no real brand/model yet — avoids re-scanning
  // (and re-billing the API) when revisiting an already-filled-in system via
  // the list. A guided walkthrough's generic placeholder (e.g. "Gas furnace")
  // doesn't count as "real" here, so scanning still runs the first time a
  // label photo is added for it — same for the appliance checklist, which
  // writes the appliance's own name (e.g. "Refrigerator") into `brand` as a
  // placeholder, not an actual manufacturer brand.
  const isGenericApplianceLabel = system.category === "appliance" && COMMON_APPLIANCES.includes(sysBrand.replace(/ \d+$/, ""));
  const hasRealBrand = sysBrand && !GENERIC_UNIT_LABELS.has(sysBrand) && !isGenericApplianceLabel;
  const labelReadWanted = !!photoUrl && !isStructure && !hasRealBrand && !sysModel && !aiFill.exhausted;

  // Reads the label (when there's one worth reading) and moves on - unless the
  // read failed, in which case this stays on the photo step with the error
  // showing. `skipRead` is "Continue without auto-fill" after such a failure.
  async function handlePhotoContinue({ skipRead = false } = {}) {
    if (!skipRead && labelReadWanted) {
      const ok = await runScan();
      if (!ok) {
        setLabelReadFailed(true);
        return;
      }
    }
    setSubStep("receipt");
  }

  // "Skip, I don't have a picture": drops the photo and anything a read of it
  // filled in, and moves on without reading.
  function handleSkipPhoto() {
    undoLabelScan();
    setPhotoUrl("");
    setScanError("");
    setLabelReadFailed(false);
    setSubStep("receipt");
  }

  async function runWarrantyScan() {
    setScanningWarranty(true);
    setWarrantyScanError("");
    setWarrantyEstimate(null);
    if (!beforeDocsScan.current) {
      beforeDocsScan.current = {
        purchaseDate: sysPurchaseDate,
        purchasePrice: sysPurchasePrice,
        warranties: warrantyList,
        warrantyExpiration: sysWarranty,
      };
    }
    let ok = true;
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
        setWarrantyList(withDuration);
        setSysWarranty(latestExpiration(withDuration));
      }
      if (estimate) setWarrantyEstimate(estimate);
      if (!result.purchaseDate && result.purchasePrice == null && confident.length === 0 && !estimate) {
        setWarrantyScanError("Couldn't find a purchase date, price, or warranty info there. Try again, or continue and fill them in yourself.");
        ok = false;
      }
    } catch (err) {
      if (!err?.limitReached) {
        setWarrantyScanError("Couldn't read those documents. Try again, or continue and fill in the purchase date and warranty yourself.");
        ok = false;
      }
    } finally {
      setScanningWarranty(false);
      aiFill.refresh();
    }
    return ok;
  }

  const hasDocuments = receiptPhotoUrls.length > 0 || warrantyPhotoUrls.length > 0;

  // Same as handlePhotoContinue, for the receipt and warranty photos.
  async function handleDocumentsContinue({ skipRead = false } = {}) {
    if (!skipRead && hasDocuments && !aiFill.exhausted) {
      const ok = await runWarrantyScan();
      if (!ok) {
        setDocsReadFailed(true);
        return;
      }
    }
    setSubStep("fields");
  }

  // "Skip, I don't have any": drops the photos and anything they filled in.
  function handleSkipDocuments() {
    undoDocsScan();
    setReceiptPhotoUrls([]);
    setWarrantyPhotoUrls([]);
    setWarrantyScanError("");
    setDocsReadFailed(false);
    setSubStep("fields");
  }

  function acceptWarrantyEstimate() {
    const row = initWarrantyRow(
      { type: warrantyEstimate.type, expirationDate: warrantyEstimate.expirationDate, estimated: true },
      sysPurchaseDate
    );
    const next = [...warrantyList, row];
    setWarrantyList(next);
    setSysWarranty(latestExpiration(next));
    setWarrantyEstimate(null);
  }

  async function handleSaveNext() {
    if (lifeCheck?.level === "blocked") return setError(lifeCheck.message);
    setError("");
    setSaving(true);
    try {
      const num = (s) => (s.trim() ? parseFloat(s) : null);
      const int = (s) => (s.trim() ? parseInt(s, 10) : null);
      const updated = await updateSystem(system.id, {
        brand: sysBrand.trim() || null,
        model: sysModel.trim() || null,
        serialNumber: sysSerial.trim() || null,
        category: sysCategory,
        location: sysLocation.trim(),
        purchaseDate: sysPurchaseDate || null,
        purchasePrice: num(sysPurchasePrice),
        expectedLifeYears: int(sysLifeYears),
        replacementCost: num(sysReplacementCost),
        warrantyExpiration: sysWarranty || null,
        warrantyRegistered: sysWarrantyRegistered,
        photoUrl: photoUrl || null,
        filterSize: sysCategory === "hvac_indoor" ? sysFilterSize || null : null,
      });
      if (sysManualUrl && updated) {
        await attachManualDocument(updated.id, updated.brand, updated.model, sysManualUrl);
      }
      if (updated) {
        const name = updated.brand || meta.label;
        for (const [i, url] of receiptPhotoUrls.entries()) {
          const label = receiptPhotoUrls.length > 1 ? `${name} Receipt ${i + 1}` : `${name} Receipt`;
          await addDocument(label, "Receipt", updated.id, url);
        }
        for (const [i, url] of warrantyPhotoUrls.entries()) {
          const label = warrantyPhotoUrls.length > 1 ? `${name} Warranty ${i + 1}` : `${name} Warranty`;
          await addDocument(label, "Warranty", updated.id, url);
        }
        // Replace this system's warranty rows wholesale with the current
        // list — simpler than diffing, and warranty counts are small.
        for (const w of warranties.filter((existing) => existing.systemId === updated.id)) {
          await deleteWarranty(w.id);
        }
        for (const w of warrantyList) {
          if (w.type.trim() && w.expirationDate) {
            await addWarranty(updated.id, w.type.trim(), w.expirationDate, !!w.estimated);
          }
        }
      }
      onDone();
    } catch {
      setError("Couldn't save. You can try again or skip for now.");
    } finally {
      setSaving(false);
    }
  }

  const backToList = <BackButton onPress={onDone} className="mb-1" />;

  // Something has been put in on the "Fill in the rest" step, beyond what the
  // system already had when it was opened (its own placeholder name, the
  // default expected life, ...). Without any, Save would only store nothing.
  const hasFieldInput = !!(
    sysBrand.trim() !== (system.brand || "").trim() ||
    sysModel.trim() ||
    sysSerial.trim() ||
    sysLocation.trim() ||
    sysPurchaseDate ||
    sysPurchasePrice.trim() ||
    sysReplacementCost.trim() ||
    sysWarranty ||
    warrantyList.length > 0 ||
    sysFilterSize ||
    sysManualUrl ||
    photoUrl ||
    hasDocuments ||
    sysCategory !== system.category ||
    sysLifeYears !== initialLifeYears ||
    sysWarrantyRegistered !== !!system.warrantyRegistered
  );

  if (subStep === "photo") {
    return (
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          className="flex-1 bg-[#F5F8F0] px-4"
          contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          {backToList}
          <Text className="text-[17px] font-semibold text-stone-900 mb-1">
            {isStructure
              ? `Add a picture of its condition (${meta.label})`
              : labelOptional
                ? `Add a picture of the ${meta.label}`
                : `Take a picture of the ${meta.label} label`}
          </Text>
          <Text className="text-[12.5px] text-stone-500 mb-4">
            {isStructure
              ? "This helps you track its condition over time. You can skip if you don't have one handy."
              : labelOptional
                ? "A picture of its condition is useful on its own, and if there's a visible brand label (often inside the tank) we'll try to read it too."
                : "We'll automatically read the brand, model, and other details from it."}
          </Text>

          <PhotoPicker photoUrl={photoUrl} onChange={handlePhotoChange} onRemove={() => handlePhotoChange("")} />

          {!isStructure && <AiFillNote />}

          {scanning && (
            <View className="flex-row items-center gap-2 mb-3">
              <ActivityIndicator size="small" color={PRIMARY} />
              <Text className="text-[12.5px] text-stone-500">Reading label...</Text>
            </View>
          )}
          {!!scanError && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{scanError}</Text>}
          {!photoUrl && (
            <Text className="text-[12px] text-stone-400 mb-2">Add a picture above to continue, or skip this step below.</Text>
          )}

          <Pressable
            onPress={() => handlePhotoContinue()}
            disabled={scanning || !photoUrl}
            className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60"
            style={{ backgroundColor: PRIMARY, opacity: scanning || !photoUrl ? 0.5 : undefined }}
          >
            <Text className="text-[13.5px] font-semibold text-white">
              {scanning ? "Reading label..." : labelReadFailed ? "Try again" : "Continue"}
            </Text>
          </Pressable>
          {labelReadFailed && !scanning && (
            <Pressable
              onPress={() => handlePhotoContinue({ skipRead: true })}
              className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60"
              style={fieldStyle}
            >
              <Text className="text-[13.5px] font-semibold text-stone-700">Continue without auto-fill</Text>
            </Pressable>
          )}
          {/* Not offered over a photo this system already had saved: Skip drops
              the photo, which shouldn't happen to one saved earlier. */}
          {(!photoUrl || photoUrl !== system.photoUrl) && (
            <SkipButton
              label="Skip, I don't have a picture"
              onPress={handleSkipPhoto}
              disabled={scanning}
              className="self-center mt-1"
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  if (subStep === "receipt") {
    return (
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          className="flex-1 bg-[#F5F8F0] px-4"
          contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          {backToList}

          <Text className="text-[17px] font-semibold text-stone-900 mb-1">
            {isStructure ? "Add a receipt photo?" : "Add your receipt & warranty"}
          </Text>
          <Text className="text-[12.5px] text-stone-500 mb-4">
            {isStructure
              ? "If you have a receipt from a repair or installation, add it here. Optional, if applicable."
              : "We'll read the purchase date, price, and warranty details from these automatically. Optional — add either, both, or skip."}
          </Text>

          {isStructure ? (
            <MultiPhotoPicker photoUrls={receiptPhotoUrls} onChange={handleReceiptPhotosChange} />
          ) : (
            <>
              <MultiPhotoPicker label="Receipt" photoUrls={receiptPhotoUrls} onChange={handleReceiptPhotosChange} />
              <MultiPhotoPicker label="Warranty certificate" photoUrls={warrantyPhotoUrls} onChange={handleWarrantyPhotosChange} />
            </>
          )}

          <AiFillNote />

          {scanningWarranty && (
            <View className="flex-row items-center gap-2 mb-3 mt-1">
              <ActivityIndicator size="small" color={PRIMARY} />
              <Text className="text-[12.5px] text-stone-500">Reading documents...</Text>
            </View>
          )}
          {!!warrantyScanError && <Text className="text-[12px] mb-2 mt-1" style={{ color: STATUS_COLOR.red }}>{warrantyScanError}</Text>}
          {!hasDocuments && (
            <Text className="text-[12px] text-stone-400 mb-2 mt-1">Add a photo above to continue, or skip this step below.</Text>
          )}

          <View className="flex-row gap-2 mt-2">
            <Pressable
              onPress={() => setSubStep("photo")}
              disabled={scanningWarranty}
              className="flex-row items-center justify-center gap-1 px-4 py-2.5 rounded-lg active:opacity-60"
              style={{ borderWidth: 1, borderColor: "#D8D5CB" }}
            >
              <ChevronLeft size={16} color="#78716c" />
              <Text className="text-[13px] font-semibold text-stone-500">Back</Text>
            </Pressable>
            <Pressable
              onPress={() => handleDocumentsContinue()}
              disabled={scanningWarranty || !hasDocuments}
              className="flex-1 py-2.5 rounded-lg items-center active:opacity-60"
              style={{ backgroundColor: PRIMARY, opacity: scanningWarranty || !hasDocuments ? 0.5 : undefined }}
            >
              <Text className="text-[13.5px] font-semibold text-white">
                {scanningWarranty ? "Reading documents..." : docsReadFailed ? "Try again" : "Continue"}
              </Text>
            </Pressable>
          </View>

          {docsReadFailed && !scanningWarranty && (
            <Pressable
              onPress={() => handleDocumentsContinue({ skipRead: true })}
              className="w-full py-2.5 rounded-lg items-center mt-2 active:opacity-60"
              style={fieldStyle}
            >
              <Text className="text-[13.5px] font-semibold text-stone-700">Continue without auto-fill</Text>
            </Pressable>
          )}

          <SkipButton
            label="Skip, I don't have any"
            onPress={handleSkipDocuments}
            disabled={scanningWarranty}
            className="self-center mt-3"
          />
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // subStep === "fields"
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <ScrollView
        className="flex-1 bg-[#F5F8F0] px-4"
        contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {backToList}

        <Text className="text-[17px] font-semibold text-stone-900 mb-1">Fill in the rest</Text>
        <Text className="text-[12.5px] text-stone-500 mb-4">
          {labelFilled ? "Auto-filled from the label — review and edit anything below." : "Add whatever you know — every field is optional."}
        </Text>

        {!!sysManualUrl && (
          <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.green }}>
            {isManualsLibUrl(sysManualUrl)
              ? "Found this model's manual on ManualsLib — a link to it will be added to this system's Documents when you save."
              : "Found the owner's manual — it'll be attached to this system's Documents when you save."}
          </Text>
        )}

        {warrantyEstimate && (
          <View className="rounded-lg px-3 py-2.5 mb-3" style={{ backgroundColor: "#EAF1F8" }}>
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

        <ItemFields
          kind="system"
          systems={[]}
          photoUrl={photoUrl} setPhotoUrl={setPhotoUrl}
          sysBrand={sysBrand} setSysBrand={setSysBrand}
          sysModel={sysModel} setSysModel={setSysModel}
          sysSerial={sysSerial} setSysSerial={setSysSerial}
          sysCategory={sysCategory} setSysCategory={setSysCategory}
          sysLocation={sysLocation} setSysLocation={setSysLocation}
          sysPurchaseDate={sysPurchaseDate} setSysPurchaseDate={setSysPurchaseDate}
          labelPurchaseDate={labelPurchaseDate}
          sysPurchasePrice={sysPurchasePrice} setSysPurchasePrice={setSysPurchasePrice}
          sysLifeYears={sysLifeYears} setSysLifeYears={setSysLifeYears}
          lifeCheck={lifeCheck}
          sysReplacementCost={sysReplacementCost} setSysReplacementCost={setSysReplacementCost}
          sysWarranty={sysWarranty} setSysWarranty={setSysWarranty}
          warranties={warrantyList} setWarranties={setWarrantyList}
          sysWarrantyRegistered={sysWarrantyRegistered} setSysWarrantyRegistered={setSysWarrantyRegistered}
          sysFilterSize={sysFilterSize} setSysFilterSize={setSysFilterSize}
          sysManualUrl={sysManualUrl} setSysManualUrl={setSysManualUrl}
          hideCategoryPicker
          hidePhotoSection
        />

        {!!error && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
        {!hasFieldInput && (
          <Text className="text-[12px] text-stone-400 mt-4 -mb-2">Fill in at least one detail to save, or tap Skip for now.</Text>
        )}

        <View className="flex-row gap-2 mb-2 mt-4">
          <Pressable
            onPress={() => setSubStep("receipt")}
            disabled={saving}
            className="flex-row items-center justify-center gap-1 px-4 py-2.5 rounded-lg active:opacity-60"
            style={{ borderWidth: 1, borderColor: "#D8D5CB" }}
          >
            <ChevronLeft size={16} color="#78716c" />
            <Text className="text-[13px] font-semibold text-stone-500">Back</Text>
          </Pressable>
          <Pressable
            onPress={handleSaveNext}
            disabled={saving || !hasFieldInput}
            className="flex-1 py-2.5 rounded-lg items-center active:opacity-60"
            style={{ backgroundColor: PRIMARY, opacity: saving || !hasFieldInput ? 0.5 : undefined }}
          >
            <Text className="text-[13.5px] font-semibold text-white">
              {saving ? "Saving..." : lifeCheck && lifeCheck.level !== "blocked" ? "Save anyway" : "Save"}
            </Text>
          </Pressable>
        </View>

        <SkipButton label="Skip for now" onPress={onDone} disabled={saving} className="self-center mt-1" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// Default names for the units a guided HVAC walkthrough creates: the same
// labels the unguided path falls back to, so both routes read the same. The
// user can rename either whenever they like.
const HVAC_INDOOR_NAME = CATEGORY_META.hvac_indoor.label;
const HVAC_OUTDOOR_NAME = CATEGORY_META.hvac_outdoor.label;

// Placeholder names earlier versions wrote for HVAC units. Systems saved back
// then still carry them, so they must keep counting as placeholders (see
// GENERIC_UNIT_LABELS below).
const LEGACY_HVAC_LABELS = [
  "Gas furnace",
  "Central AC condenser",
  "Heat pump air handler",
  "Heat pump outdoor unit",
  "Mini split indoor head",
  "Mini split outdoor compressor",
  "Packaged HVAC unit",
  "Through-wall AC unit",
];

// The five HVAC configurations we can recognize. Each maps to one or two
// actual system entries (most configurations split into an indoor and an
// outdoor unit) — the real brand/model are left for the user to fill in
// later via the regular details walkthrough, but `brand` holds the default
// name ("HVAC - Indoor Unit" / "HVAC - Outdoor Unit"). Deliberately not
// `model`: systemHasDetails() requires both brand and model before marking a
// system "Completed", so leaving model unset here (as every quick-add path
// does) keeps picking a type alone from looking like a finished walkthrough.
const HVAC_TYPES = {
  furnace_ac: {
    label: "Gas Furnace + Central AC",
    hint: "Most common",
    units: [
      { category: "hvac_indoor", brand: HVAC_INDOOR_NAME },
      { category: "hvac_outdoor", brand: HVAC_OUTDOOR_NAME },
    ],
  },
  heat_pump: {
    label: "Central heat pump system",
    units: [
      { category: "hvac_indoor", brand: HVAC_INDOOR_NAME },
      { category: "hvac_outdoor", brand: HVAC_OUTDOOR_NAME },
    ],
  },
  mini_split: {
    label: "Ductless mini split",
    units: [
      { category: "hvac_indoor", brand: HVAC_INDOOR_NAME },
      { category: "hvac_outdoor", brand: HVAC_OUTDOOR_NAME },
    ],
  },
  packaged: {
    label: "Packaged HVAC system",
    units: [{ category: "hvac_outdoor", brand: HVAC_OUTDOOR_NAME }],
  },
  through_wall: {
    label: "Through-wall AC",
    units: [{ category: "hvac_indoor", brand: HVAC_INDOOR_NAME }],
  },
};

// A short decision tree for "Guide me" — each node is a yes/no question;
// "yes"/"no" point to either another node key, or directly to an HVAC_TYPES
// key once the answers resolve to a specific configuration.
const HVAC_GUIDE_TREE = {
  start: {
    text: "Do you have ductwork — vents in the ceiling or floor throughout the house?",
    yes: "packaged_check",
    no: "wall_unit",
  },
  packaged_check: {
    text: "Is there a single box outside (often on the roof or a concrete pad) that handles both heating and cooling by itself, with no separate furnace indoors?",
    yes: "packaged",
    no: "heat_source",
  },
  heat_source: {
    text: "Does the heat come from a gas furnace indoors (a flame or pilot light), rather than a heat pump outside?",
    yes: "furnace_ac",
    no: "heat_pump",
  },
  wall_unit: {
    text: "Is it a single unit built into one wall, cooling just that room — not a separate box outside connected by a thin pipe?",
    yes: "through_wall",
    no: "mini_split",
  },
};

// The five water heater types we can recognize. Unlike HVAC these are
// always a single unit — the real brand/model are left for later, but
// `brand` gets a descriptive placeholder (see the note on HVAC_TYPES above
// for why it's `brand` and not `model`).
const WATER_HEATER_TYPES = {
  tank: {
    label: "Conventional Tank Water Heater",
    hint: "Most common",
    units: [{ category: "water_heater", brand: "Conventional tank water heater" }],
  },
  tankless: {
    label: "Tankless (On-Demand) Water Heater",
    units: [{ category: "water_heater", brand: "Tankless water heater" }],
  },
  heat_pump_wh: {
    label: "Heat Pump (Hybrid) Water Heater",
    units: [{ category: "water_heater", brand: "Heat pump (hybrid) water heater" }],
  },
  solar: {
    label: "Solar Water Heater",
    units: [{ category: "water_heater", brand: "Solar water heater" }],
  },
  point_of_use: {
    label: "Point-of-Use Water Heater",
    units: [{ category: "water_heater", brand: "Point-of-use water heater" }],
  },
};

// Decision tree for the water heater "Guide me" flow — same shape as
// HVAC_GUIDE_TREE above.
const WATER_HEATER_GUIDE_TREE = {
  start: {
    text: "Is there a tank that stores a large amount of hot water (usually 40–80 gallons)?",
    yes: "tank_fan_check",
    no: "single_fixture_check",
  },
  tank_fan_check: {
    text: "Does it have a fan on top, or make a humming/compressor sound like a mini air conditioner?",
    yes: "heat_pump_wh",
    no: "solar_check",
  },
  solar_check: {
    text: "Are there solar panels or a collector on the roof connected to it?",
    yes: "solar",
    no: "tank",
  },
  single_fixture_check: {
    text: "Is it a small unit installed right at (or under) a single sink or fixture, just for that one tap?",
    yes: "point_of_use",
    no: "tankless",
  },
};

// The four backup generator types we can recognize. Always a single unit.
const GENERATOR_TYPES = {
  standby: {
    label: "Standby Generator",
    hint: "Most common",
    units: [{ category: "generator", brand: "Standby generator" }],
  },
  portable: {
    label: "Portable Generator",
    units: [{ category: "generator", brand: "Portable generator" }],
  },
  inverter: {
    label: "Inverter Generator",
    units: [{ category: "generator", brand: "Inverter generator" }],
  },
  diesel: {
    label: "Diesel Generator",
    units: [{ category: "generator", brand: "Diesel generator" }],
  },
};

// Decision tree for the generator "Guide me" flow — same shape as the
// others above.
const GENERATOR_GUIDE_TREE = {
  start: {
    text: "Is it permanently installed outside and turns on automatically during a power outage, without you starting it?",
    yes: "fuel_check",
    no: "size_check",
  },
  fuel_check: {
    text: "Does it run on diesel fuel, rather than natural gas or propane?",
    yes: "diesel",
    no: "standby",
  },
  size_check: {
    text: "Is it a small, quiet unit you'd carry by a handle — rather than a larger wheeled unit you roll into place?",
    yes: "inverter",
    no: "portable",
  },
};

// The three solar panel installations we can recognize. Always a single
// unit.
const SOLAR_TYPES = {
  roof_mounted: {
    label: "Roof-Mounted Solar Panels",
    hint: "Most common",
    units: [{ category: "solar", brand: "Roof-mounted solar panels" }],
  },
  ground_mounted: {
    label: "Ground-Mounted Solar Panels",
    units: [{ category: "solar", brand: "Ground-mounted solar panels" }],
  },
  roof_tiles: {
    label: "Solar Roof Tiles / Shingles",
    units: [{ category: "solar", brand: "Solar roof tiles / shingles" }],
  },
};

// Decision tree for the solar panel "Guide me" flow — same shape as the
// others above.
const SOLAR_GUIDE_TREE = {
  start: {
    text: "Are the panels mounted on the ground or a pole away from the house, rather than on the roof?",
    yes: "ground_mounted",
    no: "tile_check",
  },
  tile_check: {
    text: "Do the panels look like a normal roof surface itself (flat, shingle-like), rather than separate panels racked on top of the roof?",
    yes: "roof_tiles",
    no: "roof_mounted",
  },
};

// The three EV charger configurations we can recognize — Level 1, and
// Level 2 split into hardwired vs. plug-in. Always a single unit.
const EV_CHARGER_TYPES = {
  level1: {
    label: "Level 1 Charger",
    hint: "Plugs into a standard outlet",
    units: [{ category: "ev_charger", brand: "Level 1 EV charger" }],
  },
  level2_hardwired: {
    label: "Level 2 Charger — Hardwired",
    hint: "Wired directly, no plug",
    units: [{ category: "ev_charger", brand: "Level 2 EV charger (hardwired)" }],
  },
  level2_plugin: {
    label: "Level 2 Charger — Plug-in",
    hint: "Plugs into a dedicated outlet",
    units: [{ category: "ev_charger", brand: "Level 2 EV charger (plug-in)" }],
  },
};

// Decision tree for the EV charger "Guide me" flow — first distinguishes
// Level 1 from Level 2, then (within Level 2) hardwired from plug-in.
const EV_CHARGER_GUIDE_TREE = {
  start: {
    text: "Does it plug into a regular wall outlet (the kind you'd plug a toaster into), charging slowly overnight?",
    yes: "level1",
    no: "hardwire_check",
  },
  hardwire_check: {
    text: "Is it wired directly into your electrical panel, with no plug or outlet at all?",
    yes: "level2_hardwired",
    no: "level2_plugin",
  },
};

// Every placeholder label a guided walkthrough can write into `brand` (see
// HVAC_TYPES above for why it's `brand` and not `model`). SystemDetailsStep
// uses this to tell a real, user/scan-provided brand apart from one of these
// placeholders, so it knows whether a label photo still needs auto-scanning.
const GENERIC_UNIT_LABELS = new Set([
  ...LEGACY_HVAC_LABELS,
  ...[HVAC_TYPES, WATER_HEATER_TYPES, GENERATOR_TYPES, SOLAR_TYPES, EV_CHARGER_TYPES].flatMap((types) =>
    Object.values(types).flatMap((t) => t.units.map((u) => u.brand))
  ),
]);

// Creates/updates the system entries for a chosen type's unit list — shared
// by every guided walkthrough (HVAC, water heater, ...). Reuses any existing
// system of the matching category (whether a bare one with no brand set, or
// already fully configured from a previous pass through onboarding) instead
// of duplicating it — re-running onboarding (e.g. after restarting the app
// partway through) re-confirms a type, it doesn't add a second unit.
async function applySystemUnits(units, { systems, addSystem, updateSystem }) {
  const claimed = new Set();
  for (const unit of units) {
    const existing = systems.find((s) => s.category === unit.category && !claimed.has(s.id));
    if (existing) {
      claimed.add(existing.id);
      try {
        await updateSystem(existing.id, { brand: unit.brand });
        continue;
      } catch {
        // The matched system no longer exists server-side (e.g. deleted
        // outside the app since this screen last loaded its system list) —
        // fall through and create a fresh one instead of failing outright.
      }
    }
    await addSystem({ category: unit.category, brand: unit.brand, model: null, location: "" });
  }
}

// Shared chrome for every screen in a guided system walkthrough (HVAC, water
// heater, ...): a back button (when provided), a "Skip" link that confirms
// before bailing out of the whole step, and the step's title.
function OnboardingGuideScreen({ title, skipSubject, onBackPress, onSkip, children }) {
  const insets = useSafeAreaInsets();
  const [confirmingSkip, setConfirmingSkip] = useState(false);

  return (
    <>
      <ScrollView
        className="flex-1 bg-[#F5F8F0] px-4"
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }}
        showsVerticalScrollIndicator={false}
      >
        <View className="flex-row items-center justify-between mb-3">
          {onBackPress ? <BackButton onPress={onBackPress} /> : <View />}
          <SkipButton onPress={() => setConfirmingSkip(true)} />
        </View>

        <View style={{ flex: 1, justifyContent: "center" }}>
          <Text className="text-[17px] font-semibold text-stone-900 mb-4 text-center">{title}</Text>
          {children}
        </View>
      </ScrollView>

      {confirmingSkip && (
        // A sibling of the ScrollView, not a child of it — the ScrollView's
        // own `px-4` insets its content area, so an overlay placed inside it
        // would only stretch edge-to-edge of that narrowed content box,
        // leaving the screen's true left/right edges uncovered. Up here it's
        // positioned against the full screen instead.
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} className="items-center justify-center px-6">
          <Pressable className="active:opacity-60"
            onPress={() => setConfirmingSkip(false)}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.45)" }}
          />
          <View className="w-full rounded-xl bg-white p-4" style={fieldStyle}>
            <Text className="text-[15px] font-semibold text-stone-900 mb-1.5">Skip {skipSubject}?</Text>
            <Text className="text-[12.5px] text-stone-500 mb-4">
              You sure you want to skip {skipSubject}? You can always add it later from the Systems tab.
            </Text>
            <Pressable onPress={onSkip} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
              <Text className="text-[13.5px] font-semibold text-white">Yes, skip it</Text>
            </Pressable>
            <Pressable onPress={() => setConfirmingSkip(false)} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
              <Text className="text-[13.5px] font-semibold text-stone-700">No, let&apos;s add it</Text>
            </Pressable>
          </View>
        </View>
      )}
    </>
  );
}

// Shared "pick a type" list for a guided walkthrough's type-picker screen —
// each row is its own card, with the suggested one (from "Guide me", if any)
// highlighted. `types` is a map of key -> { label, hint? }.
function TypePickerList({ types, suggestedKey, onSelect, saving, Icon }) {
  return (
    <View className="rounded-xl bg-white p-1.5 mb-4" style={fieldStyle}>
      {Object.entries(types).map(([key, type]) => {
        const suggested = key === suggestedKey;
        return (
          <Pressable
            key={key}
            onPress={() => onSelect(key)}
            disabled={saving}
            className="flex-row items-center justify-between py-2.5 px-2.5 mb-1 rounded-lg active:opacity-60"
            style={{
              backgroundColor: suggested ? ACCENT_YELLOW : "white",
              borderWidth: suggested ? 1.5 : 0,
              borderColor: PRIMARY,
            }}
          >
            <View className="flex-row items-center gap-2.5 flex-1">
              <View
                className="items-center justify-center rounded-lg"
                style={{ width: 30, height: 30, backgroundColor: suggested ? "white" : "#F5F8F0" }}
              >
                <Icon size={16} color={suggested ? PRIMARY : "#5F5B50"} />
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
            {saving ? <ActivityIndicator size="small" color={PRIMARY} /> : <ChevronRight size={15} color={suggested ? PRIMARY : "#B8B4A8"} />}
          </Pressable>
        );
      })}
    </View>
  );
}

// Dedicated HVAC walkthrough, run right after the property step and before
// the rest of the systems. If an HVAC system already exists (e.g. added
// manually, or this step was already completed once), skips straight to "do
// you know your type?"; otherwise asks first whether there's an HVAC system
// at all. Every screen can be skipped (with a confirmation), since nothing
// here is required to finish onboarding.
function HvacOnboardingStep({ hasExisting, onBack, onDone }) {
  const { systems, addSystem, updateSystem } = useAppData();
  const [subStep, setSubStep] = useState(hasExisting ? "know" : "ask");
  const [guideNode, setGuideNode] = useState("start");
  const [guideHistory, setGuideHistory] = useState([]);
  const [suggestedType, setSuggestedType] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function applyHvacType(typeKey) {
    setSaving(true);
    setError("");
    try {
      await applySystemUnits(HVAC_TYPES[typeKey].units, { systems, addSystem, updateSystem });
      onDone();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  function answerGuide(yes) {
    const node = HVAC_GUIDE_TREE[guideNode];
    const next = yes ? node.yes : node.no;
    if (HVAC_GUIDE_TREE[next]) {
      setGuideHistory((h) => [...h, guideNode]);
      setGuideNode(next);
    } else {
      setSuggestedType(next);
      setSubStep("pick");
    }
  }

  function backGuide() {
    if (guideHistory.length === 0) {
      setSubStep("know");
      return;
    }
    setGuideNode(guideHistory[guideHistory.length - 1]);
    setGuideHistory((h) => h.slice(0, -1));
  }

  const Icon = CATEGORY_META.hvac.icon;

  const guideScreenProps = { title: "Let's add your HVAC system", skipSubject: "HVAC" };

  if (subStep === "ask") {
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={onBack} onSkip={onDone}>
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Do you have an HVAC system?</Text>
        <Pressable onPress={() => setSubStep("know")} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable onPress={onDone} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] font-semibold text-stone-700">No, I don&apos;t have one</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  if (subStep === "know") {
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={hasExisting ? onBack : () => setSubStep("ask")} onSkip={onDone}>
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Do you know your HVAC system type?</Text>
        <Pressable
          onPress={() => { setSuggestedType(null); setSubStep("pick"); }}
          className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60"
          style={{ backgroundColor: PRIMARY }}
        >
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable
          onPress={() => { setGuideNode("start"); setGuideHistory([]); setSubStep("guide"); }}
          className="w-full py-2.5 rounded-lg items-center active:opacity-60"
          style={fieldStyle}
        >
          <Text className="text-[13.5px] font-semibold text-stone-700">Guide me</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  if (subStep === "guide") {
    const node = HVAC_GUIDE_TREE[guideNode];
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={backGuide} onSkip={onDone}>
        <HvacGuideIllustration guideKey={guideNode} />
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">{node.text}</Text>
        <Pressable onPress={() => answerGuide(true)} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable onPress={() => answerGuide(false)} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] font-semibold text-stone-700">No</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  // subStep === "pick"
  return (
    <OnboardingGuideScreen {...guideScreenProps} onBackPress={() => setSubStep("know")} onSkip={onDone}>
      <Text className="text-[12.5px] text-stone-500 mb-3 text-center">
        {suggestedType ? "Based on your answers, this looks like your setup — tap to confirm, or pick a different one." : "Which best describes your system?"}
      </Text>
      <TypePickerList types={HVAC_TYPES} suggestedKey={suggestedType} onSelect={applyHvacType} saving={saving} Icon={Icon} />
      {!!error && <Text className="text-[12px] text-center" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
    </OnboardingGuideScreen>
  );
}

// Same shape as HvacOnboardingStep above, for water heaters. Water heaters
// are always a single unit, so there's no indoor/outdoor split to reconcile.
function WaterHeaterOnboardingStep({ hasExisting, onBack, onDone }) {
  const { systems, addSystem, updateSystem } = useAppData();
  const [subStep, setSubStep] = useState(hasExisting ? "know" : "ask");
  const [guideNode, setGuideNode] = useState("start");
  const [guideHistory, setGuideHistory] = useState([]);
  const [suggestedType, setSuggestedType] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function applyWaterHeaterType(typeKey) {
    setSaving(true);
    setError("");
    try {
      await applySystemUnits(WATER_HEATER_TYPES[typeKey].units, { systems, addSystem, updateSystem });
      onDone();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  function answerGuide(yes) {
    const node = WATER_HEATER_GUIDE_TREE[guideNode];
    const next = yes ? node.yes : node.no;
    if (WATER_HEATER_GUIDE_TREE[next]) {
      setGuideHistory((h) => [...h, guideNode]);
      setGuideNode(next);
    } else {
      setSuggestedType(next);
      setSubStep("pick");
    }
  }

  function backGuide() {
    if (guideHistory.length === 0) {
      setSubStep("know");
      return;
    }
    setGuideNode(guideHistory[guideHistory.length - 1]);
    setGuideHistory((h) => h.slice(0, -1));
  }

  const Icon = CATEGORY_META.water_heater.icon;
  const guideScreenProps = { title: "Let's add your water heater", skipSubject: "your water heater" };

  if (subStep === "ask") {
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={onBack} onSkip={onDone}>
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Do you have a water heater?</Text>
        <Pressable onPress={() => setSubStep("know")} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable onPress={onDone} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] font-semibold text-stone-700">No, I don&apos;t have one</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  if (subStep === "know") {
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={hasExisting ? onBack : () => setSubStep("ask")} onSkip={onDone}>
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Do you know your water heater type?</Text>
        <Pressable
          onPress={() => { setSuggestedType(null); setSubStep("pick"); }}
          className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60"
          style={{ backgroundColor: PRIMARY }}
        >
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable
          onPress={() => { setGuideNode("start"); setGuideHistory([]); setSubStep("guide"); }}
          className="w-full py-2.5 rounded-lg items-center active:opacity-60"
          style={fieldStyle}
        >
          <Text className="text-[13.5px] font-semibold text-stone-700">Guide me</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  if (subStep === "guide") {
    const node = WATER_HEATER_GUIDE_TREE[guideNode];
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={backGuide} onSkip={onDone}>
        <WaterHeaterGuideIllustration guideKey={guideNode} />
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">{node.text}</Text>
        <Pressable onPress={() => answerGuide(true)} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable onPress={() => answerGuide(false)} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] font-semibold text-stone-700">No</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  // subStep === "pick"
  return (
    <OnboardingGuideScreen {...guideScreenProps} onBackPress={() => setSubStep("know")} onSkip={onDone}>
      <Text className="text-[12.5px] text-stone-500 mb-3 text-center">
        {suggestedType ? "Based on your answers, this looks like your setup — tap to confirm, or pick a different one." : "Which best describes your water heater?"}
      </Text>
      <TypePickerList types={WATER_HEATER_TYPES} suggestedKey={suggestedType} onSelect={applyWaterHeaterType} saving={saving} Icon={Icon} />
      {!!error && <Text className="text-[12px] text-center" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
    </OnboardingGuideScreen>
  );
}

// A garage door is always a single unit with nothing to pick a type of, so
// unlike HVAC/water heater there's no "know your type?" sub-step — "Yes"
// adds it straight away.
function GarageOnboardingStep({ hasExisting, onBack, onDone }) {
  const { addSystem } = useAppData();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleYes() {
    if (hasExisting) return onDone();
    setSaving(true);
    setError("");
    try {
      await addSystem({ category: "garage_door", brand: null, model: null, location: "" });
      onDone();
    } catch {
      setError("Couldn't save. Try again.");
      setSaving(false);
    }
  }

  return (
    <OnboardingGuideScreen title="Garage door" skipSubject="the garage door" onBackPress={onBack} onSkip={onDone}>
      <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Do you have a garage?</Text>
      <Pressable
        onPress={handleYes}
        disabled={saving}
        className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60"
        style={{ backgroundColor: PRIMARY, opacity: saving ? 0.6 : undefined }}
      >
        <Text className="text-[13.5px] font-semibold text-white">{saving ? "Saving..." : "Yes"}</Text>
      </Pressable>
      <Pressable onPress={onDone} disabled={saving} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
        <Text className="text-[13.5px] font-semibold text-stone-700">No</Text>
      </Pressable>
      {!!error && <Text className="text-[12px] text-center mt-2" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
    </OnboardingGuideScreen>
  );
}

// Framed around general exterior upkeep rather than a single system — "yes"
// to maintaining the exterior doesn't by itself add anything (there's no
// one system that represents "the exterior") — it leads to suggesting the
// one maintenance item most homeowners who said yes actually have: gutters
// and downspouts, added as a single combined system since they're serviced
// together.
function GuttersOnboardingStep({ hasExisting, onBack, onDone }) {
  const { addSystem } = useAppData();
  const [subStep, setSubStep] = useState("ask");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleAddGutters() {
    if (hasExisting) return onDone();
    setSaving(true);
    setError("");
    try {
      await addSystem({ category: "gutters", brand: null, model: null, location: "" });
      onDone();
    } catch {
      setError("Couldn't save. Try again.");
      setSaving(false);
    }
  }

  if (subStep === "ask") {
    return (
      <OnboardingGuideScreen title="House exterior" skipSubject="house exterior upkeep" onBackPress={onBack} onSkip={onDone}>
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Do you maintain the exterior of your house?</Text>
        <Pressable
          onPress={() => setSubStep("suggest")}
          className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60"
          style={{ backgroundColor: PRIMARY }}
        >
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable onPress={onDone} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] font-semibold text-stone-700">No</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  // subStep === "suggest"
  return (
    <OnboardingGuideScreen title="House exterior" skipSubject="gutters & downspouts" onBackPress={() => setSubStep("ask")} onSkip={onDone}>
      <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Add gutters & downspouts as a system?</Text>
      <Pressable
        onPress={handleAddGutters}
        disabled={saving}
        className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60"
        style={{ backgroundColor: PRIMARY, opacity: saving ? 0.6 : undefined }}
      >
        <Text className="text-[13.5px] font-semibold text-white">{saving ? "Saving..." : "Yes"}</Text>
      </Pressable>
      <Pressable onPress={onDone} disabled={saving} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
        <Text className="text-[13.5px] font-semibold text-stone-700">No</Text>
      </Pressable>
      {!!error && <Text className="text-[12px] text-center mt-2" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
    </OnboardingGuideScreen>
  );
}

// A plain yes/no gate for an optional add-on step where there's no
// meaningful "type" to guide the user toward (unlike HVAC, water heaters,
// generators, solar, or EV chargers) — so no guided walkthrough, just one
// question deciding whether to enter the follow-up step at all.
function YesNoPrompt({ title, question, yesLabel = "Yes", noLabel = "No, skip this", onBack, onYes, onNo }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      className="flex-1 bg-[#F5F8F0] px-4"
      contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }}
      showsVerticalScrollIndicator={false}
    >
      <BackButton onPress={onBack} className="mb-3" />

      <View style={{ flex: 1, justifyContent: "center" }}>
        <Text className="text-[17px] font-semibold text-stone-900 mb-4 text-center">{title}</Text>
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">{question}</Text>
        <Pressable onPress={onYes} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
          <Text className="text-[13.5px] font-semibold text-white">{yesLabel}</Text>
        </Pressable>
        <Pressable onPress={onNo} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] font-semibold text-stone-700">{noLabel}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

// List of common household appliances for the checklist below. Anything
// not listed can still be added later from the Systems tab — this just
// covers the common case faster than typing each one in by hand.
const COMMON_APPLIANCES = [
  "Refrigerator",
  "Dishwasher",
  "Washing Machine",
  "Dryer",
  "Microwave",
  "Oven / Range",
  "Freezer",
  "Garbage Disposal",
  "Range Hood",
  "Water Softener",
];

// Multi-select checklist for common appliances — faster than the one-at-a-
// time QuickAddStep flow used for other categories, since there's a known
// common set to just tick off. Each checked item becomes its own system
// (category "appliance", brand = the appliance name).
// How many existing appliance systems already match this common name (the
// bare name itself, or "<name> <n>" for multiples) — used to pre-check the
// box and skip re-adding duplicates if onboarding is restarted partway
// through.
function applianceNamePattern(name) {
  return new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( \\d+)?$`);
}

function existingApplianceCount(systems, name) {
  const pattern = applianceNamePattern(name);
  return systems.filter((s) => s.category === "appliance" && pattern.test(s.brand || "")).length;
}

// The starting ticks for the checklist: whatever appliances already exist
// (e.g. from a previous, restarted pass through onboarding).
function applianceQuantitiesFromSystems(systems) {
  const initial = {};
  for (const name of COMMON_APPLIANCES) {
    const count = existingApplianceCount(systems, name);
    if (count > 0) initial[name] = count;
  }
  return initial;
}

// The appliance systems that still have to be created for these ticks and
// quantities: each appliance's wanted quantity minus how many of it already
// exist. One of something keeps the bare name ("Dishwasher"); several are
// numbered ("Dishwasher 1", "Dishwasher 2") - and an extra one beside an
// existing bare-named unit continues the numbering ("Dishwasher 2") instead of
// colliding with it.
function applianceBrandsToAdd(quantities, systems) {
  const brands = [];
  for (const name of COMMON_APPLIANCES) {
    const wanted = quantities[name] || 0;
    const have = existingApplianceCount(systems, name);
    const missing = wanted - have;
    if (missing <= 0) continue;
    if (wanted === 1) {
      brands.push(name);
      continue;
    }
    const taken = new Set(systems.filter((s) => s.category === "appliance").map((s) => s.brand));
    let n = taken.has(name) ? 2 : 1;
    for (let i = 0; i < missing; i++) {
      while (taken.has(`${name} ${n}`)) n++;
      brands.push(`${name} ${n}`);
      n++;
    }
  }
  return brands;
}

const SYSTEM_LIMIT_MESSAGE = `You've reached the Free plan limit of ${FREE_SYSTEM_LIMIT} systems, so no more can be added during setup. Upgrade for unlimited systems.`;

// The database refuses a Free account's 11th system with this message.
function isSystemLimitError(err) {
  return /limited to \d+ systems/i.test(err?.message || "");
}

function ApplianceChecklistStep({ onBack, onDone, savedSelection, onSelectionChange }) {
  const insets = useSafeAreaInsets();
  const { systems, addSystem, isFreePlan } = useAppData();
  // Presence with a value > 0 means checked; the value is the quantity. Starts
  // from what was picked the last time this screen was open (so Back and
  // return doesn't lose ticks that were never saved), otherwise from anything
  // already added - so re-opening this screen doesn't look like a blank slate,
  // and Continue below doesn't re-add what's already there.
  const [quantities, setQuantities] = useState(() => savedSelection ?? applianceQuantitiesFromSystems(systems));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    onSelectionChange(quantities);
  }, [quantities, onSelectionChange]);

  // A Free account holds at most FREE_SYSTEM_LIMIT systems, and the HVAC,
  // water heater, garage and other steps before this one have already used
  // some. Ticking more than the rest would save used to fail without a word,
  // so the checklist stops at the limit instead and says why.
  const activeCount = systems.filter((s) => !s.archived).length;
  const slotsLeft = isFreePlan ? Math.max(0, FREE_SYSTEM_LIMIT - activeCount) : Infinity;
  const toAddCount = applianceBrandsToAdd(quantities, systems).length;
  const atLimit = isFreePlan && toAddCount >= slotsLeft;
  const wouldFit = (next) => applianceBrandsToAdd(next, systems).length <= slotsLeft;

  function toggle(name) {
    const next = { ...quantities, [name]: quantities[name] ? 0 : 1 };
    if (next[name] && !wouldFit(next)) return;
    setError("");
    setQuantities(next);
  }

  function adjustQuantity(name, delta) {
    const next = { ...quantities, [name]: Math.max(0, Math.min(20, (quantities[name] || 1) + delta)) };
    if (delta > 0 && !wouldFit(next)) return;
    setError("");
    setQuantities(next);
  }

  async function handleContinue() {
    setSaving(true);
    setError("");
    try {
      for (const brand of applianceBrandsToAdd(quantities, systems)) {
        await addSystem({ category: "appliance", brand, model: null, location: "" });
      }
      onDone();
    } catch (err) {
      // Stay here, say what went wrong, and keep every tick: whatever did get
      // saved is skipped next time, so trying again only adds what's missing.
      setError(isSystemLimitError(err) ? SYSTEM_LIMIT_MESSAGE : "Couldn't save all your appliances. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-[#F5F8F0] px-4"
      contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }}
      showsVerticalScrollIndicator={false}
    >
      <BackButton onPress={onBack} className="mb-3" />

      <Text className="text-[17px] font-semibold text-stone-900 mb-1">Which appliances do you have?</Text>
      <Text className="text-[12.5px] text-stone-500 mb-4">
        Check off anything you&apos;d like to add, and bump the quantity if you have more than one — you can fill in brand and details for each later.
      </Text>

      {atLimit && (
        <Text className="text-[12px] mb-3" style={{ color: STATUS_COLOR.yellow }}>{SYSTEM_LIMIT_MESSAGE}</Text>
      )}

      <View className="rounded-xl bg-white px-3 mb-6" style={fieldStyle}>
        {COMMON_APPLIANCES.map((name, i) => {
          const qty = quantities[name] || 0;
          const isChecked = qty > 0;
          return (
            <View
              key={name}
              className="flex-row items-center justify-between py-2.5"
              style={{ borderBottomWidth: i < COMMON_APPLIANCES.length - 1 ? 1 : 0, borderBottomColor: "#E7EEDB" }}
            >
              <Pressable onPress={() => toggle(name)} className="flex-row items-center gap-2 flex-1 py-1 active:opacity-60" hitSlop={4}>
                <View
                  className="items-center justify-center rounded"
                  style={{ width: 20, height: 20, backgroundColor: isChecked ? PRIMARY : "white", borderWidth: isChecked ? 0 : 1, borderColor: "#D8D5CB" }}
                >
                  {isChecked && <Check size={14} color="white" />}
                </View>
                <Text className="text-[13.5px] text-stone-800">{name}</Text>
              </Pressable>

              {isChecked && (
                <View className="flex-row items-center rounded-lg" style={fieldStyle}>
                  <Pressable onPress={() => adjustQuantity(name, -1)} className="items-center justify-center active:opacity-60" style={{ width: 28, height: 30 }} hitSlop={6}>
                    <Minus size={13} color={PRIMARY} />
                  </Pressable>
                  <Text className="text-[13px] font-semibold text-center" style={{ width: 18 }}>{qty}</Text>
                  <Pressable onPress={() => adjustQuantity(name, 1)} className="items-center justify-center active:opacity-60" style={{ width: 28, height: 30 }} hitSlop={6}>
                    <Plus size={13} color={PRIMARY} />
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}
      </View>

      {!!error && <Text className="text-[12px] mb-3" style={{ color: STATUS_COLOR.red }}>{error}</Text>}

      <Pressable
        onPress={handleContinue}
        disabled={saving}
        className="w-full py-2.5 rounded-lg items-center active:opacity-60"
        style={{ backgroundColor: PRIMARY, opacity: saving ? 0.6 : undefined }}
      >
        <Text className="text-[13.5px] font-semibold text-white">
          {saving ? "Saving..." : toAddCount > 0 ? `Add ${toAddCount} and continue` : "Continue"}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

// Same shape as HvacOnboardingStep/WaterHeaterOnboardingStep above, for
// backup generators. Nothing RentCast would have pre-detected, but if a
// generator already exists (e.g. onboarding was restarted after this step
// was already completed once), skip straight past "do you have one?".
function GeneratorOnboardingStep({ onBack, onDone }) {
  const { systems, addSystem, updateSystem } = useAppData();
  const hasExisting = systems.some((s) => s.category === "generator");
  const [subStep, setSubStep] = useState(hasExisting ? "know" : "ask");
  const [guideNode, setGuideNode] = useState("start");
  const [guideHistory, setGuideHistory] = useState([]);
  const [suggestedType, setSuggestedType] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function applyGeneratorType(typeKey) {
    setSaving(true);
    setError("");
    try {
      await applySystemUnits(GENERATOR_TYPES[typeKey].units, { systems, addSystem, updateSystem });
      onDone();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  function answerGuide(yes) {
    const node = GENERATOR_GUIDE_TREE[guideNode];
    const next = yes ? node.yes : node.no;
    if (GENERATOR_GUIDE_TREE[next]) {
      setGuideHistory((h) => [...h, guideNode]);
      setGuideNode(next);
    } else {
      setSuggestedType(next);
      setSubStep("pick");
    }
  }

  function backGuide() {
    if (guideHistory.length === 0) {
      setSubStep("know");
      return;
    }
    setGuideNode(guideHistory[guideHistory.length - 1]);
    setGuideHistory((h) => h.slice(0, -1));
  }

  const Icon = CATEGORY_META.generator.icon;
  const guideScreenProps = { title: "Let's add your backup generator", skipSubject: "the generator" };

  if (subStep === "ask") {
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={onBack} onSkip={onDone}>
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Do you have a backup power generator?</Text>
        <Pressable onPress={() => setSubStep("know")} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable onPress={onDone} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] font-semibold text-stone-700">No, I don&apos;t have one</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  if (subStep === "know") {
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={hasExisting ? onBack : () => setSubStep("ask")} onSkip={onDone}>
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Do you know your generator type?</Text>
        <Pressable
          onPress={() => { setSuggestedType(null); setSubStep("pick"); }}
          className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60"
          style={{ backgroundColor: PRIMARY }}
        >
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable
          onPress={() => { setGuideNode("start"); setGuideHistory([]); setSubStep("guide"); }}
          className="w-full py-2.5 rounded-lg items-center active:opacity-60"
          style={fieldStyle}
        >
          <Text className="text-[13.5px] font-semibold text-stone-700">Guide me</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  if (subStep === "guide") {
    const node = GENERATOR_GUIDE_TREE[guideNode];
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={backGuide} onSkip={onDone}>
        <GeneratorGuideIllustration guideKey={guideNode} />
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">{node.text}</Text>
        <Pressable onPress={() => answerGuide(true)} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable onPress={() => answerGuide(false)} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] font-semibold text-stone-700">No</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  // subStep === "pick"
  return (
    <OnboardingGuideScreen {...guideScreenProps} onBackPress={() => setSubStep("know")} onSkip={onDone}>
      <Text className="text-[12.5px] text-stone-500 mb-3 text-center">
        {suggestedType ? "Based on your answers, this looks like your setup — tap to confirm, or pick a different one." : "Which best describes your generator?"}
      </Text>
      <TypePickerList types={GENERATOR_TYPES} suggestedKey={suggestedType} onSelect={applyGeneratorType} saving={saving} Icon={Icon} />
      {!!error && <Text className="text-[12px] text-center" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
    </OnboardingGuideScreen>
  );
}

// Same shape as GeneratorOnboardingStep above, for solar panels.
function SolarOnboardingStep({ onBack, onDone }) {
  const { systems, addSystem, updateSystem } = useAppData();
  const hasExisting = systems.some((s) => s.category === "solar");
  const [subStep, setSubStep] = useState(hasExisting ? "know" : "ask");
  const [guideNode, setGuideNode] = useState("start");
  const [guideHistory, setGuideHistory] = useState([]);
  const [suggestedType, setSuggestedType] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function applySolarType(typeKey) {
    setSaving(true);
    setError("");
    try {
      await applySystemUnits(SOLAR_TYPES[typeKey].units, { systems, addSystem, updateSystem });
      onDone();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  function answerGuide(yes) {
    const node = SOLAR_GUIDE_TREE[guideNode];
    const next = yes ? node.yes : node.no;
    if (SOLAR_GUIDE_TREE[next]) {
      setGuideHistory((h) => [...h, guideNode]);
      setGuideNode(next);
    } else {
      setSuggestedType(next);
      setSubStep("pick");
    }
  }

  function backGuide() {
    if (guideHistory.length === 0) {
      setSubStep("know");
      return;
    }
    setGuideNode(guideHistory[guideHistory.length - 1]);
    setGuideHistory((h) => h.slice(0, -1));
  }

  const Icon = CATEGORY_META.solar.icon;
  const guideScreenProps = { title: "Let's add your solar panels", skipSubject: "solar panels" };

  if (subStep === "ask") {
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={onBack} onSkip={onDone}>
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Do you have solar panels?</Text>
        <Pressable onPress={() => setSubStep("know")} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable onPress={onDone} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] font-semibold text-stone-700">No, I don&apos;t have any</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  if (subStep === "know") {
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={hasExisting ? onBack : () => setSubStep("ask")} onSkip={onDone}>
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Do you know how they&apos;re installed?</Text>
        <Pressable
          onPress={() => { setSuggestedType(null); setSubStep("pick"); }}
          className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60"
          style={{ backgroundColor: PRIMARY }}
        >
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable
          onPress={() => { setGuideNode("start"); setGuideHistory([]); setSubStep("guide"); }}
          className="w-full py-2.5 rounded-lg items-center active:opacity-60"
          style={fieldStyle}
        >
          <Text className="text-[13.5px] font-semibold text-stone-700">Guide me</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  if (subStep === "guide") {
    const node = SOLAR_GUIDE_TREE[guideNode];
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={backGuide} onSkip={onDone}>
        <SolarGuideIllustration guideKey={guideNode} />
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">{node.text}</Text>
        <Pressable onPress={() => answerGuide(true)} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable onPress={() => answerGuide(false)} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] font-semibold text-stone-700">No</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  // subStep === "pick"
  return (
    <OnboardingGuideScreen {...guideScreenProps} onBackPress={() => setSubStep("know")} onSkip={onDone}>
      <Text className="text-[12.5px] text-stone-500 mb-3 text-center">
        {suggestedType ? "Based on your answers, this looks like your setup — tap to confirm, or pick a different one." : "Which best describes your installation?"}
      </Text>
      <TypePickerList types={SOLAR_TYPES} suggestedKey={suggestedType} onSelect={applySolarType} saving={saving} Icon={Icon} />
      {!!error && <Text className="text-[12px] text-center" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
    </OnboardingGuideScreen>
  );
}

// Same shape as SolarOnboardingStep above, for EV chargers.
function EvChargerOnboardingStep({ onBack, onDone }) {
  const { systems, addSystem, updateSystem } = useAppData();
  const hasExisting = systems.some((s) => s.category === "ev_charger");
  const [subStep, setSubStep] = useState(hasExisting ? "know" : "ask");
  const [guideNode, setGuideNode] = useState("start");
  const [guideHistory, setGuideHistory] = useState([]);
  const [suggestedType, setSuggestedType] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function applyEvChargerType(typeKey) {
    setSaving(true);
    setError("");
    try {
      await applySystemUnits(EV_CHARGER_TYPES[typeKey].units, { systems, addSystem, updateSystem });
      onDone();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  function answerGuide(yes) {
    const node = EV_CHARGER_GUIDE_TREE[guideNode];
    const next = yes ? node.yes : node.no;
    if (EV_CHARGER_GUIDE_TREE[next]) {
      setGuideHistory((h) => [...h, guideNode]);
      setGuideNode(next);
    } else {
      setSuggestedType(next);
      setSubStep("pick");
    }
  }

  function backGuide() {
    if (guideHistory.length === 0) {
      setSubStep("know");
      return;
    }
    setGuideNode(guideHistory[guideHistory.length - 1]);
    setGuideHistory((h) => h.slice(0, -1));
  }

  const Icon = CATEGORY_META.ev_charger.icon;
  const guideScreenProps = { title: "Let's add your EV charger", skipSubject: "the EV charger" };

  if (subStep === "ask") {
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={onBack} onSkip={onDone}>
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Do you have an EV charger?</Text>
        <Pressable onPress={() => setSubStep("know")} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable onPress={onDone} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] font-semibold text-stone-700">No, I don&apos;t have one</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  if (subStep === "know") {
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={hasExisting ? onBack : () => setSubStep("ask")} onSkip={onDone}>
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">Do you know if it&apos;s Level 1 or Level 2?</Text>
        <Pressable
          onPress={() => { setSuggestedType(null); setSubStep("pick"); }}
          className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60"
          style={{ backgroundColor: PRIMARY }}
        >
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable
          onPress={() => { setGuideNode("start"); setGuideHistory([]); setSubStep("guide"); }}
          className="w-full py-2.5 rounded-lg items-center active:opacity-60"
          style={fieldStyle}
        >
          <Text className="text-[13.5px] font-semibold text-stone-700">Guide me</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  if (subStep === "guide") {
    const node = EV_CHARGER_GUIDE_TREE[guideNode];
    return (
      <OnboardingGuideScreen {...guideScreenProps} onBackPress={backGuide} onSkip={onDone}>
        <EvChargerGuideIllustration guideKey={guideNode} />
        <Text className="text-[13.5px] text-stone-700 mb-4 text-center">{node.text}</Text>
        <Pressable onPress={() => answerGuide(true)} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
          <Text className="text-[13.5px] font-semibold text-white">Yes</Text>
        </Pressable>
        <Pressable onPress={() => answerGuide(false)} className="w-full py-2.5 rounded-lg items-center active:opacity-60" style={fieldStyle}>
          <Text className="text-[13.5px] font-semibold text-stone-700">No</Text>
        </Pressable>
      </OnboardingGuideScreen>
    );
  }

  // subStep === "pick"
  return (
    <OnboardingGuideScreen {...guideScreenProps} onBackPress={() => setSubStep("know")} onSkip={onDone}>
      <Text className="text-[12.5px] text-stone-500 mb-3 text-center">
        {suggestedType ? "Based on your answers, this looks like your setup — tap to confirm, or pick a different one." : "Which best describes your charger?"}
      </Text>
      <TypePickerList types={EV_CHARGER_TYPES} suggestedKey={suggestedType} onSelect={applyEvChargerType} saving={saving} Icon={Icon} />
      {!!error && <Text className="text-[12px] text-center" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
    </OnboardingGuideScreen>
  );
}

export default function OnboardingScreen() {
  const { saveProfile, systems } = useAppData();
  const { signOut } = useSession();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState("welcome");
  const [propertyName, setPropertyName] = useState("");
  const [address, setAddress] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);

  const [bedrooms, setBedrooms] = useState("");
  const [yearBuilt, setYearBuilt] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [marketValue, setMarketValue] = useState("");
  // True only when RentCast itself returned a value — distinct from the
  // field just having text in it, so a value the user types in by hand
  // (because RentCast found nothing) doesn't get locked or mislabeled.
  const [marketValueFromRentCast, setMarketValueFromRentCast] = useState(false);
  const [extraDetails, setExtraDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [activeSystemId, setActiveSystemId] = useState(null);

  // The appliance checklist's ticks and quantities, kept here (not inside that
  // step) so going Back and returning to it shows what was picked rather than
  // only what happened to be saved. null until the checklist first opens.
  const [applianceSelection, setApplianceSelection] = useState(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const debounceRef = useRef(null);
  const requestIdRef = useRef(0);
  const permissionsAskedRef = useRef(false);

  // The OS permission prompts (notifications, then tracking) appear as soon as
  // the Welcome screen is up. The short delay lets the screen draw first, so
  // the prompt lands on top of it rather than on a blank one. The ref is only
  // set once they've actually been requested, so a quick tap on "Get started"
  // - which cancels this timer - is covered by the fallback in finishOnboarding.
  useEffect(() => {
    if (step !== "welcome" || permissionsAskedRef.current) return;
    const timer = setTimeout(() => {
      permissionsAskedRef.current = true;
      requestOnboardingPermissions();
    }, 400);
    return () => clearTimeout(timer);
  }, [step]);

  useEffect(() => {
    if (step !== "transition") return;
    const timer = setTimeout(() => setStep("property"), 1600);
    return () => clearTimeout(timer);
  }, [step]);

  function openSystemDetails(sys) {
    setActiveSystemId(sys.id);
    setStep("fill-details");
  }

  function goToSystemsOverview() {
    if (systems.length === 0) {
      finishOnboarding();
      return;
    }
    setStep("systems-overview");
  }

  function handleAddressChange(text) {
    setAddress(text);
    setError("");
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!text.trim()) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      const requestId = ++requestIdRef.current;
      try {
        const results = await autocompleteAddress(text);
        if (requestId === requestIdRef.current) setSuggestions(results);
      } catch {
        if (requestId === requestIdRef.current) {
          setSuggestions([]);
          setError("Couldn't load address suggestions — check your internet connection. You can still continue and fill in details manually.");
        }
      } finally {
        if (requestId === requestIdRef.current) setSearching(false);
      }
    }, 300);
  }

  function selectSuggestion(suggestion) {
    // Just fills in the text field — the actual (quota-limited) lookup only
    // happens when the user explicitly taps "Find property details" below,
    // so tapping the wrong suggestion and correcting it costs nothing.
    setAddress(suggestion.formattedAddress);
    setSuggestions([]);
  }

  async function handleFindDetails() {
    setDetailsLoading(true);
    setError("");
    setStep("searching");

    // Keep the "Searching..." transition up for at least this long, so a
    // fast response doesn't just flash the screen and skip past it.
    const MIN_SEARCH_MS = 2000;
    const start = Date.now();
    let details, fetchError;
    try {
      details = await fetchPropertyDetails(address);
    } catch (err) {
      fetchError = err;
    }
    const remaining = MIN_SEARCH_MS - (Date.now() - start);
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));

    if (fetchError) {
      setError("Couldn't look up that address. You can still continue and fill in details manually.");
      setExtraDetails({});
      setMarketValueFromRentCast(false);
    } else {
      if (details.bedrooms != null) setBedrooms(String(details.bedrooms));
      if (details.yearBuilt != null) setYearBuilt(String(details.yearBuilt));
      if (details.purchasePrice != null) setPurchasePrice(String(details.purchasePrice));
      setMarketValueFromRentCast(details.marketValue != null);
      if (details.marketValue != null) setMarketValue(String(Math.round(details.marketValue)));
      setExtraDetails(details);
    }
    setStep("review");
    setDetailsLoading(false);
  }

  async function handleSave() {
    setError("");
    setSaving(true);
    try {
      const num = (s) => (s.trim() ? parseFloat(s) : null);
      const int = (s) => (s.trim() ? parseInt(s, 10) : null);
      await saveProfile({
        propertyName: propertyName.trim(),
        address: address.trim(),
        bedrooms: int(bedrooms),
        yearBuilt: int(yearBuilt),
        purchasePrice: num(purchasePrice),
        propertyValue: num(marketValue),
        propertyValueSource: marketValueFromRentCast ? "RentCast" : marketValue.trim() ? "Manual" : null,
        bathrooms: extraDetails?.bathrooms ?? null,
        squareFootage: extraDetails?.squareFootage ?? null,
        lotSize: extraDetails?.lotSize ?? null,
        propertyType: extraDetails?.propertyType ?? null,
        roomCount: extraDetails?.roomCount ?? null,
        floorCount: extraDetails?.floorCount ?? null,
        roofType: extraDetails?.roofType ?? null,
        heatingType: extraDetails?.heatingType ?? null,
        coolingType: extraDetails?.coolingType ?? null,
        foundationType: extraDetails?.foundationType ?? null,
        exteriorType: extraDetails?.exteriorType ?? null,
        architectureType: extraDetails?.architectureType ?? null,
        hasGarage: extraDetails?.hasGarage ?? null,
        garageType: extraDetails?.garageType ?? null,
        garageSpaces: extraDetails?.garageSpaces ?? null,
        hasPool: extraDetails?.hasPool ?? null,
        poolType: extraDetails?.poolType ?? null,
        hasFireplace: extraDetails?.hasFireplace ?? null,
        fireplaceType: extraDetails?.fireplaceType ?? null,
        hoaFee: extraDetails?.hoaFee ?? null,
      });
      setStep("hvac");
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function finishOnboarding() {
    // Normally already asked on the Welcome screen; this only covers the rare
    // case it never got the chance (iOS doesn't re-ask once answered).
    if (!permissionsAskedRef.current) {
      permissionsAskedRef.current = true;
      await requestOnboardingPermissions();
    }
    await saveProfile({ onboardingCompleted: true });
  }

  if (step === "welcome") {
    return (
      <LinearGradient colors={[HERO_BG_TOP, HERO_BG_BOTTOM]} style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <View className="flex-1 px-8 justify-center items-center">
          <View
            className="rounded-full items-center justify-center mb-8"
            style={{ width: 148, height: 148, backgroundColor: "rgba(255,255,255,0.5)" }}
          >
            <View className="rounded-full items-center justify-center bg-white" style={{ width: 100, height: 100 }}>
              <Image source={require("../../assets/logo.png")} style={{ width: 66, height: 62 }} resizeMode="contain" />
            </View>
          </View>

          <Text className="text-[30px] font-bold text-center mb-3" style={{ color: PRIMARY, lineHeight: 36 }}>
            Welcome to{"\n"}MyHouse OS
          </Text>
          <Text className="text-[15px] text-center mb-10 px-2" style={{ color: "#3B5169", lineHeight: 22 }}>
            Let&apos;s set up your property so we can start tracking its systems, tasks, and costs — all in one place.
          </Text>

          <Pressable
            onPress={() => setStep("transition")}
            className="w-full py-4 rounded-full items-center active:opacity-60"
            style={{ backgroundColor: PRIMARY }}
          >
            <Text className="text-[15px] font-semibold text-white">Get started</Text>
          </Pressable>

          {/* This is the first screen after sign-up/sign-in, with nothing
              earlier in the stack to go "back" to — signing out is the only
              way out if the user landed here by mistake (e.g. the wrong
              account). */}
          <Pressable onPress={signOut} className="mt-4 py-2 active:opacity-60" hitSlop={8}>
            <Text className="text-[13px] font-semibold" style={{ color: "#3B5169" }}>Sign out</Text>
          </Pressable>
        </View>
      </LinearGradient>
    );
  }

  if (step === "transition") {
    return <OnboardingTransition image={require("../../assets/logo.png")} message="Let's get your home managed in one place" />;
  }

  if (step === "searching") {
    return <OnboardingTransition icon={Search} message="Searching for your beautiful home details..." />;
  }

  if (step === "property") {
    const canFindDetails = propertyName.trim() && address.trim() && !detailsLoading;
    return (
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <ScrollView
        className="flex-1 bg-[#F5F8F0] px-4"
        contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <BackButton onPress={() => setStep("welcome")} className="mb-3" />

        <Text className="text-[17px] font-semibold text-stone-900 mb-1">Add your property</Text>
        <Text className="text-[12.5px] text-stone-500 mb-4">
          We&apos;ll look up its details on the next step, once you&apos;ve confirmed the address.
        </Text>

        <Text className="text-[11px] text-stone-500 mb-1">Property name</Text>
        <TextInput
          value={propertyName}
          onChangeText={setPropertyName}
          placeholder="e.g. Main House, The Lake House"
          className="w-full mb-3 px-3 py-2 rounded-lg text-[13.5px]"
          style={fieldStyle}
        />

        <Text className="text-[11px] text-stone-500 mb-1">Address</Text>
        <TextInput
          value={address}
          onChangeText={handleAddressChange}
          placeholder="Start typing your address..."
          className="w-full px-3 py-2 rounded-lg text-[13.5px]"
          style={fieldStyle}
        />

        {searching && (
          <View className="mt-2">
            <ActivityIndicator size="small" color={PRIMARY} />
          </View>
        )}

        {suggestions.length > 0 && (
          <View className="rounded-lg bg-white mt-2 mb-3" style={fieldStyle}>
            {suggestions.map((s, i) => (
              <Pressable
                key={s.id}
                onPress={() => selectSuggestion(s)}
                className="flex-row items-center gap-2 px-3 py-2.5 active:opacity-60"
                style={{ borderBottomWidth: i < suggestions.length - 1 ? 1 : 0, borderBottomColor: "#E7EEDB" }}
              >
                <MapPin size={14} color="#78716c" />
                <Text className="text-[13px] text-stone-700 flex-1" numberOfLines={2}>{s.formattedAddress}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {!suggestions.length && <View className="mb-3" />}

        {!!error && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</Text>}

        <Pressable
          onPress={handleFindDetails}
          disabled={!canFindDetails}
          className="w-full py-2.5 rounded-lg items-center active:opacity-60"
          style={{ backgroundColor: PRIMARY, opacity: canFindDetails ? undefined : 0.5 }}
        >
          <Text className="text-[13.5px] font-semibold text-white">Find property details</Text>
        </Pressable>
      </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  if (step === "hvac") {
    const hasExistingHvac = systems.some((s) => s.category === "hvac_indoor" || s.category === "hvac_outdoor");
    return (
      <HvacOnboardingStep
        hasExisting={hasExistingHvac}
        onBack={() => setStep("review")}
        onDone={() => setStep("water-heater")}
      />
    );
  }

  if (step === "water-heater") {
    const hasExistingWaterHeater = systems.some((s) => s.category === "water_heater");
    return (
      <WaterHeaterOnboardingStep
        hasExisting={hasExistingWaterHeater}
        onBack={() => setStep("hvac")}
        onDone={() => setStep("garage")}
      />
    );
  }

  if (step === "garage") {
    const hasExistingGarageDoor = systems.some((s) => s.category === "garage_door");
    return (
      <GarageOnboardingStep
        hasExisting={hasExistingGarageDoor}
        onBack={() => setStep("water-heater")}
        onDone={() => setStep("gutters")}
      />
    );
  }

  if (step === "gutters") {
    const hasExistingGutters = systems.some((s) => s.category === "gutters");
    return (
      <GuttersOnboardingStep
        hasExisting={hasExistingGutters}
        onBack={() => setStep("garage")}
        onDone={() => setStep("plumbing-fixtures-ask")}
      />
    );
  }

  if (step === "plumbing-fixtures-ask") {
    return (
      <YesNoPrompt
        title="Add plumbing fixtures?"
        question="Would you like to add toilets, faucets, or sinks?"
        onBack={() => setStep("gutters")}
        onYes={() => setStep("plumbing-fixtures-add")}
        onNo={() => setStep("generator")}
      />
    );
  }

  if (step === "plumbing-fixtures-add") {
    return (
      <QuickAddStep
        key="plumbing-fixtures-add"
        title="Add your fixtures"
        subtitle="Toilets, faucets, sinks — add as many as you have, one at a time."
        categories={ONBOARDING_FIXTURE_CATEGORIES}
        doneLabel="Done with fixtures"
        onDone={() => setStep("generator")}
        onBack={() => setStep("plumbing-fixtures-ask")}
      />
    );
  }

  if (step === "generator") {
    return (
      <GeneratorOnboardingStep
        onBack={() => setStep("plumbing-fixtures-ask")}
        onDone={() => setStep("solar")}
      />
    );
  }

  if (step === "solar") {
    return (
      <SolarOnboardingStep
        onBack={() => setStep("generator")}
        onDone={() => setStep("ev-charger")}
      />
    );
  }

  if (step === "ev-charger") {
    return (
      <EvChargerOnboardingStep
        onBack={() => setStep("solar")}
        onDone={() => setStep("appliances-ask")}
      />
    );
  }

  if (step === "appliances-ask") {
    return (
      <YesNoPrompt
        title="Add appliances?"
        question="Would you like to add your appliances?"
        onBack={() => setStep("ev-charger")}
        onYes={() => setStep("appliances-checklist")}
        onNo={goToSystemsOverview}
      />
    );
  }

  if (step === "appliances-checklist") {
    return (
      <ApplianceChecklistStep
        savedSelection={applianceSelection}
        onSelectionChange={setApplianceSelection}
        onBack={() => setStep("appliances-ask")}
        onDone={goToSystemsOverview}
      />
    );
  }

  if (step === "systems-overview") {
    return (
      <SystemsOverviewStep
        systems={systems}
        onSelect={openSystemDetails}
        onFinish={finishOnboarding}
        onBack={() => setStep("appliances-ask")}
      />
    );
  }

  if (step === "fill-details") {
    const currentSystem = systems.find((s) => s.id === activeSystemId);
    // Defensive: the active system shouldn't be able to disappear mid-step
    // during normal use, but if it somehow did, just show the overview
    // again instead of getting stuck on a missing system.
    if (!currentSystem) {
      return (
        <SystemsOverviewStep
          systems={systems}
          onSelect={openSystemDetails}
          onFinish={finishOnboarding}
          onBack={() => setStep("appliances-ask")}
        />
      );
    }
    return (
      <SystemDetailsStep
        key={currentSystem.id}
        system={currentSystem}
        onDone={() => setStep("systems-overview")}
      />
    );
  }

  // step === "review"
  const featureChips = extraDetails ? buildFeatureSummary(extraDetails) : [];

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
    <ScrollView
      className="flex-1 bg-[#F5F8F0] px-4"
      contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: 24 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <BackButton onPress={() => setStep("property")} className="mb-3" />

      <Text className="text-[17px] font-semibold text-stone-900 mb-1">{propertyName}</Text>
      <Text className="text-[12.5px] text-stone-500 mb-3">{address}</Text>

      {featureChips.length > 0 && (
        <View className="mb-3 px-3 py-2.5 rounded-lg" style={{ backgroundColor: ACCENT_YELLOW }}>
          <View className="flex-row items-center gap-1.5 mb-1.5">
            <Sparkles size={13} color={PRIMARY} />
            <Text className="text-[11.5px] font-semibold" style={{ color: PRIMARY }}>
              Auto-filled from public records — review and edit anything below
            </Text>
          </View>
          <Text className="text-[11.5px]" style={{ color: PRIMARY }}>{featureChips.join(" · ")}</Text>
        </View>
      )}

      <View className="flex-row gap-2 mb-2">
        <View className="flex-1">
          <Text className="text-[11px] text-stone-500 mb-1">Bedrooms</Text>
          <TextInput
            value={bedrooms}
            onChangeText={setBedrooms}
            placeholder="e.g. 3"
            inputMode="numeric"
            className="w-full px-3 py-2 rounded-lg text-[13.5px]"
            style={fieldStyle}
          />
        </View>
        <View className="flex-1">
          <Text className="text-[11px] text-stone-500 mb-1">Year built</Text>
          <TextInput
            value={yearBuilt}
            onChangeText={setYearBuilt}
            placeholder="e.g. 1998"
            inputMode="numeric"
            className="w-full px-3 py-2 rounded-lg text-[13.5px]"
            style={fieldStyle}
          />
        </View>
      </View>

      <Text className="text-[11px] text-stone-500 mb-1">Purchase price ($)</Text>
      <TextInput
        value={purchasePrice}
        onChangeText={setPurchasePrice}
        placeholder="e.g. 350000"
        inputMode="decimal"
        className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
        style={fieldStyle}
      />

      <Text className="text-[11px] text-stone-500 mb-1">Current market value ($)</Text>
      {marketValueFromRentCast ? (
        <>
          <View className="w-full mb-1 px-3 py-2 rounded-lg" style={{ backgroundColor: "#F2F0EA", borderWidth: 1, borderColor: "#E0E8D3" }}>
            <Text className="text-[13.5px] text-stone-500">{marketValue ? money(Number(marketValue)) : "—"}</Text>
          </View>
          <Text className="text-[11px] text-stone-400 mb-4">Pulled from RentCast — can&apos;t be edited manually.</Text>
        </>
      ) : (
        <TextInput
          value={marketValue}
          onChangeText={setMarketValue}
          placeholder="e.g. 425000"
          inputMode="decimal"
          className="w-full mb-4 px-3 py-2 rounded-lg text-[13.5px]"
          style={fieldStyle}
        />
      )}

      {!!error && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</Text>}

      <Pressable
        onPress={handleSave}
        disabled={saving}
        className="w-full py-2.5 rounded-lg items-center active:opacity-60"
        style={{ backgroundColor: PRIMARY, opacity: saving ? 0.6 : undefined }}
      >
        <Text className="text-[13.5px] font-semibold text-white">{saving ? "Saving..." : "Continue"}</Text>
      </Pressable>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}
