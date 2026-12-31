import { useIsFetching, useIsMutating } from '@tanstack/react-query';

/** A moving line while something loads for the first time or is being saved (not during the 5-second checks). */
export function LoadBar() {
  const loading = useIsFetching({ predicate: (q) => q.state.data === undefined });
  const saving = useIsMutating();
  return loading + saving ? <div className="loadbar" role="progressbar" aria-label="Loading" /> : null;
}
