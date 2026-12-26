import { Copy } from 'lucide-react';
import { Button, useUi } from '@/components/ui';
import { usePermissions, useSession } from '@/lib/api';
import { useBranchScope } from '@/lib/branch';

/** One shared link, or one link per branch, depending on the owner's setting. Employees only get their branch. */
export function EnquiryLinks() {
  const { toast } = useUi();
  const { session } = useSession();
  const { permissions } = usePermissions();
  const { activeBranches, info } = useBranchScope();
  const slug = session?.slug;
  if (!slug) return <p className="text-sm text-text-secondary">Your business link is not ready yet. Reload the page.</p>;
  const base = `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}#/enquiry/${encodeURIComponent(slug)}`;
  const links = permissions.oneLink
    ? [{ name: 'All branches (customer chooses)', url: base }]
    : activeBranches.filter((b) => !info.myBranchId || b.id === info.myBranchId).map((b) => ({ name: b.name, url: `${base}/${b.id}` }));
  const copy = async (url: string) => {
    try { await navigator.clipboard.writeText(url); toast('Link copied.'); } catch { toast('Copy is blocked. Select the link and copy it by hand.', 'error'); }
  };
  return (
    <ul className="space-y-3">
      {links.map((l) => (
        <li key={l.url}>
          <p className="text-xs font-semibold text-text">{l.name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2"><a href={l.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 break-all text-xs text-text-secondary underline">{l.url}</a><Button size="sm" variant="outline" onClick={() => void copy(l.url)}><Copy size={14} /> Copy</Button></div>
        </li>
      ))}
    </ul>
  );
}
