import styles from './ChartLegend.module.css'

export interface ChartLegendItem {
  key: string
  label: string
  color: string
  dash?: 'solid' | 'dashed' | 'dotted'
}

interface ChartLegendProps {
  items: ChartLegendItem[]
  hidden: ReadonlySet<string>
  onToggle: (key: string) => void
}

export function ChartLegend({ items, hidden, onToggle }: ChartLegendProps) {
  const isLastVisible = (key: string) => !hidden.has(key) && hidden.size === items.length - 1

  return (
    <ul className={styles.legend}>
      {items.map((item) => (
        <li key={item.key}>
          <button
            type="button"
            className={styles.legendItem}
            data-hidden={hidden.has(item.key)}
            data-locked={isLastVisible(item.key)}
            onClick={() => onToggle(item.key)}
          >
            <span
              className={styles.swatch}
              data-dash={item.dash ?? 'solid'}
              style={{ borderColor: item.color }}
            />
            {item.label}
          </button>
        </li>
      ))}
    </ul>
  )
}
