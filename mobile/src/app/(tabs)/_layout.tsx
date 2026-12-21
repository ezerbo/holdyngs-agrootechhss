import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { Text, type ColorValue } from 'react-native';
import { useApp } from '../../AppContext';
import { colors } from '../../theme';

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => <Text style={{ color, fontSize: 18 }}>{glyph}</Text>;

export default function TabsLayout() {
  const { t, status } = useApp();
  if (status === 'signedOut') return <Redirect href="/login" />;
  return (
    <Tabs screenOptions={{
      headerStyle: { backgroundColor: colors.foret },
      headerTintColor: colors.white,
      headerTitleStyle: { fontWeight: '800' },
      headerTitle: t('app.name'),
      tabBarActiveTintColor: colors.foret,
      tabBarInactiveTintColor: colors.muted,
    }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.analyses'), tabBarIcon: icon('▤'), tabBarButtonTestID: 'tab-analyses' }} />
      <Tabs.Screen name="farms" options={{ title: t('tabs.farms'), tabBarIcon: icon('⬡'), tabBarButtonTestID: 'tab-farms' }} />
      <Tabs.Screen name="account" options={{ title: t('tabs.account'), tabBarIcon: icon('◉'), tabBarButtonTestID: 'tab-account' }} />
    </Tabs>
  );
}
