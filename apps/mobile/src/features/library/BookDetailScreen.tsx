import { useRoute, type RouteProp } from "@react-navigation/native";
import type { RootStackParamList } from "../../navigation/RootNavigator";
import LibraryScreen from "./LibraryScreen";

export default function BookDetailScreen() {
  const route = useRoute<RouteProp<RootStackParamList, "BookDetail">>();
  return <LibraryScreen parent={route.params} />;
}
