import { Tabs } from "expo-router";
import { BookOpen, ChartLine, House, MessageCircle, User } from "lucide-react-native";
import { useColors } from "@/ui";

const tabs = [
  { name: "index", title: "Today", Icon: House },
  { name: "diary", title: "Diary", Icon: BookOpen },
  { name: "progress", title: "Progress", Icon: ChartLine },
  { name: "assistant", title: "Assistant", Icon: MessageCircle },
  { name: "profile", title: "Profile", Icon: User },
];

export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.primary, tabBarHideOnKeyboard: true }}>
      {tabs.map(({ name, title, Icon }) => (
        <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color }) => <Icon size={22} color={String(color)} /> }} />
      ))}
    </Tabs>
  );
}
