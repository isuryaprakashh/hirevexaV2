/**
 * Chart container and tooltip.
 *
 * Adapted from EvilCharts (https://evilcharts.com, MIT licence, copyright (c)
 * 2026 Gurbinder): `src/registry/ui/recharts-chart.tsx` and
 * `recharts-tooltip.tsx`, copied in and trimmed to what Hirevexa uses. Changes:
 * plain JSX, one colour per series set as a CSS variable (no gradients or
 * themes), Hirevexa tokens (gray hairlines, Geist, tabular numbers), no
 * loading shimmer.
 */
import { createContext, useContext } from 'react';
import { ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
import { cn } from '@/lib/utils';

const ChartContext = createContext(null);

/** @returns {{config: Record<string, {label: string, color: string}>}} */
function useChart() {
  const context = useContext(ChartContext);
  if (!context) throw new Error('useChart must be used within a <ChartContainer />');
  return context;
}

/**
 * Sizes the chart to its box and exposes each series colour as
 * `var(--color-<key>)`. `config` maps series keys to a label and a colour.
 */
export function ChartContainer({ config, className, children, ...props }) {
  const colors = Object.fromEntries(Object.entries(config).map(([key, item]) => [`--color-${key}`, item.color]));
  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-slot="chart"
        style={colors}
        className={cn(
          'relative h-56 w-full font-sans text-xs font-light',
          '[&_.recharts-cartesian-axis-tick_text]:fill-gray-600 [&_.recharts-text]:font-sans [&_.recharts-cartesian-grid_line]:stroke-gray-200/70',
          '[&_.recharts-rectangle.recharts-tooltip-cursor]:fill-gray-100/70 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-gray-300',
          '[&_.recharts-layer]:outline-none [&_.recharts-surface]:outline-none',
          className
        )}
        {...props}
      >
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 224 }}>
          {children}
        </ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
}

/** Tooltip body: the label, then one row per series with its swatch, name and value. */
export function ChartTooltipContent({ active, payload, label, labelFormatter }) {
  const { config } = useChart();
  if (!active || !payload?.length) return null;
  return (
    <div className="grid min-w-36 gap-1.5 rounded-xl border border-gray-200/70 bg-white px-3 py-2 font-sans text-xs font-light shadow-[0_12px_32px_-16px_rgba(0,0,0,0.2)]">
      <p className="font-medium text-gray-900">{labelFormatter ? labelFormatter(label, payload) : label}</p>
      {payload.filter((item) => item.type !== 'none').map((item) => {
        const key = String(item.dataKey ?? item.name);
        return (
          <div key={key} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[2px]" style={{ background: `var(--color-${key})` }} />
            <span className="flex-1 text-gray-600">{config[key]?.label ?? item.name}</span>
            <span className="font-normal text-gray-900 tabular-nums">{Number(item.value).toLocaleString()}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Recharts tooltip with the content above and a short fade. */
export function ChartTooltip({ labelFormatter, cursor = true, ...props }) {
  return (
    <RechartsTooltip
      cursor={cursor}
      animationDuration={150}
      content={<ChartTooltipContent labelFormatter={labelFormatter} />}
      {...props}
    />
  );
}

/** Each series' colour and label, as a small legend outside the chart. */
export function ChartLegend({ config, className }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600', className)}>
      {Object.entries(config).map(([key, item]) => (
        <li key={key} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-[2px]" style={{ background: item.color }} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
