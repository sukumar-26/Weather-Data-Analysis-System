import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, LoaderCircle, MapPin, Search } from "lucide-react";
import { searchLocations } from "../api/weather";
import { placeLabel, readablePlaceName, type Location } from "../weather";

interface LocationSearchProps {
  location: Location;
  onSelect: (location: Location) => void;
  shortcut?: boolean;
}

export function LocationSearch({ location, onSelect, shortcut = true }: LocationSearchProps) {
  const id = useId();
  const [query, setQuery] = useState(readablePlaceName(location.name));
  const [results, setResults] = useState<Location[]>([]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const currentLabel = placeLabel(location);

  useEffect(() => {
    setQuery(readablePlaceName(location.name));
  }, [location.name]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2 || readablePlaceName(term).toLocaleLowerCase() === readablePlaceName(location.name).toLocaleLowerCase()) {
      setResults([]);
      setBusy(false);
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setBusy(true);
      try {
        const matches = await searchLocations(term, controller.signal);
        setResults(matches);
        setActive(0);
        setOpen(true);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) setResults([]);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query, location.name]);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  useEffect(() => {
    if (!shortcut) return;
    function focusSearch(event: globalThis.KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInput.current?.focus();
        searchInput.current?.select();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, [shortcut]);

  function choose(place: Location) {
    onSelect(place);
    setQuery(readablePlaceName(place.name));
    setOpen(false);
    setResults([]);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") setOpen(false);
    if (event.key === "ArrowDown" && results.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActive((index) => (index + 1) % results.length);
    }
    if (event.key === "ArrowUp" && results.length > 0) {
      event.preventDefault();
      setActive((index) => (index - 1 + results.length) % results.length);
    }
    if (event.key === "Enter" && results.length > 0) {
      event.preventDefault();
      choose(results[active] ?? results[0]);
    }
  }

  return (
    <div className="location-search" ref={root}>
      <label className="search-field" htmlFor={id}>
        {busy ? <LoaderCircle aria-hidden="true" className="spin" size={19} /> : <Search aria-hidden="true" size={19} />}
        <input
          id={id}
          ref={searchInput}
          type="search"
          value={query}
          placeholder="Search any city…"
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && results.length > 0}
          aria-controls={`${id}-results`}
          aria-activedescendant={open && results[active] ? `${id}-option-${active}` : undefined}
          onChange={(event) => {
            setQuery(event.target.value);
            setResults([]);
            setOpen(true);
          }}
          onFocus={() => results.length && setOpen(true)}
          onKeyDown={handleKeyDown}
        />
        {shortcut && <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>}
      </label>

      {open && query.trim().length >= 2 && readablePlaceName(query.trim()).toLocaleLowerCase() !== readablePlaceName(location.name).toLocaleLowerCase() && (
        <div className="search-results" id={`${id}-results`} role="listbox" aria-label="Matching locations">
          {results.length > 0 ? results.map((place, index) => (
            <button
              className={`search-result ${index === active ? "search-result--active" : ""}`}
              id={`${id}-option-${index}`}
              type="button"
              role="option"
              aria-selected={index === active}
              key={`${place.id ?? place.name}-${place.latitude}-${place.longitude}`}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => choose(place)}
            >
              <span className="result-pin"><MapPin aria-hidden="true" size={16} /></span>
              <span className="result-copy"><strong title={place.name}>{readablePlaceName(place.name)}</strong><small>{[place.admin1, place.country].filter((part): part is string => Boolean(part)).map(readablePlaceName).join(", ")}</small></span>
              {placeLabel(place) === currentLabel && <Check aria-hidden="true" className="result-check" size={17} />}
            </button>
          )) : (
            <div className="search-empty">
              <MapPin size={17} />
              <span>{busy ? "Finding places…" : "No cities found. Try a city or postcode."}</span>
            </div>
          )}
          <div className="search-hint">WEATHER BY LOCATION &nbsp;·&nbsp; OPEN-METEO GEOCODING</div>
        </div>
      )}
    </div>
  );
}
