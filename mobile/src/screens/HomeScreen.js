import { useState } from "react";
import { View, Text, Pressable, ScrollView, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import * as WebBrowser from "expo-web-browser";
import { Clock, CheckCircle2 } from "lucide-react-native";
import { PRIMARY, HERO_BG_TOP, HERO_BG_BOTTOM, STATUS_COLOR, systemName } from "../lib/constants.js";
import { CURRENT_YEAR, CURRENT_MONTH, daysUntil, money } from "../lib/forecast.js";
import { fmtAddress, fmtPropertyName } from "../lib/address-format.js";
import SelectModal from "../components/SelectModal.js";
import Avatar from "../components/Avatar.js";
import TutorialTip, { Spotlight } from "../components/TutorialTip.js";

// Where "Source: RentCast" on the property value card links to: RentCast's
// property data page, which describes the value estimates the number comes from.
const RENTCAST_URL = "https://www.rentcast.io/api";
const LINK_BLUE = "#2563EB";

const HOME_ACTIONS = [
  { value: "chat", label: "Chat with an AI agent about your home" },
  { value: "problem", label: "Report a problem in a system" },
  { value: "expense", label: "Report an expense" },
  { value: "upgrade", label: "Upgrade a system" },
  { value: "report", label: "Generate a House Report" },
  { value: "request-service", label: "Request service (coming soon)" },
];

function HomeHero({ todoCount, overdueCount, systemsCount, profile, estimatedValue, onOpenAccount, onOpenAssistant, onNavigate, tutorial }) {
  const greeting = overdueCount > 0 ? "Your home needs\nsome attention" : "Your home is in\ngreat shape";
  const insets = useSafeAreaInsets();
  const [actionsOpen, setActionsOpen] = useState(false);
  const [requestServiceOpen, setRequestServiceOpen] = useState(false);

  function handleAction(value) {
    setActionsOpen(false);
    if (value === "problem") onNavigate("/report-problem");
    else if (value === "expense") onNavigate("/costs/new");
    else if (value === "upgrade") onNavigate("/upgrade-system");
    else if (value === "report") onNavigate("/reports");
    else if (value === "request-service") setRequestServiceOpen(true);
    else onOpenAssistant();
  }

  return (
    // Spacing is inline on purpose: className padding/margin is ignored on
    // LinearGradient, which left the stats box running to the screen edges.
    <LinearGradient
      colors={[HERO_BG_TOP, HERO_BG_BOTTOM]}
      style={{ borderBottomLeftRadius: 28, borderBottomRightRadius: 28, paddingTop: insets.top + 20, paddingBottom: 18, marginBottom: 20 }}
    >
      <View className="flex-row items-center justify-between mb-3" style={{ paddingHorizontal: 16 }}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text className="text-[16px] font-bold" style={{ color: PRIMARY }} numberOfLines={1}>
            {fmtPropertyName(profile.propertyName) || "Home"}
          </Text>
        </View>
        <Pressable className="active:opacity-60" onPress={onOpenAccount}>
          <Avatar profile={profile} size={32} />
        </Pressable>
      </View>

      <View className="items-center mb-4">
        {greeting.split("\n").map((line) => (
          <Text key={line} className="text-[22px] font-bold text-center" style={{ color: PRIMARY, lineHeight: 28 }}>
            {line}
          </Text>
        ))}
      </View>

      {estimatedValue != null && (
        <View className="items-center mb-4">
          <Text className="text-[11px]" style={{ color: "#3B5169" }}>Estimated home value</Text>
          <Text className="text-[26px] font-bold" style={{ color: PRIMARY }}>{money(estimatedValue)}</Text>
        </View>
      )}

      <View className="items-center mb-4" style={{ paddingHorizontal: 16, width: "100%" }}>
        <Spotlight active={!!tutorial}>
          <Pressable onPress={() => setActionsOpen(true)} className="flex-row items-center justify-center gap-2 bg-white rounded-2xl px-5 py-3 active:opacity-60">
            <Text className="text-[15.5px] font-semibold" style={{ color: PRIMARY }}>What would you like to do?</Text>
            <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: "#F472B6" }} />
          </Pressable>
        </Spotlight>
        <SelectModal
          visible={actionsOpen}
          title="Actions"
          options={HOME_ACTIONS}
          selectedValue={null}
          onSelect={handleAction}
          onClose={() => setActionsOpen(false)}
        />
        <Modal transparent visible={requestServiceOpen} animationType="fade" onRequestClose={() => setRequestServiceOpen(false)}>
          <Pressable
            onPress={() => setRequestServiceOpen(false)}
            style={{ flex: 1, backgroundColor: "rgba(22,36,15,0.35)", alignItems: "center", justifyContent: "center", padding: 28 }}
          >
            <Pressable
              onPress={() => {}}
              className="bg-white rounded-2xl p-4 w-full"
              style={{ maxWidth: 340, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 10 }}
            >
              <Text className="text-[15px] font-semibold text-stone-900 mb-2">Request service — coming soon</Text>
              <Text className="text-[12.5px] text-stone-600 mb-4 leading-relaxed">
                Soon you&apos;ll be able to request service right from the app: for a specific task or system, or by
                snapping a photo of something broken — or just something you&apos;d like worked on — to get bids from
                nearby handymen, technicians, and contractors.
              </Text>
              <Pressable
                onPress={() => setRequestServiceOpen(false)}
                className="w-full py-2.5 rounded-lg items-center active:opacity-60"
                style={{ backgroundColor: PRIMARY }}
              >
                <Text className="text-[13px] font-semibold text-white">Got it</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
        {!!tutorial && (
          <TutorialTip
            step={tutorial.step}
            total={tutorial.total}
            text="Tap here anytime to report a problem with a system, log an expense, upgrade a system, generate a house report, or chat with an AI that knows your home."
            onNext={tutorial.next}
            onSkip={tutorial.skip}
            className="w-full mt-3"
          />
        )}
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <View className="rounded-2xl bg-white flex-row overflow-hidden">
          {[
            { label: "To-do", value: todoCount, tab: "/tasks" },
            { label: "Overdue", value: overdueCount, tab: "/tasks" },
            { label: "Systems", value: systemsCount, tab: "/systems" },
          ].map((s, i) => (
            <Pressable
              key={s.label}
              onPress={() => onNavigate(s.tab)}
              className="flex-1 items-center py-3 active:opacity-60"
              style={{ borderRightWidth: i < 2 ? 1 : 0, borderRightColor: "#F0F0EA" }}
            >
              <Text className="text-[18px] font-bold" style={{ color: PRIMARY }}>{s.value}</Text>
              <Text className="text-[11px] text-stone-500">{s.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </LinearGradient>
  );
}

const TASK_MENU_OPTIONS = [
  { value: "complete", label: "Complete task" },
  { value: "edit", label: "Edit task" },
];

function UpcomingTasksList({ tasks, systemById, onComplete, onPressTask }) {
  return (
    <View className="mb-5">
      <View className="flex-row items-center justify-between mb-2">
        <View className="flex-1 min-w-0">
          <Text className="text-[15px] font-bold text-stone-900">Upcoming tasks</Text>
          {/* What "upcoming" means here, so nobody has to guess (is it the next
              3 days? the next week?): everything due in the current month. */}
          <Text className="text-[11.5px] text-stone-400">Due this month</Text>
        </View>
        <Text className="text-[13px] text-stone-400">{tasks.length}</Text>
      </View>
      {tasks.length === 0 && (
        <View className="rounded-xl bg-white px-3 py-3" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
          <Text className="text-[13px] text-stone-400">No tasks require your attention this month.</Text>
        </View>
      )}
      <View className="gap-2">
        {tasks.map((t) => {
          const sys = systemById(t.systemId);
          // One colour for every upcoming task. (The second row used to be a
          // teal "green" for no reason, which read as a status that was never
          // explained.) Overdue ones are red, and live in their own list below.
          const barColor = daysUntil(t.dueDate) < 0 ? STATUS_COLOR.red : "#D8D5CB";
          return (
            <View key={t.id} className="rounded-xl bg-white flex-row overflow-hidden" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
              <View style={{ width: 4, backgroundColor: barColor }} />
              <Pressable onPress={() => onPressTask(t)} className="flex-1 px-3 py-2.5 active:opacity-60">
                <View className="flex-row items-center gap-2.5">
                  <Pressable
                    onPress={() => onComplete(t)}
                    hitSlop={8}
                    accessibilityLabel="Mark complete"
                    className="rounded-full items-center justify-center active:opacity-60"
                    style={{ width: 26, height: 26, backgroundColor: "#EAF1E3" }}
                  >
                    <CheckCircle2 size={17} color={STATUS_COLOR.green} />
                  </Pressable>
                  <View className="flex-1 min-w-0">
                    <Text className="text-[14px] font-semibold text-stone-900" numberOfLines={1}>{t.title}</Text>
                    {sys && <Text className="text-[12px] text-stone-400">{systemName(sys)}</Text>}
                  </View>
                </View>
                {(t.duration || t.difficulty) && (
                  <View className="flex-row items-center gap-2 mt-2 pt-2" style={{ borderTopWidth: 1, borderTopColor: "#E7EEDB", borderStyle: "dashed" }}>
                    {t.duration && (
                      <View className="flex-row items-center gap-1">
                        <Clock size={12} color="#78716c" />
                        <Text className="text-[12px] text-stone-500">{t.duration}</Text>
                      </View>
                    )}
                    {t.duration && t.difficulty && <Text className="text-stone-300">|</Text>}
                    {t.difficulty && <Text className="text-[12px] text-stone-500">{t.difficulty}</Text>}
                  </View>
                )}
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// Same row style as UpcomingTasksList, but always overdue (so the bar is
// always red) and showing how many days overdue instead of nothing.
function OverdueTasksList({ tasks, systemById, onComplete, onPressTask }) {
  return (
    <View className="mb-5">
      <View className="flex-row items-center justify-between mb-2">
        <Text className="text-[15px] font-bold text-stone-900">Overdue tasks</Text>
        <Text className="text-[13px] text-stone-400">{tasks.length}</Text>
      </View>
      {tasks.length === 0 && (
        <View className="rounded-xl bg-white px-3 py-3" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
          <Text className="text-[13px] text-stone-400">Nothing overdue — nice work.</Text>
        </View>
      )}
      <View className="gap-2">
        {tasks.map((t) => {
          const sys = systemById(t.systemId);
          const days = Math.abs(daysUntil(t.dueDate));
          return (
            <View key={t.id} className="rounded-xl bg-white flex-row overflow-hidden" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
              <View style={{ width: 4, backgroundColor: STATUS_COLOR.red }} />
              <Pressable onPress={() => onPressTask(t)} className="flex-1 flex-row items-center gap-2.5 px-3 py-2.5 active:opacity-60">
                <Pressable
                  onPress={() => onComplete(t)}
                  hitSlop={8}
                  accessibilityLabel="Mark complete"
                  className="rounded-full items-center justify-center active:opacity-60"
                  style={{ width: 26, height: 26, backgroundColor: "#EAF1E3" }}
                >
                  <CheckCircle2 size={17} color={STATUS_COLOR.green} />
                </Pressable>
                <View className="flex-1 min-w-0">
                  <Text className="text-[14px] font-semibold text-stone-900" numberOfLines={1}>{t.title}</Text>
                  {sys && <Text className="text-[12px] text-stone-400">{systemName(sys)}</Text>}
                </View>
                <Text className="text-[12px] font-semibold pl-2" style={{ color: STATUS_COLOR.red }}>
                  {days}d overdue
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export default function HomeScreen({
  upcomingTasks, systemById, systems, tasks, profile, onOpenAccount, onOpenAssistant, onNavigate, onCompleteTask, onEditTask, tutorial,
}) {
  const [taskMenuTask, setTaskMenuTask] = useState(null);

  function handleTaskMenuSelect(value) {
    const t = taskMenuTask;
    setTaskMenuTask(null);
    if (!t) return;
    if (value === "complete") onCompleteTask(t);
    else onEditTask(t);
  }

  const activeSystems = systems.filter((s) => !s.archived);
  const overdueCount = tasks.filter((t) => !t.completed && daysUntil(t.dueDate) < 0).length;
  const isThisMonth = (dueDate) => {
    const d = new Date(`${dueDate}T00:00:00`);
    return d.getFullYear() === CURRENT_YEAR && d.getMonth() === CURRENT_MONTH;
  };
  // Mutually exclusive with the overdue list below: a task already overdue
  // shows there instead, even if its due date also falls in this month.
  const thisMonthTasks = upcomingTasks.filter((t) => isThisMonth(t.dueDate) && daysUntil(t.dueDate) >= 0);
  const overdueTasks = upcomingTasks.filter((t) => daysUntil(t.dueDate) < 0);
  // The "To-do" count: this month's tasks plus anything overdue (which may
  // be from an earlier month) — not every open task regardless of when
  // it's due.
  const todoCount = thisMonthTasks.length + overdueTasks.length;

  const systemsValue = activeSystems.reduce((s, sys) => s + (sys.replacementCost || 0), 0);
  const estimatedValue = profile.propertyValue != null ? profile.propertyValue + systemsValue : null;

  return (
    <ScrollView className="flex-1 bg-[#F5F8F0]" contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
      <HomeHero
        todoCount={todoCount}
        overdueCount={overdueCount}
        systemsCount={activeSystems.length}
        profile={profile}
        estimatedValue={estimatedValue}
        onOpenAccount={onOpenAccount}
        onOpenAssistant={onOpenAssistant}
        onNavigate={onNavigate}
        tutorial={tutorial}
      />

      <View className="px-4">
        {profile.propertyValue != null && (
          <View className="rounded-xl bg-white p-3 mb-5" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
            <View className="flex-row items-center justify-between">
              <View className="flex-1">
                <Text className="text-[11px] text-stone-400">Estimated property value</Text>
                <Text className="text-[20px] font-bold" style={{ color: PRIMARY }}>{money(profile.propertyValue)}</Text>
                <Text className="text-[11px] text-stone-400" numberOfLines={1}>{fmtAddress(profile.address)}</Text>
              </View>
            </View>
            {profile.propertyValueSource && (
              <View className="mt-2 pt-2" style={{ borderTopWidth: 1, borderTopColor: "#E7EEDB", borderStyle: "dashed" }}>
                <Text className="text-[11px] text-stone-400">
                  Source:{" "}
                  {profile.propertyValueSource === "RentCast" ? (
                    <Text
                      accessibilityRole="link"
                      onPress={() => WebBrowser.openBrowserAsync(RENTCAST_URL)}
                      style={{ color: LINK_BLUE, textDecorationLine: "underline" }}
                    >
                      RentCast
                    </Text>
                  ) : (
                    profile.propertyValueSource
                  )}
                </Text>
              </View>
            )}
          </View>
        )}

        <UpcomingTasksList tasks={thisMonthTasks} systemById={systemById} onComplete={onCompleteTask} onPressTask={setTaskMenuTask} />
        <OverdueTasksList tasks={overdueTasks} systemById={systemById} onComplete={onCompleteTask} onPressTask={setTaskMenuTask} />

        <SelectModal
          visible={!!taskMenuTask}
          title={taskMenuTask?.title || "Task"}
          options={TASK_MENU_OPTIONS}
          selectedValue={null}
          onSelect={handleTaskMenuSelect}
          onClose={() => setTaskMenuTask(null)}
        />
      </View>
    </ScrollView>
  );
}
