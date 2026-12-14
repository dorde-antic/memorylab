# Guided experiments

Open Guided experiments below the playground controls. Pick a lesson, compare the inputs, predict A, B or Tie and select Check prediction. Lower is better for the named metric. Move the slider to compare the same demand on both sides. Edit the trace or either architecture and predict again. Reset lesson restores the original inputs. Next lesson advances through the catalog. There is no account, stored grade or completion requirement.

| Lesson                     | Learning goal                                   | Follow-up                       |
| -------------------------- | ----------------------------------------------- | ------------------------------- |
| When a cache pays off      | Distinguish cold lookup cost from repeated hits | Remove the second read          |
| Neighbors in a line        | Connect line size with spatial reuse            | Increase the stride             |
| Room in a set              | Separate capacity from associativity            | Move the competing block        |
| Who leaves first?          | Contrast arrival order and recency              | Remove a hit before replacement |
| Follow the page            | Compare alternating and pinned cores            | Remove the remote demand        |
| Different bytes, same line | Distinguish overlap from false sharing          | Write the same byte twice       |
| The cost of reading ahead  | Compare blocking work and later remote service  | Remove the second demand        |

## Sharing

For example, select Who leaves first?, remove the third read and check a prediction. Choose Copy experiment link. Open the copied URL in another tab and check the same trace. The link restores inputs without revealing the previous prediction or grade. A read-only field provides a manual copy fallback.

The fragment starts with `#learn=` followed by URI-encoded JSON. Version 1 stores a stable lesson ID, both complete configurations and the custom trace. Fixed routing and the scoring metric come from the versioned lesson definition. The hostname and deployment path stay unchanged. Localhost links require the same application at that address. Fragments can contain sensitive text and are visible to anyone with the link. Never include private data. The fragment must fit 16,384 characters after encoding. Shorten large experiments before sharing.

## Adding a lesson

1. Add a unique, stable lesson identifier in src/app/lessons.ts. Provide a goal, a hint and a change to try. Keep outcomes out of the content.
2. Supply two ordinary Config objects and one nonempty M5 custom trace. Use ticks or evictions for cache comparisons. For a routed experiment include both topology definitions and choose ticks, remote requests or false sharing invalidations. Keep version 1 routing and metrics stable. Use a new ID or schema version for incompatible changes.
3. Calculate an independent hand trace, record its expected counters in learning.test.tsx and include an edit that changes the correct answer. Check URL round trips and malformed data. Run npm run verify.
4. Review the exercise with a keyboard and at phone width. Ensure the feedback explains observed events and the retry task still makes sense for the default trace.
