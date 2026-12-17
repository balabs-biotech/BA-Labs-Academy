begin;

select plan(31);

select is(
  (select count(*)::integer from supabase_migrations.schema_migrations),
  63,
  'all 63 canonical migrations are applied to the disposable database'
);

select has_table('auth', 'users', 'Supabase Auth users table is available');
select has_table('public', 'content_items', 'content registry exists');
select has_table('public', 'academy_learning_paths', 'learning paths exist');
select has_table('public', 'academy_assessments', 'assessments exist');
select has_table('public', 'academy_assessment_answer_keys', 'assessment answer keys exist');
select has_table('public', 'academy_assessment_attempts', 'assessment attempts exist');
select has_table('public', 'academy_assessment_responses', 'assessment responses exist');
select has_table('public', 'academy_certificates', 'certificates exist');
select has_table('public', 'academy_content_assets', 'content asset metadata exists');
select has_table('public', 'academy_programs', 'program hierarchy root exists');
select has_table('public', 'academy_program_nodes', 'program hierarchy nodes exist');
select has_table('public', 'academy_program_departments', 'program departments exist');
select has_table('public', 'academy_program_domains', 'program domains exist');
select has_table('public', 'academy_member_progress', 'learner progress exists');
select has_table('public', 'academy_path_enrollments', 'path enrollments exist');
select has_table('public', 'academy_path_item_progress', 'path item progress exists');
select has_table('public', 'academy_competency_evidence', 'competency evidence exists');
select has_view('public', 'academy_learner_competency_mastery', 'learner competency mastery is exposed as a view');

select ok(coalesce((select relrowsecurity from pg_class where oid = 'public.content_items'::regclass), false), 'content_items has RLS enabled');
select ok(coalesce((select relrowsecurity from pg_class where oid = 'public.academy_learning_paths'::regclass), false), 'learning paths have RLS enabled');
select ok(coalesce((select relrowsecurity from pg_class where oid = 'public.academy_assessments'::regclass), false), 'assessments have RLS enabled');
select ok(coalesce((select relrowsecurity from pg_class where oid = 'public.academy_assessment_answer_keys'::regclass), false), 'answer keys have RLS enabled');
select ok(coalesce((select relrowsecurity from pg_class where oid = 'public.academy_assessment_attempts'::regclass), false), 'assessment attempts have RLS enabled');
select ok(coalesce((select relrowsecurity from pg_class where oid = 'public.academy_assessment_responses'::regclass), false), 'assessment responses have RLS enabled');
select ok(coalesce((select relrowsecurity from pg_class where oid = 'public.academy_certificates'::regclass), false), 'certificates have RLS enabled');
select ok(coalesce((select relrowsecurity from pg_class where oid = 'public.academy_content_assets'::regclass), false), 'content asset metadata has RLS enabled');
select ok(coalesce((select relrowsecurity from pg_class where oid = 'public.academy_member_progress'::regclass), false), 'learner progress has RLS enabled');
select ok(coalesce((select relrowsecurity from pg_class where oid = 'public.academy_path_enrollments'::regclass), false), 'path enrollments have RLS enabled');
select ok(coalesce((select relrowsecurity from pg_class where oid = 'public.academy_path_item_progress'::regclass), false), 'path item progress has RLS enabled');
select ok(coalesce((select relrowsecurity from pg_class where oid = 'public.academy_competency_evidence'::regclass), false), 'competency evidence has RLS enabled');

select ok(
  not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('academy_save_program_draft', 'academy_training_attendance_complete')
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  ),
  'sensitive editorial and attendance RPCs are not executable by anon'
);

select * from finish();
rollback;
