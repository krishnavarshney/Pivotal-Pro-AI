# Pivots took seconds on 100,000 rows

**Cause:** the engine filtered all rows again for every cell, so the time grew with rows times cells.

**Fix:** one pass that adds each row to its group and column (`accumulateCells`). A pivot of 100,000 rows went from 831 ms to 91 ms, removing duplicates from impossible to 0.1 seconds. If you add a calculation, extend the accumulator instead of looping over the rows again.
