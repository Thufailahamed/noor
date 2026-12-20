import React from 'react';
import type { MeasurementUnits } from '@sunnahfit/shared';
import { useAppStore } from '@/stores/useAppStore';
import { SegmentedControl } from './SelectionControls';

export interface UnitSelectorProps {
  value?: MeasurementUnits;
  onChange?: (units: MeasurementUnits) => void;
  label?: string;
}

/** Metric / imperial selector, optionally bound directly to persisted preferences. */
export function UnitSelector({ value, onChange, label }: UnitSelectorProps) {
  const storedUnits = useAppStore((state) => state.preferences.units);
  const setUnits = useAppStore((state) => state.setUnits);
  const units = value ?? storedUnits;
  return (
    <SegmentedControl
      label={label ?? 'Measurement units'}
      value={units}
      onChange={(next) => {
        if (onChange) onChange(next);
        else setUnits(next);
      }}
      options={[
        { value: 'metric', label: 'Metric (kg · cm)' },
        { value: 'imperial', label: 'Imperial (lb · ft)' },
      ]}
    />
  );
}
