/**
 * Area chart.
 *
 * Adapted from EvilCharts (https://evilcharts.com, MIT licence, copyright (c)
 * 2026 Gurbinder): `src/registry/charts/recharts-area-chart.tsx`. Kept: the
 * composable parts (<Area>, <XAxis>, <YAxis>, <Grid>, <Tooltip>) and the
 * one-shot left-to-right reveal mask that wipes in the fill and the line
 * together, skipped under reduced motion. Dropped: gradients and pattern
 * fills, brush, selection, loading shimmer. One flat, low-opacity fill in the
 * series colour with a solid line.
 */
import { createContext, useContext, useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Area as RechartsArea,
  AreaChart as RechartsAreaChart,
  CartesianGrid,
  XAxis as RechartsXAxis,
  YAxis as RechartsYAxis,
} from 'recharts';
import { ChartContainer, ChartTooltip } from './chart';

const REVEAL_DURATION = 1; // seconds
const REVEAL_EASE = [0, 0.7, 0.5, 1];
const FILL_OPACITY = 0.1;

const AreaChartContext = createContext({ curveType: 'monotone' });

/**
 * @param {object} props
 * @param {Record<string, {label: string, color: string}>} props.config
 * @param {object[]} props.data
 * @param {'monotone'|'linear'|'step'} [props.curveType]
 */
export function EvilAreaChart({ config, data, curveType = 'monotone', className, chartProps, children }) {
  return (
    <AreaChartContext.Provider value={{ curveType }}>
      <ChartContainer config={config} className={className}>
        <RechartsAreaChart data={data} accessibilityLayer={false} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} {...chartProps}>
          {children}
        </RechartsAreaChart>
      </ChartContainer>
    </AreaChartContext.Provider>
  );
}

/** Wipe mask played once when the area mounts; fill and line share it, so they reveal in step. */
function RevealMask({ id }) {
  return (
    <mask id={id} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
      <motion.rect
        x="0"
        y="0"
        width="100%"
        height="100%"
        fill="white"
        style={{ originX: 0 }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: REVEAL_DURATION, ease: REVEAL_EASE }}
      />
    </mask>
  );
}

/** One series. Its colour comes from the chart config as `var(--color-<dataKey>)`. */
export function Area({ dataKey, strokeWidth = 1.5, areaProps }) {
  const { curveType } = useContext(AreaChartContext);
  const maskId = `${useId().replace(/:/g, '')}-reveal`;
  const reduceMotion = useReducedMotion();
  const color = `var(--color-${dataKey})`;
  return (
    <>
      <RechartsArea
        type={curveType}
        dataKey={dataKey}
        stroke={color}
        strokeWidth={strokeWidth}
        fill={color}
        fillOpacity={FILL_OPACITY}
        dot={false}
        activeDot={{ r: 3.5, strokeWidth: 2, stroke: '#ffffff', fill: color }}
        // The reveal mask drives the intro instead of Recharts' own animation.
        isAnimationActive={false}
        style={reduceMotion ? undefined : { mask: `url(#${maskId})` }}
        {...areaProps}
      />
      {!reduceMotion && <defs><RevealMask id={maskId} /></defs>}
    </>
  );
}

export function XAxis(props) {
  return <RechartsXAxis tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} {...props} />;
}

export function YAxis(props) {
  return <RechartsYAxis tickLine={false} axisLine={false} tickMargin={6} width={32} allowDecimals={false} {...props} />;
}

export function Grid(props) {
  return <CartesianGrid vertical={false} {...props} />;
}

export const Tooltip = ChartTooltip;
