// A minimal in-memory stand-in for the Supabase query builder, covering only
// the chains executeTool (in ../index.ts) actually uses: select/insert/update,
// .eq(), .order(), .single(), .maybeSingle(), and plain `await` of the
// builder itself (the real client is "thenable"). Seeded with plain row
// objects per table; mutated in place so a test can inspect the resulting
// state after the tool call runs. Never touches a real database.

export type Row = Record<string, unknown>;

let idCounter = 1;
function nextId(): string {
  return `fake_${idCounter++}`;
}

export function createFakeSupabase(seed: Record<string, Row[]> = {}) {
  const store: Record<string, Row[]> = {};
  for (const table of Object.keys(seed)) {
    store[table] = seed[table].map((r) => ({ ...r }));
  }

  function from(table: string) {
    if (!store[table]) store[table] = [];
    let mode: "select" | "insert" | "update" = "select";
    let payload: Row | null = null;
    const filters: { col: string; val: unknown }[] = [];
    let orderBy: { col: string; ascending: boolean } | null = null;
    let wantSingle = false;
    let wantMaybeSingle = false;

    function matches(row: Row): boolean {
      return filters.every((f) => row[f.col] === f.val);
    }

    function execute(): { data: unknown; error: null } {
      if (mode === "insert" && payload) {
        const row: Row = { id: nextId(), created_at: new Date().toISOString(), ...payload };
        store[table].push(row);
        return { data: row, error: null };
      }
      if (mode === "update" && payload) {
        for (const row of store[table]) {
          if (matches(row)) Object.assign(row, payload);
        }
        return { data: null, error: null };
      }
      let rows = store[table].filter(matches);
      if (orderBy) {
        const { col, ascending } = orderBy;
        rows = [...rows].sort((a, b) => {
          const av = String(a[col] ?? "");
          const bv = String(b[col] ?? "");
          if (av < bv) return ascending ? -1 : 1;
          if (av > bv) return ascending ? 1 : -1;
          return 0;
        });
      }
      if (wantSingle || wantMaybeSingle) return { data: rows[0] ?? null, error: null };
      return { data: rows, error: null };
    }

    // deno-lint-ignore no-explicit-any
    const builder: any = {
      select() {
        return builder;
      },
      insert(obj: Row) {
        mode = "insert";
        payload = obj;
        return builder;
      },
      update(obj: Row) {
        mode = "update";
        payload = obj;
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push({ col, val });
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderBy = { col, ascending: opts?.ascending !== false };
        return builder;
      },
      single() {
        wantSingle = true;
        return builder;
      },
      maybeSingle() {
        wantMaybeSingle = true;
        return builder;
      },
      // Makes the builder itself awaitable, since executeTool does
      // `await supabaseAuthed.from(...).select(...).order(...)` directly
      // without a terminal .single()/.maybeSingle() call for list queries.
      then(resolve: (v: { data: unknown; error: null }) => void) {
        resolve(execute());
      },
    };

    return builder;
  }

  return { from, _store: store };
}
