import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

/** Search box and one filter select above an admin list. */
export function ListControls({ q, filter, onChange, searchLabel, filterLabel, options }) {
  const [text, setText] = useState(q);
  useEffect(() => { setText(q); }, [q]);
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
      <form role="search" className="flex flex-1 gap-2" onSubmit={(event) => { event.preventDefault(); onChange({ q: text.trim() }); }}>
        <Input type="search" aria-label={searchLabel} placeholder={searchLabel} value={text} onChange={(event) => setText(event.target.value)} className="sm:max-w-sm" />
        <Button type="submit" variant="outline" className="h-10">Search</Button>
      </form>
      <Select aria-label={filterLabel} value={filter} onChange={(event) => onChange({ filter: event.target.value })} className="sm:w-44">
        {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </Select>
    </div>
  );
}

export function ListSkeleton({ label, rows = 6 }) {
  return (
    <div role="status" aria-label={label} className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white px-4 sm:px-5">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center justify-between gap-4 py-4">
          <div className="space-y-2"><Skeleton className="h-4 w-48" /><Skeleton className="h-3.5 w-64 max-w-full" /></div>
          <Skeleton className="h-8 w-20" />
        </div>
      ))}
    </div>
  );
}
