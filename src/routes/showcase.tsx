/**
 * Bengaluru traffic, as a data map.
 *
 * This replaced a simulated 3D city. However well lit, a city built from game
 * kits reads as a game, and this product is about a real problem. Everything
 * here is real: OpenStreetMap road geometry, and corridor figures measured
 * from the CityFlow dataset and served live by its API.
 *
 * The camera maps scroll across the corridor list, so the page holds exactly
 * one viewport-height section per corridor plus the opening one, and nothing
 * else in the scroll flow. Anything extra shifts every panel out of step with
 * the corridor it describes.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Route as RouteIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { NetworkMap, type MapStatus } from "@/components/three/network-map";
import {
  CORRIDORS,
  congestionColour,
  fetchForecast,
  type AreaForecast,
  type AreaStats,
} from "@/components/three/city-data";

export const Route = createFileRoute("/showcase")({
  head: () => ({
    meta: [
      { title: "CityFlow | Bengaluru traffic, measured" },
      {
        name: "description",
        content:
          "Nine Bengaluru corridors on the real road network, with congestion measured from the CityFlow dataset and forecast seven days out.",
      },
    ],
  }),
  component: Showcase,
});

/** A measured figure with its unit, laid out so columns line up. */
function Stat({ label, value, unit }: { label: string; value: string; unit?: string | undefined }) {
  return (
    <div className="cf-stat">
      <span className="cf-stat__label">{label}</span>
      <span className="cf-stat__value">
        {value}
        {unit ? <span className="cf-stat__unit">{unit}</span> : null}
      </span>
    </div>
  );
}

/**
 * Predicted against actual, for one corridor.
 *
 * The only thing on the page that demonstrates the model rather than
 * describing it, so it gets the space.
 */
