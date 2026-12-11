// 盤面純邏輯：產生、拖曳交換、三消、重力、連鎖。不依賴 Phaser。

export class Board {
  constructor({ cols, rows, colors, rng = Math.random }) {
    this.cols = cols;
    this.rows = rows;
    this.colors = colors;
    this.rng = rng;
    this.grid = [];
    this.seq = 0;
  }

  inBounds(r, c) {
    return r >= 0 && c >= 0 && r < this.rows && c < this.cols;
  }

  get(r, c) {
    return this.grid[r][c];
  }

  make(color) {
    this.seq += 1;
    return { uid: `o${this.seq}`, color };
  }

  randomColor() {
    const index = Math.floor(this.rng() * this.colors.length);
    return this.colors[Math.max(0, Math.min(this.colors.length - 1, index))];
  }

  fill() {
    this.grid = [];
    for (let r = 0; r < this.rows; r += 1) {
      const row = [];
      for (let c = 0; c < this.cols; c += 1) row.push(this.make(this.randomColor()));
      this.grid.push(row);
    }
    this.repair();
  }

  repair() {
    for (let i = 0; i < 500 && this.findMatches().length; i += 1) {
      const group = this.findMatches()[0];
      const cell = group.cells[Math.floor(this.rng() * group.cells.length)];
      const current = this.grid[cell.r][cell.c].color;
      const choices = this.colors.filter((color) => color !== current);
      if (!choices.length) return;
      this.grid[cell.r][cell.c].color = choices[Math.floor(this.rng() * choices.length)];
    }
  }

  swap(r1, c1, r2, c2) {
    const temp = this.grid[r1][c1];
    this.grid[r1][c1] = this.grid[r2][c2];
    this.grid[r2][c2] = temp;
  }

  findMatches() {
    return findMatchGroups(this.grid);
  }

  applyGravity() {
    for (let c = 0; c < this.cols; c += 1) {
      const stack = [];
      for (let r = this.rows - 1; r >= 0; r -= 1) {
        if (this.grid[r][c]) stack.push(this.grid[r][c]);
      }
      for (let r = this.rows - 1; r >= 0; r -= 1) {
        const index = this.rows - 1 - r;
        this.grid[r][c] = stack[index] || null;
      }
    }
  }

  refill() {
    for (let c = 0; c < this.cols; c += 1) {
      for (let r = 0; r < this.rows; r += 1) {
        if (!this.grid[r][c]) this.grid[r][c] = this.make(this.randomColor());
      }
    }
  }
}

export function stepToward(from, to) {
  return {
    r: from.r + Math.sign(to.r - from.r),
    c: from.c + Math.sign(to.c - from.c),
  };
}

// 手指一次滑過好幾格時，沿路逐格交換，被拖的那顆會走到終點。
export function dragSwap(board, from, to) {
  const swaps = [];
  let current = { r: from.r, c: from.c };
  let guard = 0;
  const limit = board.cols * board.rows + 2;
  while ((current.r !== to.r || current.c !== to.c) && guard < limit) {
    guard += 1;
    const next = stepToward(current, to);
    if (!board.inBounds(next.r, next.c)) break;
    board.swap(current.r, current.c, next.r, next.c);
    swaps.push({ from: { ...current }, to: { ...next } });
    current = next;
  }
  return { end: current, swaps };
}

export function resolveBoard(board, maxCombo = 30) {
  const steps = [];
  let combo = 0;
  while (combo < maxCombo) {
    const matches = board.findMatches();
    if (!matches.length) break;
    combo += 1;

    const before = new Map();
    for (let r = 0; r < board.rows; r += 1) {
      for (let c = 0; c < board.cols; c += 1) {
        const orb = board.grid[r][c];
        if (orb) before.set(orb.uid, { r, c });
      }
    }

    const clearedUids = [];
    const seen = new Set();
    matches.forEach((group) => {
      group.cells.forEach((cell) => {
        const orb = board.grid[cell.r][cell.c];
        if (orb && !seen.has(orb.uid)) {
          seen.add(orb.uid);
          clearedUids.push(orb.uid);
        }
        board.grid[cell.r][cell.c] = null;
      });
    });

    board.applyGravity();
    board.refill();

    const spawnedByCol = Array.from({ length: board.cols }, () => []);
    for (let r = 0; r < board.rows; r += 1) {
      for (let c = 0; c < board.cols; c += 1) {
        const orb = board.grid[r][c];
        if (orb && !before.has(orb.uid)) spawnedByCol[c].push(orb.uid);
      }
    }
    const fromRow = new Map();
    spawnedByCol.forEach((list) => {
      list.forEach((uid, index) => {
        fromRow.set(uid, -(list.length - index));
      });
    });

    const placed = [];
    for (let r = 0; r < board.rows; r += 1) {
      for (let c = 0; c < board.cols; c += 1) {
        const orb = board.grid[r][c];
        const prev = before.get(orb.uid);
        placed.push({
          uid: orb.uid,
          color: orb.color,
          r,
          c,
          fromR: prev ? prev.r : fromRow.get(orb.uid),
          fromC: prev ? prev.c : c,
          spawned: !prev,
        });
      }
    }

    steps.push({ combo, matches, clearedUids, placed });
  }

  if (board.findMatches().length) board.repair();
  return steps;
}

function findMatchGroups(grid) {
  if (!grid.length || !grid[0]?.length) return [];
  const rows = grid.length;
  const cols = grid[0].length;
  const runs = [];
  const colorAt = (r, c) => grid[r][c]?.color || null;

  for (let r = 0; r < rows; r += 1) {
    let c = 0;
    while (c < cols) {
      const color = colorAt(r, c);
      if (!color) {
        c += 1;
        continue;
      }
      let end = c + 1;
      while (end < cols && colorAt(r, end) === color) end += 1;
      if (end - c >= 3) {
        const cells = [];
        for (let i = c; i < end; i += 1) cells.push({ r, c: i });
        runs.push({ color, cells });
      }
      c = end;
    }
  }

  for (let c = 0; c < cols; c += 1) {
    let r = 0;
    while (r < rows) {
      const color = colorAt(r, c);
      if (!color) {
        r += 1;
        continue;
      }
      let end = r + 1;
      while (end < rows && colorAt(end, c) === color) end += 1;
      if (end - r >= 3) {
        const cells = [];
        for (let i = r; i < end; i += 1) cells.push({ r: i, c });
        runs.push({ color, cells });
      }
      r = end;
    }
  }

  if (!runs.length) return [];

  const parent = runs.map((_, index) => index);
  const find = (index) => {
    let cursor = index;
    while (parent[cursor] !== cursor) {
      parent[cursor] = parent[parent[cursor]];
      cursor = parent[cursor];
    }
    return cursor;
  };
  const union = (a, b) => {
    const pa = find(a);
    const pb = find(b);
    if (pa !== pb) parent[pa] = pb;
  };

  const owner = new Map();
  runs.forEach((run, index) => {
    run.cells.forEach((cell) => {
      const key = `${cell.r},${cell.c}`;
      if (owner.has(key)) union(index, owner.get(key));
      else owner.set(key, index);
    });
  });

  const groups = new Map();
  runs.forEach((run, index) => {
    const root = find(index);
    if (!groups.has(root)) groups.set(root, { color: run.color, cells: [] });
    const group = groups.get(root);
    run.cells.forEach((cell) => {
      if (!group.cells.some((item) => item.r === cell.r && item.c === cell.c)) {
        group.cells.push(cell);
      }
    });
  });

  return [...groups.values()].map((group) => ({
    color: group.color,
    cells: group.cells,
    count: group.cells.length,
  }));
}
