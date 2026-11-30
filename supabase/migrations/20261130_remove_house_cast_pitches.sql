-- House lineups contain actor choices only. Preserve every other field and vote.
update public.wl_beta_casts
set snapshot = jsonb_set(snapshot, '{pitch}', '""'::jsonb)
where user_id = '7df0b47e-190b-4c1c-986a-27b5d41a2646'
  and snapshot->>'pitch' <> '';
