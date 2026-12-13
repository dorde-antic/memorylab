# ADR 0002 — Exact byte addresses

**Status** Accepted for M1 design. M0 contains no address implementation.

## Context

A memory inspector must distinguish adjacent addresses even above 2^53. JavaScript number bitwise operators can truncate addresses to 32 bits, and integer precision for numbers is limited beyond the safe range. A wrong low bit can change the selected byte or cache line.

## Decision

Use native TypeScript `bigint` for addresses and address arithmetic, including byte capacities and intermediate block calculations. Validate unsigned bounds against the configured width and mapped capacity. Parse decimal and hexadecimal strings directly after validating syntax. Never pass an address through `Number` first. Use integer division and remainder for positive geometry. Convert to a numeric array index only after proving the value fits its allocated bounds.

## Alternatives considered

- Restricted safe integers simplify JSON but exclude wider address spaces and still require avoiding number bitwise operators.
- Two 32-bit words support wider addresses at the cost of custom carries, comparison and division.
- Text preserves precision for interchange but needs conversion for every arithmetic operation.

## Consequences

The runtime must support native bigint. Numeric literals and arithmetic operands must use consistent types. Structured cloning can carry bigint across a future worker boundary. For future JSON interchange, encode addresses as canonical decimal strings and validate them on import. Wide addressability does not imply host capacity to allocate the entire simulated memory. Prefer sparse storage for untouched ranges.

Test addresses around 2^31, 2^32 and 2^53, adjacent high bytes, the last mapped byte and the first out-of-range address. Include capacities smaller than the address space.
