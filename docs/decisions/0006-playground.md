# 0006 · Replay recorded events alongside the latest snapshot

Accepted in M4.

Re-executing a request changes the state being studied. Keeping a full snapshot per event would grow with both trace length and populated memory.

Store the returned operation, result and events. Move a cursor to show the selected event and the path through that point. Use the event address when available and the operation address otherwise. Label current cache contents and session totals separately. Preserve whole recordings up to 24 operations and 4096 events. A single larger newest trace remains available alone so it can be inspected to completion.

Clearing history releases recordings without resetting the engine. A reset or successful reconfiguration clears both. No intermediate cache states, synthetic traffic or timing estimates are generated.
