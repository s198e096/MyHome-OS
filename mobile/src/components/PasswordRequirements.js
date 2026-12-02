import { View, Text } from "react-native";
import { Check, Circle } from "lucide-react-native";
import { STATUS_COLOR } from "../lib/constants.js";
import { passwordRuleResults } from "../lib/password-rules.js";

// Live checklist under a "new password" field: every rule starts grey and turns
// green as the password being typed meets it.
export default function PasswordRequirements({ password }) {
  const results = passwordRuleResults(password);
  return (
    <View className="mb-3 -mt-1">
      {results.map((rule) => (
        <View key={rule.key} className="flex-row items-center gap-1.5 mb-0.5">
          {rule.met ? <Check size={12} color={STATUS_COLOR.green} /> : <Circle size={12} color="#B9B4A6" />}
          <Text className="text-[11.5px]" style={{ color: rule.met ? STATUS_COLOR.green : "#78716c" }}>
            {rule.label}
          </Text>
        </View>
      ))}
    </View>
  );
}
