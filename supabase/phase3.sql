-- Phase 3: wallets can only be linked through the link-wallet Edge Function (which checks a wallet signature).
-- Without this, the "update own profile" policy would let a student write any address into profiles.wallet.
create or replace function guard_profile_wallet() returns trigger
language plpgsql as $$
begin
  if new.wallet is distinct from old.wallet
     and current_user not in ('service_role', 'postgres', 'supabase_admin') then
    raise exception 'Link your wallet from the app (it must be signed by the wallet)';
  end if;
  return new;
end $$;

drop trigger if exists guard_profile_wallet on profiles;
create trigger guard_profile_wallet before update on profiles
  for each row execute function guard_profile_wallet();
