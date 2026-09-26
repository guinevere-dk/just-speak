import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, radius, space } from './theme';

export function ChoiceRow<T extends string>({ value, options, onChange, label }: {
  value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void; label: string;
}) {
  return <View accessibilityLabel={label} style={styles.container}>
    {options.map(option => {
      const selected = option.value === value;
      return (
        <TouchableOpacity
          key={option.value}
          accessibilityRole="tab"
          accessibilityLabel={option.label}
          accessibilityState={{ selected }}
          onPress={() => onChange(option.value)}
          style={[styles.option, selected ? styles.optionSelected : styles.optionUnselected]}
        >
          <Text style={[styles.label, selected ? styles.labelSelected : styles.labelUnselected]}>
            {option.label}
          </Text>
        </TouchableOpacity>
      );
    })}
  </View>;
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    marginVertical: space.sm,
  },
  option: {
    minHeight: 44,
    paddingHorizontal: space.lg,
    paddingVertical: space.md - 2,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionSelected: {
    backgroundColor: colors.soft,
    borderColor: colors.primary,
  },
  optionUnselected: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
  },
  label: {
    fontSize: 14,
    lineHeight: 20,
  },
  labelSelected: {
    color: colors.primary,
    fontWeight: '700',
  },
  labelUnselected: {
    color: colors.muted,
    fontWeight: '500',
  },
});
