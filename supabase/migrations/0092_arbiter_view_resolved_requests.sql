-- Resolved arbiter requests are visible to every arbiter scoped to the
-- match's competition kind (not only the assigned arbiter / chief).
-- Open and cancelled requests keep the 0081 visibility rules.
-- Update / resolve / assign permissions are unchanged.

-- Requests list (league arbiter inbox, match pages).
drop policy if exists arbiter_requests_select on public.arbiter_requests;
create policy arbiter_requests_select on public.arbiter_requests
  for select to authenticated
  using (
    public.current_user_can_view_request_on_match(match_id, assigned_arbiter_id)
    or (
      status = 'resolved'
      and public.current_user_is_arbiter_for_match(match_id)
    )
  );

-- Used by arbiter_request_attachments_select: attachments follow the request.
create or replace function public.current_user_can_view_arbiter_request(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.arbiter_requests r
    where r.id = p_request_id
      and (
        public.current_user_can_submit_score(r.match_id)
        or public.current_user_manages_match(r.match_id)
        or public.current_user_is_chief_arbiter_for_match(r.match_id)
        or r.assigned_arbiter_id = auth.uid()
        or (
          r.status = 'resolved'
          and public.current_user_is_arbiter_for_match(r.match_id)
        )
      )
  );
$$;
