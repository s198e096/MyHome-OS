-- Links a document (a receipt or invoice photo) to the expense it's for, so
-- the expense can show its receipt. Until now a receipt saved with an
-- expense was only filed under Documents -> Maintenance Invoices, with
-- nothing pointing back at the expense.
--
-- Deleting the expense keeps the document (it's still a receipt, filed in
-- Documents); it just stops pointing at anything, same as a document whose
-- system is deleted.

alter table public.documents
  add column if not exists expense_id uuid references public.expenses(id) on delete set null;

create index if not exists documents_expense_id_idx on public.documents (expense_id);

-- Backfill: receipts filed while completing a task share the task with the
-- expense logged for it.
update public.documents d
set expense_id = e.id
from public.expenses e
where d.expense_id is null
  and d.task_id is not null
  and e.task_id = d.task_id
  and e.user_id = d.user_id
  and d.type = 'Maintenance Invoice';

-- Backfill: receipts saved from the expense form were labeled
-- "<expense note> Invoice" on the expense's system. Linked only when exactly
-- one expense matches, so nothing is guessed.
update public.documents d
set expense_id = m.expense_id
from (
  select d2.id as document_id, min(e.id::text)::uuid as expense_id
  from public.documents d2
  join public.expenses e
    on e.user_id = d2.user_id
   and d2.label = e.note || ' Invoice'
   and e.system_id is not distinct from d2.system_id
  where d2.expense_id is null
    and d2.type = 'Maintenance Invoice'
  group by d2.id
  having count(*) = 1
) m
where d.id = m.document_id;
