// A minimal in-memory stand-in for the Supabase query builder, covering only
// the chains executeTool (in ../tools.ts) actually uses:
// select/insert/update/delete, .eq(), .order(), .limit(), .single(),
// .maybeSingle(), and plain `await` of the builder itself (the real client
// is "thenable"), plus rpc("complete_task") and a no-op storage. Seeded with plain row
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
    let mode: "select" | "insert" | "update" | "delete" = "select";
    let limitTo: number | null = null;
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
        const changed = store[table].filter(matches);
        for (const row of changed) Object.assign(row, payload);
        if (wantSingle || wantMaybeSingle) return { data: changed[0] ?? null, error: null };
        return { data: changed, error: null };
      }
      if (mode === "delete") {
        const removed = store[table].filter(matches);
        store[table] = store[table].filter((r) => !matches(r));
        if (wantSingle || wantMaybeSingle) return { data: removed[0] ?? null, error: null };
        return { data: removed, error: null };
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
      if (limitTo !== null) rows = rows.slice(0, limitTo);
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
      delete() {
        mode = "delete";
        return builder;
      },
      limit(n: number) {
        limitTo = n;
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

  // Stand-in for the complete_task Postgres function (migration 0037): marks
  // the task done and, if it recurs, adds an open next occurrence. The real
  // due-date rule lives in SQL; this only steps from the old due date (one
  // period, months not clamped), which is enough for the evals, which check
  // that a next occurrence exists, not its date.
  function rpc(fn: string, args: Record<string, unknown>) {
    if (fn !== "complete_task") {
      return Promise.resolve({ data: null, error: { message: `fake rpc: unknown function "${fn}"` } });
    }
    const tasks = store.tasks ?? (store.tasks = []);
    const task = tasks.find((r) => r.id === args.p_task_id);
    if (!task) {
      return Promise.resolve({ data: null, error: { message: `No task found with id "${args.p_task_id}".` } });
    }
    if (task.completed) {
      return Promise.resolve({ data: { task, next_task: null, already_completed: true }, error: null });
    }
    Object.assign(task, { completed: true, completed_date: args.p_completed_date ?? null, reopened_at: null });

    const months: Record<string, number> = { monthly: 1, quarterly: 3, semiannually: 6, annually: 12 };
    const days: Record<string, number> = { daily: 1, weekly: 7 };
    let nextTask: Row | null = null;
    const recurrence = String(task.recurrence ?? "");
    if ((months[recurrence] || days[recurrence]) && task.due_date) {
      const d = new Date(`${task.due_date}T00:00:00Z`);
      if (months[recurrence]) d.setUTCMonth(d.getUTCMonth() + months[recurrence]);
      else d.setUTCDate(d.getUTCDate() + days[recurrence]);
      nextTask = {
        id: nextId(),
        created_at: new Date().toISOString(),
        title: task.title,
        due_date: d.toISOString().slice(0, 10),
        system_id: task.system_id ?? null,
        completed: false,
        recurrence,
      };
      tasks.push(nextTask);
    }
    return Promise.resolve({ data: { task, next_task: nextTask, already_completed: false }, error: null });
  }

  // Storage calls (removing a deleted document's file) succeed and do nothing.
  const storage = { from: () => ({ remove: () => Promise.resolve({ data: [], error: null }) }) };

  return { from, rpc, storage, _store: store };
}
