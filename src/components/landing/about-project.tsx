import {
  AlertTriangle,
  BrainCircuit,
  CalendarDays,
  CloudRain,
  Database,
  Gauge,
  LineChart,
  MapPinned,
  ShieldCheck,
  Timer,
  TrafficCone,
  TrendingUp,
} from "lucide-react";

/* The story below the hero: what is wrong today, what CityFlow does about it,
   why a forecast is worth opening, and how a forecast is produced. Kept to
   plain claims the project can actually back up. */

const problems = [
  {
    icon: TrafficCone,
    title: "Congestion keeps outgrowing the roads",
    copy: "Vehicle ownership in Bengaluru rises faster than road capacity, so the same commute costs more time every year.",
  },
  {
    icon: Timer,
    title: "Navigation apps only show now",
    copy: "Live routing tells you the jam you are already in. It cannot tell you that leaving at 6:30 pm on Thursday will cost you 40 minutes more.",
  },
  {
    icon: AlertTriangle,
    title: "No public sensor network",
    copy: "Bengaluru has no open city-wide sensor feed, so planners and commuters have no shared forward view of congestion to work from.",
  },
  {
    icon: CalendarDays,
    title: "Planning happens blind",
    copy: "Commuters, city planners and logistics teams schedule around guesswork instead of an expected congestion level per area and hour.",
  },
] as const;

const solutions = [
  {
    icon: TrendingUp,
    title: "A 7-day congestion forecast",
    copy: "Every tracked Bengaluru location gets an hour-by-hour congestion projection for the week ahead, with peak and off-peak windows marked.",
  },
  {
    icon: BrainCircuit,
    title: "Models, not vibes",
    copy: "A seasonal-naive baseline is compared against Random Forest and XGBoost on a strict time-based split, with lag-leakage checks on training rows.",
  },
  {
    icon: CloudRain,
    title: "Explained, factor by factor",
    copy: "Each forecast carries the drivers behind it: time of day, day of week, weather, holidays and a per-area severity score.",
  },
  {
    icon: ShieldCheck,
    title: "Honest about itself",
    copy: "Forecasts are labelled with confidence and data recency, and never dressed up as live traffic. If the data is stale, the page says so.",
  },
] as const;

const reasons = [
  {
    icon: Timer,
    title: "Commuters",
    copy: "Find the cheapest time to leave for a trip, and see whether waiting 30 minutes actually helps.",
  },
  {
    icon: MapPinned,
    title: "City planners",
    copy: "Compare areas side by side, spot recurring congestion patterns, and export trend reports as CSV.",
  },
  {
    icon: Gauge,
    title: "Logistics teams",
    copy: "Schedule fleets and deliveries against expected congestion instead of reacting to it on the road.",
  },
] as const;

const pipeline = [
  {
    icon: Database,
    step: "01",
    title: "Collect",
    copy: "Historical traffic volume per area, joined with weather and calendar data for the same period.",
  },
  {
    icon: CalendarDays,
    step: "02",
    title: "Engineer",
    copy: "Lag, time-of-day, day-of-week, holiday and severity features built per area.",
  },
  {
    icon: BrainCircuit,
    step: "03",
    title: "Forecast",
    copy: "Baseline plus Random Forest and XGBoost, scored on MAE, RMSE, MAPE and R².",
  },
  {
    icon: LineChart,
    step: "04",
    title: "Explain",
    copy: "History and forecast shown side by side in the dashboard, exportable as a report.",
  },
] as const;

