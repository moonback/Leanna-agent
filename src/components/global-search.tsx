import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot, Brain, ListTodo, MessageSquare, Search, Wrench } from "lucide-react";
import { useNavigate } from "react-router";

import { NAV_ITEMS } from "@/app/navigation";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";
import { globalSearch, type GlobalSearchCategory, type GlobalSearchResult } from "@/services/global-search";

const normalizeSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

type SearchOption = {
  key: string;
  title: string;
  subtitle: string;
  snippet: string;
  route: string;
  icon: typeof Search;
  category: string;
  result?: GlobalSearchResult;
};

const CATEGORY: Record<GlobalSearchCategory, { label: string; icon: typeof Search }> = {
  agent: { label: "Agent", icon: Bot },
  conversation: { label: "Conversation", icon: MessageSquare },
  mission: { label: "Mission", icon: ListTodo },
  tool: { label: "Outil", icon: Wrench },
  memory: { label: "Mémoire", icon: Brain },
};

/** Searches the local application data and its navigation sections from one entry point. */
export function GlobalSearch() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 180);
    return () => window.clearTimeout(timer);
  }, [query]);

  const search = useQuery({
    queryKey: ["global-search", debouncedQuery],
    queryFn: () => globalSearch.search(debouncedQuery),
    enabled: open && debouncedQuery.length >= 2,
    staleTime: 10_000,
  });

  const options = useMemo<SearchOption[]>(() => {
    const q = query.trim().toLowerCase();
    const entities: SearchOption[] = (search.data ?? []).map((item) => {
      const category = CATEGORY[item.category];
      return {
        key: `${item.category}:${item.id}`,
        title: item.title,
        subtitle: item.subtitle || category.label,
        snippet: item.snippet,
        route: item.route,
        icon: category.icon,
        category: category.label,
        result: item,
      };
    });
    const sections: SearchOption[] = NAV_ITEMS
      .filter((item) => !q || [item.label, item.description, t(item.label), t(item.description)]
        .some((value) => normalizeSearch(value).includes(normalizeSearch(q))))
      .map((item) => ({
        key: `section:${item.path}`,
        title: t(item.label),
        subtitle: t(item.description),
        snippet: "",
        route: item.path,
        icon: item.icon,
        category: "Section",
      }));
    return [...entities, ...sections].slice(0, 50);
  }, [query, search.data, t]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (option: SearchOption) => {
    navigate(option.route, option.result ? { state: { globalSearchResult: option.result } } : undefined);
    setQuery("");
    setDebouncedQuery("");
    setOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div className="relative w-64 xl:w-72 max-[900px]:w-52 max-[760px]:w-40 max-[600px]:w-32">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label={t("Recherche globale")}
        aria-expanded={open}
        aria-controls="global-search-results"
        aria-autocomplete="list"
        placeholder={t("Rechercher agents, conversations, missions…")}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((index) => Math.min(index + 1, Math.max(options.length - 1, 0)));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(index - 1, 0));
          } else if (event.key === "Enter" && options[active]) {
            event.preventDefault();
            go(options[active]);
          } else if (event.key === "Escape") {
            setOpen(false);
            inputRef.current?.blur();
          }
        }}
        className="h-9 w-full rounded-xl border border-border/80 bg-muted/35 pr-11 pl-9 text-[12px] shadow-inner shadow-black/[.02] outline-none placeholder:text-muted-foreground/80 focus-visible:border-primary/50 focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-primary/10"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded-md border bg-background/80 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground max-[760px]:hidden">
        Ctrl K
      </kbd>
      {open && (
        <div
          id="global-search-results"
          role="listbox"
          aria-label={t("Résultats de recherche")}
          className="absolute top-10 z-50 max-h-[min(70vh,32rem)] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border bg-popover p-1 shadow-xl"
        >
          {debouncedQuery.length >= 2 && search.isFetching && (
            <p className="px-3 py-2 text-sm text-muted-foreground">{t("Recherche en cours…")}</p>
          )}
          {search.isError && (
            <p role="alert" className="px-3 py-2 text-sm text-destructive">{t("Recherche indisponible")}: {String(search.error)}</p>
          )}
          {options.length === 0 && !search.isFetching && !search.isError && (
            <p className="px-3 py-2 text-sm text-muted-foreground">
              {debouncedQuery.length < 2 ? t("Saisissez au moins 2 caractères") : t("Aucun résultat")}
            </p>
          )}
          {options.map((option, index) => {
            const Icon = option.icon;
            return (
              <button
                key={option.key}
                type="button"
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => go(option)}
                onMouseEnter={() => setActive(index)}
                className={cn(
                  "flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-sm",
                  index === active && "bg-accent",
                )}
              >
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-3">
                    <span className="truncate font-medium">{option.title}</span>
                    <span className="shrink-0 text-[10px] uppercase tracking-wide text-muted-foreground">{t(option.category)}</span>
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">{option.subtitle}</span>
                  {option.snippet && <span className="mt-1 block line-clamp-2 whitespace-pre-wrap break-words text-xs text-muted-foreground/80">{option.snippet}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
