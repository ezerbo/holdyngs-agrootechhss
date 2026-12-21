/** Native equivalents of the web component classes (.btn, .card, .pick, .chip, .eyebrow, ...). */
import React from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type RefreshControlProps, type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { chip as chipColors, colors, radius } from '../theme';

export function Screen({ children, scroll = true, refreshControl, testID }: {
  children: React.ReactNode; scroll?: boolean; testID?: string;
  refreshControl?: React.ReactElement<RefreshControlProps>;
}) {
  return (
    <SafeAreaView style={s.screen} edges={['left', 'right', 'bottom']} testID={testID}>
      {scroll ? (
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
          {children}
        </ScrollView>
      ) : (
        <View style={[s.content, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

type BtnVariant = 'vert' | 'ghost' | 'om' | 'danger' | 'link';

export function Button({ title, onPress, variant = 'vert', disabled, loading, testID, style }: {
  title: string; onPress?: () => void; variant?: BtnVariant; disabled?: boolean; loading?: boolean;
  testID?: string; style?: StyleProp<ViewStyle>;
}) {
  const v = btnVariants[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      accessibilityLabel={title}
      testID={testID}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [s.btn, v.box, off && s.disabled, pressed && !off && s.pressed, style]}
    >
      {loading ? <ActivityIndicator color={v.fg} /> : <Text style={[s.btnText, { color: v.fg }]}>{title}</Text>}
    </Pressable>
  );
}

const btnVariants: Record<BtnVariant, { box: ViewStyle; fg: string }> = {
  vert: { box: { backgroundColor: colors.foret }, fg: colors.white },
  om: { box: { backgroundColor: colors.om }, fg: colors.white },
  ghost: { box: { backgroundColor: colors.white, borderWidth: 2, borderColor: colors.foret }, fg: colors.foret },
  danger: { box: { backgroundColor: colors.white, borderWidth: 2, borderColor: colors.dangerFg }, fg: colors.dangerFg },
  link: { box: { backgroundColor: 'transparent', paddingHorizontal: 8 }, fg: colors.vert },
};

export function Card({ children, style, testID }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  return <View style={[s.card, style]} testID={testID}>{children}</View>;
}

export const Eyebrow = ({ children }: { children: React.ReactNode }) => <Text style={s.eyebrow}>{children}</Text>;
export const Title = ({ children }: { children: React.ReactNode }) => <Text style={s.title} accessibilityRole="header">{children}</Text>;
export const Muted = ({ children, style }: { children: React.ReactNode; style?: object }) =>
  <Text style={[s.muted, style]}>{children}</Text>;
export const Cat = ({ children }: { children: React.ReactNode }) => <Text style={s.cat}>{children}</Text>;

export function Field({ label, error, hint, ...input }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        {...input}
        style={[s.input, error ? { borderColor: colors.dangerFg } : null, input.style]}
      />
      {error ? <Text style={s.fieldError}>{error}</Text> : hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Chip({ label, tone, testID }: { label: string; tone: keyof typeof chipColors; testID?: string }) {
  const c = chipColors[tone];
  return <Text testID={testID} style={[s.chip, { backgroundColor: c.bg, color: c.fg }]}>{label}</Text>;
}

export function Pick({ label, on, onPress, testID, disabled }: {
  label: string; on?: boolean; onPress?: () => void; testID?: string; disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on, disabled: !!disabled }}
      accessibilityLabel={label}
      testID={testID}
      onPress={disabled ? undefined : onPress}
      style={[s.pick, on && s.pickOn, disabled && s.disabled]}
    >
      <Text style={[s.pickText, on && { color: colors.white }]}>{on ? '✓ ' : ''}{label}</Text>
    </Pressable>
  );
}

export function Banner({ text, tone = 'wait', testID }: { text: string; tone?: keyof typeof chipColors; testID?: string }) {
  const c = chipColors[tone];
  return (
    <View testID={testID} accessibilityRole="alert" style={[s.banner, { backgroundColor: c.bg }]}>
      <Text style={{ color: c.fg, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <View style={s.stepper} accessibilityLabel={`${current + 1}/${steps.length} ${steps[Math.min(current, steps.length - 1)]}`}>
      {steps.map((label, i) => {
        const done = i < current, active = i === current;
        return (
          <React.Fragment key={label}>
            <View style={{ alignItems: 'center' }}>
              <View style={[s.dot, done ? s.dotDone : active ? s.dotActive : null]}>
                <Text style={{ color: done || active ? colors.white : colors.muted, fontWeight: '900', fontSize: 12 }}>
                  {done ? '✓' : i + 1}
                </Text>
              </View>
              <Text style={[s.stepLabel, (done || active) && { color: colors.foret }]}>{label}</Text>
            </View>
            {i < steps.length - 1 && <View style={[s.bar, done && { backgroundColor: colors.vert }]} />}
          </React.Fragment>
        );
      })}
    </View>
  );
}

export function ScoreBar({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View style={s.scoreBar}>
      <View style={{ width: `${pct}%`, height: '100%', backgroundColor: colors.vert, borderRadius: radius.pill }} />
    </View>
  );
}

export const Spinner = () => (
  <View style={{ padding: 32, alignItems: 'center' }}>
    <ActivityIndicator size="large" color={colors.foret} />
  </View>
);

export const Row = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) =>
  <View style={[{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }, style]}>{children}</View>;

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.fond },
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  btn: { borderRadius: radius.pill, paddingVertical: 13, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  btnText: { fontWeight: '700', fontSize: 15 },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.85 },
  card: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.ligne, borderRadius: radius.card, padding: 18, gap: 10 },
  eyebrow: { fontSize: 12, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase', color: colors.vert },
  title: { fontSize: 22, fontWeight: '900', color: colors.ink },
  muted: { color: colors.muted, fontSize: 14 },
  cat: { fontSize: 11.5, fontWeight: '900', letterSpacing: 1.4, textTransform: 'uppercase', color: colors.vert, borderBottomWidth: 2, borderBottomColor: colors.ligne, paddingBottom: 4, marginTop: 10, marginBottom: 8 },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.ligne, borderRadius: radius.input, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, backgroundColor: colors.white, color: colors.ink },
  fieldError: { color: colors.dangerFg, fontSize: 13, marginTop: 4 },
  hint: { color: colors.muted, fontSize: 12, marginTop: 4 },
  chip: { fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, overflow: 'hidden', alignSelf: 'flex-start' },
  pick: { borderWidth: 1, borderColor: colors.ligne, backgroundColor: colors.white, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 9 },
  pickOn: { backgroundColor: colors.foret, borderColor: colors.foret },
  pickText: { fontWeight: '700', fontSize: 14, color: colors.ink },
  banner: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  stepper: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 6 },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: colors.ligne, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.vert, borderColor: colors.vert },
  dotActive: { backgroundColor: colors.foret, borderColor: colors.foret },
  stepLabel: { fontSize: 11, fontWeight: '700', color: colors.muted, marginTop: 4 },
  bar: { flex: 1, height: 2, backgroundColor: colors.ligne, marginTop: 14, marginHorizontal: 4 },
  scoreBar: { height: 8, borderRadius: radius.pill, backgroundColor: colors.ligne, overflow: 'hidden', flex: 1 },
});
