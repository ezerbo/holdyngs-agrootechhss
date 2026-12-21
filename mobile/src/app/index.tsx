import { Redirect } from 'expo-router';
import React from 'react';
import { useApp } from '../AppContext';
import { Screen, Spinner } from '../components/ui';

export default function Index() {
  const { status } = useApp();
  if (status === 'loading') return <Screen><Spinner /></Screen>;
  return <Redirect href={status === 'signedIn' ? '/(tabs)' : '/login'} />;
}
