import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { colors } from './theme';
export function ChoiceRow<T extends string>({ value, options, onChange, label }: {
  value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void; label: string;
}) {
  return <View accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 }}>
    {options.map(option => <TouchableOpacity key={option.value} accessibilityRole="tab" accessibilityLabel={option.label}
      accessibilityState={{ selected: option.value === value }} onPress={() => onChange(option.value)}
      style={{ minHeight: 48, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12,
        backgroundColor: value === option.value ? colors.soft : colors.surface, borderWidth: 1, borderColor: value === option.value ? colors.primary : colors.line }}>
      <Text style={{ color: value === option.value ? colors.primary : colors.muted, fontSize: 14, fontWeight: '600' }}>{option.label}</Text>
    </TouchableOpacity>)}
  </View>;
}
