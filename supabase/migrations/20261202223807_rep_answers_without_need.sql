-- An answer kept for the next person holds nothing the first one said: `need` is a
-- customer's wish in their own voice, so it never gets in.
create function rep_private.answer_clean() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.answer is not null then new.answer := new.answer - 'need' - 'name'; end if;
  return new;
end;
$$;
revoke all on function rep_private.answer_clean() from public, anon, authenticated;
create trigger rep_answers_clean before insert or update on public.rep_answers
  for each row execute function rep_private.answer_clean();
update public.rep_answers set answer = answer where answer is not null;
