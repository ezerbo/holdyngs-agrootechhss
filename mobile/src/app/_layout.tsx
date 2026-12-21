import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../AppContext';
import { createServices } from '../services';
import { colors } from '../theme';

function Nav() {
  const { t } = useApp();
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{
        headerStyle: { backgroundColor: colors.foret },
        headerTintColor: colors.white,
        headerTitleStyle: { fontWeight: '800' },
        contentStyle: { backgroundColor: colors.fond },
      }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="register" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="analyses/new" options={{ title: t('dash.new').replace('+ ', '') }} />
        <Stack.Screen name="analyses/[id]" options={{ title: t('app.name') }} />
        <Stack.Screen name="farms/new" options={{ title: t('farms.new').replace('+ ', '') }} />
        <Stack.Screen name="pay/mock" options={{ title: t('mock.title') }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [services] = useState(() => createServices());
  return (
    <SafeAreaProvider>
      <AppProvider services={services}>
        <Nav />
      </AppProvider>
    </SafeAreaProvider>
  );
}
