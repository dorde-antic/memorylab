export function Guide() {
  return (
    <div className="guide">
      <h3>Try two reads</h3>
      <p>
        Execute a read, then repeat it at the same address. Compare the lookup
        results and the number of ticks. Select a cache in the diagram to
        inspect its sets and ways.
      </p>
      <h3>Follow the request</h3>
      <p>
        A hit means the cache already has the requested line. A miss can send a
        request to the next level. Each lookup and RAM access adds simulated
        ticks. The latency event summarizes these costs.
      </p>
      <h3>Decode the address</h3>
      <p>
        A line holds consecutive bytes. The index selects a set, the tag
        identifies a block, and the offset selects a byte. Associativity is the
        number of ways, or slots, in a set. A transfer across a boundary can
        have multiple lookups.
      </p>
      <h3>Replace a line</h3>
      <p>
        When a set is full, LRU replaces the least recently used line. FIFO
        replaces the earliest arrival. A dirty victim sends its changed data to
        the next level first.
      </p>
      <h3>Try a write</h3>
      <p>
        Enter a value like 0xAB. Write-back keeps changes in the cache until
        eviction. Write-through sends them onward immediately. On a miss,
        write-allocate brings the line in. No-write-allocate forwards the write
        without installing a line.
      </p>
      <h3>Learn through experiments</h3>
      <p>
        Open Guided experiments. Pick a lesson, predict a result and check it.
        Change the trace or either architecture to test your reasoning. A lesson
        leaves your playground intact.
      </p>
      <h3>Compare workloads</h3>
      <p>
        Open Workloads and performance. A starts as a copy of the initial
        playground. Use the current playground configuration or edit either
        side. Both start cold. Inspect replaces the playground with the selected
        run.
      </p>
      <h3>Replay safely</h3>
      <p>
        Replay selects the first recorded event. Use the arrows to step through
        the path. Stepping preserves totals. Cache contents and performance
        always show the latest completed state. Reset clears memory, counters
        and history.
      </p>
    </div>
  );
}
