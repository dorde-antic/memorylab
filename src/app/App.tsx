import { milestones } from "./roadmap";
import { Stack } from "./Stack";
export function App() {
  return (
    <div id="overview">
      <header>
        <div className="wrap bar">
          <a className="brand" href="#overview">
            <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
              <path
                fill="currentColor"
                d="m1 9 15-8 15 8-15 8zM1 14l15 8 15-8v5l-15 8-15-8z"
              />
            </svg>
            MemoryLab
          </a>
          <nav aria-label="Main">
            <a href="#overview">Overview</a>
            <a href="#roadmap">Roadmap</a>
          </nav>
        </div>
      </header>
      <main className="wrap">
        <section className="intro" aria-labelledby="heading">
          <div>
            <span className="label">In development</span>
            <h1 id="heading">
              Inside computer
              <br /> <em>memory.</em>
            </h1>
            <p>
              MemoryLab is a simulator in development for exploring how memory
              addresses, cache policies and access patterns affect latency.
            </p>
            <a className="button" href="#roadmap">
              Explore roadmap <span aria-hidden="true">↓</span>
            </a>
          </div>
          <Stack />
        </section>
        <section id="roadmap" aria-labelledby="plan" tabIndex={-1}>
          <h2 id="plan">Development roadmap</h2>
          <p>
            The memory engine runs in Node.js. Interactive visualization is
            planned for M4.
          </p>
          {milestones.map(({ id, title, status, objective }) => (
            <details key={id}>
              <summary>
                <span className="code">{id}</span>
                <strong>{title}</strong>
                <span className={status === "Planned" ? "planned" : "active"}>
                  {status}
                </span>
                <span className="plus" aria-hidden="true">
                  +
                </span>
              </summary>
              <p>{objective}</p>
            </details>
          ))}
        </section>
      </main>
      <footer className="wrap">
        <a href="#overview">Back to overview ↑</a>
      </footer>
    </div>
  );
}
