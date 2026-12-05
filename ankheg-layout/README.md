Ankheg Fields walkable-floor layout (draft, Run Sheet step A2).
L2-floor-grid.json: 32x48 cells of 64 px, origin canvas (3584,0), '#' = floor, from the v3 Warren art (commit a6b9f1d) by brightness threshold. Scripts expect the tiles in /tmp/claude-0/ank/.
Result on v3 art: Level 2 splits into 4 separate floor regions (NE, NW upper, NW lower, SW+SE). Seam openings: NW|NE one cell, SW|SE one cell, NW/SW none. The tiles need bridge repaints before walls are rebuilt.
