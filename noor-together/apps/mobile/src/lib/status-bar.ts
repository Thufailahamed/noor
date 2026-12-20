import Constants, { ExecutionEnvironment } from 'expo-constants';

/** Expo Go sets UIViewControllerBasedStatusBarAppearance to NO, so react-native-screens cannot style the status bar there. */
const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/**
 * Value for a Stack's `statusBarStyle` screen option. Undefined in Expo Go, where the
 * native option throws and the root `<StatusBar>` from expo-status-bar styles the bar instead.
 */
export function screenStatusBarStyle(scheme: 'light' | 'dark'): 'light' | 'dark' | undefined {
  return isExpoGo ? undefined : scheme === 'dark' ? 'light' : 'dark';
}
