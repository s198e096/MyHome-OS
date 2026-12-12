import { useCallback, useRef, useState } from "react";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { useAppData } from "../../../lib/app-data-context.js";
import { systemShortName } from "../../../lib/constants.js";
import ItemFormScreen from "../../../screens/ItemFormScreen.js";

export default function NewSystem() {
  const router = useRouter();
  const { replaces } = useLocalSearchParams();
  // This page can stay alive after it is left (switching to another tab keeps
  // it in the Systems tab's stack), and the form would then still hold the
  // photos and details of a system that was never added - ready to turn up in
  // the next one. So whenever the page comes back into view after having been
  // left, the form is rebuilt empty. (Done on coming back rather than on
  // leaving, so a saved form doesn't flash empty while its page slides away.)
  const [formKey, setFormKey] = useState(0);
  const wasLeft = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (wasLeft.current) {
        wasLeft.current = false;
        setFormKey((k) => k + 1);
      }
      return () => {
        wasLeft.current = true;
      };
    }, [])
  );
  const { systems, systemById, addSystem, updateSystem, archiveSystem, attachManualDocument, addDocument, addWarranty } = useAppData();
  const replacesSystem = replaces ? systemById(replaces) : null;

  async function handleAddSystem(payload) {
    if (!replacesSystem) return addSystem(payload);

    // An upgrade is a swap, so the old system is archived *first*. The Free
    // plan's 10-system limit is enforced by the database when a system is
    // inserted, and the system being replaced still counts against it until
    // it's archived - so adding the new one first failed for anyone sitting at
    // the limit, even though the swap leaves the count unchanged.
    await archiveSystem(replacesSystem.id);
    try {
      return await addSystem(payload);
    } catch (err) {
      // The new system didn't save: put the old one back, so a failed upgrade
      // never leaves the user with nothing.
      await updateSystem(replacesSystem.id, { archived: false }).catch(() => {});
      throw err;
    }
  }

  return (
    <ItemFormScreen
      key={formKey}
      kind="system"
      item={null}
      systems={systems}
      replacesSystem={replacesSystem}
      hint={replacesSystem ? `Replacing ${systemShortName(replacesSystem)} — it'll be archived once you save.` : undefined}
      onBack={() => router.back()}
      onAddSystem={handleAddSystem}
      onOpenSystem={(id) => router.push(`/systems/${id}/edit`)}
      onAttachManual={attachManualDocument}
      onAddDocument={addDocument}
      warranties={[]}
      onAddWarranty={addWarranty}
    />
  );
}
