
revoke execute on function public.academy_create_content_draft(text,text,text,text,text,text,text) from authenticated, anon, public;
revoke execute on function public.academy_update_content_draft(uuid,text,text,text,text,text) from authenticated, anon, public;
revoke execute on function public.academy_submit_content_for_review(uuid,text) from authenticated, anon, public;
revoke execute on function public.academy_review_content_item(uuid,text,text) from authenticated, anon, public;
revoke execute on function public.academy_publish_content_item(uuid,text,text) from authenticated, anon, public;
