import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { NAV_ITEMS } from "@/app/navigation";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";

/**
 * Global search. Phase 1 indexes the application sections; agents, runs and
 * logs join the index as their modules ship.
 */
export function GlobalSearch() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NAV_ITEMS;
    return NAV_ITEMS.filter(
      (i) => t(i.label).toLowerCase().includes(q) || t(i.description).toLowerCase().includes(q) || i.label.toLowerCase().includes(q) || i.description.toLowerCase().includes(q),
    );
  }, [query, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (path: string) => {
    navigate(path);
    setQuery("");
    setOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div className="relative w-72">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label={t("Recherche globale")}
        aria-expanded={open}
        aria-controls="global-search-results"
        placeholder={t("Rechercher…")}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && results[active]) {
            go(results[active].path);
          } else if (e.key === "Escape") {
            setOpen(false);
            inputRef.current?.blur();
          }
        }}
        className="h-8 w-full rounded-md border bg-muted/40 pr-12 pl-8 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border bg-background px-1.5 font-mono text-[10px] text-muted-foreground">
        Ctrl K
      </kbd>
      {open && (
        <ul
          id="global-search-results"
          role="listbox"
          className="absolute top-10 z-50 w-full overflow-hidden rounded-lg border bg-popover p-1 shadow-xl"
        >
          {results.length === 0 && (
            <li className="px-3 py-2 text-sm text-muted-foreground">{t("Aucun résultat")}</li>
          )}
          {results.map((item, i) => (
            <li
              key={item.path}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                go(item.path);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm",
                i === active && "bg-accent",
              )}
            >
              <item.icon className="size-4 text-muted-foreground" />
              <span className="font-medium">{t(item.label)}</span>
              <span className="truncate text-xs text-muted-foreground">{t(item.description)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
