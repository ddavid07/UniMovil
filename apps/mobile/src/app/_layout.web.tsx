import 'leaflet/dist/leaflet.css';
import '../features/campus/map/leaflet.css';
import '../styles/web.css';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '../shared/theme';
import { AuthProvider } from '../features/account/AuthProvider';
import { PreferencesProvider } from '../shared/preferences/PreferencesProvider';
import { NotificationNavigationHandler } from '../shared/notifications/NotificationNavigationHandler';

export default function WebRootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <PreferencesProvider>
          <NotificationNavigationHandler />
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.canvas },
            }}
          />
        </PreferencesProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
