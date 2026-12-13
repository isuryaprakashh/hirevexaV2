/**
 * The admin overview charts, loaded on demand so Recharts only ships in this chunk.
 * Every chart has a visible title and summary sentence, an aria-label on the
 * drawing, and the same numbers in a visually hidden table.
 */
import { useId } from 'react';
import { STAGES, plural } from '@/lib/format';
import { ChartLegend } from '@/components/charts/chart';
import { Area, EvilAreaChart, Grid as AreaGrid, Tooltip as AreaTooltip, XAxis as AreaXAxis, YAxis as AreaYAxis } from '@/components/charts/area-chart';
import { Bar, EvilBarChart, Grid as BarGrid, Tooltip as BarTooltip, XAxis as BarXAxis, YAxis as BarYAxis } from '@/components/charts/bar-chart';

const EMERALD = '#059669'; // emerald-600, the one series colour
const GRAY = '#d1d5db'; // gray-300, the secondary series

const dayLabel = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

function busiest(rows, key) {
  return rows.reduce((best, row) => (row[key] > best[key] ? row : best), rows[0]);
}

/** A chart with its title, one-sentence summary and an accessible copy of the data. */
function ChartFigure({ title, summary, label, legend, columns, rows, children }) {
  const titleId = useId();
  return (
    <figure aria-labelledby={titleId} className="min-w-0 py-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div>
          <h3 id={titleId} className="text-sm font-medium text-gray-900">{title}</h3>
          <p className="mt-0.5 text-[13px] text-gray-600">{summary}</p>
        </div>
        {legend}
      </div>
      <div role="img" aria-label={`${label}. ${summary}`}>{children}</div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody>{rows.map((row) => <tr key={row[0]}>{row.map((cell, index) => <td key={index}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </figure>
  );
}

const tooltipDay = (label) => dayLabel(label);

function SignupsChart({ signups }) {
  const config = { candidates: { label: 'Candidates', color: EMERALD }, recruiters: { label: 'Recruiters', color: GRAY } };
  const candidates = sum(signups, 'candidates');
  const recruiters = sum(signups, 'recruiters');
  return (
    <ChartFigure
      title="Sign-ups per day"
      summary={`${plural(candidates, 'candidate')} and ${plural(recruiters, 'recruiter')} in the last 30 days.`}
      label="Stacked bar chart of daily sign-ups, candidates and recruiters"
      legend={<ChartLegend config={config} />}
      columns={['Day', 'Candidates', 'Recruiters']}
      rows={signups.map((day) => [dayLabel(day.date), day.candidates, day.recruiters])}
    >
      <EvilBarChart config={config} data={signups} stacked>
        <BarGrid />
        <BarXAxis dataKey="date" tickFormatter={dayLabel} />
        <BarYAxis />
        <BarTooltip labelFormatter={tooltipDay} />
        <Bar dataKey="candidates" radius={0} />
        <Bar dataKey="recruiters" />
      </EvilBarChart>
    </ChartFigure>
  );
}

function ApplicationsChart({ applications }) {
  const config = { count: { label: 'Applications', color: EMERALD } };
  const total = sum(applications, 'count');
  const peak = busiest(applications, 'count');
  return (
    <ChartFigure
      title="Applications per day"
      summary={`${plural(total, 'application')} in 30 days; the busiest day was ${dayLabel(peak.date)} with ${peak.count}.`}
      label="Area chart of applications per day"
      columns={['Day', 'Applications']}
      rows={applications.map((day) => [dayLabel(day.date), day.count])}
    >
      <EvilAreaChart config={config} data={applications}>
        <AreaGrid />
        <AreaXAxis dataKey="date" tickFormatter={dayLabel} />
        <AreaYAxis />
        <AreaTooltip labelFormatter={tooltipDay} />
        <Area dataKey="count" />
      </EvilAreaChart>
    </ChartFigure>
  );
}

function JobsPostedChart({ jobsPosted }) {
  const config = { count: { label: 'Jobs posted', color: EMERALD } };
  const total = sum(jobsPosted, 'count');
  return (
    <ChartFigure
      title="Jobs posted per day"
      summary={`${plural(total, 'job')} posted in the last 30 days.`}
      label="Bar chart of jobs posted per day"
      columns={['Day', 'Jobs posted']}
      rows={jobsPosted.map((day) => [dayLabel(day.date), day.count])}
    >
      <EvilBarChart config={config} data={jobsPosted}>
        <BarGrid />
        <BarXAxis dataKey="date" tickFormatter={dayLabel} />
        <BarYAxis />
        <BarTooltip labelFormatter={tooltipDay} />
        <Bar dataKey="count" />
      </EvilBarChart>
    </ChartFigure>
  );
}

function StagesChart({ byStage }) {
  const config = { count: { label: 'Applications', color: EMERALD } };
  const data = STAGES.map((stage) => ({ stage: stage.label, count: byStage[stage.id] ?? 0 }));
  const total = sum(data, 'count');
  const hired = byStage.hired ?? 0;
  return (
    <ChartFigure
      title="Applications by stage"
      summary={`Where ${plural(total, 'application')} stand now; ${hired.toLocaleString()} hired.`}
      label="Horizontal bar chart of applications in each pipeline stage"
      columns={['Stage', 'Applications']}
      rows={data.map((row) => [row.stage, row.count])}
    >
      <EvilBarChart config={config} data={data} horizontal className="h-60">
        <BarGrid />
        <BarXAxis />
        <BarYAxis dataKey="stage" />
        <BarTooltip />
        <Bar dataKey="count" />
      </EvilBarChart>
    </ChartFigure>
  );
}

/** @param {{series: object}} props AdminSeries from GET /api/admin/overview. */
export default function AdminCharts({ series }) {
  return (
    <div className="grid rounded-[1.5rem] border border-gray-200/70 bg-white px-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_-20px_rgba(0,0,0,0.12)] sm:px-6 lg:grid-cols-2 lg:gap-x-12 [&>*+*]:border-t [&>*+*]:border-gray-200/70 lg:[&>*:nth-child(2)]:border-t-0">
      <SignupsChart signups={series.signups} />
      <ApplicationsChart applications={series.applications} />
      <JobsPostedChart jobsPosted={series.jobs_posted} />
      <StagesChart byStage={series.applications_by_stage} />
    </div>
  );
}
