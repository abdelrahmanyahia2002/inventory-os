import { Menu, Bell } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Topbar({ onMenuClick, openAlertCount = 0, title }) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-hairline bg-surface/95 px-4 backdrop-blur md:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          className="rounded-md p-1.5 text-ink-secondary hover:bg-page md:hidden"
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>
        {title && <h2 className="text-sm font-semibold text-ink">{title}</h2>}
      </div>

      <Link
        to="/alerts"
        className="relative rounded-lg p-2 text-ink-secondary hover:bg-page"
        aria-label={`Reorder alerts (${openAlertCount} open)`}
      >
        <Bell size={19} />
        {openAlertCount > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-critical px-1 text-[10px] font-semibold text-white">
            {openAlertCount > 99 ? '99+' : openAlertCount}
          </span>
        )}
      </Link>
    </header>
  );
}
