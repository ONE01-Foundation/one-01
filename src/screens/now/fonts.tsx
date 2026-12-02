/** FontGate — loads Rubik, then shows its children. Never blocks for more than 1.5s. */
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useFonts } from 'expo-font';
import { Rubik_300Light } from '@expo-google-fonts/rubik/300Light';
import { Rubik_400Regular } from '@expo-google-fonts/rubik/400Regular';
import { Rubik_500Medium } from '@expo-google-fonts/rubik/500Medium';
import { Rubik_600SemiBold } from '@expo-google-fonts/rubik/600SemiBold';
import { FontsReady } from './ui';

export function FontGate({ ground, ready = true, children }: { ground: string; ready?: boolean; children: React.ReactNode }) {
  const [loaded, error] = useFonts({ Rubik_300Light, Rubik_400Regular, Rubik_500Medium, Rubik_600SemiBold });
  const [waited, setWaited] = useState(false);
  useEffect(() => { const t = setTimeout(() => setWaited(true), 1500); return () => clearTimeout(t); }, []);
  if (!ready || !(loaded || error || waited)) return <View style={{ flex: 1, backgroundColor: ground }} />;
  return <FontsReady.Provider value={loaded}>{children}</FontsReady.Provider>;
}
