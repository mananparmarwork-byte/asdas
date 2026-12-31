-- Run after file 36: online photos are removed 12 hours after the task is completed.
select cron.schedule('eventora-photos', '0 * * * *', $$
  delete from public.task_photos p using public.branch_tasks t
  where t.id = p.task_id and t.done_at < now() - interval '12 hours'
$$);
