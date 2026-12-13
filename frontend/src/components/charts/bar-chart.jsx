/**
 * Bar chart.
 *
 * Adapted from EvilCharts (https://evilcharts.com, MIT licence, copyright (c)
 * 2026 Gurbinder): `src/registry/charts/recharts-bar-chart.tsx`. Kept: the
 * composable parts, vertical or horizontal layout, stacking, and the custom
 * bar shape that grows each bar from its baseline in a left-to-right stagger,
 * anchored to the chart's mount time so re-renders (hover) never replay it;
 * skipped under reduced motion. Dropped: hatched, duotone, gradient and glow
 * variants, selection, buffer bar, loading shimmer.
 */
import { createContext, useContext, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Bar as RechartsBar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  Rectangle,
  XAxis as RechartsXAxis,
  YAxis as RechartsYAxis,
} from 'recharts';
import { ChartContainer, ChartTooltip } from './chart';

const BAR_RADIUS = 2;
const BAR_GROW_DURATION = 0.5; // seconds per bar
const BAR_STAGGER = 0.03; // seconds between consecutive bars
const REVEAL_EASE = [0, 0.7, 0.5, 1];
const STACK_ID = 'evil-stacked';

const BarChartContext = createContext(null);

/**
 * @param {object} props
 * @param {Record<string, {label: string, color: string}>} props.config
 * @param {object[]} props.data
 * @param {boolean} [props.horizontal] Bars run left to right; categories sit on the Y axis.
 * @param {boolean} [props.stacked]
 */
export function EvilBarChart({ config, data, horizontal = false, stacked = false, className, chartProps, children }) {
  // Stamped once: every bar's grow-in is timed from here.
  const [introStartedAt] = useState(() => Date.now());
  return (
    <BarChartContext.Provider value={{ horizontal, stacked, introStartedAt, dataLength: data.length }}>
      <ChartContainer config={config} className={className}>
        <RechartsBarChart
          data={data}
          layout={horizontal ? 'vertical' : 'horizontal'}
          accessibilityLayer={false}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          {...chartProps}
        >
          {children}
        </RechartsBarChart>
      </ChartContainer>
    </BarChartContext.Provider>
  );
}

/**
 * The grow-in for one bar, or null once its window has passed (so a remount
 * renders it static instead of replaying), for reduced motion, or an unknown index.
 */
function growAnimation(index, horizontal, introStartedAt) {
  if (index < 0) return null;
  const startMs = index * BAR_STAGGER * 1000;
  const endMs = startMs + BAR_GROW_DURATION * 1000;
  const elapsed = Date.now() - introStartedAt;
  if (elapsed >= endMs) return null;
  const from = elapsed <= startMs ? 0 : (elapsed - startMs) / (BAR_GROW_DURATION * 1000);
  const transition = { duration: (endMs - Math.max(elapsed, startMs)) / 1000, delay: Math.max(0, startMs - elapsed) / 1000, ease: REVEAL_EASE };
  return horizontal
    ? { initial: { scaleX: from }, animate: { scaleX: 1 }, transition, style: { originX: 0 } }
    : { initial: { scaleY: from }, animate: { scaleY: 1 }, transition, style: { originY: 1 } };
}

function BarShape({ animate, horizontal, introStartedAt, radius, ...props }) {
  const { x = 0, y = 0, width = 0, height = 0, fill } = props;
  const index = typeof props.index === 'number' ? props.index : -1;
  const grow = animate ? growAnimation(index, horizontal, introStartedAt) : null;
  const bar = <Rectangle x={x} y={y} width={width} height={height} radius={radius} fill={fill} />;
  return grow ? (
    <motion.g initial={grow.initial} animate={grow.animate} transition={grow.transition} style={grow.style}>{bar}</motion.g>
  ) : bar;
}

/** One series. Its colour comes from the chart config as `var(--color-<dataKey>)`. */
export function Bar({ dataKey, radius = BAR_RADIUS, barProps }) {
  const { horizontal, stacked, introStartedAt } = useContext(BarChartContext);
  const reduceMotion = useReducedMotion();
  const shared = { horizontal, introStartedAt, radius };
  return (
    <RechartsBar
      dataKey={dataKey}
      stackId={stacked ? STACK_ID : undefined}
      fill={`var(--color-${dataKey})`}
      maxBarSize={horizontal ? 18 : 24}
      // Recharts' own animation is off: each bar grows in through the shape below.
      isAnimationActive={false}
      shape={(props) => <BarShape {...props} {...shared} animate={!reduceMotion} />}
      // The hovered bar never re-runs the grow-in.
      activeBar={(props) => <BarShape {...props} {...shared} animate={false} />}
      {...barProps}
    />
  );
}

export function XAxis(props) {
  const { horizontal } = useContext(BarChartContext);
  return (
    <RechartsXAxis
      type={horizontal ? 'number' : 'category'}
      tickLine={false}
      axisLine={false}
      tickMargin={8}
      minTickGap={24}
      allowDecimals={false}
      {...props}
    />
  );
}

export function YAxis(props) {
  const { horizontal } = useContext(BarChartContext);
  return (
    <RechartsYAxis
      type={horizontal ? 'category' : 'number'}
      tickLine={false}
      axisLine={false}
      tickMargin={6}
      width={horizontal ? 84 : 32}
      allowDecimals={false}
      {...props}
    />
  );
}

export function Grid(props) {
  const { horizontal } = useContext(BarChartContext);
  return <CartesianGrid vertical={horizontal} horizontal={!horizontal} {...props} />;
}

export const Tooltip = ChartTooltip;