function ForecastTable({ forecast }: { forecast: AreaForecast }) {
  const scored = forecast.points.filter((p) => p.congestion_pct.actual !== null);
  if (!scored.length) return null;

  return (
    <div className="cf-forecast">
      <div className="cf-forecast__head">
        <span>Forecast vs actual</span>
        <span className="cf-forecast__model">
          {forecast.model} · MAE {forecast.backtest_mae_congestion.toFixed(2)}
        </span>
      </div>
      <table className="cf-forecast__table">
        <thead>
          <tr>
            <th>Day</th>
            <th>Predicted</th>
            <th>Actual</th>
            <th>Error</th>
          </tr>
        </thead>
        <tbody>
          {scored.slice(0, 5).map((p) => {
            const error = (p.congestion_pct.actual ?? 0) - p.congestion_pct.predicted;
            return (
              <tr key={p.target_date}>
                <td>+{p.horizon_days}d</td>
                <td>{p.congestion_pct.predicted.toFixed(1)}%</td>
                <td>{(p.congestion_pct.actual ?? 0).toFixed(1)}%</td>
                <td className={Math.abs(error) <= 6 ? "is-close" : ""}>
                  {error > 0 ? "+" : ""}
                  {error.toFixed(1)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Showcase() {
  const [active, setActive] = useState(0);
  const [areas, setAreas] = useState<AreaStats[]>([]);
  const [status, setStatus] = useState<MapStatus>({ roads: "loading", areas: "loading" });
  const [forecasts, setForecasts] = useState<Record<string, AreaForecast>>({});
  const sections = useRef<(HTMLElement | null)[]>([]);

  const onAreasChange = useCallback((next: AreaStats[]) => setAreas(next), []);
  const onStatusChange = useCallback((next: MapStatus) => setStatus(next), []);

  const bySlug = new Map(areas.map((a) => [a.slug, a]));

  // Which panel is on screen. The camera reads scroll directly, so the two
  // cannot drift apart.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset["index"]);
          if (!Number.isNaN(index)) setActive(index);
        }
      },
      { threshold: 0.5 },
    );
    for (const node of sections.current) if (node) observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Pull the forecast for whichever corridor is on screen, once each.
  useEffect(() => {
    const corridor = CORRIDORS[Math.max(0, active - 1)];
    if (!corridor) return;
    if (!areas.some((a) => a.slug === corridor.slug)) return;
    if (forecasts[corridor.slug]) return;
    const abort = new AbortController();
    void fetchForecast(corridor.slug, abort.signal).then((data) => {
      if (data) setForecasts((prev) => ({ ...prev, [corridor.slug]: data }));
    });
    return () => abort.abort();
  }, [active, areas, forecasts]);

  const worst = areas.reduce<AreaStats | null>(
    (acc, a) => (!acc || a.avg_congestion_pct > acc.avg_congestion_pct ? a : acc),
    null,
  );
  const totalRecords = areas.reduce((sum, a) => sum + a.records, 0);

  return (
    <main className="cf-map">
      <div className="cf-map__backdrop">
        <NetworkMap active={active} onStatusChange={onStatusChange} onAreasChange={onAreasChange} />
      </div>

      <div className="cf-map__content">
        {/* Legend: the colours are meaningless without it. */}
        <div className="cf-legend" aria-hidden="true">
          <span className="cf-legend__title">Congestion</span>
          <span className="cf-legend__scale" />
          <span className="cf-legend__ends">
            <span>free</span>
            <span>slow</span>
            <span>jammed</span>
          </span>
          <span className="cf-legend__note">Moving dots are traffic, at measured speeds</span>
        </div>

        <header className="cf-map__nav">
          <Link to="/" className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-full bg-gradient-brand text-primary-foreground">
              <RouteIcon size={20} />
            </span>
            <span className="text-xl font-extrabold">CityFlow</span>
          </Link>
          <Button variant="cityflow" size="sm" asChild>
            <Link to="/dashboard/$city" params={{ city: "bengaluru" }}>
              Open dashboard
            </Link>
          </Button>
        </header>

        {/* Opening: the problem, in measured numbers. */}
        <section
          data-index={0}
          ref={(node) => {
            sections.current[0] = node;
          }}
          className="cf-map__panel"
        >
          <div className="cf-map-card cf-map-card--wide">
            <p className="cf-kicker">Bengaluru · arterial network</p>
            <h1 className="cf-title">
              The roads are the
              <br />
              <span className="text-gradient-brand">measurement.</span>
            </h1>
            <p className="cf-body">
              Every line on this map is a real road, from OpenStreetMap. Every colour on it is a
              congestion figure measured on that road. Nothing here is illustrative.
            </p>
            <div className="cf-stats">
              <Stat label="Records" value={totalRecords ? totalRecords.toLocaleString() : "—"} />
              <Stat label="Corridors" value={String(CORRIDORS.length)} />
              <Stat
                label="Worst corridor"
                value={worst ? worst.avg_congestion_pct.toFixed(0) : "—"}
                unit={worst ? "%" : undefined}
              />
            </div>
            <p className="cf-note">
              {status.areas === "ready"
                ? "Figures loaded live from the CityFlow API."
                : status.areas === "loading"
                  ? "Loading live figures…"
                  : "Live API unreachable — the map is drawn, the figures are not."}
            </p>
            <p className="cf-scrollhint">Scroll ↓</p>
          </div>
        </section>

        {/* One panel per corridor. */}
        {CORRIDORS.map((corridor, i) => {
          const index = i + 1;
          const stat = bySlug.get(corridor.slug);
          const forecast = forecasts[corridor.slug];
          return (
            <section
              key={corridor.slug}
              id={corridor.slug}
              data-index={index}
              ref={(node) => {
                sections.current[index] = node;
              }}
              className="cf-map__panel"
            >
              <div className="cf-map-card">
                <p className="cf-kicker">
                  <span
                    className="cf-dot"
                    style={{ background: congestionColour(stat?.avg_congestion_pct ?? 0) }}
                    aria-hidden="true"
                  />
                  Corridor {String(index).padStart(2, "0")} / {CORRIDORS.length}
                </p>
                <h2 className="cf-heading">{corridor.name}</h2>
                <p className="cf-body">{corridor.note}</p>

                {stat ? (
                  <>
                    <div className="cf-stats">
                      <Stat
                        label="Congestion"
                        value={stat.avg_congestion_pct.toFixed(1)}
                        unit="%"
                      />
                      <Stat label="Avg speed" value={stat.avg_speed_kph.toFixed(1)} unit="kph" />
                      <Stat label="Records" value={stat.records.toLocaleString()} />
                    </div>
                    <p className="cf-note">
                      Busiest stretch: <strong>{stat.busiest_road}</strong> · measured{" "}
                      {stat.first_date} to {stat.last_date}
                    </p>
                    {forecast && <ForecastTable forecast={forecast} />}
                  </>
                ) : (
                  <p className="cf-note">
                    {status.areas === "loading"
                      ? "Loading measured figures…"
                      : "On the map, but not in the dataset."}
                  </p>
                )}
              </div>
            </section>
          );
        })}

        <footer className="cf-map__footer">
          <div className="cf-map-card cf-map-card--wide">
            <h2 className="cf-heading">Know the road before you take it.</h2>
            <p className="cf-body">
              Forecasts come from historical traffic, weather and calendar data. They are not live
              traffic.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button variant="cityflow" asChild>
                <Link to="/dashboard/$city" params={{ city: "bengaluru" }}>
                  Citywide dashboard <ArrowRight />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to="/arrival-planner">Plan a journey</Link>
              </Button>
            </div>
            {/* ODbL requires attribution for the road geometry. */}
            <p className="cf-attribution">
              Road network ©{" "}
              <a href="https://www.openstreetmap.org/copyright" rel="noreferrer noopener">
                OpenStreetMap contributors
              </a>
              , licensed under ODbL. Traffic figures from the CityFlow dataset.
            </p>
          </div>
        </footer>
      </div>
    </main>
  );
}
