import { useCallback } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { errorMessage, stageLabel } from '@/lib/format';

/**
 * Returns `(application, stage)` that moves a candidate optimistically.
 * @param {(update: (applications: object[]) => object[]) => void} mutateList Applies a change to the list on screen.
 * @param {() => void} reload Refetches the list; used to undo the optimistic change when the request fails.
 */
export function useMoveStage(mutateList, reload) {
  return useCallback(async (application, stage) => {
    if (stage === application.stage) return;
    mutateList((list) => list.map((item) => (item.id === application.id ? { ...item, stage } : item)));
    try {
      await api.applications.update(application.id, { stage });
      toast.success(`${application.name} moved to ${stageLabel(stage)}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
    reload();
  }, [mutateList, reload]);
}
