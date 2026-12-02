/**
 * The Bengaluru tour.
 *
 * One fixed WebGL canvas behind the whole page. Scrolling flies the camera
 * along a route through twelve landmarks while the copy panels advance
 * alongside.
 *
 * Alignment matters here: the camera maps scroll progress across
 * `LANDMARKS.length - 1` legs, so the page must contain exactly one
 * viewport-height section per landmark and nothing else in the scroll flow.
 * A separate intro or outro screen would shift every panel out of step with
 * the stop it describes, so the opening copy and the closing call to action
 * live inside the first and last cards instead.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, MapPin, Route as RouteIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CityHero } from "@/components/three/city-hero";
import { LANDMARKS } from "@/components/three/landmarks";

export const Route = createFileRoute("/showcase")({
  head: () => ({
    meta: [
      { title: "CityFlow | A flight over Bengaluru" },
      {
        name: "description",
        content:
          "Fly from ISKCON Temple to the Bull Temple across twelve Bengaluru landmarks, and see how CityFlow forecasts the city's traffic.",
      },
    ],
  }),
  component: Showcase,
});

/** Fixed rail showing where you are in the journey. */
function StopRail({ active }: { active: number }) {
  return (
    <nav className="cf-rail" aria-label="Tour stops">
      {LANDMARKS.map((landmark, i) => (
        <a
          key={landmark.id}
          href={`#${landmark.id}`}
          className={i === active ? "cf-rail__dot is-active" : "cf-rail__dot"}
        >
          <span className="cf-rail__label">{landmark.name}</span>
        </a>
      ))}
    </nav>
  );
}

function Showcase() {
  const [active, setActive] = useState(0);
  // Red-light hold, reported by the rider. Without telling the reader why the
  // page has stopped responding to scroll, a signal stop reads as a bug.
  const [hold, setHold] = useState<{ holding: boolean; seconds: number }>({
    holding: false,
    seconds: 0,
  });
  const onHoldChange = useCallback(
    (holding: boolean, seconds: number) => setHold({ holding, seconds }),
    [],
  );
  const sections = useRef<(HTMLElement | null)[]>([]);

  // Which panel is on screen. Drives the rail and the card emphasis; the
  // camera reads scroll directly, so the two can't drift apart.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset["index"]);
          if (!Number.isNaN(index)) setActive(index);
        }
      },
      { threshold: 0.55 },
    );
    for (const node of sections.current) if (node) observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <main className="cf-tour cf-daylight">
      {/* Fixed backdrop: one canvas for the entire page. */}
      <div className="cf-tour__backdrop">
        <CityHero onHoldChange={onHoldChange} />
      </div>

      <div className="cf-tour__content">
        <header className="cf-tour__nav">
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

        <StopRail active={active} />

        {/* Signal hold notice */}
        <div
          className={hold.holding ? "cf-signal is-holding" : "cf-signal"}
          role="status"
          aria-live="polite"
        >
          <span className="cf-signal__lamp" />
          <span>
            Held at the signal
            {hold.seconds > 0 ? ` · ${hold.seconds}s` : ""}
          </span>
        </div>

        {LANDMARKS.map((landmark, i) => {
          const isFirst = i === 0;
          const isLast = i === LANDMARKS.length - 1;
          return (
            <section
              key={landmark.id}
              id={landmark.id}
              data-index={i}
              ref={(node) => {
                sections.current[i] = node;
              }}
              className="cf-tour__stop"
            >
              <div className="cf-tour__card">
                {isFirst && (
                  <>
                    <h1 className="cf-tour__title">
                      Bengaluru moves.
                      <br />
                      <span className="text-gradient-brand">We forecast how.</span>
                    </h1>
                    <p className="cf-tour__body">
                      Twelve landmarks, one flight across the city. Scroll to travel from
                      Rajajinagar in the northwest out to Whitefield and back down to Basavanagudi.
                    </p>
                    <hr className="cf-tour__rule" />
                  </>
                )}

                <p className="cf-tour__kicker">
                  <MapPin size={13} aria-hidden="true" />
                  {landmark.kicker}
                  <span className="cf-tour__index">
                    {String(i + 1).padStart(2, "0")} / {String(LANDMARKS.length).padStart(2, "0")}
                  </span>
                </p>
                <h2 className="cf-tour__heading">{landmark.name}</h2>
                <p className="cf-tour__body">{landmark.blurb}</p>
                <p className="cf-tour__coords">
                  {landmark.lat.toFixed(4)}°N · {landmark.lon.toFixed(4)}°E ·{" "}
                  {landmark.distanceKm.toFixed(1)} km from centre
                </p>

                {isFirst && <p className="cf-tour__scrollhint">Scroll ↓</p>}

                {isLast && (
                  <>
                    <hr className="cf-tour__rule" />
                    <p className="cf-tour__body">
                      Forecasts come from historical traffic, weather and calendar data. They are
                      not live traffic.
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
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
