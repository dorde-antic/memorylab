import { Component, type ReactNode } from "react";

export function RecoveryNotice({ restart }: { restart: () => void }) {
  return (
    <main className="wrap">
      <section className="panel recovery" role="alert">
        <h1>MemoryLab could not display this session</h1>
        <p>
          Restart to clear the current simulation, drafts and results. Your
          downloaded files are unaffected.
        </p>
        <button className="primary" onClick={restart}>
          Restart playground
        </button>
      </section>
    </main>
  );
}

export class Recovery extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <RecoveryNotice
        restart={() => {
          window.history.replaceState(
            null,
            "",
            window.location.pathname + window.location.search,
          );
          window.location.reload();
        }}
      />
    );
  }
}