export function AboutProject() {
  return (
    <section id="about" className="relative border-t border-border bg-background">
      <div className="mx-auto max-w-[1450px] px-5 py-16 sm:px-8 lg:px-14 lg:py-24">
        <header className="cf-reveal max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand-cyan">
            About the project
          </p>
          <h2 className="mt-2 text-3xl font-extrabold leading-tight tracking-normal sm:text-4xl">
            Traffic you can see <span className="text-gradient-brand">before it happens</span>
          </h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            CityFlow is a data-driven forecasting platform for Bengaluru&apos;s roads. It projects
            how congested each area is likely to be over the next 7 days and explains the factors
            behind every projection, so journeys and city decisions can be planned ahead instead of
            corrected afterwards.
          </p>
        </header>

        <Block
          eyebrow="The problem"
          heading="Cities react to congestion instead of anticipating it"
          lead="Everything available to a commuter or a planner today describes the present. The decision they actually need to make is about the future."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {problems.map(({ icon: Icon, title, copy }) => (
              <article
                key={title}
                className="cf-reveal cf-problem-card rounded-lg border border-border bg-surface p-4 transition"
              >
                <span className="grid size-9 place-items-center rounded-lg bg-secondary text-destructive">
                  <Icon className="size-5" />
                </span>
                <strong className="mt-3 block text-sm">{title}</strong>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{copy}</p>
              </article>
            ))}
          </div>
        </Block>

        <Block
          eyebrow="The solution"
          heading="A forecast per area, with its reasoning attached"
          lead="CityFlow learns from historical traffic, weather and calendar signals, then serves a pre-computed forecast for every tracked location alongside the evidence for it."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {solutions.map(({ icon: Icon, title, copy }) => (
              <article
                key={title}
                className="cf-reveal rounded-lg border border-border bg-surface p-4 transition hover:border-brand-cyan hover:shadow-brand"
              >
                <span className="grid size-9 place-items-center rounded-lg bg-secondary text-brand-cyan">
                  <Icon className="size-5" />
                </span>
                <strong className="mt-3 block text-sm">{title}</strong>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{copy}</p>
              </article>
            ))}
          </div>
        </Block>

        <Block
          eyebrow="Why use CityFlow"
          heading="One forward view, three kinds of decisions"
          lead="A live map answers “what is happening”. CityFlow answers “when should I move, and what will it cost me” — the question behind a commute, a road study or a delivery schedule."
        >
          <div className="grid gap-3 sm:grid-cols-3">
            {reasons.map(({ icon: Icon, title, copy }) => (
              <article
                key={title}
                className="cf-reveal glass-panel rounded-lg p-4 transition hover:border-brand-cyan"
              >
                <span className="grid size-9 place-items-center rounded-lg bg-secondary text-brand-violet">
                  <Icon className="size-5" />
                </span>
                <strong className="mt-3 block text-sm">{title}</strong>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{copy}</p>
              </article>
            ))}
          </div>
        </Block>

        <Block
          eyebrow="How it works"
          heading="From raw records to an explained forecast"
          lead="Four stages run end to end without manual steps, and the database stays the single source of truth for history, forecasts and severity scores."
        >
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {pipeline.map(({ icon: Icon, step, title, copy }) => (
              <li
                key={step}
                className="cf-reveal relative rounded-lg border border-border bg-surface p-4"
              >
                <span className="absolute right-4 top-3 text-xl font-extrabold text-muted-foreground/30">
                  {step}
                </span>
                <span className="grid size-9 place-items-center rounded-lg bg-secondary text-brand-cyan">
                  <Icon className="size-5" />
                </span>
                <strong className="mt-3 block text-sm">{title}</strong>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{copy}</p>
              </li>
            ))}
          </ol>
        </Block>
      </div>
    </section>
  );
}

function Block({
  eyebrow,
  heading,
  lead,
  children,
}: {
  eyebrow: string;
  heading: string;
  lead: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-12 grid gap-6 lg:mt-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-10">
      <div className="cf-reveal">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand-cyan">
          {eyebrow}
        </p>
        <h3 className="mt-1.5 text-xl font-extrabold leading-tight tracking-normal sm:text-2xl">
          {heading}
        </h3>
        <p className="mt-2 max-w-md text-xs leading-5 text-muted-foreground">{lead}</p>
      </div>
      <div className="cf-stagger">{children}</div>
    </div>
  );
}
