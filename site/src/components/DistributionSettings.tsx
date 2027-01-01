import { RadioGroup, SettingsPopover } from './SettingsPopover'

export type DistributionMetric = 'incidents' | 'customers'
export type DistributionAggregation = 'bucketed' | 'cumulative'
export type DistributionXScale = 'linear' | 'log'

export interface DistributionOptions {
  metric: DistributionMetric
  aggregation: DistributionAggregation
  xScale: DistributionXScale
}

interface DistributionSettingsProps {
  options: DistributionOptions
  onChange: (options: DistributionOptions) => void
}

export function DistributionSettings({ options, onChange }: DistributionSettingsProps) {
  return (
    <SettingsPopover>
      <RadioGroup
        label="Aggregation"
        name="distribution-aggregation"
        value={options.aggregation}
        choices={[
          { value: 'bucketed', label: 'Per bucket' },
          { value: 'cumulative', label: 'Cumulative' },
        ]}
        onChange={(aggregation) => onChange({ ...options, aggregation })}
      />
      <RadioGroup
        label="X-axis scale"
        name="distribution-x-scale"
        value={options.xScale}
        choices={[
          { value: 'linear', label: 'Linear' },
          { value: 'log', label: 'Log' },
        ]}
        onChange={(xScale) => onChange({ ...options, xScale })}
      />
      <RadioGroup
        label="Measured value"
        name="distribution-y-metric"
        value={options.metric}
        choices={[
          { value: 'incidents', label: 'Incident count' },
          { value: 'customers', label: 'Total customers affected' },
        ]}
        onChange={(metric) => onChange({ ...options, metric })}
      />
    </SettingsPopover>
  )
}
